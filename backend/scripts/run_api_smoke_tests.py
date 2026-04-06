#!/usr/bin/env python3
"""
One-click API smoke tests for the backend.
Covers: Auth, Organizer (posters, judges, assignments, progress, leaderboard), and CSV uploads.

Usage:
  cd backend && python3 scripts/run_api_smoke_tests.py

Or (if backend is in PATH):
  ./scripts/run_api_smoke_tests.py

Requires:
  - Backend running: uvicorn main:app --reload --port 8000
  - DB running (e.g. Docker PostgreSQL) and migrated
  - Organizer account exists (e.g. run scripts/create_test_data.py): organizer@university.edu / 1234

Env (optional): API_BASE_URL, ORGANIZER_EMAIL, ORGANIZER_PASSWORD
"""
import json
import os
import sys
import urllib.request
import urllib.error
from pathlib import Path

BASE_URL = os.environ.get("API_BASE_URL", "http://127.0.0.1:8000")
ORGANIZER_EMAIL = os.environ.get("ORGANIZER_EMAIL", "organizer@university.edu")
ORGANIZER_PASSWORD = os.environ.get("ORGANIZER_PASSWORD", "1234")

# Paths relative to backend/
BACKEND_DIR = Path(__file__).resolve().parent.parent
POSTERS_CSV = BACKEND_DIR / "test_data" / "posters_sample.csv"
JUDGES_CSV = BACKEND_DIR / "test_data" / "judges_sample.csv"


def req_json(method: str, path: str, body=None, token: str | None = None) -> tuple[int, dict]:
    """Send JSON request; return (status_code, response_dict)."""
    url = f"{BASE_URL}{path}"
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=15) as res:
            raw = res.read().decode()
            return res.getcode(), json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode() if e.fp else "{}"
        try:
            return e.code, json.loads(raw) if raw.strip() else {"detail": str(e)}
        except json.JSONDecodeError:
            return e.code, {"detail": raw or str(e)}
    except OSError as e:
        return 0, {"detail": str(e)}


def req_get_bytes(path: str, token: str | None = None) -> tuple[int, bytes]:
    """GET without JSON decode (e.g. CSV export)."""
    url = f"{BASE_URL}{path}"
    headers: dict = {}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, headers=headers, method="GET")
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return res.getcode(), res.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read() if e.fp else b""
    except OSError as e:
        return 0, str(e).encode()


def req_file(path: str, file_path: Path, file_key: str = "file", token: str | None = None) -> tuple[int, dict]:
    """Upload file via multipart/form-data; return (status_code, response_dict)."""
    url = f"{BASE_URL}{path}"
    boundary = "----WebKitFormBoundary7MA4YWxkTrZu0gW"
    with open(file_path, "rb") as f:
        file_content = f.read()
    filename = file_path.name
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="{file_key}"; filename="{filename}"\r\n'
        "Content-Type: text/csv\r\n\r\n"
    ).encode() + file_content + f"\r\n--{boundary}--\r\n".encode()
    headers = {
        "Content-Type": f"multipart/form-data; boundary={boundary}",
        "Content-Length": str(len(body)),
    }
    if token:
        headers["Authorization"] = f"Bearer {token}"
    req = urllib.request.Request(url, data=body, headers=headers, method="POST")
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            raw = res.read().decode()
            return res.getcode(), json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        raw = e.read().decode() if e.fp else "{}"
        try:
            return e.code, json.loads(raw) if raw.strip() else {"detail": str(e)}
        except json.JSONDecodeError:
            return e.code, {"detail": raw or str(e)}
    except OSError as e:
        return 0, {"detail": str(e)}


def run(name: str, ok_codes: tuple[int, ...], fn) -> bool:
    """Run one test; print PASS/FAIL; return True if passed."""
    try:
        code, data = fn()
        ok = code in ok_codes
        if ok:
            print(f"  PASS  {name} -> {code}")
        else:
            print(f"  FAIL  {name} -> {code}  {data}")
        return ok
    except Exception as e:
        print(f"  FAIL  {name} -> Exception: {e}")
        return False


def main():
    print("=== Backend API smoke tests ===\n")
    print(f"Base URL: {BASE_URL}")
    print(f"Organizer: {ORGANIZER_EMAIL}\n")

    # 1. Login
    print("--- 1. Auth ---")
    code, data = req_json("POST", "/api/auth/login", {"email": ORGANIZER_EMAIL, "password": ORGANIZER_PASSWORD})
    if code != 200:
        print(f"  FAIL  Login -> {code}  {data}")
        print("\nEnsure backend is running and DB has organizer (e.g. run create_test_data.py).")
        sys.exit(1)
    token = data.get("access_token") or ""
    if not token:
        print("  FAIL  No access_token in response")
        sys.exit(1)
    print(f"  PASS  Login -> 200\n")

    # 2. Posters
    print("--- 2. Posters ---")
    run("GET /api/organizer/posters", (200,), lambda: req_json("GET", "/api/organizer/posters", token=token))
    run("POST /api/organizer/posters", (200,), lambda: req_json("POST", "/api/organizer/posters", {"title": "Smoke Test Poster", "category": "Other", "student_name": "Tester"}, token=token))
    if POSTERS_CSV.exists():
        run("POST /api/organizer/posters/upload (CSV)", (200,), lambda: req_file("/api/organizer/posters/upload", POSTERS_CSV, token=token))
    else:
        print(f"  SKIP  POST posters/upload (no {POSTERS_CSV})")
    code, list_data = req_json("GET", "/api/organizer/posters", token=token)
    poster_id = None
    if code == 200 and isinstance(list_data, list) and len(list_data) > 0:
        poster_id = list_data[0].get("id")
    if poster_id is not None:
        run("PATCH /api/organizer/posters/{id}", (200,), lambda: req_json("PATCH", f"/api/organizer/posters/{poster_id}", {"title": "Smoke Test Poster (updated)"}, token=token))
    print()

    # 3. Judges
    print("--- 3. Judges ---")
    run("GET /api/organizer/judges", (200,), lambda: req_json("GET", "/api/organizer/judges", token=token))
    if JUDGES_CSV.exists():
        run("POST /api/organizer/judges/upload (CSV)", (200,), lambda: req_file("/api/organizer/judges/upload", JUDGES_CSV, token=token))
    else:
        print(f"  SKIP  POST judges/upload (no {JUDGES_CSV})")
    code, list_data = req_json("GET", "/api/organizer/judges", token=token)
    judge_id = None
    if code == 200 and isinstance(list_data, list) and len(list_data) > 0:
        judge_id = list_data[0].get("id")
    if judge_id is not None:
        run("PATCH /api/organizer/judges/{id}", (200,), lambda: req_json("PATCH", f"/api/organizer/judges/{judge_id}", {"name": "Updated Name"}, token=token))
    code, list_data = req_json("GET", "/api/organizer/judges", token=token)
    if code == 200 and isinstance(list_data, list):
        pool_patch = {
            "is_available_for_event": True,
            "judge_role": "regular",
            "account_status": "assigned",
        }
        for j in list_data:
            if j.get("role") == "judge":
                jid = j.get("id")
                req_json("PATCH", f"/api/organizer/judges/{jid}", pool_patch, token=token)
    print()

    # 4. Assignments
    print("--- 4. Assignments ---")
    run(
        "GET /api/organizer/settings/live-session",
        (200,),
        lambda: req_json("GET", "/api/organizer/settings/live-session", token=token),
    )
    run(
        "GET /api/organizer/monitor/assignment-phase",
        (200,),
        lambda: req_json("GET", "/api/organizer/monitor/assignment-phase", token=token),
    )
    run(
        "GET /api/organizer/monitor/coverage",
        (200,),
        lambda: req_json("GET", "/api/organizer/monitor/coverage", token=token),
    )
    run("GET /api/organizer/assignments", (200,), lambda: req_json("GET", "/api/organizer/assignments", token=token))
    run("GET /api/organizer/assignments/stats", (200,), lambda: req_json("GET", "/api/organizer/assignments/stats", token=token))
    run("POST /api/organizer/assignments/confirm", (200,), lambda: req_json("POST", "/api/organizer/assignments/confirm", token=token))
    code, list_data = req_json("GET", "/api/organizer/assignments", token=token)
    if code == 200 and isinstance(list_data, list) and len(list_data) > 0:
        aid = list_data[0].get("id")
        run("DELETE /api/organizer/assignments/{id}", (204,), lambda: req_json("DELETE", f"/api/organizer/assignments/{aid}", token=token))
    print()

    # 5. Progress & Leaderboard (official leaderboard after scoring window closed)
    print("--- 5. Progress & Leaderboard ---")
    run("GET /api/organizer/progress", (200,), lambda: req_json("GET", "/api/organizer/progress", token=token))
    run(
        "PATCH /api/organizer/settings/evaluation-window (close for leaderboard)",
        (200,),
        lambda: req_json(
            "PATCH",
            "/api/organizer/settings/evaluation-window",
            {"evaluation_open": False},
            token=token,
        ),
    )
    run(
        "GET /api/organizer/leaderboard?track=research",
        (200,),
        lambda: req_json("GET", "/api/organizer/leaderboard?track=research", token=token),
    )
    run(
        "GET /api/organizer/leaderboard?track=discovery_seeds&category=AI",
        (200,),
        lambda: req_json(
            "GET",
            "/api/organizer/leaderboard?track=discovery_seeds&category=AI",
            None,
            token,
        ),
    )

    # 6. Phase B + export + messages (optional; needs migrated DB with messages tables)
    print("--- 6. Phase B / export / messages (skip if not migrated) ---")
    run(
        "PATCH /api/organizer/settings/activity",
        (200,),
        lambda: req_json(
            "PATCH",
            "/api/organizer/settings/activity",
            {"confirmed_external": 20, "confirmed_student": 15},
            token=token,
        ),
    )
    run(
        "POST /api/organizer/phase2/trigger",
        (200,),
        lambda: req_json("POST", "/api/organizer/phase2/trigger", None, token=token),
    )
    run(
        "GET /api/organizer/coverage",
        (200,),
        lambda: req_json("GET", "/api/organizer/coverage", token=token),
    )
    code, raw = req_get_bytes("/api/organizer/export/evaluations", token=token)
    if code == 200 and b"poster_id" in raw:
        print(f"  PASS  GET /api/organizer/export/evaluations -> 200 (csv bytes={len(raw)})")
    else:
        print(f"  SKIP  export/evaluations -> {code} (run migrations if 404/500)")

    _, _ = req_json(
        "PATCH",
        "/api/organizer/settings/evaluation-window",
        {"evaluation_open": False},
        token=token,
    )
    code, raw_lb = req_get_bytes("/api/organizer/export/leaderboard?track=research", token=token)
    if code == 200 and b"leaderboard_track" in raw_lb:
        print(f"  PASS  GET /api/organizer/export/leaderboard?track=research -> 200 (csv bytes={len(raw_lb)})")
    else:
        print(f"  SKIP  export/leaderboard -> {code}")
    _, _ = req_json(
        "PATCH",
        "/api/organizer/settings/evaluation-window",
        {"evaluation_open": True},
        token=token,
    )

    code, judges_l = req_json("GET", "/api/organizer/judges", token=token)
    jids = [j["id"] for j in (judges_l if isinstance(judges_l, list) else []) if j.get("role") == "judge"][:2]
    if len(jids) >= 2:
        code, _ = req_json(
            "POST",
            "/api/organizer/messages",
            {
                "title": "Smoke message",
                "content": "Hello from smoke test",
                "priority": "info",
                "user_ids": jids,
            },
            token=token,
        )
        if code in (200, 201):
            print(f"  PASS  POST /api/organizer/messages -> {code}")
        else:
            print(f"  SKIP  POST /api/organizer/messages -> {code} (messages table missing?)")
    else:
        print("  SKIP  messages (need >=2 judges in DB)")

    print("\n=== Smoke tests finished ===")


if __name__ == "__main__":
    main()
