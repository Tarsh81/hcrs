"""Threat-type diagnosis: *what kind* of risk, not just *how much*.

Evidence for each archetype comes from:
  * fired rules: points x the rule's archetype weights
  * baseline deviations: excess sigma x the feature's archetype weights
Everything is decayed by age over the last DECAY_WINDOW days.
"""
from __future__ import annotations

from ..config import DECAY, band_for

ARCHETYPES = {
    "compromised": {
        "title": "Compromised account",
        "summary": "Someone other than the owner is probably using this account.",
        "icon": "key",
        "actions": [
            "Force a password reset and revoke all active sessions",
            "Re-register MFA and review recent sign-in locations and devices",
            "Review every system accessed during the suspicious sessions",
        ],
    },
    "insider": {
        "title": "Possible insider data exfiltration",
        "summary": "The account owner may be moving sensitive data out of the organisation.",
        "icon": "mask",
        "actions": [
            "Escalate to the security lead and HR per policy. Do not confront the employee directly.",
            "Review downloads, USB transfers and external email in the DLP logs",
            "Temporarily restrict access to sensitive shares pending review",
        ],
    },
    "careless": {
        "title": "Careless / at-risk behaviour",
        "summary": "Risky habits rather than malicious intent. Coaching is the right response.",
        "icon": "alert",
        "actions": [
            "Assign targeted micro-training (phishing and safe AI use)",
            "Send a coaching nudge naming the specific behaviours",
            "Re-check this user's score in two weeks",
        ],
    },
}

FEATURE_ARCHETYPES = {
    "failed_logins": {"compromised": 1.0},
    "foreign_logins": {"compromised": 1.0},
    "new_device_logins": {"compromised": 1.0},
    "mfa_denied": {"compromised": 1.0},
    "unfamiliar_systems": {"compromised": 0.7, "insider": 0.3},
    "offhours_logins": {"compromised": 0.6, "insider": 0.4},
    "offhours_activity": {"compromised": 0.4, "insider": 0.6},
    "unique_systems": {"compromised": 0.5, "insider": 0.5},
    "files_accessed": {"insider": 0.6, "compromised": 0.4},
    "sensitive_files": {"insider": 0.8, "compromised": 0.2},
    "download_mb": {"insider": 0.7, "compromised": 0.3},
    "usb_mb": {"insider": 1.0},
    "ext_attachments": {"insider": 1.0},
    "shadow_ai_uses": {"careless": 0.8, "insider": 0.2},
    "ai_sensitive_pastes": {"careless": 0.6, "insider": 0.4},
}


def diagnose(day_reasons: list[tuple[int, list[dict]]], current_score: float) -> dict:
    """day_reasons: [(age_in_days, reasons), ...] for the recent window."""
    evidence = {k: 0.0 for k in ARCHETYPES}
    for age, reasons in day_reasons:
        w = DECAY ** age
        for r in reasons:
            if r["source"] == "rule":
                for k, a in r["archetypes"].items():
                    evidence[k] += r["points"] * a * w
            elif r["source"] == "baseline":
                for k, a in FEATURE_ARCHETYPES.get(r["feature"], {}).items():
                    evidence[k] += min(r["excess"], 6.0) * 2.0 * a * w

    total = sum(evidence.values())
    probs = {k: (v / total if total > 0 else 0.0) for k, v in evidence.items()}
    ranked = sorted(probs.items(), key=lambda kv: -kv[1])
    top, top_p = ranked[0]
    second_p = ranked[1][1]

    if band_for(current_score) == "Low" or total == 0:
        label, status = None, "none"
    elif top_p - second_p < 0.15:
        label, status = top, "mixed"
    else:
        label, status = top, "clear"

    result = {
        "status": status,
        "label": label,
        "confidence": round(top_p, 3) if label else 0.0,
        "probabilities": {k: round(v, 3) for k, v in probs.items()},
        "evidence": {k: round(v, 1) for k, v in evidence.items()},
    }
    if label:
        meta = ARCHETYPES[label]
        result.update(title=meta["title"], summary=meta["summary"], icon=meta["icon"], actions=meta["actions"])
        if status == "mixed":
            result["summary"] = (f"Mixed signals: leaning {meta['title'].lower()}, "
                                 f"but {ARCHETYPES[ranked[1][0]]['title'].lower()} is also plausible.")
    else:
        result.update(title="No threat pattern", summary="Nothing currently needs review.",
                      icon="check", actions=["No action needed"])
    return result
