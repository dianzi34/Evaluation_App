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
    print()

    # 4. Assignments
    print("--- 4. Assignments ---")
    run("GET /api/organizer/assignments", (200,), lambda: req_json("GET", "/api/organizer/assignments", token=token))
    run("GET /api/organizer/assignments/stats", (200,), lambda: req_json("GET", "/api/organizer/assignments/stats", token=token))
    run("POST /api/organizer/assignments/generate", (200,), lambda: req_json("POST", "/api/organizer/assignments/generate", token=token))
    run("GET /api/organizer/assignments (after generate)", (200,), lambda: req_json("GET", "/api/organizer/assignments", token=token))
    run("POST /api/organizer/assignments/confirm", (200,), lambda: req_json("POST", "/api/organizer/assignments/confirm", token=token))
    code, list_data = req_json("GET", "/api/organizer/assignments", token=token)
    if code == 200 and isinstance(list_data, list) and len(list_data) > 0:
        aid = list_data[0].get("id")
        run("DELETE /api/organizer/assignments/{id}", (204,), lambda: req_json("DELETE", f"/api/organizer/assignments/{aid}", token=token))
    print()

    # 5. Progress & Leaderboard
    print("--- 5. Progress & Leaderboard ---")
    run("GET /api/organizer/progress", (200,), lambda: req_json("GET", "/api/organizer/progress", token=token))
    run("GET /api/organizer/leaderboard", (200,), lambda: req_json("GET", "/api/organizer/leaderboard", token=token))
    run("GET /api/organizer/leaderboard?category=AI", (200,), lambda: req_json("GET", "/api/organizer/leaderboard?category=AI", None, token))

    print("\n=== Smoke tests finished ===")


if __name__ == "__main__":
    main()
