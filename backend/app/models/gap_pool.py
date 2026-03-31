from sqlalchemy import Column, Integer, String, DateTime, ForeignKey
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func

from app.core.database import Base


class GapPool(Base):
    __tablename__ = "gap_pool"

    id = Column(Integer, primary_key=True, index=True)
    poster_id = Column(Integer, ForeignKey("posters.id"), nullable=False, index=True)
    slot_type = Column(String(20), nullable=False)  # external | student
    status = Column(String(20), nullable=False)  # free | reserved
    created_at = Column(DateTime(timezone=True), server_default=func.now(), nullable=False)
    reason = Column(String(32), nullable=False)  # phase2_trigger | judge_left

    poster = relationship("Poster")
