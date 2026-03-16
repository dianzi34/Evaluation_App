from pydantic import BaseModel, EmailStr
from datetime import datetime
from app.models.user import UserRole, JudgeType


class UserBase(BaseModel):
    email: EmailStr
    name: str
    role: UserRole
    judge_type: JudgeType | None = None


class UserCreate(UserBase):
    password: str


class User(UserBase):
    id: int
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True

