"""Draft/submit: Research requires criteria2; Discovery+Seeds persists criteria2 as NULL."""

from __future__ import annotations

from tests.conftest import hash_password, seed_minimal_event

from app.models.assignment import Assignment
from app.models.poster import LeaderboardTrack, Poster
from app.models.user import User, UserRole, JudgeType

_JUDGE_EMAIL = "criteria_judge@example.com"


def _add_judge_and_assignment(db_session, poster: Poster):
    judge = User(
        email=_JUDGE_EMAIL,
        name="Criteria Judge",
        hashed_password=hash_password(),
        role=UserRole.JUDGE,
        judge_type=JudgeType.EXTERNAL,
        is_active=True,
    )
    db_session.add(judge)
    db_session.commit()
    db_session.add(
        Assignment(
            poster_id=poster.id,
            judge_id=judge.id,
            slot_type="external",
            is_confirmed=False,
            assignment_type="manual",
        )
    )
    db_session.commit()


def test_discovery_draft_omits_c2_persisted_null(client, db_session):
    seed_minimal_event(db_session)
    poster = db_session.query(Poster).order_by(Poster.id).first()
    poster.leaderboard_track = LeaderboardTrack.DISCOVERY_SEEDS
    db_session.commit()
    _add_judge_and_assignment(db_session, poster)

    ro = client.post(
        "/api/auth/login",
        json={"email": _JUDGE_EMAIL, "password": "1234"},
    )
    assert ro.status_code == 200
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.post(
        f"/api/judge/evaluations/{poster.id}/draft",
        headers=h,
        json={"criteria1": 4, "criteria3": 5, "comments": "x"},
    )
    assert r.status_code == 200, r.text
    g = client.get(f"/api/judge/evaluations/{poster.id}", headers=h)
    assert g.status_code == 200
    body = g.json()
    assert body["poster_leaderboard_track"] == "discovery_seeds"
    ev = body["evaluation"]
    assert ev["criteria2"] is None
    assert ev["criteria1"] == 4
    assert ev["criteria3"] == 5


def test_research_draft_requires_c2(client, db_session):
    seed_minimal_event(db_session)
    poster = db_session.query(Poster).order_by(Poster.id).first()
    assert poster.leaderboard_track == LeaderboardTrack.RESEARCH
    _add_judge_and_assignment(db_session, poster)

    ro = client.post(
        "/api/auth/login",
        json={"email": _JUDGE_EMAIL, "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.post(
        f"/api/judge/evaluations/{poster.id}/draft",
        headers=h,
        json={"criteria1": 4, "criteria3": 5, "comments": "x"},
    )
    assert r.status_code == 422
