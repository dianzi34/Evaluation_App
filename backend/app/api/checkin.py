from datetime import timedelta
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, field_validator
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import create_access_token
from app.models.user import User

router = APIRouter()


class CheckinRequest(BaseModel):
    name: str
    phone: str
    judge_type: str

    @field_validator("judge_type")
    @classmethod
    def validate_judge_type(cls, v: str) -> str:
        if v not in ("external", "student"):
            raise ValueError("judge_type must be 'external' or 'student'")
        return v


@router.post("/checkin")
def checkin(request: CheckinRequest, db: Session = Depends(get_db)):
    """公开签到端点：无需 Bearer token。从账号池分配可用账号，返回 QR login URL。"""
    user = (
        db.query(User)
        .filter(
            User.account_status == "available",
            User.judge_type == request.judge_type,
        )
        .with_for_update()
        .first()
    )
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"{request.judge_type} 类型账号池已耗尽，请联系工作人员",
        )

    user.account_status = "assigned"
    user.checkin_phone = request.phone
    user.token_version = (user.token_version or 0) + 1
    user.is_available_for_event = True
    db.commit()
    db.refresh(user)

    token = create_access_token(
        data={"sub": str(user.id), "role": "judge"},
        token_version=user.token_version,
        expires_delta=timedelta(minutes=15),
    )

    return {"qr_url": f"/qr-login?token={token}", "judge_name": user.name}
