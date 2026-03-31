from sqlalchemy import Column, Integer, Boolean, Float, DateTime
from app.core.database import Base


class EventSetting(Base):
    """Single-row config for the event (id=1): scoring window + PRD activity parameters."""
    __tablename__ = "event_settings"

    id = Column(Integer, primary_key=True, default=1)
    evaluation_open = Column(Boolean, default=True, nullable=False)  # False = admin closed scoring

    start_time = Column(DateTime(timezone=True), nullable=True)
    total_posters = Column(Integer, nullable=True)
    confirmed_external = Column(Integer, nullable=True)
    confirmed_student = Column(Integer, nullable=True)
    target_external_per_poster = Column(Integer, nullable=True)
    target_student_per_poster = Column(Integer, nullable=True)
    arrival_buffer = Column(Float, nullable=True)
    arrival_threshold = Column(Float, nullable=True)
    initial_tasks_external = Column(Integer, nullable=True)
    initial_tasks_student = Column(Integer, nullable=True)
    max_load_external = Column(Integer, nullable=True)
    max_load_student = Column(Integer, nullable=True)
    min_external_per_poster = Column(Integer, nullable=False, default=2)
    min_student_per_poster = Column(Integer, nullable=False, default=2)
    degraded_mode = Column(Boolean, nullable=False, default=False)
    phase2_triggered_at = Column(DateTime(timezone=True), nullable=True)
