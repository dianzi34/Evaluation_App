from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Enum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum
from app.core.database import Base


# Kept for script backwards-compatibility only; no longer enforced on the DB column.
class PosterCategory(str, enum.Enum):
    AI = "AI"
    WEB_DEVELOPMENT = "Web Development"
    MOBILE_APP = "Mobile App"
    DATA_SCIENCE = "Data Science"
    CYBERSECURITY = "Cybersecurity"
    GAME_DEVELOPMENT = "Game Development"
    UX_UI = "UX/UI Design"
    RESEARCH_CAPSTONE = "Research/Capstone"
    OTHER = "Other"


class LeaderboardTrack(str, enum.Enum):
    """Award track (PRD): research vs discovery_seeds (Discovery + Seeds prizes)."""
    RESEARCH = "research"
    DISCOVERY_SEEDS = "discovery_seeds"


class Poster(Base):
    __tablename__ = "posters"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    category = Column(String, nullable=False)
    leaderboard_track = Column(
        Enum(LeaderboardTrack, values_callable=lambda x: [e.value for e in x], native_enum=False),
        nullable=False,
        default=LeaderboardTrack.RESEARCH,
    )
    external_slots = Column(Integer, nullable=False, default=3)
    student_slots = Column(Integer, nullable=False, default=2)
    student_name = Column(String, nullable=False)
    instructor = Column(String, nullable=True)
    qr_code = Column(String, unique=True, nullable=True)  # Optional for now
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    evaluations = relationship("Evaluation", back_populates="poster")
    assignments = relationship("Assignment", back_populates="poster")

