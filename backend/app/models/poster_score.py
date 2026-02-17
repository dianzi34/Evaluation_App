from sqlalchemy import Column, Integer, Float, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.core.database import Base


class PosterScore(Base):
    """Store calculated overall scores for leaderboard"""
    __tablename__ = "poster_scores"

    id = Column(Integer, primary_key=True, index=True)
    poster_id = Column(Integer, ForeignKey("posters.id"), unique=True, nullable=False)
    
    # Average scores by judge type
    external_avg_score = Column(Float, nullable=True)  # Average from external judges
    student_avg_score = Column(Float, nullable=True)   # Average from student judges
    
    # Weighted overall score: 60% external + 40% student
    overall_score = Column(Float, nullable=True)
    
    # Counts for verification
    external_count = Column(Integer, default=0)  # Number of external judge evaluations
    student_count = Column(Integer, default=0)    # Number of student judge evaluations
    
    # Last calculation time
    calculated_at = Column(DateTime(timezone=True), server_default=func.now(), onupdate=func.now())

    # Relationships
    poster = relationship("Poster", backref="score")

