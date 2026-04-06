"""GET /organizer/monitor/assignment-phase."""

from tests.conftest import seed_minimal_event


def test_assignment_phase_stage1_low_arrival(client, db_session):
    seed_minimal_event(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    assert ro.status_code == 200
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}

    r = client.get("/api/organizer/monitor/assignment-phase", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["assignment_phase"] == 1
    assert body["phase2_triggered_at"] is None
    assert body["suggest_trigger_phase2"] is False
    assert "threshold" in body["suggest_reason"].lower() or "Wait" in body["suggest_reason"]


def test_assignment_phase_after_phase2(client, db_session):
    seed_minimal_event(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    client.post("/api/organizer/phase2/trigger", headers=h)

    r = client.get("/api/organizer/monitor/assignment-phase", headers=h)
    assert r.status_code == 200
    body = r.json()
    assert body["assignment_phase"] == 2
    assert body["phase2_triggered_at"] is not None
    assert body["suggest_trigger_phase2"] is False
