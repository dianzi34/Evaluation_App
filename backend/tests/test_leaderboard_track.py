"""Leaderboard: required track + eligibility + sort order."""

from __future__ import annotations

from datetime import datetime, timezone

from tests.conftest import hash_password, seed_minimal_event

from app.models.evaluation import Evaluation
from app.models.event_setting import EventSetting
from app.models.poster import LeaderboardTrack, Poster
from app.models.user import User, UserRole, JudgeType


def _close_scoring_window(db_session) -> None:
    """Official leaderboard is only available after the scoring window is closed."""
    es = db_session.query(EventSetting).filter(EventSetting.id == 1).first()
    if es:
        es.evaluation_open = False
    db_session.commit()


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


def test_leaderboard_research_sorted_by_overall_score_desc(client, db_session):
    _seed_two_posters_two_evals(db_session, min_e=2, min_s=2)
    _close_scoring_window(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.get("/api/organizer/leaderboard?track=research", headers=h)
    assert r.status_code == 200
    rows = r.json()
    assert len(rows) == 2
    scores = [row["overall_score"] for row in rows]
    assert scores == sorted(scores, reverse=True)
    assert all("evaluation_count" in row for row in rows)
    assert all("external_evaluation_count" in row for row in rows)
    assert all("student_evaluation_count" in row for row in rows)
    # Eligible poster: 3 external + 2 student evals; other: 1 external only
    by_title = {row["title"]: row for row in rows}
    assert len(by_title) == 2
    elig = max(by_title.values(), key=lambda r: r["evaluation_count"])
    assert elig["external_evaluation_count"] == 3
    assert elig["student_evaluation_count"] == 2
    not_elig = min(by_title.values(), key=lambda r: r["evaluation_count"])
    assert not_elig["external_evaluation_count"] == 1
    assert not_elig["student_evaluation_count"] == 0


def test_leaderboard_discovery_seeds_empty_when_only_research_posters(client, db_session):
    _seed_two_posters_two_evals(db_session)
    _close_scoring_window(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.get("/api/organizer/leaderboard?track=discovery_seeds", headers=h)
    assert r.status_code == 200
    assert r.json() == []


def test_discovery_seeds_formula_uses_half_c1_c3(client, db_session):
    """Discovery: 50% C1 + 50% C3; high C2 must not raise score."""
    seed_minimal_event(db_session)
    poster = db_session.query(Poster).order_by(Poster.id).first()
    poster.leaderboard_track = LeaderboardTrack.DISCOVERY_SEEDS
    judge = User(
        email="extd@t.com",
        name="D",
        hashed_password=hash_password(),
        role=UserRole.JUDGE,
        judge_type=JudgeType.EXTERNAL,
        is_active=True,
    )
    db_session.add(judge)
    db_session.commit()
    now = datetime.now(timezone.utc)
    db_session.add(
        Evaluation(
            poster_id=poster.id,
            judge_id=judge.id,
            criteria1=2,
            criteria2=5,
            criteria3=2,
            comments="x",
            submitted_at=now,
            first_submitted_at=now,
            last_submitted_at=now,
            submission_version=1,
        )
    )
    db_session.commit()
    _close_scoring_window(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.get("/api/organizer/leaderboard?track=discovery_seeds", headers=h)
    assert r.status_code == 200
    rows = r.json()
    assert len(rows) == 1
    # 0.5*2 + 0.5*2 = 2.0 external avg; no students -> 2.0 * 0.7 = 1.4
    assert abs(rows[0]["overall_score"] - 1.4) < 1e-6
    assert rows[0]["evaluation_count"] == 1
    assert rows[0]["external_evaluation_count"] == 1
    assert rows[0]["student_evaluation_count"] == 0


def test_leaderboard_tied_posters_share_rank(client, db_session):
    """Same overall score → same rank (dense ranking: next distinct score is rank+1, e.g. 1, 1, 2)."""
    _seed_two_posters_two_evals(db_session)
    posters = db_session.query(Poster).order_by(Poster.id).all()
    p_elig, p_not = posters[0], posters[1]
    db_session.query(Evaluation).filter(Evaluation.poster_id == p_not.id).delete(synchronize_session=False)
    for ev in db_session.query(Evaluation).filter(Evaluation.poster_id == p_elig.id).all():
        db_session.add(
            Evaluation(
                poster_id=p_not.id,
                judge_id=ev.judge_id,
                criteria1=ev.criteria1,
                criteria2=ev.criteria2,
                criteria3=ev.criteria3,
                comments=ev.comments,
                submitted_at=ev.submitted_at,
                first_submitted_at=ev.first_submitted_at,
                last_submitted_at=ev.last_submitted_at,
                submission_version=ev.submission_version,
            )
        )
    db_session.commit()
    _close_scoring_window(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.get("/api/organizer/leaderboard?track=research", headers=h)
    assert r.status_code == 200
    rows = r.json()
    assert len(rows) == 2
    assert rows[0]["overall_score"] == rows[1]["overall_score"]
    assert rows[0]["rank"] == rows[1]["rank"] == 1


def test_export_leaderboard_csv_matches_json(client, db_session):
    _seed_two_posters_two_evals(db_session)
    _close_scoring_window(db_session)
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


def test_leaderboard_403_while_scoring_window_open(client, db_session):
    _seed_two_posters_two_evals(db_session)
    ro = client.post(
        "/api/auth/login",
        json={"email": "organizer@example.com", "password": "1234"},
    )
    h = {"Authorization": f"Bearer {ro.json()['access_token']}"}
    r = client.get("/api/organizer/leaderboard?track=research", headers=h)
    assert r.status_code == 403
    assert isinstance(r.json().get("detail"), str)
