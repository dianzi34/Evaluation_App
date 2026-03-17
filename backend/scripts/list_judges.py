#!/usr/bin/env python3
"""List all judges in the database. Run from backend dir: python scripts/list_judges.py"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

from app.core.database import SessionLocal
from app.models.user import User, UserRole

def main():
    db = SessionLocal()
    try:
        judges = db.query(User).filter(User.role == UserRole.JUDGE).order_by(User.id).all()
        print(f"Total judges in DB: {len(judges)}\n")
        for j in judges:
            print(f"  id={j.id}  email={j.email!r}  name={j.name!r}  judge_type={getattr(j.judge_type, 'value', j.judge_type)}")
    finally:
        db.close()

if __name__ == "__main__":
    main()
