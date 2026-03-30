"""Pytest fixtures: in-memory SQLite, schema create_all, minimal seed helpers."""

from __future__ import annotations

import os
import uuid

# Load test env before any app module imports DATABASE_URL
os.environ.setdefault("DATABASE_URL", "sqlite:///:memory:")
os.environ.setdefault("SECRET_KEY", "test-secret-key-test-secret-key-12")

import bcrypt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

import app.models  # noqa: F401 — register all models on Base.metadata

from app.core.database import Base, engine, get_db, SessionLocal
from app.models.event_setting import EventSetting
from app.models.poster import Poster, PosterCategory, LeaderboardTrack
from app.models.user import User, UserRole, JudgeType
from app.utils.pool_account import parse_pool_account_number
from main import app


def hash_password(pw: str = "1234") -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


@pytest.fixture(scope="function")
def db_session() -> Session:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
        Base.metadata.drop_all(bind=engine)


@pytest.fixture(scope="function")
def client(db_session: Session) -> TestClient:
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def seed_minimal_event(db: Session) -> None:
    """Organizer + 2 posters + event_settings row + one pool external judge."""
    hp = hash_password()
    org = User(
        email="organizer@example.com",
        name="Org",
        hashed_password=hp,
        role=UserRole.ORGANIZER,
        is_active=True,
    )
    db.add(org)
    for i in range(2):
        db.add(
            Poster(
                title=f"P{i+1}",
                category=PosterCategory.OTHER,
                student_name=f"S{i}",
                leaderboard_track=LeaderboardTrack.RESEARCH,
                qr_code=str(uuid.uuid4()),
            )
        )
    db.add(
        EventSetting(
            id=1,
            evaluation_open=True,
            confirmed_external=10,
            confirmed_student=10,
            target_external_per_poster=3,
            target_student_per_poster=2,
            arrival_buffer=0.9,
            arrival_threshold=0.8,
        )
    )
    ext_email = "externalJudge01@showcase.local"
    db.add(
        User(
            email=ext_email,
            name="Pool Ext 01",
            hashed_password=hp,
            role=UserRole.JUDGE,
            judge_type=JudgeType.EXTERNAL,
            is_active=True,
            judge_role="regular",
            account_status="available",
            token_version=0,
            account_number=parse_pool_account_number(ext_email),
            is_available_for_event=False,
        )
    )
    db.commit()
