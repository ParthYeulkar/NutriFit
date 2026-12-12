"""NutriFit's beginner-friendly Flask + SQLite backend."""

from __future__ import annotations

import json
import os
import re
import secrets
import sqlite3
import uuid
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

from flask import Flask, jsonify, request, send_from_directory, session


ROOT = Path(__file__).resolve().parent
INSTANCE = ROOT / "instance"
DATABASE = Path(os.environ.get("NUTRIFIT_DATABASE", INSTANCE / "nutrifit.sqlite3"))
PUBLIC_FILES = {"app.js", "style.css", "polish.css", "leaderboard-config.js"}
NICKNAME_PATTERN = re.compile(r"^[A-Za-z0-9 _-]{3,18}$")


def get_secret_key() -> str:
    """Keep anonymous browser sessions valid across local server restarts."""
    configured = os.environ.get("NUTRIFIT_SECRET_KEY")
    if configured:
        return configured
    INSTANCE.mkdir(exist_ok=True)
    key_file = INSTANCE / "secret_key"
    if key_file.exists():
        return key_file.read_text(encoding="utf-8").strip()
    generated = secrets.token_urlsafe(48)
    key_file.write_text(generated, encoding="utf-8")
    return generated


app = Flask(__name__, static_folder=None)
app.config.update(
    SECRET_KEY=get_secret_key(),
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("NUTRIFIT_COOKIE_SECURE", "0") == "1",
    PERMANENT_SESSION_LIFETIME=timedelta(days=365),
    MAX_CONTENT_LENGTH=1_100_000,
)


def connect_db() -> sqlite3.Connection:
    DATABASE.parent.mkdir(parents=True, exist_ok=True)
    connection = sqlite3.connect(DATABASE, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


@contextmanager
def database_connection():
    connection = connect_db()
    try:
        yield connection
        connection.commit()
    except Exception:
        connection.rollback()
        raise
    finally:
        connection.close()


def initialize_database() -> None:
    with database_connection() as connection:
        connection.executescript(
            """
            PRAGMA journal_mode = WAL;
            CREATE TABLE IF NOT EXISTS tracker_state (
              user_id TEXT PRIMARY KEY,
              payload TEXT NOT NULL,
              updated_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS leaderboard_profiles (
              user_id TEXT PRIMARY KEY,
              display_name TEXT NOT NULL COLLATE NOCASE UNIQUE,
              consented_at TEXT NOT NULL
            );
            CREATE TABLE IF NOT EXISTS step_entries (
              user_id TEXT NOT NULL,
              step_date TEXT NOT NULL,
              step_count INTEGER NOT NULL CHECK(step_count BETWEEN 0 AND 100000),
              PRIMARY KEY (user_id, step_date)
            );
            """
        )


def browser_user_id() -> str:
    """Create a private anonymous ID for this browser; no email is collected."""
    session.permanent = True
    if "nutrifit_user_id" not in session:
        session["nutrifit_user_id"] = str(uuid.uuid4())
    return session["nutrifit_user_id"]


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def valid_iso_day(value: str) -> bool:
    try:
        date.fromisoformat(value)
        return True
    except (TypeError, ValueError):
        return False


@app.get("/")
def home():
    # Mark this copy of the site as Flask-backed. GitHub Pages still serves the
    # same index.html as a static site and automatically falls back to local data.
    html = (ROOT / "index.html").read_text(encoding="utf-8")
    marker = '<script src="app.js?v=20261212-2" defer></script>'
    html = html.replace(marker, '<script>window.NUTRIFIT_PYTHON = true;</script>\n  ' + marker)
    return app.response_class(html, mimetype="text/html")


@app.get("/<path:filename>")
def public_asset(filename: str):
    if filename not in PUBLIC_FILES:
        return jsonify(error="File not found"), 404
    return send_from_directory(ROOT, filename)


@app.get("/api/health")
def health():
    return jsonify(backend="python", status="ok")


@app.get("/api/state")
def read_state():
    user_id = browser_user_id()
    with database_connection() as connection:
        row = connection.execute(
            "SELECT payload FROM tracker_state WHERE user_id = ?", (user_id,)
        ).fetchone()
    return jsonify(backend="python", state=json.loads(row["payload"]) if row else None)


@app.put("/api/state")
def write_state():
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify(error="Expected a JSON object"), 400
    encoded = json.dumps(payload, separators=(",", ":"), ensure_ascii=False)
    if len(encoded.encode("utf-8")) > 1_000_000:
        return jsonify(error="The saved data is too large"), 413

    user_id = browser_user_id()
    now = utc_now()
    steps = payload.get("steps", {})
    with database_connection() as connection:
        connection.execute(
            """INSERT INTO tracker_state(user_id, payload, updated_at) VALUES (?, ?, ?)
               ON CONFLICT(user_id) DO UPDATE SET payload=excluded.payload, updated_at=excluded.updated_at""",
            (user_id, encoded, now),
        )
        if isinstance(steps, dict):
            today = date.today()
            earliest = today - timedelta(days=7)
            latest = today + timedelta(days=1)
            accepted = []
            for day, count in steps.items():
                if not isinstance(day, str) or not valid_iso_day(day):
                    continue
                parsed = date.fromisoformat(day)
                try:
                    count = int(count)
                except (TypeError, ValueError, OverflowError):
                    continue
                if earliest <= parsed <= latest and 0 <= count <= 100000:
                    accepted.append((user_id, day, count))
            connection.execute("DELETE FROM step_entries WHERE user_id = ?", (user_id,))
            connection.executemany(
                "INSERT INTO step_entries(user_id, step_date, step_count) VALUES (?, ?, ?)",
                accepted,
            )
            connection.execute("DELETE FROM step_entries WHERE step_date < ?", ((today - timedelta(days=14)).isoformat(),))
    return jsonify(saved=True)


@app.get("/api/summary")
def nutrition_summary():
    """Calculate daily nutrition and activity totals in Python."""
    requested_day = request.args.get("date", date.today().isoformat())
    if not valid_iso_day(requested_day):
        return jsonify(error="Date must use YYYY-MM-DD"), 400
    user_id = browser_user_id()
    with database_connection() as connection:
        row = connection.execute(
            "SELECT payload FROM tracker_state WHERE user_id = ?", (user_id,)
        ).fetchone()
    state = json.loads(row["payload"]) if row else {}
    foods = [item for item in state.get("foods", []) if item.get("date") == requested_day]
    workouts = [item for item in state.get("workouts", []) if item.get("date") == requested_day]

    def total(items, field):
        return round(sum(float(item.get(field, 0) or 0) for item in items), 1)

    return jsonify(
        date=requested_day,
        calories=total(foods, "calories"),
        protein=total(foods, "protein"),
        carbs=total(foods, "carbs"),
        fat=total(foods, "fat"),
        water=int((state.get("water") or {}).get(requested_day, 0) or 0),
        steps=int((state.get("steps") or {}).get(requested_day, 0) or 0),
        workout_minutes=total(workouts, "minutes"),
    )


@app.get("/api/foods/search")
def search_foods():
    query = request.args.get("q", "").strip()[:100]
    if not query:
        return jsonify(products=[])
    params = urlencode({"search_terms": query, "search_simple": 1, "action": "process", "json": 1, "page_size": 8})
    req = Request(
        f"https://world.openfoodfacts.org/cgi/search.pl?{params}",
        headers={"User-Agent": "NutriFit-student-project/1.0 (food search)"},
    )
    try:
        with urlopen(req, timeout=8) as response:
            result = json.loads(response.read().decode("utf-8"))
        return jsonify(products=result.get("products", []))
    except (HTTPError, URLError, TimeoutError, json.JSONDecodeError):
        return jsonify(error="Food search is temporarily unavailable"), 502


@app.get("/api/leaderboard/me")
def leaderboard_me():
    user_id = browser_user_id()
    with database_connection() as connection:
        row = connection.execute(
            "SELECT display_name FROM leaderboard_profiles WHERE user_id = ?", (user_id,)
        ).fetchone()
    return jsonify(joined=bool(row), display_name=row["display_name"] if row else None)


@app.post("/api/leaderboard/join")
def leaderboard_join():
    body = request.get_json(silent=True) or {}
    name = str(body.get("display_name", "")).strip()
    if body.get("consent") is not True:
        return jsonify(error="Please confirm that you agree to share your nickname and weekly steps."), 400
    if not NICKNAME_PATTERN.fullmatch(name):
        return jsonify(error="Use 3–18 letters, numbers, spaces, dashes, or underscores."), 400
    user_id = browser_user_id()
    try:
        with database_connection() as connection:
            connection.execute(
                "INSERT INTO leaderboard_profiles(user_id, display_name, consented_at) VALUES (?, ?, ?)",
                (user_id, name, utc_now()),
            )
    except sqlite3.IntegrityError:
        return jsonify(error="That nickname is taken. Try another one."), 409
    return jsonify(joined=True, display_name=name)


@app.get("/api/leaderboard")
def leaderboard():
    week_start = request.args.get("week_start", "")
    if not valid_iso_day(week_start):
        return jsonify(error="Invalid week start"), 400
    start = date.fromisoformat(week_start)
    today = date.today()
    if not (today - timedelta(days=7) <= start <= today + timedelta(days=1)):
        return jsonify(error="Only the current week's scores are available"), 400
    user_id = browser_user_id()
    week_end = start + timedelta(days=7)
    with database_connection() as connection:
        rows = connection.execute(
            """SELECT p.display_name, COALESCE(SUM(s.step_count), 0) AS step_total,
                      p.user_id = ? AS is_you
               FROM leaderboard_profiles AS p
               LEFT JOIN step_entries AS s ON s.user_id = p.user_id
                 AND s.step_date >= ? AND s.step_date < ?
               GROUP BY p.user_id, p.display_name
               ORDER BY step_total DESC, p.display_name COLLATE NOCASE ASC
               LIMIT 50""",
            (user_id, start.isoformat(), week_end.isoformat()),
        ).fetchall()
    return jsonify(rows=[{"place": index, "display_name": row["display_name"], "step_total": row["step_total"], "is_you": bool(row["is_you"])} for index, row in enumerate(rows, 1)])


@app.delete("/api/leaderboard/me")
def leaderboard_leave():
    user_id = browser_user_id()
    with database_connection() as connection:
        connection.execute("DELETE FROM leaderboard_profiles WHERE user_id = ?", (user_id,))
        connection.execute("DELETE FROM step_entries WHERE user_id = ?", (user_id,))
    return jsonify(left=True)


initialize_database()

if __name__ == "__main__":
    app.run(host="127.0.0.1", port=int(os.environ.get("PORT", "5000")), debug=False)
