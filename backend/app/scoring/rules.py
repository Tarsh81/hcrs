"""Transparent rule engine (55% of the hybrid score).

Every rule carries a reason code and *archetype weights*: how strongly the
rule points to a compromised account, a malicious insider or a careless
user. The diagnosis module uses those weights to say what kind of threat
the score represents.
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Callable

import pandas as pd


@dataclass(frozen=True)
class Rule:
    code: str
    title: str
    category: str                      # identity | access | data | awareness | ai_era | context
    archetypes: dict
    condition: Callable[[pd.DataFrame], pd.Series]
    points: Callable[[pd.DataFrame], pd.Series]
    detail: Callable[[pd.Series], str]
    tip: str = ""                      # coaching tip for the employee self-view
    tags: tuple = field(default_factory=tuple)


def _const(v):
    return lambda f: pd.Series(float(v), index=f.index)


RULES: list[Rule] = [
    Rule("R01", "Repeated failed sign-ins", "identity", {"compromised": 1.0},
         lambda f: f.failed_logins >= 5,
         lambda f: 15 + 10 * (f.failed_logins >= 10),
         lambda r: f"{r.failed_logins:.0f} failed sign-in attempts in one day",
         "If you did not make these attempts, change your password now and tell IT."),
    Rule("R02", "MFA push bombing", "identity", {"compromised": 1.0},
         lambda f: f.mfa_denied >= 3,
         _const(15),
         lambda r: f"{r.mfa_denied:.0f} MFA prompts denied",
         "Never approve an MFA prompt you did not start. Report bursts of prompts."),
    Rule("R03", "MFA fatigue approval", "identity", {"compromised": 1.0},
         lambda f: f.mfa_fatigue_approvals >= 1,
         _const(25),
         lambda r: "An MFA prompt was approved after repeated denials",
         "Approving a prompt just to make them stop lets an attacker in."),
    Rule("R04", "Impossible travel", "identity", {"compromised": 1.0},
         lambda f: f.impossible_travel >= 1,
         _const(25),
         lambda r: "Signed in from India and abroad on the same day",
         ""),
    Rule("R05", "New device sign-in from abroad", "identity", {"compromised": 1.0},
         lambda f: (f.new_device_logins >= 1) & (f.foreign_logins >= 1),
         _const(20),
         lambda r: f"{r.new_device_logins:.0f} sign-in(s) from an unrecognised device outside India",
         ""),
    Rule("R06", "Off-hours activity", "access", {"compromised": 0.5, "insider": 0.5},
         lambda f: (f.offhours_logins + f.offhours_activity) >= 3,
         _const(8),
         lambda r: f"{r.offhours_logins + r.offhours_activity:.0f} sign-ins/file actions outside the usual shift",
         "Working late is fine. Just make sure it is on approved devices and networks."),
    Rule("R07", "Access outside role", "access", {"compromised": 0.7, "insider": 0.3},
         lambda f: f.unfamiliar_systems >= 1,
         lambda f: 10 + 5 * f.unfamiliar_systems.clip(upper=3),
         lambda r: f"Accessed {r.unfamiliar_systems:.0f} system(s) not used by this role",
         ""),
    Rule("R08", "Bulk sensitive-file access", "data", {"insider": 0.8, "compromised": 0.2},
         lambda f: f.sensitive_files >= 25,
         _const(12),
         lambda r: f"{r.sensitive_files:.0f} sensitive files opened",
         ""),
    Rule("R09", "Large download volume", "data", {"insider": 0.7, "compromised": 0.3},
         lambda f: f.download_mb >= 1000,
         lambda f: 12 + 10 * (f.download_mb >= 3000),
         lambda r: f"{r.download_mb:,.0f} MB downloaded",
         ""),
    Rule("R10", "USB data transfer", "data", {"insider": 1.0},
         lambda f: f.usb_mb >= 100,
         _const(15),
         lambda r: f"{r.usb_mb:,.0f} MB copied to removable media",
         "Use approved file-sharing instead of USB drives for work data."),
    Rule("R11", "External email with attachments", "data", {"insider": 1.0},
         lambda f: f.ext_attachments >= 6,
         _const(10),
         lambda r: f"{r.ext_attachments:.0f} attachments sent outside the organisation",
         "Share files externally through approved, access-controlled links."),
    Rule("R12", "Data movement during notice period", "context", {"insider": 1.0},
         lambda f: (f.in_notice >= 1) & ((f.download_mb >= 500) | (f.usb_mb >= 100) | (f.ext_attachments >= 4)),
         _const(10),
         lambda r: "Significant data movement while serving notice (HR context)",
         ""),
    Rule("R13", "Phishing simulation clicked", "awareness", {"careless": 1.0},
         lambda f: f.phishing_clicks >= 1,
         _const(15),
         lambda r: "Clicked a link in a phishing simulation",
         "Hover over links and check the sender. Use the Report button when unsure."),
    Rule("R14", "Security warnings ignored", "awareness", {"careless": 1.0},
         lambda f: f.warnings_ignored >= 2,
         _const(12),
         lambda r: f"{r.warnings_ignored:.0f} security warnings clicked through",
         "Browser and email warnings exist for a reason. Pause and read them."),
    Rule("R15", "Deepfake / voice-phishing simulation failed", "ai_era", {"careless": 0.8, "compromised": 0.2},
         lambda f: f.deepfake_fails >= 1,
         _const(15),
         lambda r: "Acted on a deepfake voice/video request without verifying",
         "Verify urgent voice or video requests through a second, known channel."),
    Rule("R16", "Unapproved AI tool (shadow AI)", "ai_era", {"careless": 0.7, "insider": 0.3},
         lambda f: f.shadow_ai_uses >= 1,
         lambda f: 8 + 4 * (f.shadow_ai_uses >= 3),
         lambda r: f"{r.shadow_ai_uses:.0f} use(s) of AI tools not approved by IT",
         "Use the approved AI tools. Free online tools may keep and reuse what you paste."),
    Rule("R17", "Sensitive data pasted into AI", "ai_era", {"careless": 0.6, "insider": 0.4},
         lambda f: f.ai_sensitive_pastes >= 1,
         _const(18),
         lambda r: f"{r.ai_sensitive_pastes:.0f} paste(s) matching sensitive-data patterns into an AI tool",
         "Never paste customer, employee or financial data into AI tools."),
]

RULES.append(
    Rule("R18", "Recurring risky habits", "awareness", {"careless": 1.0},
         lambda f: f.risky_habit_days >= 3,
         lambda f: 20 + 10 * (f.risky_habit_days >= 5),
         lambda r: f"Risky actions on {r.risky_habit_days:.0f} of the last 14 days",
         "One slip happens to everyone. Repeated ones are worth a 10-minute refresher."),
)

RULES_BY_CODE = {r.code: r for r in RULES}


def evaluate_rules(features: pd.DataFrame) -> tuple[pd.Series, dict]:
    """Return (rule score 0-100 per row, {row_index: [reason dicts]})."""
    total = pd.Series(0.0, index=features.index)
    reasons: dict[int, list[dict]] = {}
    for rule in RULES:
        mask = rule.condition(features).fillna(False).astype(bool)
        if not mask.any():
            continue
        pts = rule.points(features).astype(float).where(mask, 0.0)
        total += pts
        for idx in features.index[mask]:
            reasons.setdefault(idx, []).append({
                "source": "rule",
                "code": rule.code,
                "title": rule.title,
                "category": rule.category,
                "detail": rule.detail(features.loc[idx]),
                "points": float(pts[idx]),
                "archetypes": rule.archetypes,
            })
    return total.clip(upper=100.0), reasons
