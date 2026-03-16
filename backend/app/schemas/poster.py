from pydantic import BaseModel
from datetime import datetime


class PosterBase(BaseModel):
    title: str
    category: str
    student_name: str


class PosterCreate(PosterBase):
    pass


class PosterUpdate(BaseModel):
    title: str | None = None
    category: str | None = None
    student_name: str | None = None


class Poster(PosterBase):
    id: int
    # qr_code is optional in the DB model (nullable=True), so allow None here
    qr_code: str | None = None
    created_at: datetime

    class Config:
        from_attributes = True

