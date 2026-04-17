from datetime import datetime

from pydantic import BaseModel, Field

from app.models.poster import LeaderboardTrack


class PosterBase(BaseModel):
    title: str
    category: str
    student_name: str
    instructor: str | None = None
    leaderboard_track: LeaderboardTrack = Field(
        default=LeaderboardTrack.RESEARCH,
        description="research vs discovery_seeds (Discovery + Seeds awards)",
    )
    external_slots: int = Field(default=3, ge=1)
    student_slots: int = Field(default=0, ge=0)


class PosterCreate(PosterBase):
    pass


class PosterUpdate(BaseModel):
    title: str | None = None
    category: str | None = None
    student_name: str | None = None
    leaderboard_track: LeaderboardTrack | None = None
    external_slots: int | None = Field(default=None, ge=1)
    student_slots: int | None = Field(default=None, ge=1)


class Poster(PosterBase):
    id: int
    # qr_code is optional in the DB model (nullable=True), so allow None here
    qr_code: str | None = None
    created_at: datetime
    bpc_submitted: bool = False

    class Config:
        from_attributes = True

