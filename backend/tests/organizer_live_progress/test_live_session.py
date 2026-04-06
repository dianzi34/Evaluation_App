"""Live Monitor clock: GET/POST /settings/live-session/*."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from app.models.event_setting import EventSetting
from tests.conftest import seed_minimal_event


def _org_headers(client):
    r = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_live_session_idle_start_running_noop_reset(client, db_session):
    seed_minimal_event(db_session)
    h = _org_headers(client)

    g = client.get("/api/organizer/settings/live-session", headers=h)
    assert g.status_code == 200
    idle = g.json()
    assert idle["phase"] == "idle"
    assert idle["started_at"] is None
    assert idle["ends_at"] is None
    assert idle["duration_seconds"] == 10800

    s = client.post("/api/organizer/settings/live-session/start", headers=h)
    assert s.status_code == 200
    body = s.json()
    assert body["phase"] == "running"
    assert body["started_at"] is not None
    assert body["ends_at"] is not None
    assert body["unchanged"] is False

    s2 = client.post("/api/organizer/settings/live-session/start", headers=h)
    assert s2.status_code == 200
    assert s2.json()["phase"] == "running"
    assert s2.json()["unchanged"] is True

    rs = client.post("/api/organizer/settings/live-session/reset", headers=h)
    assert rs.status_code == 200
    assert rs.json()["phase"] == "idle"


def test_live_session_ended_then_restart(client, db_session):
    seed_minimal_event(db_session)
    h = _org_headers(client)
    es = db_session.get(EventSetting, 1)
    es.start_time = datetime.now(timezone.utc) - timedelta(hours=4)
    db_session.commit()

    g = client.get("/api/organizer/settings/live-session", headers=h)
    assert g.status_code == 200
    assert g.json()["phase"] == "ended"

    s = client.post("/api/organizer/settings/live-session/start", headers=h)
    assert s.status_code == 200
    assert s.json()["phase"] == "running"
    assert s.json()["unchanged"] is False
