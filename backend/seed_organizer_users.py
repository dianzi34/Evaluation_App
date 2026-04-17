"""
Seed script: create organizer_users rows for the 9 named organizers + shared account.

Run from backend/ directory with venv activated:
    python seed_organizer_users.py

Default password for all accounts: 1234
"""
import sys
import os

sys.path.insert(0, os.path.dirname(__file__))

from app.core.database import SessionLocal
from app.core.security import get_password_hash
from app.models.user import User, UserRole
from app.models.organizer_user import OrganizerUser

DEFAULT_PASSWORD = "1234"

NAMED_ACCOUNTS = [
    ("tehmina", "Tehmina"),
    ("akram", "Akram"),
    ("bopang", "Bopang"),
    ("tori", "Tori"),
    ("lama", "Lama"),
    ("jianing", "Jianing"),
    ("mingrui", "Mingrui"),
    ("xinyu", "Xinyu"),
    ("ilmi", "Ilmi"),
]


def seed():
    db = SessionLocal()
    try:
        password_hash = get_password_hash(DEFAULT_PASSWORD)

        # --- Shared organizer account ---
        shared_user = (
            db.query(User)
            .filter(User.role == UserRole.ORGANIZER)
            .first()
        )
        if shared_user is None:
            print("ERROR: No existing organizer user found in users table. Run migrations and seed base data first.")
            return

        existing = db.query(OrganizerUser).filter(OrganizerUser.username == "organizer").first()
        if existing:
            print("Shared 'organizer' account already exists, skipping.")
        else:
            db.add(OrganizerUser(
                username="organizer",
                display_name="Organizer",
                password_hash=password_hash,
                user_id=shared_user.id,
            ))
            print(f"Created organizer_users row for shared account (user_id={shared_user.id})")

        # --- Named accounts ---
        for username, display_name in NAMED_ACCOUNTS:
            existing_org = db.query(OrganizerUser).filter(OrganizerUser.username == username).first()
            if existing_org:
                print(f"  {username}: already exists, skipping.")
                continue

            email = f"{username}@organizer.local"
            user = db.query(User).filter(User.email == email).first()
            if user is None:
                user = User(
                    email=email,
                    hashed_password=get_password_hash(DEFAULT_PASSWORD),
                    name=display_name,
                    role=UserRole.ORGANIZER,
                    is_active=True,
                )
                db.add(user)
                db.flush()  # get user.id before inserting organizer_users row
                print(f"  {username}: created users row (id={user.id})")
            else:
                print(f"  {username}: users row already exists (id={user.id})")

            db.add(OrganizerUser(
                username=username,
                display_name=display_name,
                password_hash=password_hash,
                user_id=user.id,
            ))
            print(f"  {username}: created organizer_users row")

        db.commit()
        print("\nDone. All organizer accounts seeded.")
    except Exception as e:
        db.rollback()
        print(f"ERROR: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    seed()
