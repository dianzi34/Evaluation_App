"""Judge leave → gap_pool: idempotent second call, no duplicate gaps."""

from __future__ import annotations

from app.models.assignment import Assignment
from app.models.gap_pool import GapPool
from app.models.poster import Poster
from app.models.user import User
from tests.conftest import seed_minimal_event


def test_judge_leave_second_call_idempotent(client, db_session):
    seed_minimal_event(db_session)
    pool = (
        db_session.query(User)
        .filter(User.email == "externalJudge01@showcase.local")
        .first()
    )
    assert pool is not None
    pool.account_status = "assigned"
    pool.is_available_for_event = True
    poster = db_session.query(Poster).first()
    assert poster is not None
    db_session.add(
        Assignment(
            poster_id=poster.id,
            judge_id=pool.id,
            slot_type="external",
            assignment_type="auto",
            is_confirmed=False,
        )
    )
    db_session.commit()

    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    assert ro.status_code == 200
    otok = ro.json()["access_token"]
    h = {"Authorization": f"Bearer {otok}"}

    r1 = client.post(f"/api/organizer/judges/{pool.id}/leave", headers=h)
    assert r1.status_code == 200, r1.text
    body1 = r1.json()
    assert body1["gaps_added"] >= 1
    assert body1["assignments_removed"] >= 1
    n_gap = db_session.query(GapPool).count()

    r2 = client.post(f"/api/organizer/judges/{pool.id}/leave", headers=h)
    assert r2.status_code == 200, r2.text
    body2 = r2.json()
    assert body2["gaps_added"] == 0
    assert body2["assignments_removed"] == 0
    assert db_session.query(GapPool).count() == n_gap
