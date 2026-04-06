"""GET /organizer/monitor/judges — slot_states and progress from real assignments/evaluations."""

from datetime import datetime, timezone

from app.models.assignment import Assignment
from app.models.evaluation import Evaluation
from app.models.poster import Poster
from app.models.user import User, UserRole
from tests.conftest import seed_minimal_event


def test_monitor_judges_slot_states_and_padding(client, db_session):
    seed_minimal_event(db_session)
    judge = db_session.query(User).filter(User.role == UserRole.JUDGE).first()
    posters = db_session.query(Poster).order_by(Poster.id.asc()).all()
    assert len(posters) >= 2
    p1, p2 = posters[0], posters[1]

    judge.is_available_for_event = True
    judge.checkin_at = datetime.now(timezone.utc)
    db_session.add(
        Assignment(
            poster_id=p1.id,
            judge_id=judge.id,
            slot_type="external",
            is_confirmed=True,
        )
    )
    db_session.add(
        Assignment(
            poster_id=p2.id,
            judge_id=judge.id,
            slot_type="external",
            is_confirmed=True,
        )
    )
    now = datetime.now(timezone.utc)
    db_session.add(
        Evaluation(
            poster_id=p1.id,
            judge_id=judge.id,
            criteria1=4,
            criteria2=4,
            criteria3=4,
            submitted_at=now,
            first_submitted_at=now,
            last_submitted_at=now,
            submission_version=1,
        )
    )
    db_session.commit()

    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    assert ro.status_code == 200
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}

    r = client.get("/api/organizer/monitor/judges", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["meta"]["slot_columns"] >= 8
    row = next(j for j in body["judges"] if j["id"] == judge.id)
    assert row["assigned_count"] == 2
    assert row["done_count"] == 1
    assert row["progress_pct"] == 50
    assert row["slot_states"][0] == "submitted"
    assert row["slot_states"][1] == "in_progress"
    assert row["slot_states"][2] == "not_started"
    assert len(row["slot_states"]) == body["meta"]["slot_columns"]
