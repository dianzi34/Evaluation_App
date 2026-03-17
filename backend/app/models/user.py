from sqlalchemy import Column, Integer, String, Boolean, DateTime, Enum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
import enum
from app.core.database import Base


class UserRole(str, enum.Enum):
    JUDGE = "judge"
    ORGANIZER = "organizer"


class JudgeType(str, enum.Enum):
    EXTERNAL = "external"
    STUDENT = "student"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    name = Column(String, nullable=False)
    role = Column(Enum(UserRole, values_callable=lambda x: [e.value for e in x]), nullable=False)
    judge_type = Column(Enum(JudgeType, values_callable=lambda x: [e.value for e in x]), nullable=True)  # Only for judges: external or student
    is_active = Column(Boolean, default=True)
    is_available_for_event = Column(Boolean, default=False)  # Check-in: only such judges are included in generate_assignments
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    evaluations = relationship("Evaluation", back_populates="judge")
    assignments = relationship("Assignment", back_populates="judge")

