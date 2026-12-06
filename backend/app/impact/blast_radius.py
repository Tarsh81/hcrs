"""Damage potential ("blast radius"): how bad would it be if this user were a threat?

impact = 40% privilege + 35% most sensitive reachable system + 25% reach
Reach counts the user's systems plus colleagues reachable through shared
sensitive systems (lateral-movement potential).
"""
from __future__ import annotations

from ..data.org import SYSTEMS


def compute_impact(user: dict, users: list[dict]) -> dict:
    systems = user["systems"]
    sens = [SYSTEMS[s]["sensitivity"] for s in systems]
    sensitive_sys = {s for s in systems if SYSTEMS[s]["sensitivity"] >= 4}
    lateral = sorted({
        u["user_id"] for u in users
        if u["user_id"] != user["user_id"] and sensitive_sys.intersection(u["systems"])
    })
    privilege = (user["privilege"] - 1) / 4
    max_sens = (max(sens) - 1) / 4
    reach = min(1.0, (len(systems) + len(lateral) / 5) / 9)
    score = 100 * (0.40 * privilege + 0.35 * max_sens + 0.25 * reach)
    return {
        "score": round(score, 1),
        "factors": {
            "privilege": {"value": user["privilege"], "weight": 0.40, "points": round(40 * privilege, 1)},
            "data_sensitivity": {"value": max(sens), "weight": 0.35, "points": round(35 * max_sens, 1)},
            "reach": {"value": len(systems), "weight": 0.25, "points": round(25 * reach, 1)},
        },
        "systems": [{"id": s, "name": SYSTEMS[s]["name"], "sensitivity": SYSTEMS[s]["sensitivity"]} for s in systems],
        "lateral_users": lateral,
        "lateral_count": len(lateral),
    }


def quadrant(risk: float, impact: float) -> str:
    hi_r, hi_i = risk >= 30, impact >= 50
    if hi_r and hi_i:
        return "Act now"
    if hi_r:
        return "Investigate"
    if hi_i:
        return "Watch closely"
    return "Routine"


def priority(risk: float, impact: float) -> float:
    return round(risk * (0.6 + 0.4 * impact / 100), 1)
