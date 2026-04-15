#!/usr/bin/env python3
"""
Seed 50 judge pool accounts for on-site check-in:
  judge01@showcase.local ~ judge50@showcase.local

All accounts: judge_role="regular", account_status="available", token_version=0
Password: 1234 (bcrypt)
Idempotent: skips existing emails.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent.parent))

import bcrypt
from app.core.database import SessionLocal
from app.models.user import User, UserRole
from app.utils.pool_account import parse_pool_account_number

DEFAULT_PASSWORD = "1234"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def seed_pool():
    db = SessionLocal()
    hashed_password = hash_password(DEFAULT_PASSWORD)
    created = 0
    skipped = 0

    accounts = [
        {
            "email": f"judge{i:02d}@showcase.local",
            "name": f"Judge {i:02d}",
            "judge_type": "external",
        }
        for i in range(1, 51)
    ]

    try:
        for acc in accounts:
            existing = db.query(User).filter(User.email == acc["email"]).first()
            if existing:
                skipped += 1
                continue
            user = User(
                email=acc["email"],
                name=acc["name"],
                hashed_password=hashed_password,
                role=UserRole.JUDGE,
                judge_type=acc["judge_type"],
                is_active=True,
                is_available_for_event=False,
                judge_role="regular",
                account_status="available",
                token_version=0,
                account_number=parse_pool_account_number(acc["email"]),
            )
            db.add(user)
            created += 1

        db.commit()
        print(f"Pool accounts — Created: {created} / Skipped: {skipped}")
        print(f"  judges (01-50): {len(accounts)} total")
    except Exception as e:
        db.rollback()
        print(f"Error: {e}")
        import traceback
        traceback.print_exc()
    finally:
        db.close()


if __name__ == "__main__":
    seed_pool()
