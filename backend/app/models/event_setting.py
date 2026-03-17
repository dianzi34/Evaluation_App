from sqlalchemy import Column, Integer, Boolean
from app.core.database import Base


class EventSetting(Base):
    """Single-row config for the event (e.g. scoring window). id=1 only."""
    __tablename__ = "event_settings"

    id = Column(Integer, primary_key=True, default=1)
    evaluation_open = Column(Boolean, default=True, nullable=False)  # False = admin closed scoring
