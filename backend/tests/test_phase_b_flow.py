"""Phase B: check-in → QR login → activity/Phase2 → judge submit (SQLite)."""

from __future__ import annotations

from urllib.parse import parse_qs, urlparse

from tests.conftest import seed_minimal_event


def test_checkin_qr_login_and_phase1_assignments(client, db_session):
    seed_minimal_event(db_session)

    r = client.post(
        "/api/checkin",
        json={"name": "Onsite", "phone": "+1", "judge_type": "external"},
    )
    assert r.status_code == 200, r.text
    qr_url = r.json()["qr_url"]
    token = parse_qs(urlparse(qr_url).query)["token"][0]

    r2 = client.get(f"/api/auth/qr-login?token={token}")
    assert r2.status_code == 200, r2.text
    jtok = r2.json()["access_token"]

    rp = client.get("/api/judge/posters", headers={"Authorization": f"Bearer {jtok}"})
    assert rp.status_code == 200
    posters = rp.json()
    assert len(posters) >= 1


def test_phase2_trigger_and_coverage(client, db_session):
    seed_minimal_event(db_session)

    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    assert ro.status_code == 200
    otok = ro.json()["access_token"]
    h = {"Authorization": f"Bearer {otok}"}

    r = client.post("/api/organizer/phase2/trigger", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert "already_triggered" in body
    assert body.get("phase2_triggered_at") is not None

    cov = client.get("/api/organizer/coverage", headers=h)
    assert cov.status_code == 200
    rows = cov.json()
    assert len(rows) == 2
    assert "external_assigned" in rows[0]


def test_export_evaluations_csv(client, db_session):
    seed_minimal_event(db_session)

    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    assert ro.status_code == 200
    otok = ro.json()["access_token"]
    r = client.get(
        "/api/organizer/export/evaluations",
        headers={"Authorization": f"Bearer {otok}"},
    )
    assert r.status_code == 200
    assert "poster_id" in r.text
    assert r.headers.get("content-type", "").startswith("text/csv")


def test_judge_submit_after_phase2_no_crash(client, db_session):
    """Submit evaluation when Phase2 is on; gap fill may or may not add rows."""
    seed_minimal_event(db_session)

    r = client.post(
        "/api/checkin",
        json={"name": "Onsite", "phone": "+1", "judge_type": "external"},
    )
    assert r.status_code == 200
    token = parse_qs(urlparse(r.json()["qr_url"]).query)["token"][0]
    jtok = client.get(f"/api/auth/qr-login?token={token}").json()["access_token"]
    jh = {"Authorization": f"Bearer {jtok}"}

    otok = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    ).json()["access_token"]
    oh = {"Authorization": f"Bearer {otok}"}

    client.post("/api/organizer/phase2/trigger", headers=oh)

    posters = client.get("/api/judge/posters", headers=jh).json()
    pid = posters[0]["id"]

    body = {"criteria1": 3, "criteria2": 4, "criteria3": 3, "comments": "ok"}
    sub = client.post(
        f"/api/judge/evaluations/{pid}/submit",
        headers=jh,
        json=body,
    )
    assert sub.status_code == 200, sub.text
    assert sub.json().get("submission_version", 0) >= 1
