"""Small SQLite store for analyst feedback and the privacy audit log."""
from __future__ import annotations

import os
import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path

DB_PATH = Path(os.getenv("HCRS_DB", Path(__file__).resolve().parent.parent / "hcrs.db"))
_lock = threading.Lock()


def _conn() -> sqlite3.Connection:
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    return c


def init() -> None:
    with _lock, _conn() as c:
        c.execute("""CREATE TABLE IF NOT EXISTS feedback (
            alert_id TEXT PRIMARY KEY, user_id TEXT, verdict TEXT, note TEXT, ts TEXT)""")
        c.execute("""CREATE TABLE IF NOT EXISTS audit (
            id INTEGER PRIMARY KEY AUTOINCREMENT, ts TEXT, action TEXT, user_id TEXT, reason TEXT, actor TEXT)""")


def now() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def save_feedback(alert_id: str, user_id: str, verdict: str, note: str) -> dict:
    with _lock, _conn() as c:
        c.execute("INSERT OR REPLACE INTO feedback VALUES (?,?,?,?,?)", (alert_id, user_id, verdict, note, now()))
    return {"alert_id": alert_id, "verdict": verdict, "note": note}


def feedback() -> dict:
    with _conn() as c:
        return {r["alert_id"]: dict(r) for r in c.execute("SELECT * FROM feedback")}


def clear_feedback() -> None:
    with _lock, _conn() as c:
        c.execute("DELETE FROM feedback")


def log(action: str, user_id: str, reason: str, actor: str = "analyst") -> None:
    with _lock, _conn() as c:
        c.execute("INSERT INTO audit (ts, action, user_id, reason, actor) VALUES (?,?,?,?,?)",
                  (now(), action, user_id, reason, actor))


def audit(limit: int = 100) -> list[dict]:
    with _conn() as c:
        return [dict(r) for r in c.execute("SELECT * FROM audit ORDER BY id DESC LIMIT ?", (limit,))]
