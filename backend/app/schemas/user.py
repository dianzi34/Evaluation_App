from pydantic import BaseModel, field_validator
from datetime import datetime
from app.models.user import UserRole, JudgeType, JudgeRole, AccountStatus


def _is_email_like(v: str) -> bool:
    """Accept any string that looks like an email (no strict TLD/domain check)."""
    if not v or not isinstance(v, str):
        return False
    s = v.strip()
    return 1 <= len(s) <= 254 and "@" in s and s.count("@") == 1


class UserBase(BaseModel):
    email: str  # Any email-shaped string (no strict EmailStr to allow e.g. *@showcase.test)
    name: str
    role: UserRole
    judge_type: JudgeType | None = None
    judge_role: str | None = None
    account_status: str | None = None

    @field_validator("email", mode="before")
    @classmethod
    def validate_email_format(cls, v):
        if isinstance(v, str):
            v = v.strip()
        if not _is_email_like(v):
            raise ValueError("Invalid email format")
        return v


class UserCreate(UserBase):
    password: str


class User(UserBase):
    id: int
    is_active: bool = True
    is_available_for_event: bool = False
    token_version: int = 0
    checkin_phone: str | None = None
    account_number: int | None = None
    created_at: datetime | None = None

    class Config:
        from_attributes = True

    @field_validator("role", mode="before")
    @classmethod
    def coerce_role(cls, v):
        if v is None:
            return None
        if hasattr(v, "value"):
            v = v.value
        return UserRole(v) if isinstance(v, str) else v

    @field_validator("judge_type", mode="before")
    @classmethod
    def coerce_judge_type(cls, v):
        if v is None:
            return None
        if hasattr(v, "value"):
            v = v.value
        return JudgeType(v) if isinstance(v, str) else v

