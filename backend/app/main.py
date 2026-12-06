"""HCRS REST API."""
from __future__ import annotations

import os
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from . import store
from .engine import Engine
from .evaluation.metrics import evaluate

engine: Engine | None = None


@asynccontextmanager
async def lifespan(app: FastAPI):
    global engine
    store.init()
    engine = Engine()
    yield


app = FastAPI(
    title="Human Cyber Risk Score API",
    version="2.0.0",
    description="Hybrid behavioural risk scoring with threat-type diagnosis, damage potential and AI-era signals. "
                "Academic prototype on simulated data. Scores support human review; they are not proof of intent.",
    lifespan=lifespan,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("HCRS_CORS", "*").split(","),
    allow_methods=["*"], allow_headers=["*"],
)


def _user(uid: str) -> str:
    if uid not in engine.umap:
        raise HTTPException(404, f"Unknown user {uid}")
    return uid


class FeedbackIn(BaseModel):
    verdict: Literal["confirmed", "benign", "open"]
    note: str = Field("", max_length=500)


class RevealIn(BaseModel):
    reason: str = Field(..., min_length=10, max_length=300)


class SimulateIn(BaseModel):
    user_id: str
    scenario: str
    intensity: float = Field(1.0, ge=0.2, le=1.5)


@app.get("/api/health")
def health():
    return {"status": "ok", "employees": len(engine.users), "today": engine.date_of(engine.today)}


@app.get("/api/summary")
def summary():
    return engine.summary()


@app.get("/api/users")
def users():
    return engine.list_users()


@app.get("/api/users/{uid}")
def user(uid: str):
    return engine.user_detail(_user(uid))


@app.post("/api/users/{uid}/reveal")
def reveal(uid: str, body: RevealIn):
    u = engine.umap[_user(uid)]
    store.log("reveal_identity", uid, body.reason)
    return {"user_id": uid, "name": u["name"], "logged": True}


@app.get("/api/audit")
def audit():
    return store.audit()


@app.get("/api/alerts")
def alerts():
    return engine.alerts(store.feedback())


@app.post("/api/alerts/{alert_id}/feedback")
def feedback(alert_id: str, body: FeedbackIn):
    uid = alert_id.split("-D")[0]
    _user(uid)
    store.log(f"feedback_{body.verdict}", uid, body.note or "-")
    return store.save_feedback(alert_id, uid, body.verdict, body.note)


@app.get("/api/matrix")
def matrix():
    return engine.matrix()


@app.get("/api/graph")
def graph():
    return engine.graph()


@app.get("/api/events/recent")
def recent(limit: int = 50):
    return engine.recent_events(min(max(limit, 1), 300))


@app.get("/api/scenarios")
def scenarios():
    return engine.config_view()["scenarios"]


@app.post("/api/simulate")
def simulate(body: SimulateIn):
    _user(body.user_id)
    try:
        return engine.simulate(body.user_id, body.scenario, body.intensity)
    except KeyError:
        raise HTTPException(400, f"Unknown scenario {body.scenario}")


@app.post("/api/simulate/reset")
def reset():
    engine.reset()
    store.clear_feedback()
    return {"status": "reset"}


@app.get("/api/evaluation")
def evaluation():
    if engine._eval_cache is None:
        engine._eval_cache = evaluate(engine)
    return engine._eval_cache


@app.get("/api/me/{uid}")
def me(uid: str):
    return engine.self_view(_user(uid))


@app.get("/api/config")
def cfg():
    return engine.config_view()
