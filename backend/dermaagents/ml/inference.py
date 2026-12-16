"""Reusable inference: predict_skin_disease(image).

Returns predicted class, calibrated probabilities, confidence, conformal
prediction set, model info and supported-class info. Instead of forcing a
disease label it returns a warning when:
  * the image is invalid (cannot be decoded, too small, nearly uniform),
  * image quality is outside the training distribution (very blurred / dark / bright),
  * the embedding is out-of-distribution (Mahalanobis score > threshold validated
    at the 99th percentile of in-distribution validation images),
  * the calibrated confidence is below the risk-controlled threshold tau AND the
    90% conformal prediction set is not a single class (see ml/selective.py),
  * the top class is a dataset class outside the DermaAgents proposal scope.
"""
from __future__ import annotations

import json
import os
import threading
from pathlib import Path
from typing import Any

import cv2
import joblib
import numpy as np
from scipy.special import softmax
from sklearn.preprocessing import normalize

from ..config import MODEL_REPORTS_DIR, MODELS_DIR, REPORTS_DIR
from .backbones import make_backbone

_lock = threading.Lock()
_STATE: dict[str, Any] = {}


def _load():
    with _lock:
        if _STATE:
            return _STATE
        meta = json.loads((MODELS_DIR / "model_metadata.json").read_text())
        head = joblib.load(MODELS_DIR / "head.joblib")
        _STATE.update(meta=meta, head=head, backbone=make_backbone(meta["backbone"], threads=int(os.environ.get("DERMA_ORT_THREADS", "2"))))
        ev = MODEL_REPORTS_DIR / "evaluation_results.json"
        _STATE["eval"] = json.loads(ev.read_text()) if ev.exists() else {}
        return _STATE


def model_available() -> bool:
    return (MODELS_DIR / "model_metadata.json").exists() and (MODELS_DIR / "head.joblib").exists()


def decode_image(image) -> np.ndarray | None:
    if isinstance(image, np.ndarray):
        return image
    if isinstance(image, (str, Path)):
        return cv2.imread(str(image), cv2.IMREAD_COLOR)
    if isinstance(image, (bytes, bytearray, memoryview)):
        return cv2.imdecode(np.frombuffer(bytes(image), np.uint8), cv2.IMREAD_COLOR)
    raise TypeError("image must be a path, bytes or a BGR numpy array")


def _quality(img: np.ndarray, ref: dict) -> list[str]:
    warns = []
    h, w = img.shape[:2]
    if min(h, w) < ref.get("min_side_px", 64):
        warns.append(f"Image too small ({w}x{h}); at least 64 px per side is required.")
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    if float(gray.std()) < 4:
        warns.append("Image is nearly uniform - no visible skin lesion content.")
    blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if ref.get("blur_laplacian_var_p0_5") and blur < ref["blur_laplacian_var_p0_5"]:
        warns.append("Image is more blurred than 99.5% of training images.")
    mi = float(img.mean())
    if ref.get("mean_intensity_p0_5") and not (ref["mean_intensity_p0_5"] <= mi <= ref["mean_intensity_p99_5"]):
        warns.append("Image brightness is outside the range seen in training data.")
    return warns


def model_info() -> dict:
    s = _load()
    m, ev = s["meta"], s.get("eval", {})
    tm = ev.get("test_metrics", {})
    return {"name": m["name"], "version": m["version"], "backbone": m["backbone"],
            "backbone_source": m["backbone_source"], "head": m["head"],
            "test_accuracy": tm.get("accuracy"), "test_macro_f1": tm.get("macro_f1"),
            "conformal_coverage_target": 1 - m["conformal_alpha"],
            "conformal_test_coverage": ev.get("conformal", {}).get("test_empirical_coverage"),
            "ood_threshold": m["ood_threshold"], "temperature": m["temperature"],
            "selective_threshold": m.get("selective_tau"), "selective": m.get("selective"),
            "intended_use": m["intended_use"]}


def supported_classes() -> dict:
    m = _load()["meta"]
    return {"enabled": list(m["enabled_classes"].values()),
            "enabled_map": m["enabled_classes"],
            "disabled_proposal_classes": m["disabled_proposal_classes"],
            "recognised_out_of_scope": [c for c in m["classes"] if c not in m["enabled_classes"]]}


def predict_skin_disease(image) -> dict:
    """Run the trained classifier with validated uncertainty / rejection checks."""
    if not model_available():
        return {"status": "model_unavailable", "warning": "Trained model checkpoint not found.",
                "predicted_class": None}
    s = _load()
    meta, head = s["meta"], s["head"]
    base = {"model": model_info(), "supported_classes": supported_classes()}
    try:
        img = decode_image(image)
    except Exception as e:  # noqa: BLE001
        img, err = None, str(e)
    else:
        err = None
    if img is None:
        return {**base, "status": "invalid_image", "predicted_class": None,
                "warning": f"Could not decode the image{': ' + err if err else ''}. Upload a JPEG or PNG photo."}
    q = _quality(img, meta.get("image_quality", {}))
    hard = [w for w in q if "too small" in w or "uniform" in w]
    if hard:
        return {**base, "status": "invalid_image", "predicted_class": None, "warning": " ".join(hard),
                "quality_warnings": q}

    emb = normalize(s["backbone"].embed_images([img], tta_flip=True))
    z = head["pca"].transform(emb)
    logits = head["clf"].decision_function(z)
    probs = softmax(logits / meta["temperature"], axis=1)[0]
    classes = meta["classes"]
    order = np.argsort(-probs)
    top = classes[int(order[0])]
    conf = float(probs[order[0]])
    pset = [classes[i] for i in order if probs[i] >= 1 - meta["conformal_qhat"]]
    d = z[:, None, :] - head["maha_mu"][None]
    ood_score = float(np.einsum("nkd,de,nke->nk", d, head["maha_prec"], d).min())
    ood = ood_score > meta["ood_threshold"]
    enabled = meta["enabled_classes"]

    flags = []
    if ood:
        flags.append("out_of_distribution")
    tau = meta.get("selective_tau", 1.0)
    confident = len(pset) == 1 or conf >= tau
    if not confident:
        flags.append("below_validated_confidence")
    if q:
        flags.append("image_quality")
    if top not in enabled:
        flags.append("outside_supported_scope")

    if ood:
        status, warning = "rejected_ood", ("The image does not resemble the clinical skin photographs the model was "
                                           "trained on (out-of-distribution). No disease prediction is made.")
    elif top not in enabled:
        status, warning = "outside_scope", (f"Most similar dataset class is '{top}', which is not one of the "
                                            f"DermaAgents supported diseases. No supported-disease prediction is made.")
    elif not confident:
        status, warning = "uncertain", (f"Confidence {conf:.2f} is below the validated threshold {tau:.2f} and the 90% "
                                        f"conformal prediction set contains {len(pset)} classes "
                                        f"({', '.join(pset[:5])}{'...' if len(pset) > 5 else ''}). Further assessment required.")
    else:
        status, warning = "confident", None
    return {
        **base,
        "status": status,
        "predicted_class": enabled.get(top) if status in ("confident", "uncertain") else None,
        "top_dataset_class": top,
        "confidence": round(conf, 4),
        "class_probabilities": {c: round(float(p), 4) for c, p in sorted(zip(classes, probs), key=lambda t: -t[1])},
        "prediction_set": pset,
        "ood_score": round(ood_score, 2),
        "flags": flags,
        "warning": warning,
        "quality_warnings": q,
        "disclaimer": "Academic simulation only - not a medical diagnosis.",
    }


# ------------------------------------------------------------------ reasoning helpers
# Used by the agents' self-consistency and few-shot (exemplar) reasoning. They reuse the
# exact same backbone + head as predict_skin_disease, so all numbers are real model outputs.

def _rotate(img: np.ndarray, deg: float) -> np.ndarray:
    h, w = img.shape[:2]
    M = cv2.getRotationMatrix2D((w / 2, h / 2), deg, 1.0)
    return cv2.warpAffine(img, M, (w, h), borderMode=cv2.BORDER_REFLECT_101)


def _zoom(img: np.ndarray, f: float) -> np.ndarray:
    h, w = img.shape[:2]
    ch, cw = int(h * f), int(w * f)
    y, x = (h - ch) // 2, (w - cw) // 2
    return cv2.resize(img[y:y + ch, x:x + cw], (w, h), interpolation=cv2.INTER_AREA)


# deterministic "re-asks" of the same question: 7 views -> majority vote
VIEWS = [
    ("original", lambda im: im),
    ("mirror", lambda im: np.ascontiguousarray(im[:, ::-1])),
    ("upside down", lambda im: np.ascontiguousarray(im[::-1])),
    ("rotate +15°", lambda im: _rotate(im, 15)),
    ("rotate -15°", lambda im: _rotate(im, -15)),
    ("zoom 85%", lambda im: _zoom(im, 0.85)),
    ("brighter", lambda im: cv2.convertScaleAbs(im, alpha=1.0, beta=14)),
]


def _head_probs(emb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    s = _load()
    z = s["head"]["pca"].transform(emb)
    p = softmax(s["head"]["clf"].decision_function(z) / s["meta"]["temperature"], axis=1)
    return p, z


def self_consistency(image) -> dict | None:
    """Classify several transformed views of one image and take the majority answer."""
    if not model_available():
        return None
    img = decode_image(image)
    if img is None:
        return None
    s = _load()
    classes, enabled = s["meta"]["classes"], s["meta"]["enabled_classes"]
    views = [(n, f(img)) for n, f in VIEWS]
    emb = normalize(s["backbone"].embed_images([v for _, v in views], tta_flip=False))
    probs, _ = _head_probs(emb)
    rows, votes = [], {}
    for (name, _), p in zip(views, probs):
        i = int(np.argmax(p))
        label = enabled.get(classes[i], classes[i])
        votes[label] = votes.get(label, 0) + 1
        rows.append({"view": name, "answer": label, "in_scope": classes[i] in enabled, "confidence": round(float(p[i]), 4)})
    majority, n_major = max(votes.items(), key=lambda kv: kv[1])
    mean = probs.mean(0)
    return {"views": rows, "votes": dict(sorted(votes.items(), key=lambda kv: -kv[1])), "majority": majority,
            "agreement": round(n_major / len(views), 4), "n_views": len(views),
            "mean_confidence": round(float(mean.max()), 4)}


_BANK: dict[str, Any] = {}


def _exemplar_bank():
    """Embeddings of the labelled held-out demo images (the agent's example bank)."""
    from ..config import DEMO_IMAGES_DIR
    with _lock:
        if _BANK:
            return _BANK
    idx = DEMO_IMAGES_DIR / "index.json"
    items = json.loads(idx.read_text()) if idx.exists() else []
    imgs, keep = [], []
    for it in items:
        im = cv2.imread(str(DEMO_IMAGES_DIR / it["file"]), cv2.IMREAD_COLOR)
        if im is not None:
            imgs.append(im)
            keep.append(it)
    s = _load()
    z = _head_probs(normalize(s["backbone"].embed_images(imgs, tta_flip=True)))[1] if imgs else np.zeros((0, 1))
    with _lock:
        _BANK.update(items=keep, z=normalize(z) if len(keep) else z)
    return _BANK


def few_shot(image, shots: int) -> dict | None:
    """k-shot reasoning: retrieve the k most similar labelled examples and vote (similarity-weighted)."""
    if not model_available():
        return None
    img = decode_image(image)
    if img is None:
        return None
    mode = {0: "zero-shot", 1: "one-shot"}.get(shots, "few-shot" if shots <= 4 else "multi-shot")
    bank = _exemplar_bank()
    out = {"mode": mode, "shots": shots, "bank_size": len(bank["items"]), "examples": [], "votes": {}, "prediction": None}
    if shots <= 0 or not bank["items"]:
        out["note"] = "No examples given: decision relies on the classifier and knowledge-graph rules only."
        return out
    s = _load()
    zq = normalize(_head_probs(normalize(s["backbone"].embed_images([img], tta_flip=True)))[1])[0]
    sims = bank["z"] @ zq
    order = [i for i in np.argsort(-sims) if sims[i] < 0.9995][:shots]  # never use the query image itself
    enabled = s["meta"]["enabled_classes"]
    votes: dict[str, float] = {}
    for i in order:
        it = bank["items"][int(i)]
        sim, lab = float(sims[i]), enabled.get(it["label"], it["label"])
        out["examples"].append({"file": it["file"], "label": lab, "similarity": round(sim, 4)})
        votes[lab] = votes.get(lab, 0.0) + max(sim, 0.0)
    tot = sum(votes.values()) or 1.0
    out["votes"] = {k: round(v / tot, 4) for k, v in sorted(votes.items(), key=lambda kv: -kv[1])}
    out["prediction"] = next(iter(out["votes"]), None)
    return out
