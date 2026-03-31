"""Shared helpers for organizer API routes."""

from sqlalchemy.orm import Session

from app.models.event_setting import EventSetting


def get_or_create_event_setting(db: Session) -> EventSetting:
    row = db.query(EventSetting).filter(EventSetting.id == 1).first()
    if not row:
        row = EventSetting(id=1, evaluation_open=True)
        db.add(row)
        db.commit()
        db.refresh(row)
    return row
