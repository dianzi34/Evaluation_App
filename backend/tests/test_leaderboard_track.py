"""Leaderboard: required track + eligibility + sort order."""

from __future__ import annotations

from datetime import datetime, timezone

from tests.conftest import hash_password, seed_minimal_event

from app.models.evaluation import Evaluation
from app.models.event_setting import EventSetting
from app.models.poster import Poster
from app.models.user import User, UserRole, JudgeType


def _seed_two_posters_two_evals(db_session, min_e: int = 2, min_s: int = 2):
    """Two research-track posters: one with enough scores (eligible), one without."""
    seed_minimal_event(db_session)
    es = db_session.query(EventSetting).filter(EventSetting.id == 1).first()
    if es:
        es.min_external_per_poster = min_e
        es.min_student_per_poster = min_s
    db_session.commit()

    posters = db_session.query(Poster).order_by(Poster.id).all()
    assert len(posters) >= 2
    p_elig, p_not = posters[0], posters[1]

    judges: list[User] = []
    for i in range(3):
        judges.append(
            User(
                email=f"ext{i}@t.com",
                name=f"E{i}",
                hashed_password=hash_password(),
                role=UserRole.JUDGE,
                judge_type=JudgeType.EXTERNAL,
                is_active=True,
            )
        )
    for i in range(2):
        judges.append(
            User(
                email=f"stu{i}@t.com",
                name=f"S{i}",
                hashed_password=hash_password(),
                role=UserRole.JUDGE,
                judge_type=JudgeType.STUDENT,
                is_active=True,
            )
        )
    for j in judges:
        db_session.add(j)
    db_session.commit()

    now = datetime.now(timezone.utc)

    def add_ev(poster_id: int, judge: User, c1: int, c2: int, c3: int):
        db_session.add(
            Evaluation(
                poster_id=poster_id,
                judge_id=judge.id,
                criteria1=c1,
                criteria2=c2,
                criteria3=c3,
                comments="x",
                submitted_at=now,
                first_submitted_at=now,
                last_submitted_at=now,
                submission_version=1,
            )
        )

    for j in judges[:3]:
        add_ev(p_elig.id, j, 4, 4, 4)
    for j in judges[3:5]:
        add_ev(p_elig.id, j, 3, 3, 3)
    add_ev(p_not.id, judges[0], 5, 5, 5)
    db_session.commit()


def test_leaderboard_requires_track(client, db_session):
    seed_minimal_event(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    assert ro.status_code == 200
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.get("/api/organizer/leaderboard", headers=h)
    assert r.status_code == 422


def test_leaderboard_research_sorts_eligible_first(client, db_session):
    _seed_two_posters_two_evals(db_session, min_e=2, min_s=2)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.get("/api/organizer/leaderboard?track=research", headers=h)
    assert r.status_code == 200
    rows = r.json()
    assert len(rows) == 2
    assert rows[0]["is_eligible"] is True
    assert rows[1]["is_eligible"] is False
    assert rows[0]["overall_score"] >= rows[1]["overall_score"]


def test_leaderboard_discovery_seeds_empty_when_only_research_posters(client, db_session):
    _seed_two_posters_two_evals(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.get("/api/organizer/leaderboard?track=discovery_seeds", headers=h)
    assert r.status_code == 200
    assert r.json() == []


def test_export_leaderboard_csv_matches_json(client, db_session):
    _seed_two_posters_two_evals(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    rj = client.get("/api/organizer/leaderboard?track=research", headers=h)
    rc = client.get("/api/organizer/export/leaderboard?track=research", headers=h)
    assert rj.status_code == 200
    assert rc.status_code == 200
    assert "leaderboard_track" in rc.text
    assert "research" in rc.text
    rows = rj.json()
    assert str(rows[0]["rank"]) in rc.text
    assert rows[0]["title"] in rc.text
