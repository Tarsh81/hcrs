"""Isolation Forest anomaly signal (20% of the hybrid score).

The forest is trained once on all user-days. Raw anomaly scores are mapped to
0-100 against the training distribution (median -> 0, 99.5th pct -> 100).

Explanations: shap does not yet support every Python version, so we use a
dependency-free perturbation method. Each feature is reset to the user's
typical value and we measure how much the anomaly score drops.
"""
from __future__ import annotations

import numpy as np
import pandas as pd
from sklearn.ensemble import IsolationForest

from ..features.extract import FEATURE_LABELS, FEATURES

MODEL_FEATURES = [f for f in FEATURES if f != "logins"]


class AnomalyModel:
    def __init__(self, seed: int = 42):
        self.model = IsolationForest(n_estimators=300, max_samples=256, random_state=seed)
        self.lo = 0.0
        self.hi = 1.0

    @staticmethod
    def _X(df: pd.DataFrame) -> np.ndarray:
        return np.log1p(df[MODEL_FEATURES].to_numpy(dtype=float).clip(min=0))

    def fit(self, features: pd.DataFrame) -> "AnomalyModel":
        X = self._X(features)
        self.model.fit(X)
        raw = -self.model.score_samples(X)
        self.lo, self.hi = float(np.percentile(raw, 50)), float(np.percentile(raw, 99.5))
        return self

    def _norm(self, raw: np.ndarray) -> np.ndarray:
        return np.clip((raw - self.lo) / max(self.hi - self.lo, 1e-9), 0, 1) * 100.0

    def score(self, features: pd.DataFrame) -> pd.Series:
        raw = -self.model.score_samples(self._X(features))
        return pd.Series(self._norm(raw), index=features.index)

    def explain(self, row: pd.Series, typical: pd.Series, top: int = 4) -> list[dict]:
        """Perturbation attribution: score drop when a feature returns to typical."""
        base = row[MODEL_FEATURES].astype(float)
        X0 = np.log1p(base.to_numpy().clip(min=0))[None, :]
        s0 = self._norm(-self.model.score_samples(X0))[0]
        if s0 <= 0:
            return []
        Xp = np.repeat(X0, len(MODEL_FEATURES), axis=0)
        t = np.log1p(typical[MODEL_FEATURES].astype(float).to_numpy().clip(min=0))
        for j in range(len(MODEL_FEATURES)):
            Xp[j, j] = t[j]
        drops = s0 - self._norm(-self.model.score_samples(Xp))
        out = []
        for j in np.argsort(-drops)[:top]:
            if drops[j] <= 0.5:
                continue
            f = MODEL_FEATURES[j]
            out.append({
                "source": "anomaly",
                "code": f"A-{f}",
                "feature": f,
                "title": f"Model flagged: {FEATURE_LABELS[f].lower()}",
                "detail": f"{base[f]:,.0f} today vs typical {typical[f]:,.0f}",
                "share": round(float(drops[j]), 1),
            })
        return out
