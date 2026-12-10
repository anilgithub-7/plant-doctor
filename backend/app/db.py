"""SQLite storage: users, one-time email tokens, scans and chat messages."""
import json
import sqlite3
from datetime import datetime, timezone

from .config import DB_PATH


def now() -> str:
    return datetime.now(timezone.utc).isoformat()


def conn():
    c = sqlite3.connect(DB_PATH)
    c.row_factory = sqlite3.Row
    c.execute("PRAGMA foreign_keys = ON")
    return c


SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    location TEXT DEFAULT '',
    verified INTEGER NOT NULL DEFAULT 0,
    detection_mode TEXT NOT NULL DEFAULT 'open',
    language TEXT NOT NULL DEFAULT 'en',
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS email_tokens (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    purpose TEXT NOT NULL,             -- 'verify' or 'reset'
    expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS scans (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    created_at TEXT, image TEXT, plant TEXT, disease TEXT,
    confidence REAL, source TEXT, advice TEXT, top3 TEXT,
    notes TEXT DEFAULT ''
);
CREATE TABLE IF NOT EXISTS chat_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    scan_id INTEGER NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS conversations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS reminders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    scan_id INTEGER REFERENCES scans(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    due_date TEXT NOT NULL,            -- YYYY-MM-DD
    repeat_days INTEGER NOT NULL DEFAULT 0,
    done INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS advisor_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    created_at TEXT NOT NULL
);
"""


def init():
    with conn() as c:
        c.executescript(SCHEMA)
        # Upgrade databases created by the first version of the app.
        cols = {r["name"] for r in c.execute("PRAGMA table_info(scans)")}
        if "user_id" not in cols:
            c.execute("ALTER TABLE scans ADD COLUMN user_id INTEGER")
        if "notes" not in cols:
            c.execute("ALTER TABLE scans ADD COLUMN notes TEXT DEFAULT ''")
        if "parent_id" not in cols:  # follow-up photos point at the original scan
            c.execute("ALTER TABLE scans ADD COLUMN parent_id INTEGER REFERENCES scans(id) ON DELETE CASCADE")
        if "progress" not in cols:   # before/after comparison for follow-ups (JSON)
            c.execute("ALTER TABLE scans ADD COLUMN progress TEXT")
        ucols = {r["name"] for r in c.execute("PRAGMA table_info(users)")}
        if "language" not in ucols:
            c.execute("ALTER TABLE users ADD COLUMN language TEXT NOT NULL DEFAULT 'en'")
        if "detection_mode" not in ucols:
            c.execute("ALTER TABLE users ADD COLUMN detection_mode TEXT NOT NULL DEFAULT 'open'")


# ---------------- users ----------------
def public_user(row):
    if not row:
        return None
    return {k: row[k] for k in ("id", "name", "email", "location", "detection_mode", "language", "created_at")} | {
        "verified": bool(row["verified"])}


def create_user(name, email, password_hash):
    with conn() as c:
        cur = c.execute(
            "INSERT INTO users (name, email, password_hash, created_at) VALUES (?,?,?,?)",
            (name, email, password_hash, now()),
        )
        return cur.lastrowid


def user_by_email(email):
    with conn() as c:
        return c.execute("SELECT * FROM users WHERE email = ?", (email,)).fetchone()


def user_by_id(user_id):
    with conn() as c:
        return c.execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def update_user(user_id, **fields):
    if not fields:
        return
    sets = ", ".join(f"{k} = ?" for k in fields)
    with conn() as c:
        c.execute(f"UPDATE users SET {sets} WHERE id = ?", (*fields.values(), user_id))


def delete_user(user_id):
    with conn() as c:
        c.execute("DELETE FROM users WHERE id = ?", (user_id,))


# ---------------- email tokens ----------------
def save_token(token_hash, user_id, purpose, expires_at):
    with conn() as c:
        c.execute("DELETE FROM email_tokens WHERE user_id = ? AND purpose = ?", (user_id, purpose))
        c.execute("INSERT INTO email_tokens VALUES (?,?,?,?)", (token_hash, user_id, purpose, expires_at))


def use_token(token_hash, purpose):
    """Return the user_id for a valid token and delete it (single use)."""
    with conn() as c:
        row = c.execute(
            "SELECT * FROM email_tokens WHERE token_hash = ? AND purpose = ?", (token_hash, purpose)
        ).fetchone()
        if not row:
            return None
        c.execute("DELETE FROM email_tokens WHERE token_hash = ?", (token_hash,))
        if row["expires_at"] < now():
            return None
        return row["user_id"]


# ---------------- scans ----------------
def _scan(row):
    d = dict(row)
    d["advice"] = json.loads(d["advice"] or "{}")
    d["top3"] = json.loads(d["top3"] or "[]")
    d["progress"] = json.loads(d["progress"]) if d.get("progress") else None
    d["image_url"] = f"/uploads/{d.pop('image')}"
    d["healthy"] = (d["disease"] or "").lower() == "healthy"
    d["uncertain"] = (d["disease"] or "").lower() == "unknown" or (d["confidence"] or 0) < 0.5
    return d


def save_scan(user_id, image, result, parent_id=None, progress=None):
    with conn() as c:
        cur = c.execute(
            "INSERT INTO scans (user_id, created_at, image, plant, disease, confidence, source, advice, top3, "
            "parent_id, progress) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
            (user_id, now(), image, result["plant"], result["disease"], result["confidence"], result["source"],
             json.dumps(result["advice"]), json.dumps(result["top3"]), parent_id,
             json.dumps(progress) if progress else None),
        )
        return cur.lastrowid


def list_scans(user_id, q="", status="", limit=200):
    sql = "SELECT * FROM scans WHERE user_id = ?"
    args = [user_id]
    if q:
        sql += " AND (plant LIKE ? OR disease LIKE ? OR notes LIKE ?)"
        args += [f"%{q}%"] * 3
    if status == "healthy":
        sql += " AND lower(disease) = 'healthy'"
    elif status == "diseased":
        sql += " AND lower(disease) NOT IN ('healthy', 'unknown') AND confidence >= 0.5"
    elif status == "uncertain":
        sql += " AND (lower(disease) = 'unknown' OR confidence < 0.5)"
    sql += " ORDER BY id DESC LIMIT ?"
    args.append(limit)
    with conn() as c:
        return [_scan(r) for r in c.execute(sql, args)]


def get_scan(user_id, scan_id):
    with conn() as c:
        row = c.execute("SELECT * FROM scans WHERE id = ? AND user_id = ?", (scan_id, user_id)).fetchone()
        return _scan(row) if row else None


def update_scan_notes(user_id, scan_id, notes):
    with conn() as c:
        c.execute("UPDATE scans SET notes = ? WHERE id = ? AND user_id = ?", (notes, scan_id, user_id))


def delete_scan(user_id, scan_id):
    with conn() as c:
        row = c.execute("SELECT image FROM scans WHERE id = ? AND user_id = ?", (scan_id, user_id)).fetchone()
        c.execute("DELETE FROM scans WHERE id = ? AND user_id = ?", (scan_id, user_id))
        return row["image"] if row else None


def stats(user_id):
    with conn() as c:
        rows = c.execute(
            "SELECT disease, plant, confidence, created_at FROM scans WHERE user_id = ?", (user_id,)
        ).fetchall()
    total = len(rows)
    healthy = sum(1 for r in rows if (r["disease"] or "").lower() == "healthy")
    uncertain = sum(1 for r in rows if (r["disease"] or "").lower() == "unknown" or (r["confidence"] or 0) < 0.5)
    counts, plants = {}, {}
    for r in rows:
        d = r["disease"] or ""
        if d.lower() not in ("healthy", "unknown"):
            key = f"{r['plant']} · {d}" if r["plant"] else d
            counts[key] = counts.get(key, 0) + 1
        if r["plant"]:
            plants[r["plant"]] = plants.get(r["plant"], 0) + 1
    # scans per day for the last 14 days
    from datetime import date, timedelta
    today = date.today()
    days = [(today - timedelta(days=i)).isoformat() for i in range(13, -1, -1)]
    per_day = {d: 0 for d in days}
    for r in rows:
        d = (r["created_at"] or "")[:10]
        if d in per_day:
            per_day[d] += 1
    return {
        "total": total,
        "healthy": healthy,
        "diseased": total - healthy - uncertain,
        "uncertain": uncertain,
        "top_diseases": sorted(counts.items(), key=lambda kv: -kv[1])[:5],
        "plants": sorted(plants.items(), key=lambda kv: -kv[1])[:6],
        "per_day": [[d, per_day[d]] for d in days],
    }


# ---------------- chat ----------------
def add_message(scan_id, role, content):
    with conn() as c:
        c.execute("INSERT INTO chat_messages (scan_id, role, content, created_at) VALUES (?,?,?,?)",
                  (scan_id, role, content, now()))


def messages(scan_id):
    with conn() as c:
        return [dict(r) for r in c.execute(
            "SELECT role, content, created_at FROM chat_messages WHERE scan_id = ? ORDER BY id", (scan_id,))]


# ---------------- general advisor ----------------
def create_conversation(user_id, title):
    with conn() as c:
        t = now()
        cur = c.execute("INSERT INTO conversations (user_id, title, created_at, updated_at) VALUES (?,?,?,?)",
                        (user_id, title[:80], t, t))
        return cur.lastrowid


def list_conversations(user_id):
    with conn() as c:
        return [dict(r) for r in c.execute(
            "SELECT id, title, created_at, updated_at FROM conversations WHERE user_id = ? ORDER BY updated_at DESC",
            (user_id,))]


def get_conversation(user_id, conv_id):
    with conn() as c:
        row = c.execute("SELECT id, title, created_at, updated_at FROM conversations WHERE id = ? AND user_id = ?",
                        (conv_id, user_id)).fetchone()
        return dict(row) if row else None


def delete_conversation(user_id, conv_id):
    with conn() as c:
        c.execute("DELETE FROM conversations WHERE id = ? AND user_id = ?", (conv_id, user_id))


def add_advisor_message(conv_id, role, content):
    with conn() as c:
        t = now()
        c.execute("INSERT INTO advisor_messages (conversation_id, role, content, created_at) VALUES (?,?,?,?)",
                  (conv_id, role, content, t))
        c.execute("UPDATE conversations SET updated_at = ? WHERE id = ?", (t, conv_id))


def advisor_messages(conv_id):
    with conn() as c:
        return [dict(r) for r in c.execute(
            "SELECT role, content, created_at FROM advisor_messages WHERE conversation_id = ? ORDER BY id", (conv_id,))]


def followups(user_id, scan_id):
    with conn() as c:
        return [_scan(r) for r in c.execute(
            "SELECT * FROM scans WHERE user_id = ? AND parent_id = ? ORDER BY id", (user_id, scan_id))]


# ---------------- treatment reminders ----------------
def list_reminders(user_id, scan_id=None, include_done=False):
    sql = "SELECT r.*, s.plant, s.disease FROM reminders r LEFT JOIN scans s ON s.id = r.scan_id WHERE r.user_id = ?"
    args = [user_id]
    if scan_id is not None:
        sql += " AND r.scan_id = ?"
        args.append(scan_id)
    if not include_done:
        sql += " AND r.done = 0"
    sql += " ORDER BY r.done, r.due_date, r.id"
    with conn() as c:
        return [dict(r) for r in c.execute(sql, args)]


def add_reminder(user_id, title, due_date, repeat_days=0, scan_id=None):
    with conn() as c:
        cur = c.execute("INSERT INTO reminders (user_id, scan_id, title, due_date, repeat_days, created_at) "
                        "VALUES (?,?,?,?,?,?)", (user_id, scan_id, title[:200], due_date, repeat_days, now()))
        return cur.lastrowid


def get_reminder(user_id, rid):
    with conn() as c:
        row = c.execute("SELECT * FROM reminders WHERE id = ? AND user_id = ?", (rid, user_id)).fetchone()
        return dict(row) if row else None


def update_reminder(user_id, rid, **fields):
    if not fields:
        return
    cols = ", ".join(f"{k} = ?" for k in fields)
    with conn() as c:
        c.execute(f"UPDATE reminders SET {cols} WHERE id = ? AND user_id = ?", (*fields.values(), rid, user_id))


def delete_reminder(user_id, rid):
    with conn() as c:
        c.execute("DELETE FROM reminders WHERE id = ? AND user_id = ?", (rid, user_id))


def due_reminder_count(user_id, today):
    with conn() as c:
        return c.execute("SELECT COUNT(*) FROM reminders WHERE user_id = ? AND done = 0 AND due_date <= ?",
                         (user_id, today)).fetchone()[0]
