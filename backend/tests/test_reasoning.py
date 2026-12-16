"""Agent reasoning techniques: self-consistency, k-shot examples, tree of thought, NFA, ReAct, feedback."""
from pathlib import Path

import pytest

from dermaagents.agents.reasoning import nfa_run, react_transcript, tree_of_thought
from dermaagents.config import DEMO_IMAGES_DIR
from dermaagents.ml.inference import few_shot, model_available, self_consistency
from dermaagents.workflow.graph import graph_structure, run_case

IMG = str(Path(DEMO_IMAGES_DIR) / "acne_1.jpg")
needs_model = pytest.mark.skipif(not model_available(), reason="model checkpoint missing")


@needs_model
def test_self_consistency_votes_over_seven_views():
    sc = self_consistency(IMG)
    assert sc["n_views"] == 7 and len(sc["views"]) == 7
    assert sum(sc["votes"].values()) == 7
    assert 0 < sc["agreement"] <= 1 and sc["majority"] in sc["votes"]


@needs_model
@pytest.mark.parametrize("k,mode", [(0, "zero-shot"), (1, "one-shot"), (3, "few-shot"), (8, "multi-shot")])
def test_k_shot_modes_and_query_excluded(k, mode):
    fs = few_shot(IMG, k)
    assert fs["mode"] == mode and len(fs["examples"]) == min(k, fs["bank_size"] - 1)
    assert all(e["file"] != "acne_1.jpg" for e in fs["examples"])  # never its own example
    if k:
        assert abs(sum(fs["votes"].values()) - 1) < 1e-3


def test_tree_of_thought_prunes_weak_branches():
    ai = {"supported_classes": {"enabled_map": {"Acne": "Acne", "Eczema": "Eczema"}},
          "class_probabilities": {"Acne": 0.8, "Eczema": 0.05, "Moles": 0.15}}
    t = tree_of_thought(ai, {"Acne": 0.6, "Eczema": 0.0}, True)
    assert t["selected"] == "Acne"
    assert any(b["pruned"] for b in t["branches"] if b["diagnosis"] == "Eczema")


def test_nfa_lists_possible_and_taken_transitions():
    edges = graph_structure()["edges"]
    route = ["patient_intake", "ai_diagnosis", "confidence_evaluation", "dermatologist_review"]
    n = nfa_run(route, edges)
    step = next(s for s in n["steps"] if s["from"] == "confidence_evaluation")
    assert step["branching"] and step["taken"] == "dermatologist_review"
    assert set(step["possible"]) == {"dermatologist_review", "further_assessment"}


def test_react_transcript_maps_trace():
    r = react_transcript([{"agent": "PatientAgent", "action": "intake", "symptoms": 2, "severity": "mild"}])
    assert r[0]["action"] == "intake(patient form)" and "2 symptoms" in r[0]["observation"]


@needs_model
def test_workflow_returns_full_reasoning():
    r = run_case({"age": 30, "symptoms": ["itchy_skin"], "shots": 3}, IMG)
    R = r["reasoning"]
    for k in ("chain_of_thought", "self_consistency", "tree_of_thought", "few_shot", "nfa", "react",
              "internal_feedback", "external_feedback"):
        assert R.get(k) is not None, k
    assert len(R["react"]) >= len(r["route_log"]) - 2
    assert R["nfa"]["steps"][0]["from"] == "__start__"


@needs_model
def test_unstable_self_consistency_never_gives_provisional_diagnosis():
    """Consensus needs both a strong tree-of-thought path and >=6/7 agreeing views."""
    r = run_case({"age": 30, "symptoms": [], "shots": 3}, str(Path(DEMO_IMAGES_DIR) / "acne_1.jpg"))
    rv, sc = r["review"], r["reasoning"]["self_consistency"]
    if rv.get("provisional"):
        assert sc["agreement"] >= 0.85 and sc["majority"] == rv["final_diagnosis"]
        assert rv["decision"] == "further_assessment"


@needs_model
def test_agents_exchange_typed_messages_along_the_route():
    r = run_case({"age": 40, "symptoms": ["itch"], "shots": 1}, str(Path(DEMO_IMAGES_DIR) / "eczema_1.jpg"))
    msgs = r["messages"]
    assert msgs[0]["sender"] == "PatientAgent" and msgs[0]["performative"] == "request"
    nodes = {m["node"] for m in msgs}
    assert set(r["route_log"]) <= nodes | {"confidence_evaluation"}  # every executed step communicated
    com = r["reasoning"]["communication"]
    assert com["n_messages"] == len(msgs) and len(com["agents_involved"]) == 5
    assert any(m["sender"] == "DermatologistAgent" and m["receiver"] == "AIDiagnosticAgent" for m in msgs)  # feedback to AI
