#!/usr/bin/env python3
"""Test assignment APIs: login then call organizer endpoints. Run from project root; backend must be on port 8000."""
import json
import sys
import urllib.request
import urllib.error

BASE = "http://localhost:8000"

def req(method, path, body=None, token=None):
    url = f"{BASE}{path}"
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body else None
    r = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r) as res:
            raw = res.read().decode()
            return res.getcode(), json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as e:
        body = e.read()
        raw = body.decode() if body else ""
        return e.code, json.loads(raw) if raw.strip() else {"detail": str(e)}

def main():
    print("========== 1. Login ==========")
    code, data = req("POST", "/api/auth/login", {"email": "organizer@university.edu", "password": "1234"})
    if code != 200:
        print("Login failed:", code, data)
        sys.exit(1)
    token = data.get("access_token") or ""
    if not token:
        print("No access_token in response:", data)
        sys.exit(1)
    print("Login OK, token length:", len(token))
    print()

    # 2–9: organizer endpoints
    endpoints = [
        ("GET", "/api/organizer/assignments", None),
        ("GET", "/api/organizer/assignments/stats", None),
        ("POST", "/api/organizer/assignments/generate", None),
        ("GET", "/api/organizer/assignments", None),
        ("GET", "/api/organizer/assignments/stats", None),
        ("POST", "/api/organizer/assignments/confirm", None),
        ("POST", "/api/organizer/assignments", {"poster_id": 1, "judge_id": 5}),
    ]
    for method, path, body in endpoints:
        print(f"========== {method} {path} ==========")
        code, data = req(method, path, body, token)
        if "detail" in data and "credentials" in data.get("detail", "").lower():
            print("-> 401 Invalid authentication credentials")
        else:
            print("->", code, data if isinstance(data, dict) and len(str(data)) < 200 else ("OK" if code in (200, 201, 204) else data))
        print()

    # DELETE first assignment
    print("========== DELETE /api/organizer/assignments/{id} ==========")
    code, list_data = req("GET", "/api/organizer/assignments", None, token)
    if code == 200 and isinstance(list_data, list) and len(list_data) > 0:
        first_id = list_data[0].get("id")
        code, _ = req("DELETE", f"/api/organizer/assignments/{first_id}", None, token)
        print("->", code, "No Content" if code == 204 else "body")
    else:
        print("-> No assignment to delete or auth failed")
    print("========== Done ==========")

if __name__ == "__main__":
    main()
