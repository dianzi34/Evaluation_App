from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import create_access_token
from app.models.user import User
from app.models.poster import Poster
from app.models.event_setting import EventSetting
from app.services.prd_allocation import (
    phase1_assign_for_judge,
    sync_computed_activity_fields,
    try_assign_gap_for_late_checkin,
)
from app.utils.pool_account import parse_pool_account_number

router = APIRouter()


class CheckinRequest(BaseModel):
    name: str
    phone: str
    personal_email: str | None = None


@router.post("/checkin")
def checkin(request: CheckinRequest, db: Session = Depends(get_db)):
    """公开签到：从评委池领号（judgeXX@showcase.local），无需选择类型。

    无池号时由管理员扩 seed 或手动建评委 + 手动分配。
    """
    phone = request.phone.strip()
    existing = (
        db.query(User)
        .filter(User.checkin_phone == phone, User.account_status == "assigned")
        .first()
    )
    if existing:
        existing.token_version = (existing.token_version or 0) + 1
        db.commit()
        token = create_access_token(
            data={"sub": str(existing.id), "role": "judge"},
            token_version=existing.token_version,
            expires_delta=timedelta(hours=4),
        )
        return {"qr_url": f"/qr-login?token={token}", "judge_name": existing.name}

    user = (
        db.query(User)
        .filter(
            User.account_status == "available",
            User.judge_type == "external",
            or_(User.judge_role == "regular", User.judge_role.is_(None)),
        )
        .order_by(User.account_number.asc().nulls_last(), User.id.asc())
        .with_for_update()
        .first()
    )
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="评委账号池已耗尽，请联系工作人员",
        )

    user.account_status = "assigned"
    if user.account_number is None:
        user.account_number = parse_pool_account_number(user.email)
    user.name = request.name.strip()
    user.checkin_phone = phone
    if request.personal_email:
        user.checkin_personal_email = request.personal_email.strip()
    user.token_version = (user.token_version or 0) + 1
    user.is_available_for_event = True
    user.checkin_at = datetime.now(timezone.utc)
    user.judge_presence_status = "active"

    es = db.query(EventSetting).filter(EventSetting.id == 1).with_for_update().first()
    if es is None:
        es = EventSetting(id=1, evaluation_open=True)
        db.add(es)
        db.flush()
        db.refresh(es)

    total_posters = db.query(Poster).count()
    sync_computed_activity_fields(es, total_posters)

    if es is not None:
        phase1_assign_for_judge(db, user, es)
        if es.phase2_triggered_at is not None:
            try_assign_gap_for_late_checkin(db, user, es)

    db.commit()
    db.refresh(user)

    token = create_access_token(
        data={"sub": str(user.id), "role": "judge"},
        token_version=user.token_version,
        expires_delta=timedelta(hours=4),
    )

    return {"qr_url": f"/qr-login?token={token}", "judge_name": user.name}
