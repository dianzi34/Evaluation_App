from pydantic import BaseModel, EmailStr
from datetime import datetime
from app.models.user import UserRole


class UserBase(BaseModel):
    email: EmailStr
    name: str
    role: UserRole


class UserCreate(UserBase):
    password: str


class User(UserBase):
    id: int
    is_active: bool
    judge_type: str | None = None  # "external" | "student" for judges
    created_at: datetime

    class Config:
        from_attributes = True

