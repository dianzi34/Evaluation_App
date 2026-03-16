from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Enum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum
from app.core.database import Base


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


class Poster(Base):
    __tablename__ = "posters"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    category = Column(Enum(PosterCategory, values_callable=lambda x: [e.value for e in x]), nullable=False)
    student_name = Column(String, nullable=False)
    qr_code = Column(String, unique=True, nullable=True)  # Optional for now
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    evaluations = relationship("Evaluation", back_populates="poster")
    assignments = relationship("Assignment", back_populates="poster")

