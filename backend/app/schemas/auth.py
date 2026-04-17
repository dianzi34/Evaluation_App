from typing import Optional
from pydantic import BaseModel, Field


class LoginRequest(BaseModel):
    # Plain str (not EmailStr): pool / demo accounts use @showcase.local and @livesim.local,
    # which email-validator rejects as reserved TLDs.
    email: str = Field(..., min_length=1, max_length=320)
    password: str


class OrganizerLoginRequest(BaseModel):
    username: str = Field(..., min_length=1, max_length=100)
    password: str


class Token(BaseModel):
    access_token: str
    token_type: str
    user_id: int
    role: str
    username: Optional[str] = None

