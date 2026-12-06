"""Evaluation against the simulation's ground truth.

Measured on SIMULATED data. These numbers show the method works as designed;
they are not proof of real-world accuracy.
"""
from __future__ import annotations

import itertools

import numpy as np
from sklearn.metrics import average_precision_score, roc_auc_score

from ..config import band_for

THREAT_TYPES = ("compromised", "insider", "careless")


def _ap(y, s):
    return round(float(average_precision_score(y, s)), 3)


def _auc(y, s):
    return round(float(roc_auc_score(y, s)), 3)


def _threshold_metrics(y, s, t):
    y, pred = np.asarray(y), np.asarray(s) >= t
    tp, fp = int((pred & (y == 1)).sum()), int((pred & (y == 0)).sum())
    fn, tn = int((~pred & (y == 1)).sum()), int((~pred & (y == 0)).sum())
    prec = tp / (tp + fp) if tp + fp else 0.0
    rec = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * prec * rec / (prec + rec) if prec + rec else 0.0
    return {"threshold": t, "precision": round(prec, 3), "recall": round(rec, 3), "f1": round(f1, 3),
            "false_positive_rate": round(fp / (fp + tn), 4) if fp + tn else 0.0,
            "tp": tp, "fp": fp, "fn": fn, "tn": tn}


def evaluate(engine) -> dict:
    f = engine.features
    y = f["label"].to_numpy()
    R, B, A = f["rule_score"], f["baseline_score"], f["anomaly_score"]
    w = engine.weights

    def blend(wr, wb, wa):
        return wr * R + wb * B + wa * A

    variants = {
        "Rules only": R,
        "Baseline only": B,
        "Isolation Forest only": A,
        "Rules + Baseline": blend(0.69, 0.31, 0),
        "Rules + Isolation Forest": blend(0.73, 0, 0.27),
        "Equal weights (1/3 each)": blend(1 / 3, 1 / 3, 1 / 3),
        "HCRS 55/25/20": blend(w["rules"], w["baseline"], w["anomaly"]),
    }
    ablation = [{"variant": k, "pr_auc": _ap(y, v), "roc_auc": _auc(y, v)} for k, v in variants.items()]

    # weight search (step 0.05) - reported with an over-fitting caveat
    best = None
    for wr, wb in itertools.product(np.arange(0, 1.0001, 0.05), repeat=2):
        wa = 1 - wr - wb
        if wa < -1e-9:
            continue
        ap = average_precision_score(y, blend(wr, wb, max(wa, 0)))
        if best is None or ap > best[0]:
            best = (ap, wr, wb, max(wa, 0))
    weight_search = {
        "best": {"rules": round(best[1], 2), "baseline": round(best[2], 2), "anomaly": round(best[3], 2),
                 "pr_auc": round(float(best[0]), 3)},
        "current": {**w, "pr_auc": _ap(y, variants["HCRS 55/25/20"])},
        "note": "Best weights are tuned on the same simulated data, so they are optimistic. "
                "Validate on held-out or real data before changing the defaults.",
    }

    combined = variants["HCRS 55/25/20"]
    day_level = {
        "positives": int(y.sum()), "negatives": int((y == 0).sum()),
        "pr_auc": _ap(y, combined), "roc_auc": _auc(y, combined),
        "at_medium": _threshold_metrics(y, combined, 29.5),
        "at_high": _threshold_metrics(y, combined, 59.5),
    }

    # per scenario detection (day level, Medium+)
    ev = engine.events
    per_type = []
    for t in THREAT_TYPES:
        days = set(map(tuple, ev[ev["scenario"] == t][["user_id", "day"]].drop_duplicates().to_numpy()))
        mask = np.array([(u, d) in days for u, d in zip(f["user_id"], f["day"])])
        if mask.sum() == 0:
            continue
        s = combined[mask]
        per_type.append({"type": t, "days": int(mask.sum()),
                         "detected_medium": round(float((s >= 29.5).mean()), 3),
                         "detected_high": round(float((s >= 59.5).mean()), 3),
                         "avg_score": round(float(s.mean()), 1)})

    # baseline guard: slow insider drift with and without the frozen reference
    ins_days = set(map(tuple, ev[ev["scenario"] == "insider"][["user_id", "day"]].drop_duplicates().to_numpy()))
    m = np.array([(u, d) in ins_days for u, d in zip(f["user_id"], f["day"])])
    guard = None
    if m.sum():
        with_g = blend(w["rules"], w["baseline"], w["anomaly"])[m]
        without = (w["rules"] * R + w["baseline"] * f["baseline_rolling"] + w["anomaly"] * A)[m]
        guard = {
            "insider_days": int(m.sum()),
            "baseline_signal_with_guard": round(float(f["baseline_score"][m].mean()), 1),
            "baseline_signal_without_guard": round(float(f["baseline_rolling"][m].mean()), 1),
            "detected_medium_with_guard": round(float((with_g >= 29.5).mean()), 3),
            "detected_medium_without_guard": round(float((without >= 29.5).mean()), 3),
        }

    # user level + diagnosis accuracy
    users = engine.list_users()
    truth = {u["user_id"]: u["scenario"] for u in engine.users}
    yu = np.array([int(truth[u["user_id"]] in THREAT_TYPES) for u in users])
    su = np.array([u["score"] for u in users])
    confusion = {t: {p: 0 for p in (*THREAT_TYPES, "none")} for t in THREAT_TYPES}
    for u in users:
        t = truth[u["user_id"]]
        if t in THREAT_TYPES:
            confusion[t][u["threat_type"] or "none"] += 1
    flagged = [u for u in users if truth[u["user_id"]] in THREAT_TYPES and u["threat_type"]]
    diag_acc = (sum(1 for u in flagged if u["threat_type"] == truth[u["user_id"]]) / len(flagged)) if flagged else 0.0
    user_level = {
        "threat_users": int(yu.sum()), "total_users": len(users),
        "at_medium": _threshold_metrics(yu, su, 29.5), "at_high": _threshold_metrics(yu, su, 59.5),
        "diagnosis_accuracy": round(diag_acc, 3), "diagnosis_confusion": confusion,
        "benign_traveller": next(({"user_id": u["user_id"], "score": u["score"], "band": u["band"]}
                                  for u in users if truth[u["user_id"]] == "benign_travel"), None),
    }

    # fairness: false-positive rate on non-threat days by shift and department
    neg = f[f["label"] == 0]
    fairness = {
        "by_shift": [{"group": g, "fpr_medium": round(float((d["score"] >= 29.5).mean()), 4), "days": len(d)}
                     for g, d in neg.assign(shift=neg["user_id"].map(lambda x: engine.umap[x]["shift"])).groupby("shift")],
        "by_department": [{"group": g, "fpr_medium": round(float((d["score"] >= 29.5).mean()), 4), "days": len(d)}
                          for g, d in neg.groupby("department")],
    }

    bands = {b: int((combined.map(band_for) == b).sum()) for b in ("Low", "Medium", "High")}
    return {
        "disclaimer": "Measured on the simulated organisation with injected ground-truth scenarios. "
                      "This validates the method's behaviour, not real-world accuracy.",
        "day_level": day_level, "per_type": per_type, "ablation": ablation, "weight_search": weight_search,
        "baseline_guard": guard, "user_level": user_level, "fairness": fairness, "band_distribution": bands,
    }
