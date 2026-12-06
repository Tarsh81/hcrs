"""Personalised baseline deviation (25% of the hybrid score).

For each user-day we compare behaviour with:
  * a rolling personal baseline (previous ROLLING_WINDOW days), falling back
    to the department peer group when the user has too little history, and
  * (guard) a frozen reference baseline from the first REFERENCE_DAYS days.

Only *increases* count as risk. The guard stops slow drift ("training the
baseline") from quietly becoming the new normal.
"""
from __future__ import annotations

import numpy as np
import pandas as pd

from ..config import MIN_HISTORY, REFERENCE_DAYS, ROLLING_WINDOW
from ..features.extract import FEATURE_LABELS

BASELINE_FEATURES = [
    "failed_logins", "offhours_logins", "offhours_activity", "files_accessed", "sensitive_files",
    "unique_systems", "unfamiliar_systems", "download_mb", "usb_mb", "ext_attachments",
    "shadow_ai_uses", "ai_sensitive_pastes", "foreign_logins", "new_device_logins", "mfa_denied",
]
MB_FEATURES = {"download_mb", "usb_mb"}
Z_FREE = 2.0      # deviations up to 2 sigma are treated as normal variation
SCALE = 6.0       # controls how quickly excess deviation saturates towards 100


_FLOOR = np.array([25.0 if f in MB_FEATURES else 1.0 for f in BASELINE_FEATURES])


def _stats(block) -> tuple[np.ndarray, np.ndarray]:
    a = np.asarray(block, dtype=float)
    if len(a) == 0:
        return np.zeros(len(BASELINE_FEATURES)), _FLOOR.copy()
    mean, std = a.mean(axis=0), a.std(axis=0)
    return mean, np.maximum.reduce([std, _FLOOR, 0.15 * np.abs(mean)])


def _excess(x: np.ndarray, mean: np.ndarray, std: np.ndarray) -> np.ndarray:
    z = (x - mean) / std
    return np.clip(z - Z_FREE, 0, 10), z


def deviation_to_score(excess: np.ndarray) -> float:
    top = np.sort(excess)[::-1][:3].sum()
    return float(100.0 * (1.0 - np.exp(-top / SCALE)))


def compute_baseline(features: pd.DataFrame, guard: bool = True):
    """Return (rolling score, guarded score, reasons per row, drift per row)."""
    rolling_scores = pd.Series(0.0, index=features.index)
    guarded_scores = pd.Series(0.0, index=features.index)
    reasons: dict[int, list[dict]] = {}
    drift = pd.Series(0.0, index=features.index)

    peer = {}
    for dept, p in features.groupby("department"):
        peer[dept] = (p["user_id"].to_numpy(), p["day"].to_numpy(), p[BASELINE_FEATURES].to_numpy(dtype=float))
    for uid, g in features.groupby("user_id"):
        g = g.sort_values("day")
        X = g[BASELINE_FEATURES].to_numpy(dtype=float)
        days = g["day"].to_numpy()
        dept = g["department"].iloc[0]
        ref_mean, ref_std = _stats(X[days < REFERENCE_DAYS])
        for i, (idx, day) in enumerate(zip(g.index, days)):
            hmask = (days < day) & (days >= day - ROLLING_WINDOW)
            if hmask.sum() >= MIN_HISTORY:
                mean, std = _stats(X[hmask])
                basis = "personal"
            else:
                pu, pd_, pX = peer[dept]
                mean, std = _stats(pX[(pd_ <= max(day, MIN_HISTORY)) & (pu != uid)])
                basis = "peer group"
            exc_roll, z_roll = _excess(X[i], mean, std)
            s_roll = deviation_to_score(exc_roll)
            rolling_scores[idx] = s_roll

            exc, z, used_mean, used_basis = exc_roll, z_roll, mean, basis
            if guard and day >= REFERENCE_DAYS:
                exc_ref, z_ref = _excess(X[i], ref_mean, ref_std)
                if deviation_to_score(exc_ref) > s_roll:
                    exc, z, used_mean, used_basis = exc_ref, z_ref, ref_mean, "reference"
                d_mean = mean if basis == "personal" else ref_mean
                drift[idx] = float(np.clip((d_mean - ref_mean) / ref_std, 0, None).max())
            guarded_scores[idx] = deviation_to_score(exc)

            items = []
            for j in np.argsort(-exc)[:3]:
                if exc[j] <= 0:
                    continue
                f = BASELINE_FEATURES[j]
                items.append({
                    "source": "baseline",
                    "code": f"B-{f}",
                    "feature": f,
                    "title": f"Unusual: {FEATURE_LABELS[f].lower()}",
                    "detail": f"{_fmt(f, X[i][j])} vs usual {_fmt(f, used_mean[j])} "
                              f"({z[j]:.1f}σ above the {used_basis} baseline)",
                    "z": round(float(z[j]), 2),
                    "excess": float(exc[j]),
                    "basis": used_basis,
                })
            if items:
                reasons[idx] = items
    final = guarded_scores if guard else rolling_scores
    return final, rolling_scores, reasons, drift


def _fmt(f: str, v: float) -> str:
    return f"{v:,.0f} MB" if f in MB_FEATURES else f"{v:.1f}" if v < 10 and v % 1 else f"{v:.0f}"
