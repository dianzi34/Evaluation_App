#!/usr/bin/env python3
"""
Full API test: Auth, Judge (me/checkin/tasks/posters/evaluation), Organizer (judges/posters/assignments/progress/leaderboard/settings/export).
Run from project root; backend must be on port 8000. Ensure test data exists (run create_test_data.py from backend/).
"""
import json
import sys
import urllib.request
import urllib.error

BASE = "http://localhost:8000"
PASSWORD = "1234"


def req(method, path, body=None, token=None, raw=False):
    url = f"{BASE}{path}"
    headers = {"Content-Type": "application/json"}
    if token:
        headers["Authorization"] = f"Bearer {token}"
    data = json.dumps(body).encode() if body is not None and body != {} else None
    r = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(r, timeout=15) as res:
            raw_bytes = res.read()
            if raw:
                return res.getcode(), raw_bytes
            text = raw_bytes.decode()
            return res.getcode(), json.loads(text) if text.strip() else {}
    except urllib.error.HTTPError as e:
        body_bytes = e.read()
        text = body_bytes.decode() if body_bytes else ""
        return e.code, json.loads(text) if text.strip() else {"detail": str(e)}


def main():
    failed = []

    # ---- 1. Health ----
    print("========== 1. Health ==========")
    code, data = req("GET", "/api/health")
    if code != 200:
        print("FAIL:", code, data)
        failed.append("health")
    else:
        print("OK", data)
    print()

    # ---- 2. Organizer login ----
    print("========== 2. Organizer login ==========")
    code, data = req("POST", "/api/auth/login", {"email": "organizer@university.edu", "password": PASSWORD})
    if code != 200:
        print("FAIL:", code, data)
        failed.append("organizer login")
        sys.exit(1)
    org_token = data.get("access_token", "")
    print("OK, role:", data.get("role"))
    print()

    # ---- 3. Organizer: judges, posters, stats ----
    print("========== 3. GET judges (organizer) ==========")
    code, judges = req("GET", "/api/organizer/judges", None, org_token)
    if code != 200:
        print("FAIL:", code, judges)
        failed.append("GET judges")
    else:
        print("OK, count:", len(judges))
        judge_ids = [j["id"] for j in judges if j.get("role") == "judge"][:5]
        print("  judge ids (first 5):", judge_ids)
    print()

    print("========== 4. PATCH judges check-in (organizer) ==========")
    for jid in judge_ids[:5]:
        code, _ = req("PATCH", f"/api/organizer/judges/{jid}", {"is_available_for_event": True}, org_token)
        if code != 200:
            print("FAIL PATCH judge", jid, code)
            failed.append("PATCH judge checkin")
    print("OK set 5 judges checked in")
    print()

    print("========== 5. GET posters ==========")
    code, posters = req("GET", "/api/organizer/posters", None, org_token)
    if code != 200:
        print("FAIL:", code, posters)
        failed.append("GET posters")
    else:
        print("OK, count:", len(posters))
        poster_ids = [p["id"] for p in posters]
    print()

    print("========== 6. GET assignment stats ==========")
    code, stats = req("GET", "/api/organizer/assignments/stats", None, org_token)
    if code != 200:
        print("FAIL:", code, stats)
        failed.append("assignments/stats")
    else:
        print("OK", stats)
    print()

    # ---- 7. Evaluation window ----
    print("========== 7. GET/PATCH evaluation window ==========")
    code, ew = req("GET", "/api/organizer/settings/evaluation-window", None, org_token)
    if code != 200:
        print("FAIL GET evaluation window:", code, ew)
        failed.append("GET evaluation-window")
    else:
        print("OK evaluation_open:", ew.get("evaluation_open"))
    code, ew2 = req("PATCH", "/api/organizer/settings/evaluation-window", {"evaluation_open": True}, org_token)
    if code != 200:
        print("FAIL PATCH evaluation window:", code, ew2)
        failed.append("PATCH evaluation-window")
    else:
        print("OK set evaluation_open=True")
    print()

    # ---- 8. Generate assignments ----
    print("========== 8. POST assignments/generate ==========")
    code, gen = req("POST", "/api/organizer/assignments/generate", None, org_token)
    if code != 200:
        print("FAIL:", code, gen)
        failed.append("assignments/generate")
    else:
        print("OK", gen)
    print()

    print("========== 9. GET assignments ==========")
    code, assignments = req("GET", "/api/organizer/assignments", None, org_token)
    if code != 200:
        print("FAIL:", code, assignments)
        failed.append("GET assignments")
    else:
        print("OK, count:", len(assignments))
    print()

    print("========== 10. POST assignments/confirm ==========")
    code, conf = req("POST", "/api/organizer/assignments/confirm", None, org_token)
    if code != 200:
        print("FAIL:", code, conf)
        failed.append("assignments/confirm")
    else:
        print("OK", conf)
    print()

    # ---- 11. Judge login ----
    print("========== 11. Judge login ==========")
    code, data = req("POST", "/api/auth/login", {"email": "ExternalJudge1@gmail.com", "password": PASSWORD})
    if code != 200:
        print("FAIL:", code, data)
        failed.append("judge login")
        judge_token = None
    else:
        judge_token = data.get("access_token", "")
        print("OK")
    print()

    if not judge_token:
        print("Skipping judge tests (no token)")
    else:
        # ---- 12. Judge me, checkin, me again ----
        print("========== 12. GET /judge/me ==========")
        code, me = req("GET", "/api/judge/me", None, judge_token)
        if code != 200:
            print("FAIL:", code, me)
            failed.append("GET judge/me")
        else:
            print("OK is_available_for_event:", me.get("is_available_for_event"))
        print()

        print("========== 13. POST /judge/checkin ==========")
        code, checkin = req("POST", "/api/judge/checkin", None, judge_token)
        if code != 200:
            print("FAIL:", code, checkin)
            failed.append("POST judge/checkin")
        else:
            print("OK")
        print()

        print("========== 14. GET /judge/me again ==========")
        code, me2 = req("GET", "/api/judge/me", None, judge_token)
        if code != 200:
            print("FAIL:", code, me2)
        else:
            print("OK is_available_for_event:", me2.get("is_available_for_event"))
        print()

        print("========== 15. GET /judge/tasks/summary ==========")
        code, summary = req("GET", "/api/judge/tasks/summary", None, judge_token)
        if code != 200:
            print("FAIL:", code, summary)
            failed.append("GET judge/tasks/summary")
        else:
            print("OK", summary)
        print()

        print("========== 16. GET /judge/posters ==========")
        code, my_posters = req("GET", "/api/judge/posters", None, judge_token)
        if code != 200:
            print("FAIL:", code, my_posters)
            failed.append("GET judge/posters")
        else:
            print("OK, count:", len(my_posters))
            if my_posters:
                first_poster_id = my_posters[0]["id"]
        print()

        # ---- 17. GET evaluation (null), draft, submit (use a pending poster) ----
        pending_ids = [p["poster_id"] for p in summary.get("pending", [])]
        if my_posters and pending_ids:
            pid = pending_ids[0]
            print("========== 17. GET/POST evaluation (poster", pid, ") ==========")
            code, ev = req("GET", f"/api/judge/evaluations/{pid}", None, judge_token)
            print("  GET evaluation:", code, "body type:", type(ev).__name__ if ev is not None else "NoneType")
            body = {"criteria1": 4, "criteria2": 3, "criteria3": 5, "comments": "Good"}
            code, _ = req("POST", f"/api/judge/evaluations/{pid}/draft", body, judge_token)
            if code != 200:
                print("FAIL draft:", code)
                failed.append("POST draft")
            else:
                print("  POST draft OK")
            code, sub = req("POST", f"/api/judge/evaluations/{pid}/submit", body, judge_token)
            if code != 200:
                print("FAIL submit:", code, sub)
                failed.append("POST submit")
            else:
                print("  POST submit OK, submitted_at:", sub.get("submitted_at") is not None)
            print()
        else:
            print("========== 17. GET/POST evaluation ==========")
            print("  SKIP (no pending posters for this judge)")
            print()

    # ---- 18. Organizer progress & leaderboard ----
    print("========== 18. GET progress ==========")
    code, progress = req("GET", "/api/organizer/progress", None, org_token)
    if code != 200:
        print("FAIL:", code, progress)
        failed.append("GET progress")
    else:
        print("OK, count:", len(progress))
        if progress:
            print("  first:", progress[0])
    print()

    print("========== 19. Close scoring window (unlock official leaderboard) ==========")
    code, _ = req("PATCH", "/api/organizer/settings/evaluation-window", {"evaluation_open": False}, org_token)
    if code != 200:
        print("FAIL PATCH close window:", code)
        failed.append("PATCH close evaluation window")
    print()

    print("========== 20. GET leaderboard (after window closed) ==========")
    code, leaderboard = req("GET", "/api/organizer/leaderboard?track=research", None, org_token)
    if code != 200:
        print("FAIL:", code, leaderboard)
        failed.append("GET leaderboard")
    else:
        print("OK, count:", len(leaderboard))
    print()

    # ---- 21. Scoring window still closed -> 403 on judge submit ----
    print("========== 21. Judge submit -> 403 (window closed) ==========")
    if judge_token and my_posters:
        pid2 = my_posters[1]["id"] if len(my_posters) > 1 else my_posters[0]["id"]
        code, r = req("POST", f"/api/judge/evaluations/{pid2}/submit", {"criteria1": 3, "criteria2": 3, "criteria3": 3}, judge_token)
        if code != 403:
            print("Expected 403, got:", code, r)
            failed.append("403 when window closed")
        else:
            print("OK got 403 as expected, detail:", r.get("detail"))
    else:
        print("  SKIP (no judge posters)")
    code, _ = req("PATCH", "/api/organizer/settings/evaluation-window", {"evaluation_open": True}, org_token)
    print("  Re-opened window")
    print()

    # ---- 22. Export (CSV) [optional - may not be implemented] ----
    print("========== 22. Export evaluations (CSV) ==========")
    code, raw_ev = req("GET", "/api/organizer/export/evaluations", None, org_token, raw=True)
    if code == 200:
        size = len(raw_ev) if isinstance(raw_ev, bytes) else 0
        print("OK CSV size:", size)
    elif code == 404:
        print("SKIP (export not implemented, 404)")
    else:
        print("FAIL:", code)
        failed.append("export evaluations")
    print()

    # Summary
    print("========== Summary ==========")
    if failed:
        print("FAILED:", failed)
        sys.exit(1)
    print("All checks passed.")
    sys.exit(0)


if __name__ == "__main__":
    main()
