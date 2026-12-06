import os
import tempfile

import numpy as np
import pandas as pd
import pytest

os.environ["HCRS_DB"] = os.path.join(tempfile.mkdtemp(), "test.db")

from fastapi.testclient import TestClient  # noqa: E402

from app.config import band_for  # noqa: E402
from app.engine import Engine, combine  # noqa: E402
from app.evaluation.metrics import evaluate  # noqa: E402
from app.features.extract import FEATURES  # noqa: E402
from app.main import app  # noqa: E402
from app.scoring.baseline import deviation_to_score  # noqa: E402
from app.scoring.rules import evaluate_rules  # noqa: E402


@pytest.fixture(scope="module")
def engine():
    return Engine()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


# ---------------------------------------------------------------- bands
@pytest.mark.parametrize("score,band", [
    (0, "Low"), (29, "Low"), (29.4, "Low"), (29.5, "Medium"), (30, "Medium"),
    (59, "Medium"), (59.5, "High"), (60, "High"), (100, "High"),
])
def test_band_boundaries(score, band):
    assert band_for(score) == band


def test_combine_uses_weights_and_clips():
    s = combine(pd.Series([100.0]), pd.Series([100.0]), pd.Series([100.0]),
                {"rules": 0.55, "baseline": 0.25, "anomaly": 0.20})
    assert s.iloc[0] == pytest.approx(100.0)
    s = combine(pd.Series([40.0]), pd.Series([0.0]), pd.Series([0.0]),
                {"rules": 0.55, "baseline": 0.25, "anomaly": 0.20})
    assert s.iloc[0] == pytest.approx(22.0)


# ---------------------------------------------------------------- rules
def _row(**kw):
    base = {f: 0.0 for f in FEATURES}
    base.update(in_notice=0.0)
    base.update(kw)
    return pd.DataFrame([base])


def test_clean_day_fires_no_rules():
    score, reasons = evaluate_rules(_row(logins=3, files_accessed=12, download_mb=40))
    assert score.iloc[0] == 0 and not reasons


def test_failed_login_rule_tiers():
    assert evaluate_rules(_row(failed_logins=6))[0].iloc[0] == 15
    assert evaluate_rules(_row(failed_logins=12))[0].iloc[0] == 25


def test_ai_era_rules_and_reason_codes():
    score, reasons = evaluate_rules(_row(shadow_ai_uses=1, ai_sensitive_pastes=1))
    codes = {r["code"] for r in reasons[0]}
    assert codes == {"R16", "R17"} and score.iloc[0] == 26


def test_rule_score_is_capped():
    big = _row(failed_logins=20, mfa_denied=10, mfa_fatigue_approvals=1, impossible_travel=1,
               new_device_logins=2, foreign_logins=2, unfamiliar_systems=4, download_mb=5000)
    assert evaluate_rules(big)[0].iloc[0] == 100


# ------------------------------------------------------------- baseline
def test_deviation_score_monotonic():
    assert deviation_to_score(np.zeros(5)) == 0
    assert deviation_to_score(np.array([1.0])) < deviation_to_score(np.array([4.0])) < 100


# --------------------------------------------------------------- engine
def test_scores_in_range(engine):
    f = engine.features
    for col in ("rule_score", "baseline_score", "anomaly_score", "score"):
        assert f[col].between(0, 100).all(), col


def test_threat_scenarios_detected_and_diagnosed(engine):
    truth = {u["user_id"]: u["scenario"] for u in engine.users}
    users = {u["user_id"]: u for u in engine.list_users()}
    for uid, sc in truth.items():
        if sc in ("compromised", "insider"):
            assert users[uid]["band"] == "High", uid
            assert users[uid]["threat_type"] == sc, uid


def test_benign_traveller_stays_low(engine):
    uid = next(u["user_id"] for u in engine.users if u["scenario"] == "benign_travel")
    assert engine._summaries[uid]["band"] == "Low"


def test_simulation_raises_score_and_reset_restores():
    e = Engine()
    uid = next(u["user_id"] for u in e.users if u["scenario"] is None and u["department"] == "Sales")
    before = e._summaries[uid]["score"]
    r = e.simulate(uid, "compromised", 1.0)
    assert r["after"]["band"] == "High" and r["after"]["threat_type"] == "compromised"
    e.reset()
    assert e._summaries[uid]["score"] == pytest.approx(before)


def test_benign_simulations_do_not_reach_high():
    e = Engine()
    uid = next(u["user_id"] for u in e.users if u["scenario"] is None and u["department"] == "Engineering")
    assert e.simulate(uid, "benign_travel")["after"]["band"] != "High"
    assert e.simulate(uid, "late_night_work")["after"]["band"] != "High"


def test_evaluation_shape(engine):
    r = evaluate(engine)
    assert r["day_level"]["pr_auc"] > 0.8
    assert r["user_level"]["diagnosis_accuracy"] >= 0.8
    assert {a["variant"] for a in r["ablation"]} >= {"Rules only", "HCRS 55/25/20"}


# ------------------------------------------------------------------ API
def test_api_endpoints(client):
    assert client.get("/api/health").json()["status"] == "ok"
    users = client.get("/api/users").json()
    assert len(users) == 44
    uid = users[0]["user_id"]
    d = client.get(f"/api/users/{uid}").json()
    assert {"breakdown", "reasons", "diagnosis", "impact_detail", "trend", "what_if"} <= d.keys()
    pts = sum(c["points"] for c in d["breakdown"]["components"])
    assert pts * d["breakdown"]["decay_factor"] == pytest.approx(d["score"], abs=0.3)
    for path in ("/api/summary", "/api/alerts", "/api/matrix", "/api/graph", "/api/events/recent",
                 "/api/scenarios", "/api/config", f"/api/me/{uid}"):
        assert client.get(path).status_code == 200, path


def test_api_validation_and_audit(client):
    assert client.get("/api/users/NOPE").status_code == 404
    assert client.post("/api/users/U1001/reveal", json={"reason": "short"}).status_code == 422
    r = client.post("/api/users/U1001/reveal", json={"reason": "Escalated alert review per policy"})
    assert r.status_code == 200 and r.json()["logged"]
    assert client.get("/api/audit").json()[0]["action"] == "reveal_identity"
    assert client.post("/api/simulate", json={"user_id": "U1001", "scenario": "bogus"}).status_code == 400


def test_feedback_roundtrip(client):
    alert = client.get("/api/alerts").json()[0]
    client.post(f"/api/alerts/{alert['alert_id']}/feedback", json={"verdict": "confirmed", "note": "checked"})
    again = next(a for a in client.get("/api/alerts").json() if a["alert_id"] == alert["alert_id"])
    assert again["status"] == "confirmed"
