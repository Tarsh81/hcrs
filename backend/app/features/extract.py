"""Turn raw events into one behavioural feature row per user per day."""
from __future__ import annotations

import numpy as np
import pandas as pd

from ..data.generator import is_offhours

FEATURES = [
    "logins", "failed_logins", "offhours_logins", "new_device_logins", "foreign_logins",
    "impossible_travel", "mfa_denied", "mfa_fatigue_approvals",
    "files_accessed", "sensitive_files", "unique_systems", "unfamiliar_systems", "offhours_activity",
    "download_mb", "usb_writes", "usb_mb", "ext_emails", "ext_attachments",
    "phishing_clicks", "warnings_ignored", "deepfake_fails",
    "ai_uses", "shadow_ai_uses", "ai_sensitive_pastes", "risky_habit_days",
]
HABIT_WINDOW = 14
HABIT_SIGNALS = ["phishing_clicks", "warnings_ignored", "deepfake_fails", "shadow_ai_uses", "ai_sensitive_pastes"]

FEATURE_LABELS = {
    "logins": "Sign-ins",
    "failed_logins": "Failed sign-ins",
    "offhours_logins": "Off-hours sign-ins",
    "new_device_logins": "Sign-ins from new devices",
    "foreign_logins": "Sign-ins from abroad",
    "impossible_travel": "Impossible travel",
    "mfa_denied": "MFA prompts denied",
    "mfa_fatigue_approvals": "MFA approved after denials",
    "files_accessed": "Files accessed",
    "sensitive_files": "Sensitive files accessed",
    "unique_systems": "Systems used",
    "unfamiliar_systems": "Systems outside role",
    "offhours_activity": "Off-hours file activity",
    "download_mb": "Downloaded (MB)",
    "usb_writes": "USB writes",
    "usb_mb": "Copied to USB (MB)",
    "ext_emails": "External emails",
    "ext_attachments": "External attachments",
    "phishing_clicks": "Phishing clicks",
    "warnings_ignored": "Security warnings ignored",
    "deepfake_fails": "Deepfake simulations failed",
    "ai_uses": "AI tool uses",
    "shadow_ai_uses": "Unapproved AI tool uses",
    "ai_sensitive_pastes": "Sensitive pastes into AI",
    "risky_habit_days": "Days with risky habits (last 14)",
}


def extract_features(events: pd.DataFrame, users: list[dict], n_days: int) -> pd.DataFrame:
    umap = {u["user_id"]: u for u in users}
    index = pd.MultiIndex.from_product([[u["user_id"] for u in users], range(n_days)], names=["user_id", "day"])
    out = pd.DataFrame(0.0, index=index, columns=FEATURES)
    if events.empty:
        return _finish(out, umap)

    e = events[events["day"] < n_days].copy()
    hour = e["ts"].dt.hour + e["ts"].dt.minute / 60.0
    shift = e["user_id"].map(lambda x: umap[x]["shift"])
    e["off"] = [is_offhours(h, s) for h, s in zip(hour, shift)]
    known_dev = pd.Series([d in umap[u]["devices"] for u, d in zip(e["user_id"], e["device"])],
                          index=e.index, dtype=bool)
    in_role = pd.Series([s in umap[u]["systems"] for u, s in zip(e["user_id"], e["system"])],
                        index=e.index, dtype=bool)

    t = e["type"]
    ok = e["success"].astype(bool)
    login_ok = (t == "login") & ok
    fa = t == "file_access"
    ai = t == "ai_tool"
    ind = pd.DataFrame({
        "user_id": e["user_id"], "day": e["day"],
        "logins": login_ok,
        "failed_logins": (t == "login") & ~ok,
        "offhours_logins": login_ok & e["off"],
        "new_device_logins": login_ok & ~known_dev,
        "foreign_logins": login_ok & e["foreign"].astype(bool),
        "mfa_denied": (t == "mfa_push") & ~e["approved"].astype(bool),
        "mfa_approved": (t == "mfa_push") & e["approved"].astype(bool),
        "files_accessed": fa,
        "sensitive_files": fa & (e["sensitivity"] >= 4),
        "offhours_activity": (fa | (t == "download")) & e["off"],
        "download_mb": np.where(t == "download", e["mb"], 0.0),
        "usb_writes": t == "usb_write",
        "usb_mb": np.where(t == "usb_write", e["mb"], 0.0),
        "ext_emails": t == "email_external",
        "ext_attachments": np.where(t == "email_external", e["attachments"], 0),
        "phishing_clicks": (t == "phishing_sim") & (e["action"] == "clicked"),
        "warnings_ignored": (t == "security_warning") & (e["action"] == "ignored"),
        "deepfake_fails": (t == "deepfake_sim") & (e["action"] == "fell_for"),
        "ai_uses": ai,
        "shadow_ai_uses": ai & ~e["approved"].astype(bool),
        "ai_sensitive_pastes": ai & e["sensitive_paste"].astype(bool),
    })
    sums = ind.groupby(["user_id", "day"]).sum(numeric_only=True).astype(float)
    for col in sums.columns:
        if col in out.columns:
            out.loc[sums.index, col] = sums[col]

    # MFA fatigue: an approval on a day with 3+ denied pushes
    fatigue = (sums["mfa_denied"] >= 3) & (sums["mfa_approved"] > 0)
    out.loc[sums.index, "mfa_fatigue_approvals"] = fatigue.astype(float)

    files = e[fa]
    if len(files):
        out.loc[files.groupby(["user_id", "day"])["system"].nunique().index, "unique_systems"] = \
            files.groupby(["user_id", "day"])["system"].nunique().astype(float)
        unf = files[~in_role[fa]]
        if len(unf):
            g = unf.groupby(["user_id", "day"])["system"].nunique().astype(float)
            out.loc[g.index, "unfamiliar_systems"] = g

    logins = e[login_ok]
    if len(logins):
        g = logins.groupby(["user_id", "day"]).agg(cities=("city", "nunique"), foreign=("foreign", "max"))
        travel = ((g["cities"] >= 2) & g["foreign"].astype(bool)).astype(float)
        out.loc[travel.index, "impossible_travel"] = travel

    return _finish(out, umap)


def _finish(out: pd.DataFrame, umap: dict) -> pd.DataFrame:
    # recurrence of risky habits: on a day with a risky action, how many of the
    # last HABIT_WINDOW days (inclusive) also had one? Careless risk is a pattern.
    risky = (out[HABIT_SIGNALS].sum(axis=1) > 0).astype(float)
    rolling = risky.groupby(level="user_id").transform(lambda s: s.rolling(HABIT_WINDOW, min_periods=1).sum())
    out["risky_habit_days"] = rolling.where(risky > 0, 0.0)
    out = out.reset_index()
    out["department"] = out["user_id"].map(lambda x: umap[x]["department"])
    out["in_notice"] = [
        float(umap[uid]["notice_from"] is not None and d >= umap[uid]["notice_from"])
        for uid, d in zip(out["user_id"], out["day"])
    ]
    return out
