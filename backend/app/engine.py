"""The HCRS engine: generates the organisation, runs the full pipeline and
answers every query the API needs.

Pipeline: events -> features -> rules + baseline + anomaly -> weighted 0-100
-> band -> diagnosis + impact -> review.
"""
from __future__ import annotations

import threading
from datetime import timedelta

import numpy as np
import pandas as pd

from . import config
from .config import band_for
from .data.generator import SIM_SCENARIOS, THREAT_SCENARIOS, generate, scenario_events
from .data.org import SYSTEMS
from .diagnosis.threat_type import diagnose
from .features.extract import FEATURE_LABELS, extract_features
from .impact.blast_radius import compute_impact, priority, quadrant
from .scoring.anomaly import MODEL_FEATURES, AnomalyModel
from .scoring.baseline import compute_baseline
from .scoring.rules import RULES, evaluate_rules


def combine(rule: pd.Series, base: pd.Series, anom: pd.Series, weights: dict) -> pd.Series:
    return (weights["rules"] * rule + weights["baseline"] * base + weights["anomaly"] * anom).clip(0, 100)


class Engine:
    def __init__(self, seed: int = config.SEED, n_days: int = config.N_DAYS):
        self.seed, self.n_days = seed, n_days
        self.weights = dict(config.WEIGHTS)
        self.guard = config.BASELINE_GUARD
        self.lock = threading.RLock()
        self.users, self.base_events = generate(seed, n_days)
        self.umap = {u["user_id"]: u for u in self.users}
        self.injected: list[dict] = []
        self.sim_log: list[dict] = []
        self.impacts = {u["user_id"]: compute_impact(u, self.users) for u in self.users}
        base_features = extract_features(self.base_events, self.users, n_days)
        self.anomaly = AnomalyModel(seed).fit(base_features)
        self._eval_cache = None
        self.recompute()

    # ------------------------------------------------------------------ core
    @property
    def today(self) -> int:
        return self.n_days - 1

    def date_of(self, day: int) -> str:
        return (config.START_DATE + timedelta(days=int(day))).isoformat()

    @property
    def events(self) -> pd.DataFrame:
        if not self.injected:
            return self.base_events
        return pd.concat([self.base_events, pd.DataFrame(self.injected)], ignore_index=True).sort_values(
            "ts", kind="stable").reset_index(drop=True)

    def recompute(self) -> None:
        with self.lock:
            ev = self.events
            f = extract_features(ev, self.users, self.n_days)
            rule, rule_reasons = evaluate_rules(f)
            base, base_rolling, base_reasons, drift = compute_baseline(f, guard=self.guard)
            anom = self.anomaly.score(f)
            f["rule_score"], f["baseline_score"], f["baseline_rolling"] = rule, base, base_rolling
            f["anomaly_score"], f["drift"] = anom, drift
            f["score"] = combine(rule, base, anom, self.weights)
            f["band"] = f["score"].map(band_for)
            threat_days = set(
                map(tuple, ev[ev["scenario"].isin(THREAT_SCENARIOS)][["user_id", "day"]].drop_duplicates().to_numpy())
            )
            f["label"] = [int((u, d) in threat_days) for u, d in zip(f["user_id"], f["day"])]
            self.features = f
            self.rule_reasons, self.base_reasons = rule_reasons, base_reasons
            self.row = {(u, d): i for i, (u, d) in enumerate(zip(f["user_id"], f["day"]))}
            self._summaries = {uid: self._summarise(uid) for uid in self.umap}

    def _reasons(self, idx: int) -> list[dict]:
        return self.rule_reasons.get(idx, []) + self.base_reasons.get(idx, [])

    def _user_rows(self, uid: str) -> pd.DataFrame:
        return self.features[self.features["user_id"] == uid].sort_values("day")

    def _current(self, rows: pd.DataFrame) -> tuple[float, int]:
        """Decayed max over the recent window: returns (score, day it came from)."""
        best, best_day = 0.0, self.today
        for _, r in rows[rows["day"] > self.today - config.DECAY_WINDOW].iterrows():
            v = r["score"] * config.DECAY ** (self.today - r["day"])
            if v > best:
                best, best_day = v, int(r["day"])
        return best, best_day

    def _summarise(self, uid: str) -> dict:
        u, rows = self.umap[uid], self._user_rows(uid)
        score, peak_day = self._current(rows)
        week_ago = rows[rows["day"] == self.today - 7]["score"]
        recent = [(self.today - int(d), self._reasons(i)) for i, d in zip(rows.index, rows["day"])
                  if d > self.today - config.DECAY_WINDOW]
        diag = diagnose(recent, score)
        imp = self.impacts[uid]
        return {
            "user_id": uid,
            "pseudonym": f"Employee {uid[1:]}",
            "department": u["department"],
            "role": u["role"],
            "privilege": u["privilege"],
            "shift": u["shift"],
            "score": round(score, 1),
            "band": band_for(score),
            "today_score": round(float(rows.iloc[-1]["score"]), 1),
            "peak_day": peak_day,
            "delta_7d": round(score - float(week_ago.iloc[0]), 1) if len(week_ago) else 0.0,
            "threat_type": diag["label"],
            "threat_status": diag["status"],
            "threat_title": diag["title"],
            "confidence": diag["confidence"],
            "impact": imp["score"],
            "priority": priority(score, imp["score"]),
            "quadrant": quadrant(score, imp["score"]),
            "sparkline": [round(float(s), 1) for s in rows["score"].tolist()[-14:]],
        }

    # --------------------------------------------------------------- queries
    def list_users(self) -> list[dict]:
        return sorted(self._summaries.values(), key=lambda s: -s["priority"])

    def user_detail(self, uid: str) -> dict:
        u, s, rows = self.umap[uid], self._summaries[uid], self._user_rows(uid)
        peak = rows[rows["day"] == s["peak_day"]].iloc[0]
        peak_idx = rows.index[rows["day"] == s["peak_day"]][0]
        ref = rows[rows["day"] < config.REFERENCE_DAYS]
        typical = ref[MODEL_FEATURES].median()
        anomaly_reasons = self.anomaly.explain(peak, typical)
        recent = [(self.today - int(d), self._reasons(i)) for i, d in zip(rows.index, rows["day"])
                  if d > self.today - config.DECAY_WINDOW]
        w = self.weights
        evs = self.events
        evs = evs[evs["user_id"] == uid].tail(60)
        return {
            **s,
            "profile": {
                "department": u["department"], "role": u["role"], "privilege": u["privilege"],
                "shift": u["shift"], "home_city": u["home_city"], "devices": u["devices"],
                "systems": [{"id": x, "name": SYSTEMS[x]["name"], "sensitivity": SYSTEMS[x]["sensitivity"]}
                            for x in u["systems"]],
            },
            "breakdown": {
                "day": int(peak["day"]),
                "date": self.date_of(peak["day"]),
                "decay_factor": round(config.DECAY ** (self.today - int(peak["day"])), 3),
                "components": [
                    {"key": "rules", "label": "Rule engine", "raw": round(float(peak["rule_score"]), 1),
                     "weight": w["rules"], "points": round(w["rules"] * float(peak["rule_score"]), 1)},
                    {"key": "baseline", "label": "Personal baseline", "raw": round(float(peak["baseline_score"]), 1),
                     "weight": w["baseline"], "points": round(w["baseline"] * float(peak["baseline_score"]), 1)},
                    {"key": "anomaly", "label": "Isolation Forest", "raw": round(float(peak["anomaly_score"]), 1),
                     "weight": w["anomaly"], "points": round(w["anomaly"] * float(peak["anomaly_score"]), 1)},
                ],
            },
            "reasons": {
                "rules": self.rule_reasons.get(peak_idx, []),
                "baseline": self.base_reasons.get(peak_idx, []),
                "anomaly": anomaly_reasons,
            },
            "diagnosis": diagnose(recent, s["score"]),
            "impact_detail": self.impacts[uid],
            "trend": [
                {"day": int(r.day), "date": self.date_of(r.day), "score": round(float(r.score), 1),
                 "rules": round(float(r.rule_score), 1), "baseline": round(float(r.baseline_score), 1),
                 "anomaly": round(float(r.anomaly_score), 1), "band": r.band}
                for r in rows.itertuples()
            ],
            "what_if": self._what_if(peak),
            "events": [self._event_json(e) for e in evs.itertuples()][::-1],
        }

    def _what_if(self, peak: pd.Series) -> list[dict]:
        """Counterfactuals: score if each fired rule had not fired."""
        out = []
        fired = [r for r in RULES if bool(r.condition(peak.to_frame().T.infer_objects()).iloc[0])]
        for r in fired:
            pts = float(r.points(peak.to_frame().T.infer_objects()).iloc[0])
            new_rule = max(0.0, float(peak["rule_score"]) - pts)
            new = (self.weights["rules"] * new_rule + self.weights["baseline"] * float(peak["baseline_score"])
                   + self.weights["anomaly"] * float(peak["anomaly_score"]))
            out.append({"code": r.code, "title": r.title, "score_without": round(new, 1),
                        "band_without": band_for(new), "drop": round(float(peak["score"]) - new, 1)})
        return sorted(out, key=lambda x: -x["drop"])

    def _event_json(self, e) -> dict:
        desc = {
            "login": lambda: f"{'Signed in' if e.success else 'Failed sign-in'} from {e.city}"
                             f"{' (abroad)' if e.foreign else ''} on {e.device}",
            "mfa_push": lambda: f"MFA prompt {'approved' if e.approved else 'denied'}",
            "file_access": lambda: f"Opened file on {SYSTEMS.get(e.system, {}).get('name', e.system)}",
            "download": lambda: f"Downloaded {e.mb:,.0f} MB from {SYSTEMS.get(e.system, {}).get('name', e.system)}",
            "usb_write": lambda: f"Copied {e.mb:,.0f} MB to USB",
            "email_external": lambda: f"External email" + (f" with {e.attachments} attachment(s)" if e.attachments else ""),
            "ai_tool": lambda: f"Used {e.tool}" + (" — pasted sensitive data" if e.sensitive_paste else ""),
            "security_warning": lambda: f"Security warning {e.action}",
            "phishing_sim": lambda: f"Phishing simulation: {e.action}",
            "deepfake_sim": lambda: f"Deepfake call simulation: {e.action.replace('_', ' ')}",
        }
        return {
            "ts": e.ts.isoformat(), "day": int(e.day), "type": e.type, "user_id": e.user_id,
            "pseudonym": f"Employee {e.user_id[1:]}",
            "description": desc.get(e.type, lambda: e.type)(),
            "risky": bool(e.scenario) if isinstance(e.scenario, str) else False,
            "simulated": bool(getattr(e, "simulated", False) is True),
        }

    def recent_events(self, limit: int = 50) -> list[dict]:
        ev = self.events
        ev = ev[ev["day"] == self.today].tail(limit)
        return [self._event_json(e) for e in ev.itertuples()][::-1]

    def alerts(self, feedback: dict) -> list[dict]:
        out = []
        for s in self._summaries.values():
            if s["band"] == "Low":
                continue
            aid = f"{s['user_id']}-D{s['peak_day']}"
            idx = self.row[(s["user_id"], s["peak_day"])]
            reasons = sorted(self.rule_reasons.get(idx, []), key=lambda r: -r["points"])
            top = [r["title"] for r in reasons[:3]] or [r["title"] for r in self.base_reasons.get(idx, [])[:2]]
            out.append({
                "alert_id": aid, "user_id": s["user_id"], "pseudonym": s["pseudonym"],
                "department": s["department"], "role": s["role"],
                "score": s["score"], "band": s["band"], "impact": s["impact"], "priority": s["priority"],
                "quadrant": s["quadrant"], "threat_type": s["threat_type"], "threat_title": s["threat_title"],
                "threat_status": s["threat_status"], "confidence": s["confidence"],
                "date": self.date_of(s["peak_day"]), "top_reasons": top,
                "status": feedback.get(aid, {}).get("verdict", "open"),
            })
        return sorted(out, key=lambda a: -a["priority"])

    def summary(self) -> dict:
        users = list(self._summaries.values())
        bands = {b: sum(1 for u in users if u["band"] == b) for b in ("Low", "Medium", "High")}
        types = {k: sum(1 for u in users if u["threat_type"] == k) for k in ("compromised", "insider", "careless")}
        quads = {q: sum(1 for u in users if u["quadrant"] == q)
                 for q in ("Act now", "Investigate", "Watch closely", "Routine")}
        f = self.features
        daily = f.groupby("day").agg(avg=("score", "mean"), high=("band", lambda b: int((b == "High").sum())),
                                     medium=("band", lambda b: int((b == "Medium").sum())))
        ev = self.events
        return {
            "today": self.date_of(self.today),
            "employees": len(users),
            "bands": bands,
            "threat_types": types,
            "quadrants": quads,
            "avg_score": round(float(np.mean([u["score"] for u in users])), 1),
            "events_today": int((ev["day"] == self.today).sum()),
            "events_total": int(len(ev)),
            "ai_era_events_7d": int(((ev["day"] > self.today - 7) & (
                ((ev["type"] == "ai_tool") & (~ev["approved"].astype(bool) | ev["sensitive_paste"].astype(bool)))
                | (ev["type"] == "deepfake_sim") | ((ev["type"] == "mfa_push") & ~ev["approved"].astype(bool))
            )).sum()),
            "daily": [{"day": int(d), "date": self.date_of(d), "avg": round(float(r.avg), 1),
                       "high": int(r.high), "medium": int(r.medium)} for d, r in daily.iterrows()],
            "by_department": [
                {"department": d, "avg": round(float(np.mean([u["score"] for u in g])), 1),
                 "max": round(float(max(u["score"] for u in g)), 1), "count": len(g)}
                for d, g in _group(users, "department").items()
            ],
            "top": sorted(users, key=lambda s: -s["priority"])[:5],
            "weights": self.weights,
            "simulations": len(self.sim_log),
        }

    def matrix(self) -> list[dict]:
        return [{k: s[k] for k in ("user_id", "pseudonym", "department", "role", "score", "band", "impact",
                                   "quadrant", "threat_type", "priority")} for s in self._summaries.values()]

    def graph(self) -> dict:
        nodes = [{"id": sid, "kind": "system", "label": meta["name"], "sensitivity": meta["sensitivity"]}
                 for sid, meta in SYSTEMS.items() if any(sid in u["systems"] for u in self.users)]
        links = []
        for s in self._summaries.values():
            u = self.umap[s["user_id"]]
            nodes.append({"id": s["user_id"], "kind": "user", "label": s["pseudonym"], "department": s["department"],
                          "score": s["score"], "band": s["band"], "impact": s["impact"],
                          "threat_type": s["threat_type"]})
            for sid in u["systems"]:
                links.append({"source": s["user_id"], "target": sid, "sensitivity": SYSTEMS[sid]["sensitivity"]})
        return {"nodes": nodes, "links": links}

    # ------------------------------------------------------------ simulation
    def simulate(self, uid: str, scenario: str, intensity: float = 1.0) -> dict:
        if scenario not in SIM_SCENARIOS:
            raise KeyError(scenario)
        with self.lock:
            before = dict(self._summaries[uid])
            rng = np.random.default_rng(len(self.sim_log) + 1000)
            new = scenario_events(self.umap[uid], self.today, scenario, intensity, rng)
            for e in new:
                e["simulated"] = True
            self.injected.extend(new)
            self.sim_log.append({"user_id": uid, "scenario": scenario, "intensity": intensity, "events": len(new)})
            self._eval_cache = None
            self.recompute()
            after = self._summaries[uid]
        return {"user_id": uid, "scenario": scenario, "events_added": len(new),
                "before": before, "after": after, "detail": self.user_detail(uid)}

    def reset(self) -> None:
        with self.lock:
            self.injected, self.sim_log, self._eval_cache = [], [], None
            self.recompute()

    def self_view(self, uid: str) -> dict:
        from .scoring.rules import RULES_BY_CODE
        d = self.user_detail(uid)
        tips, seen = [], set()
        for _, reasons in [(0, d["reasons"]["rules"])]:
            for r in reasons:
                tip = RULES_BY_CODE[r["code"]].tip
                if tip and tip not in seen:
                    seen.add(tip)
                    tips.append({"behaviour": r["title"], "tip": tip})
        msg = {
            "Low": "You're doing great. Your security habits look healthy.",
            "Medium": "A few habits could put you or the company at risk. Small changes make a big difference.",
            "High": "Some recent activity needs attention. The security team may contact you to help.",
        }[d["band"]]
        return {"user_id": uid, "score": d["score"], "band": d["band"], "message": msg, "tips": tips[:5],
                "trend": d["trend"][-14:],
                "privacy_note": "Only metadata about security-relevant actions is analysed, never the content of "
                                "your files or messages. A score is a prompt for review, not a judgement."}

    def config_view(self) -> dict:
        return {
            "weights": self.weights, "guard": self.guard,
            "bands": [{"band": "Low", "min": 0, "max": 29}, {"band": "Medium", "min": 30, "max": 59},
                      {"band": "High", "min": 60, "max": 100}],
            "rules": [{"code": r.code, "title": r.title, "category": r.category, "archetypes": r.archetypes}
                      for r in RULES],
            "features": FEATURE_LABELS,
            "scenarios": SIM_SCENARIOS,
            "rolling_window": config.ROLLING_WINDOW, "decay": config.DECAY,
        }


def _group(items: list[dict], key: str) -> dict:
    g: dict = {}
    for it in items:
        g.setdefault(it[key], []).append(it)
    return g
