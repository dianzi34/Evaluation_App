"""GET /organizer/monitor/coverage — single-shot coverage payload."""

from datetime import datetime, timezone

from app.models.assignment import Assignment
from app.models.evaluation import Evaluation
from app.models.poster import Poster
from app.models.user import User, UserRole
from tests.conftest import seed_minimal_event


def test_monitor_coverage_shape_and_matches_seed(client, db_session):
    seed_minimal_event(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    assert ro.status_code == 200
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}

    r = client.get("/api/organizer/monitor/coverage", headers=h)
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["source_meta"]["mode"] == "backend_coverage"
    assert "posters" in body and "judges" in body and "summary" in body
    assert body["summary"]["total_posters"] == 2
    assert body["summary"]["confirmed_external"] == 10
    assert body["summary"]["confirmed_student"] == 10
    assert body["summary"]["pool_external_judges"] == 1
    assert body["summary"]["pool_student_judges"] == 0
    assert len(body["posters"]) == 2
    assert body["gap_pool_count"] == 0
    for p in body["posters"]:
        assert "poster_id" in p and "ej_target" in p and "assigned_judge_ids" in p


def test_monitor_coverage_with_assignment_and_submit(client, db_session):
    seed_minimal_event(db_session)
    judge = db_session.query(User).filter(User.role == UserRole.JUDGE).first()
    poster = db_session.query(Poster).order_by(Poster.id.asc()).first()
    judge.is_available_for_event = True
    db_session.add(
        Assignment(
            poster_id=poster.id,
            judge_id=judge.id,
            slot_type="external",
            is_confirmed=True,
        )
    )
    db_session.commit()

    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}

    r = client.get("/api/organizer/monitor/coverage", headers=h)
    assert r.status_code == 200
    body = r.json()
    row = next(x for x in body["posters"] if x["poster_id"] == poster.id)
    assert row["assigned_judges"] == 1
    assert row["ej_filled"] == 1
    assert row["submitted_count"] == 0
    assert row["status"] == "empty"

    now = datetime.now(timezone.utc)
    db_session.add(
        Evaluation(
            poster_id=poster.id,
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

    r2 = client.get("/api/organizer/monitor/coverage", headers=h)
    body2 = r2.json()
    row2 = next(x for x in body2["posters"] if x["poster_id"] == poster.id)
    assert row2["submitted_count"] == 1
    assert row2["status"] == "complete"
