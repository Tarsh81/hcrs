"""Agent-based synthetic data generator.

Instead of random rows, every employee is a persona with a department, role,
shift, devices, home city and personal activity habits. On top of normal work
we inject ground-truth threat scenarios so the system can be *evaluated*:

* compromised  - an outside attacker takes over the account
* insider      - an employee serving notice slowly moves data out
* careless     - risky habits: phishing clicks, shadow AI, ignored warnings
* benign_travel- legitimate domestic travel (a false-positive test, NOT a threat)

Events carry a ``scenario`` column so day-level ground truth is known.
"""
from __future__ import annotations

from datetime import datetime, time, timedelta

import numpy as np
import pandas as pd

from ..config import N_DAYS, SEED, START_DATE
from .org import (
    APPROVED_AI, DEPARTMENTS, FIRST_NAMES, FOREIGN_CITIES, HOME_CITIES, INTERN_SYSTEMS,
    LAST_NAMES, SHADOW_AI, SHIFT_START, SYSTEMS, TRAVEL_CITIES,
)

THREAT_SCENARIOS = ("compromised", "insider", "careless")
PHISHING_DAYS = (6, 20)
DEEPFAKE_DAY = 13
UNFAMILIAR_TARGETS = ["prod-db", "payroll", "hris", "finance-share", "ad", "backup", "warehouse"]

EVENT_COLUMNS = [
    "user_id", "day", "ts", "type", "system", "sensitivity", "mb", "success", "device",
    "city", "foreign", "approved", "action", "tool", "sensitive_paste", "attachments", "scenario",
]


def _ts(day: int, hour: float) -> datetime:
    return datetime.combine(START_DATE, time()) + timedelta(days=day, hours=float(hour))


def _ev(user_id, day, hour, etype, **kw) -> dict:
    row = {
        "user_id": user_id, "day": day, "ts": _ts(day, hour), "type": etype,
        "system": None, "sensitivity": 0, "mb": 0.0, "success": True, "device": None,
        "city": None, "foreign": False, "approved": True, "action": None, "tool": None,
        "sensitive_paste": False, "attachments": 0, "scenario": None,
    }
    row.update(kw)
    return row


# --------------------------------------------------------------------------- org
def build_org(rng: np.random.Generator) -> list[dict]:
    users, names, uid = [], set(), 1001
    for dept, d in DEPARTMENTS.items():
        for role, priv, count in d["roles"]:
            for _ in range(count):
                while True:
                    name = f"{rng.choice(FIRST_NAMES)} {rng.choice(LAST_NAMES)}"
                    if name not in names:
                        names.add(name)
                        break
                heavy = dept == "Analytics"
                n_dev = int(rng.integers(1, 3))
                users.append({
                    "user_id": f"U{uid}",
                    "name": name,
                    "department": dept,
                    "role": role,
                    "privilege": priv,
                    "shift": d["shift"],
                    "systems": list(INTERN_SYSTEMS if "Intern" in role else d["systems"]),
                    "home_city": str(rng.choice(HOME_CITIES)),
                    "devices": [f"LT-{uid}", f"PH-{uid}"][:n_dev],
                    "profile": {
                        "logins": float(rng.uniform(2, 4)),
                        "files": float(rng.uniform(6, 25)),
                        "dl": float(rng.uniform(300, 900) if heavy else rng.uniform(15, 150)),
                        "ext": float(rng.uniform(0.3, 2.0)),
                        "ai": float(rng.uniform(0, 3)),
                    },
                    "scenario": None,
                    "scenario_start": None,
                    "notice_from": None,
                })
                uid += 1
    return users


def assign_scenarios(users: list[dict], rng: np.random.Generator) -> None:
    def pick(role: str, k: int) -> list[dict]:
        pool = [u for u in users if u["role"] == role and u["scenario"] is None]
        idx = rng.choice(len(pool), size=k, replace=False)
        return [pool[i] for i in idx]

    for u, start in zip(
        pick("Software Engineer", 1) + pick("Financial Analyst", 1) + pick("Sales Executive", 1),
        (25, 26, 27),
    ):
        u["scenario"], u["scenario_start"] = "compromised", start
    for u in pick("Database Administrator", 1) + pick("Senior Engineer", 1) + pick("HR Executive", 1):
        u["scenario"], u["scenario_start"], u["notice_from"] = "insider", 19, 16
    for u in (pick("Sales Executive", 1) + pick("Engineering Intern", 1)
              + pick("Support Agent", 1) + pick("Finance Manager", 1)):
        u["scenario"], u["scenario_start"] = "careless", 0
    for u in pick("Sales Executive", 1):
        u["scenario"], u["scenario_start"] = "benign_travel", 21


# --------------------------------------------------------------- normal behaviour
def is_offhours(hour: float, shift: str) -> bool:
    h = hour % 24
    if shift == "night":
        return 8 <= h < 19
    return h < 7 or h >= 20


def normal_day(u: dict, day: int, rng: np.random.Generator) -> list[dict]:
    out: list[dict] = []
    uid, p = u["user_id"], u["profile"]
    weekend = (START_DATE + timedelta(days=day)).weekday() >= 5
    if weekend and rng.random() < 0.6:
        return out
    scale = 0.3 if weekend else 1.0
    start = SHIFT_START[u["shift"]]
    city = u["home_city"]
    if u["scenario"] == "benign_travel" and 21 <= day <= 24:
        city = next(c for c in TRAVEL_CITIES if c != u["home_city"])

    n_log = max(1, int(rng.poisson(p["logins"] * scale)))
    for i in range(n_log):
        hour = float(np.clip(start + rng.normal(0.3, 0.8) + i * rng.uniform(0.5, 2.5), start - 1, start + 9))
        device = str(rng.choice(u["devices"]))
        if rng.random() < 0.05:
            out.append(_ev(uid, day, hour - 0.02, "login", success=False, device=device, city=city))
        out.append(_ev(uid, day, hour, "login", success=True, device=device, city=city))
        out.append(_ev(uid, day, hour + 0.01, "mfa_push", approved=True, device=device))

    for _ in range(int(rng.poisson(p["files"] * scale))):
        sysid = str(rng.choice(u["systems"]))
        hour = start + rng.uniform(0, 9)
        if rng.random() < 0.03:
            hour = start + rng.uniform(10, 12.5)
        out.append(_ev(uid, day, hour, "file_access", system=sysid, sensitivity=SYSTEMS[sysid]["sensitivity"]))

    if rng.random() < 0.7 * scale:
        sysid = str(rng.choice(u["systems"]))
        mb = float(rng.lognormal(np.log(p["dl"]), 0.45))
        out.append(_ev(uid, day, start + rng.uniform(0, 9), "download", system=sysid,
                       sensitivity=SYSTEMS[sysid]["sensitivity"], mb=round(mb, 1)))
    if rng.random() < 0.03:
        out.append(_ev(uid, day, start + rng.uniform(0, 9), "usb_write", mb=round(float(rng.uniform(5, 60)), 1)))

    for _ in range(int(rng.poisson(p["ext"] * scale))):
        att = int(rng.integers(1, 3)) if rng.random() < 0.3 else 0
        out.append(_ev(uid, day, start + rng.uniform(0, 9), "email_external", attachments=att,
                       mb=round(att * float(rng.uniform(0.2, 4)), 1)))

    for _ in range(int(rng.poisson(p["ai"] * scale))):
        out.append(_ev(uid, day, start + rng.uniform(0, 9), "ai_tool", tool=str(rng.choice(APPROVED_AI)),
                       approved=True, sensitive_paste=bool(rng.random() < 0.01)))
    if rng.random() < 0.02:
        out.append(_ev(uid, day, start + rng.uniform(0, 9), "ai_tool", tool=str(rng.choice(SHADOW_AI)),
                       approved=False))

    if rng.random() < 0.25:
        out.append(_ev(uid, day, start + rng.uniform(0, 9), "security_warning",
                       action="heeded" if rng.random() < 0.9 else "ignored"))
    if day in PHISHING_DAYS:
        r = rng.random()
        action = "clicked" if r < 0.06 else "reported" if r < 0.5 else "ignored"
        out.append(_ev(uid, day, start + rng.uniform(1, 6), "phishing_sim", action=action))
    if day == DEEPFAKE_DAY:
        out.append(_ev(uid, day, start + rng.uniform(1, 6), "deepfake_sim",
                       action="fell_for" if rng.random() < 0.05 else "verified"))
    return out


# ------------------------------------------------------------ threat scenarios
def compromised_events(u: dict, day: int, rng: np.random.Generator, first_day: bool,
                       intensity: float = 1.0) -> list[dict]:
    uid, out = u["user_id"], []
    city = str(rng.choice(FOREIGN_CITIES))
    device = f"UNKNOWN-{int(rng.integers(100, 999))}"
    tag = {"scenario": "compromised"}
    if first_day:
        for _ in range(int(rng.integers(8, 16) * intensity) + 1):
            out.append(_ev(uid, day, rng.uniform(1, 3), "login", success=False, device=device,
                           city=city, foreign=True, **tag))
        for _ in range(int(rng.integers(6, 12) * intensity) + 1):
            out.append(_ev(uid, day, rng.uniform(3, 3.4), "mfa_push", approved=False, device=device, **tag))
        out.append(_ev(uid, day, 3.45, "mfa_push", approved=True, device=device, **tag))
    for _ in range(int(rng.integers(1, 3))):
        out.append(_ev(uid, day, rng.uniform(3.5, 5), "login", success=True, device=device,
                       city=city, foreign=True, **tag))
    own = set(u["systems"])
    targets = [s for s in UNFAMILIAR_TARGETS if s not in own] or UNFAMILIAR_TARGETS
    for _ in range(int(rng.integers(10, 35) * intensity) + 1):
        s = str(rng.choice(targets))
        out.append(_ev(uid, day, rng.uniform(3.5, 6), "file_access", system=s,
                       sensitivity=SYSTEMS[s]["sensitivity"], **tag))
    for _ in range(int(rng.integers(2, 5))):
        s = str(rng.choice(targets))
        out.append(_ev(uid, day, rng.uniform(4, 6), "download", system=s, sensitivity=SYSTEMS[s]["sensitivity"],
                       mb=round(float(rng.uniform(200, 800) * intensity), 1), **tag))
    return out


def insider_events(u: dict, day: int, rng: np.random.Generator, k: float) -> list[dict]:
    """k in (0, 1] is how far along the slow exfiltration ramp we are."""
    uid, out = u["user_id"], []
    start = SHIFT_START[u["shift"]]
    tag = {"scenario": "insider"}
    own_sens = [s for s in u["systems"] if SYSTEMS[s]["sensitivity"] >= 3] or u["systems"]

    def hour():
        return start + (rng.uniform(10, 13) if rng.random() < 0.4 else rng.uniform(0, 9))

    for _ in range(int(rng.poisson(4 + 35 * k))):
        s = str(rng.choice(own_sens))
        out.append(_ev(uid, day, hour(), "file_access", system=s, sensitivity=SYSTEMS[s]["sensitivity"], **tag))
    for _ in range(1 + int(3 * k)):
        s = str(rng.choice(own_sens))
        out.append(_ev(uid, day, hour(), "download", system=s, sensitivity=SYSTEMS[s]["sensitivity"],
                       mb=round(float(rng.uniform(100, 300 + 1500 * k)), 1), **tag))
    if rng.random() < 0.25 + 0.6 * k:
        out.append(_ev(uid, day, hour(), "usb_write", mb=round(float(rng.uniform(100, 400 + 2500 * k)), 1), **tag))
    for _ in range(int(rng.poisson(1 + 5 * k))):
        att = int(rng.integers(2, 6))
        out.append(_ev(uid, day, hour(), "email_external", attachments=att,
                       mb=round(att * float(rng.uniform(1, 8)), 1), **tag))
    return out


def careless_events(u: dict, day: int, rng: np.random.Generator, kinds: set[str]) -> list[dict]:
    uid, out = u["user_id"], []
    start = SHIFT_START[u["shift"]]
    tag = {"scenario": "careless"}
    if "warnings" in kinds:
        for _ in range(int(rng.integers(2, 4))):
            out.append(_ev(uid, day, start + rng.uniform(0, 9), "security_warning", action="ignored", **tag))
    if "shadow_ai" in kinds:
        for _ in range(int(rng.integers(1, 4))):
            out.append(_ev(uid, day, start + rng.uniform(0, 9), "ai_tool", tool=str(rng.choice(SHADOW_AI)),
                           approved=False, sensitive_paste=bool(rng.random() < 0.7), **tag))
    if "phishing" in kinds:
        out.append(_ev(uid, day, start + rng.uniform(1, 6), "phishing_sim", action="clicked", **tag))
    if "deepfake" in kinds:
        out.append(_ev(uid, day, start + rng.uniform(1, 6), "deepfake_sim", action="fell_for", **tag))
    return out


# --------------------------------------------------------------------- generate
def generate(seed: int = SEED, n_days: int = N_DAYS):
    rng = np.random.default_rng(seed)
    users = build_org(rng)
    assign_scenarios(users, rng)
    rows: list[dict] = []
    for u in users:
        careless_plan: dict[int, set[str]] = {}
        if u["scenario"] == "careless":
            for d in rng.choice(n_days, size=8, replace=False):
                careless_plan.setdefault(int(d), set()).add("warnings")
            for d in rng.choice(np.arange(n_days // 3, n_days), size=5, replace=False):
                careless_plan.setdefault(int(d), set()).add("shadow_ai")
            for d in PHISHING_DAYS:
                if rng.random() < 0.85:
                    careless_plan.setdefault(d, set()).add("phishing")
            if rng.random() < 0.7:
                careless_plan.setdefault(DEEPFAKE_DAY, set()).add("deepfake")

        for day in range(n_days):
            day_rows = normal_day(u, day, rng)
            if u["scenario"] == "careless" and day in careless_plan:
                kinds = careless_plan[day]
                # the careless user does not also pass the org-wide simulation that day
                if "phishing" in kinds:
                    day_rows = [r for r in day_rows if r["type"] != "phishing_sim"]
                if "deepfake" in kinds:
                    day_rows = [r for r in day_rows if r["type"] != "deepfake_sim"]
                day_rows += careless_events(u, day, rng, kinds)
            if u["scenario"] == "compromised" and day >= u["scenario_start"]:
                day_rows += compromised_events(u, day, rng, first_day=day == u["scenario_start"])
            if u["scenario"] == "insider" and day >= u["scenario_start"]:
                k = (day - u["scenario_start"] + 1) / (n_days - u["scenario_start"])
                day_rows += insider_events(u, day, rng, k)
            rows += day_rows

    events = pd.DataFrame(rows, columns=EVENT_COLUMNS)
    events = events.sort_values("ts", kind="stable").reset_index(drop=True)
    return users, events


# ------------------------------------------------- scenario injection (live demo)
SIM_SCENARIOS = {
    "compromised": {
        "title": "Account takeover",
        "description": "Password spraying from abroad, MFA push bombing, then access to systems outside the role.",
        "threat": True,
    },
    "insider_exfil": {
        "title": "Insider data exfiltration",
        "description": "Bulk download of sensitive files, USB copy and external emails with attachments.",
        "threat": True,
    },
    "shadow_ai_leak": {
        "title": "Shadow-AI data leak",
        "description": "Sensitive data pasted into unapproved AI tools, security warnings ignored.",
        "threat": True,
    },
    "mfa_fatigue": {
        "title": "MFA fatigue attack",
        "description": "Dozens of MFA push prompts until the user finally approves one.",
        "threat": True,
    },
    "phishing_click": {
        "title": "Phishing + deepfake simulation failed",
        "description": "Clicks a phishing simulation and falls for a voice-deepfake call.",
        "threat": True,
    },
    "benign_travel": {
        "title": "Business trip (benign)",
        "description": "Signs in from another Indian city on a known device. Should stay low.",
        "threat": False,
    },
    "late_night_work": {
        "title": "Deadline crunch (benign)",
        "description": "Works late on their own systems. Should stay low or medium, not high.",
        "threat": False,
    },
}


def scenario_events(u: dict, day: int, scenario: str, intensity: float, rng: np.random.Generator) -> list[dict]:
    intensity = float(np.clip(intensity, 0.2, 1.5))
    uid, start = u["user_id"], SHIFT_START[u["shift"]]
    if scenario == "compromised":
        return compromised_events(u, day, rng, first_day=True, intensity=intensity)
    if scenario == "insider_exfil":
        return insider_events(u, day, rng, k=min(1.0, intensity))
    if scenario == "shadow_ai_leak":
        return careless_events(u, day, rng, {"shadow_ai", "warnings"})
    if scenario == "phishing_click":
        return careless_events(u, day, rng, {"phishing", "deepfake"})
    if scenario == "mfa_fatigue":
        device = u["devices"][0]
        out = [_ev(uid, day, 23.0 + i * 0.01, "mfa_push", approved=False, device=device, scenario="compromised")
               for i in range(int(20 * intensity) + 3)]
        out.append(_ev(uid, day, 23.4, "mfa_push", approved=True, device=device, scenario="compromised"))
        return out
    if scenario == "benign_travel":
        city = next(c for c in TRAVEL_CITIES if c != u["home_city"])
        return [_ev(uid, day, start + 0.5 + i, "login", success=True, device=u["devices"][0], city=city)
                for i in range(2)]
    if scenario == "late_night_work":
        out = []
        for _ in range(int(8 * intensity) + 2):
            s = str(rng.choice(u["systems"]))
            out.append(_ev(uid, day, start + rng.uniform(11, 13), "file_access", system=s,
                           sensitivity=SYSTEMS[s]["sensitivity"]))
        out.append(_ev(uid, day, start + 11, "login", success=True, device=u["devices"][0], city=u["home_city"]))
        return out
    raise ValueError(f"unknown scenario {scenario}")
