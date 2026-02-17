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
    qr_code: str
    created_at: datetime

    class Config:
        from_attributes = True

