"""In-app messages: organizer create → judge unread → read."""

from __future__ import annotations

from app.models.user import User, UserRole, JudgeType
from tests.conftest import hash_password


def _seed_org_and_two_judges(db_session):
    hp = hash_password()
    db_session.add(
        User(
            email="org@example.com",
            name="O",
            hashed_password=hp,
            role=UserRole.ORGANIZER,
            is_active=True,
        )
    )
    for i, jt in enumerate([JudgeType.EXTERNAL, JudgeType.STUDENT]):
        db_session.add(
            User(
                email=f"j{i}@example.com",
                name=f"J{i}",
                hashed_password=hp,
                role=UserRole.JUDGE,
                judge_type=jt,
                is_active=True,
                judge_role="regular",
                account_status="assigned",
            )
        )
    db_session.commit()


def test_messages_flow(client, db_session):
    _seed_org_and_two_judges(db_session)
    users = db_session.query(User).filter(User.role == UserRole.JUDGE).order_by(User.id).all()
    assert len(users) == 2
    j1_id, j2_id = users[0].id, users[1].id

    o_tok = client.post(
        "/api/auth/login",
        json={"email": "org@example.com", "password": "1234"},
    ).json()["access_token"]
    oh = {"Authorization": f"Bearer {o_tok}"}

    cr = client.post(
        "/api/organizer/messages",
        headers=oh,
        json={
            "title": "Hello",
            "content": "Please finish scoring.",
            "priority": "info",
            "user_ids": [j1_id, j2_id],
        },
    )
    assert cr.status_code == 201, cr.text

    j1_tok = client.post(
        "/api/auth/login",
        json={"email": "j0@example.com", "password": "1234"},
    ).json()["access_token"]
    j1h = {"Authorization": f"Bearer {j1_tok}"}

    uc = client.get("/api/judge/messages/unread-count", headers=j1h)
    assert uc.status_code == 200
    assert uc.json()["count"] == 1

    lst = client.get("/api/judge/messages", headers=j1h)
    assert lst.status_code == 200
    items = lst.json()
    assert len(items) == 1
    rid = items[0]["receipt_id"]

    mr = client.post(f"/api/judge/messages/{rid}/read", headers=j1h)
    assert mr.status_code == 200
    assert client.get("/api/judge/messages/unread-count", headers=j1h).json()["count"] == 0

    lr = client.get("/api/organizer/messages", headers=oh)
    assert lr.status_code == 200
    assert lr.json()[0]["read_count"] >= 1
