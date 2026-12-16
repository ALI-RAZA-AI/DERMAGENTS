"""Agent reasoning techniques (Agent Based Modelling course topics), computed from real case data.

* Chain of thought      - AIDiagnosticAgent explains its verdict step by step (real model numbers).
* Self-consistency      - the same image is classified in 7 views; the majority answer is kept
                          (computed in ml.inference.self_consistency, used for routing).
* Tree of thought       - DermatologistAgent expands candidate diagnoses as branches, scores
                          each with independent evidence, prunes weak ones and picks the best path.
* NFA                   - the LangGraph workflow read as a nondeterministic finite automaton:
                          for every state, the set of possible next states and the one taken.
* Zero/one/few/multi-shot - k labelled examples retrieved by image similarity (ml.inference.few_shot).
* Internal feedback     - self-evaluation checks the agents run on their own outputs.
* External feedback     - responses from the environment (knowledge graph, human, treatment follow-up).
* ReAct                 - Thought -> Action -> Observation transcript of every agent step.

Nothing here calls an LLM; every value is derived from the classifier, the knowledge graph
or the executed workflow trace.
"""
from __future__ import annotations

from typing import Any

PRUNE_BELOW = 0.20
WEIGHTS = {"classifier": 0.45, "symptoms": 0.30, "self_consistency": 0.15, "examples": 0.10}


def _pct(x: float | None) -> str:
    return "—" if x is None else f"{100 * x:.0f}%"


# ------------------------------------------------------------------ chain of thought
def chain_of_thought(ai: dict) -> list[dict]:
    if not ai or ai.get("status") in (None, "no_image", "model_unavailable"):
        return [{"step": "No image", "thought": "No photo was supplied, so the AI agent skips image analysis.",
                 "result": "Defer to symptoms"}]
    m = ai.get("model", {})
    steps = []
    q = ai.get("quality_warnings") or []
    steps.append({"step": "Check image quality", "thought": "Is the photo usable (size, blur, brightness)?",
                  "result": "; ".join(q) if q else "Passed"})
    if ai.get("status") == "invalid_image":
        steps.append({"step": "Stop", "thought": "The image cannot be analysed.", "result": ai.get("warning")})
        return steps
    steps.append({"step": "Extract features", "thought": f"Embed the image with the {m.get('backbone', 'CNN')} backbone.",
                  "result": "Feature vector ready"})
    probs = list((ai.get("class_probabilities") or {}).items())[:3]
    steps.append({"step": "Score classes", "thought": "Compare the features with all 14 dataset classes.",
                  "result": ", ".join(f"{c} {_pct(p)}" for c, p in probs)})
    tau = m.get("selective_threshold")
    pset = ai.get("prediction_set") or []
    steps.append({"step": "Calibrate", "thought": f"Is top confidence above the validated threshold{f' {tau:.2f}' if tau else ''}, "
                                                  "and does the 90% conformal set contain one class?",
                  "result": f"confidence {_pct(ai.get('confidence'))}, set of {len(pset)}"})
    thr = m.get("ood_threshold")
    steps.append({"step": "Out-of-distribution check", "thought": "Does this look like the clinical photos seen in training?",
                  "result": f"score {ai.get('ood_score')} vs limit {round(thr, 1) if thr else '—'}"})
    verdict = {"confident": f"Confident: {ai.get('predicted_class')}", "uncertain": "Uncertain: ask for further assessment",
               "rejected_ood": "Rejected: not a clinical skin photo", "outside_scope": "Outside supported diseases"}
    steps.append({"step": "Conclude", "thought": "Combine the checks into one verdict.",
                  "result": verdict.get(ai.get("status"), str(ai.get("status")))})
    return steps


# ------------------------------------------------------------------ tree of thought
def tree_of_thought(ai: dict, symptom_scores: dict, has_symptoms: bool) -> dict:
    """Branches = candidate diagnoses. Each is scored with the evidence available; weak ones are pruned."""
    enabled = (ai.get("supported_classes") or {}).get("enabled_map", {})
    probs: dict[str, float] = {}
    for c, p in (ai.get("class_probabilities") or {}).items():
        if c in enabled:
            probs[enabled[c]] = probs.get(enabled[c], 0.0) + p
    sc, fs = ai.get("self_consistency") or {}, ai.get("few_shot") or {}
    cands = list(dict.fromkeys(
        [k for k, _ in sorted(probs.items(), key=lambda kv: -kv[1])[:3]] +
        [k for k, v in sorted(symptom_scores.items(), key=lambda kv: -kv[1])[:2] if v > 0]))
    branches = []
    for c in cands:
        ev: dict[str, float] = {}
        thoughts = []
        if probs:
            ev["classifier"] = probs.get(c, 0.0)
            thoughts.append(f"Classifier probability {_pct(ev['classifier'])}")
        if has_symptoms:
            ev["symptoms"] = float(symptom_scores.get(c, 0.0))
            thoughts.append(f"Symptom match {_pct(ev['symptoms'])} (knowledge graph)")
        if sc.get("votes"):
            ev["self_consistency"] = sc["votes"].get(c, 0) / sc["n_views"]
            thoughts.append(f"{sc['votes'].get(c, 0)}/{sc['n_views']} image views agree")
        if fs.get("votes"):
            ev["examples"] = fs["votes"].get(c, 0.0)
            thoughts.append(f"Similar examples vote {_pct(ev['examples'])}")
        wsum = sum(WEIGHTS[k] for k in ev) or 1.0
        score = sum(WEIGHTS[k] * v for k, v in ev.items()) / wsum
        branches.append({"diagnosis": c, "score": round(score, 4), "evidence": {k: round(v, 4) for k, v in ev.items()},
                         "thoughts": thoughts, "pruned": score < PRUNE_BELOW})
    branches.sort(key=lambda b: -b["score"])
    best = next((b for b in branches if not b["pruned"]), None)
    if best:
        best["selected"] = True
    return {"branches": branches, "selected": best["diagnosis"] if best else None,
            "weights": WEIGHTS, "prune_below": PRUNE_BELOW}


# ------------------------------------------------------------------ NFA
def nfa_run(route_log: list[str], edges: list[dict]) -> dict:
    delta: dict[str, list[str]] = {}
    for e in edges:
        delta.setdefault(e["source"], [])
        if e["target"] not in delta[e["source"]]:
            delta[e["source"]].append(e["target"])
    path = ["__start__", *route_log, "__end__"]
    steps = []
    for a, b in zip(path, path[1:]):
        possible = delta.get(a, [b])
        steps.append({"from": a, "possible": possible, "taken": b, "branching": len(possible) > 1})
    return {"states": sorted({e["source"] for e in edges} | {e["target"] for e in edges}),
            "transitions": delta, "steps": steps,
            "branch_points": sum(1 for s in steps if s["branching"])}


# ------------------------------------------------------------------ ReAct
_REACT = {
    "intake": ("I need a structured patient record.", "intake(patient form)",
               lambda e: f"{e.get('symptoms')} symptoms, severity {e.get('severity')}"),
    "admitted": ("Assign the patient a queue slot.", "admit(queue)",
                 lambda e: f"{e.get('appointment')}, wait {e.get('estimated_wait_min')} min"),
    "no_image": ("There is no photo to analyse.", "skip_image_analysis()", lambda e: "rely on symptoms"),
    "classified": ("Look at the skin image.", "classify_skin_image(image)",
                   lambda e: f"{e.get('predicted') or e.get('top_dataset_class')} at {_pct(e.get('confidence'))} ({e.get('status')})"),
    "self_consistency": ("Is my answer stable if I look again?", "self_consistency(7 views)",
                         lambda e: f"{e.get('majority')} in {_pct(e.get('agreement'))} of views"),
    "few_shot": ("Compare with labelled examples.", "retrieve_examples(k)",
                 lambda e: f"{e.get('mode')}: {e.get('prediction') or 'no examples'}"),
    "confidence_evaluated": ("Is the evidence strong enough to proceed?", "evaluate_confidence()",
                             lambda e: "sufficient" if e.get("sufficient") else f"insufficient: {e.get('reason')}"),
    "further_assessment_requested": ("AI is unsure; examine more closely.", "request_further_assessment()",
                                     lambda e: e.get("reason")),
    "tree_of_thought": ("Explore each candidate diagnosis.", "tree_of_thought(candidates)",
                        lambda e: f"best path: {e.get('selected')} ({e.get('branches')} branches)"),
    "review": ("Weigh the AI against symptoms and literature.", "kg_verify_prediction + retrieve_knowledge",
               lambda e: f"{e.get('decision')} → {e.get('final_diagnosis') or 'referral'}"),
    "human_override": ("A clinician has given a decision.", "apply_override()", lambda e: e.get("final_diagnosis")),
    "kg_verification": ("Double-check against the knowledge graph.", "kg_verify_prediction()",
                        lambda e: f"{e.get('status')}{' (conflict)' if e.get('conflict') else ''}"),
    "reassessment_scheduled": ("Something disagrees; review again.", "schedule_reassessment()", lambda e: e.get("reason")),
    "pathway_simulated": ("Simulate the care pathway.", "simulate_treatment()",
                          lambda e: f"{'improved' if e.get('improved') else 'no response'} after {e.get('weeks')} weeks"),
    "referral_only": ("No diagnosis to treat.", "refer()", lambda e: "in-person referral"),
    "follow_up": ("Check the outcome at follow-up.", "follow_up()", lambda e: e.get("status")),
}


def react_transcript(trace: list[dict]) -> list[dict]:
    out = []
    for e in trace:
        if "agent" not in e:
            continue
        t = _REACT.get(e.get("action"))
        if t:
            out.append({"agent": e["agent"], "thought": t[0], "action": t[1], "observation": str(t[2](e))})
        else:
            out.append({"agent": e["agent"], "thought": "Continue the workflow.", "action": e.get("action"), "observation": "done"})
    return out


# ------------------------------------------------------------------ feedback
def internal_feedback(case: dict) -> dict:
    ai, review = case.get("ai") or {}, case.get("review") or {}
    sc, fs, tot = ai.get("self_consistency") or {}, ai.get("few_shot") or {}, review.get("tree_of_thought") or {}
    final = case.get("final_diagnosis")
    checks = []
    if sc:
        checks.append({"check": "Self-consistency", "detail": f"{_pct(sc['agreement'])} of views agree on {sc['majority']}",
                       "passed": sc["agreement"] >= 0.6})
    if ai.get("prediction_set") is not None and ai.get("status") not in ("invalid_image", "no_image"):
        n = len(ai.get("prediction_set") or [])
        checks.append({"check": "Conformal set", "detail": f"{n} class{'es' if n != 1 else ''} at 90% coverage", "passed": n == 1})
    if fs.get("prediction"):
        agree = fs["prediction"] == ai.get("predicted_class")
        checks.append({"check": f"{fs['mode'].capitalize()} examples", "detail": f"examples point to {fs['prediction']}",
                       "passed": agree})
    if tot.get("selected"):
        checks.append({"check": "Tree of thought", "detail": f"best path {tot['selected']}; final {final or 'referral'}",
                       "passed": tot["selected"] == final})
    passed = sum(c["passed"] for c in checks)
    return {"checks": checks, "score": round(passed / len(checks), 4) if checks else None}


def external_feedback(case: dict) -> list[dict]:
    ev, review, kg = [], case.get("review") or {}, case.get("kg") or {}
    if review.get("decision") == "human_override":
        ev.append({"source": "Clinician (human in the loop)", "signal": review.get("final_diagnosis"), "effect": "Decision replaced"})
    if kg:
        ev.append({"source": "Knowledge graph", "signal": kg.get("status"),
                   "effect": "Reassessment triggered" if kg.get("conflict") else "Diagnosis confirmed"})
    for r in case.get("reassessment_reasons") or []:
        ev.append({"source": "Clinic environment", "signal": r, "effect": "Case re-reviewed"})
    fu = case.get("follow_up") or {}
    if fu:
        ev.append({"source": "Treatment follow-up", "signal": fu.get("status"),
                   "effect": "Reassessment required" if fu.get("reassessment_required") else "Case closed"})
    return ev


def communication(messages: list[dict]) -> dict:
    """Who talked to whom: message counts per sender->receiver pair and per performative."""
    pairs: dict[str, int] = {}
    perf: dict[str, int] = {}
    for m in messages:
        k = f"{m['sender']}->{m['receiver']}"
        pairs[k] = pairs.get(k, 0) + 1
        perf[m["performative"]] = perf.get(m["performative"], 0) + 1
    return {"n_messages": len(messages), "pairs": pairs, "performatives": perf,
            "agents_involved": sorted({m["sender"] for m in messages} | {m["receiver"] for m in messages})}


def build_reasoning(case: dict, edges: list[dict]) -> dict[str, Any]:
    ai = case.get("ai") or {}
    return {
        "chain_of_thought": chain_of_thought(ai),
        "self_consistency": ai.get("self_consistency"),
        "tree_of_thought": (case.get("review") or {}).get("tree_of_thought"),
        "few_shot": ai.get("few_shot"),
        "nfa": nfa_run(case.get("route_log") or [], edges),
        "react": react_transcript(case.get("trace") or []),
        "internal_feedback": internal_feedback(case),
        "external_feedback": external_feedback(case),
        "communication": communication(case.get("messages") or []),
    }
