#!/usr/bin/env python3
"""
Seed realistic scale data for manual Live Monitor / API testing (dev DB only).

Creates (idempotent by email / poster title prefix):
  - 60 posters: title "LiveSim Poster {001..060}" @ livesim.local domain unused; unique qr_code
  - 30 external regular judges (judge_role=regular, account_status=assigned)
  - 20 student regular judges
  - 10 external backup (judge_role=backup)
  - 10 student backup

All judge emails: *@livesim.local — password 1234 (bcrypt).

Organizer Monitor treats ``@livesim.local`` and ``@showcase.local`` judges the same way (``EJP*`` / ``SJP*`` labels); this script is for bulk posters + judges, ``seed_account_pool.py`` is for on-site check-in pool accounts.

Optional: updates event_settings row id=1 confirmed_external=30, confirmed_student=20
  when --sync-event-settings is passed (helps assignment-phase thresholds).

Usage:
  cd backend && python scripts/organizer_live_progress_demo/seed_live_scale_demo.py
  python scripts/organizer_live_progress_demo/seed_live_scale_demo.py --reset
  python scripts/organizer_live_progress_demo/seed_live_scale_demo.py --refresh
  python scripts/organizer_live_progress_demo/seed_live_scale_demo.py --sync-event-settings

Requires DATABASE_URL (or default in app config). Do not run against production without intent.

PostgreSQL note: ``id`` is SERIAL (a sequence). Deleting poster rows does **not** rewind the
sequence, so new inserts can jump (e.g. 7–66 missing) unless the sequence is realigned.
``reset_livesim`` calls ``sync_posters_id_sequence`` so the next ``id`` is ``MAX(id)+1`` on Postgres.
SQLite is unchanged (autoincrement behaves differently).
"""
from __future__ import annotations

import argparse
import sys
import uuid
from pathlib import Path

_BACKEND_ROOT = Path(__file__).resolve().parent.parent.parent
sys.path.insert(0, str(_BACKEND_ROOT))

import bcrypt  # noqa: E402
from sqlalchemy import or_, text  # noqa: E402

from app.core.database import SessionLocal  # noqa: E402
from app.models.assignment import Assignment, AssignmentHistory  # noqa: E402
from app.models.evaluation import Evaluation  # noqa: E402
from app.models.event_setting import EventSetting  # noqa: E402
from app.models.gap_pool import GapPool  # noqa: E402
from app.models.in_app_message import InAppMessage, MessageReceipt  # noqa: E402
from app.models.poster import LeaderboardTrack, Poster, PosterCategory  # noqa: E402
from app.models.poster_score import PosterScore  # noqa: E402
from app.models.user import JudgeType, User, UserRole  # noqa: E402

DEFAULT_PASSWORD = "1234"
POSTER_TITLE_PREFIX = "LiveSim Poster "
EMAIL_DOMAIN = "livesim.local"
CATEGORIES = list(PosterCategory)


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def sync_posters_id_sequence(db) -> None:
    """Align Postgres ``posters`` sequence with MAX(id) so the next INSERT uses MAX(id)+1.

    Deleting rows does not rewind SERIAL; this fixes gaps after bulk deletes (dev). No-op on SQLite.
    """
    bind = db.get_bind()
    if bind.dialect.name != "postgresql":
        return
    db.execute(
        text(
            "SELECT setval(pg_get_serial_sequence('posters', 'id'), "
            "(SELECT COALESCE(MAX(id), 0) FROM posters))"
        )
    )


def reset_livesim(db) -> tuple[int, int]:
    """Remove LiveSim posters, @livesim.local judges, and dependent rows (assignments, evals, etc.).

    Does not commit; caller commits. Order avoids FK violations on Postgres.
    """
    poster_ids = [r[0] for r in db.query(Poster.id).filter(Poster.title.like(f"{POSTER_TITLE_PREFIX}%")).all()]
    judge_ids = [r[0] for r in db.query(User.id).filter(User.email.like(f"%@{EMAIL_DOMAIN}")).all()]

    if poster_ids or judge_ids:
        a_conds = []
        if poster_ids:
            a_conds.append(Assignment.poster_id.in_(poster_ids))
        if judge_ids:
            a_conds.append(Assignment.judge_id.in_(judge_ids))
        assignment_ids = [r[0] for r in db.query(Assignment.id).filter(or_(*a_conds)).all()]

        if assignment_ids:
            db.query(AssignmentHistory).filter(AssignmentHistory.assignment_id.in_(assignment_ids)).delete(
                synchronize_session=False
            )

        h_conds = []
        if poster_ids:
            h_conds.append(AssignmentHistory.poster_id.in_(poster_ids))
        if judge_ids:
            h_conds.append(AssignmentHistory.judge_id.in_(judge_ids))
            h_conds.append(AssignmentHistory.changed_by.in_(judge_ids))
        if h_conds:
            db.query(AssignmentHistory).filter(or_(*h_conds)).delete(synchronize_session=False)

        e_conds = []
        if poster_ids:
            e_conds.append(Evaluation.poster_id.in_(poster_ids))
        if judge_ids:
            e_conds.append(Evaluation.judge_id.in_(judge_ids))
        if e_conds:
            db.query(Evaluation).filter(or_(*e_conds)).delete(synchronize_session=False)

        db.query(Assignment).filter(or_(*a_conds)).delete(synchronize_session=False)

        if poster_ids:
            db.query(GapPool).filter(GapPool.poster_id.in_(poster_ids)).delete(synchronize_session=False)
            db.query(PosterScore).filter(PosterScore.poster_id.in_(poster_ids)).delete(synchronize_session=False)

        if judge_ids:
            db.query(MessageReceipt).filter(MessageReceipt.user_id.in_(judge_ids)).delete(synchronize_session=False)
            db.query(InAppMessage).filter(InAppMessage.created_by.in_(judge_ids)).update(
                {InAppMessage.created_by: None},
                synchronize_session=False,
            )

    pu = db.query(User).filter(User.email.like(f"%@{EMAIL_DOMAIN}")).delete(synchronize_session=False)
    pp = db.query(Poster).filter(Poster.title.like(f"{POSTER_TITLE_PREFIX}%")).delete(synchronize_session=False)
    sync_posters_id_sequence(db)
    return pp, pu


def ensure_judge(
    db,
    *,
    email: str,
    name: str,
    judge_type: JudgeType,
    judge_role: str,
    account_status: str,
    account_number: int | None,
    hashed_password: str,
) -> bool:
    if db.query(User).filter(User.email == email).first():
        return False
    db.add(
        User(
            email=email,
            name=name,
            hashed_password=hashed_password,
            role=UserRole.JUDGE,
            judge_type=judge_type,
            is_active=True,
            is_available_for_event=False,
            judge_role=judge_role,
            account_status=account_status,
            token_version=0,
            account_number=account_number,
        )
    )
    return True


def seed_judges(db, hp: str) -> dict[str, int]:
    created = {"ext_r": 0, "stu_r": 0, "ext_b": 0, "stu_b": 0}
    for i in range(1, 31):
        email = f"livesim_ext_r_{i:02d}@{EMAIL_DOMAIN}"
        if ensure_judge(
            db,
            email=email,
            name=f"LiveSim Ext R{i:02d}",
            judge_type=JudgeType.EXTERNAL,
            judge_role="regular",
            account_status="assigned",
            account_number=i,
            hashed_password=hp,
        ):
            created["ext_r"] += 1
    for i in range(1, 21):
        email = f"livesim_stu_r_{i:02d}@{EMAIL_DOMAIN}"
        if ensure_judge(
            db,
            email=email,
            name=f"LiveSim Stu R{i:02d}",
            judge_type=JudgeType.STUDENT,
            judge_role="regular",
            account_status="assigned",
            account_number=i,
            hashed_password=hp,
        ):
            created["stu_r"] += 1
    for i in range(1, 11):
        email = f"livesim_ext_b_{i:02d}@{EMAIL_DOMAIN}"
        if ensure_judge(
            db,
            email=email,
            name=f"LiveSim Ext B{i:02d}",
            judge_type=JudgeType.EXTERNAL,
            judge_role="backup",
            account_status="assigned",
            account_number=100 + i,
            hashed_password=hp,
        ):
            created["ext_b"] += 1
    for i in range(1, 11):
        email = f"livesim_stu_b_{i:02d}@{EMAIL_DOMAIN}"
        if ensure_judge(
            db,
            email=email,
            name=f"LiveSim Stu B{i:02d}",
            judge_type=JudgeType.STUDENT,
            judge_role="backup",
            account_status="assigned",
            account_number=200 + i,
            hashed_password=hp,
        ):
            created["stu_b"] += 1
    return created


def seed_posters(db) -> tuple[int, int]:
    rows = db.query(Poster.title).filter(Poster.title.like(f"{POSTER_TITLE_PREFIX}%")).all()
    existing_titles = {r[0] for r in rows}
    created = 0
    skipped = 0
    for n in range(1, 61):
        title = f"{POSTER_TITLE_PREFIX}{n:03d}"
        if title in existing_titles:
            skipped += 1
            continue
        cat = CATEGORIES[(n - 1) % len(CATEGORIES)]
        track = LeaderboardTrack.RESEARCH if n % 2 == 1 else LeaderboardTrack.DISCOVERY_SEEDS
        db.add(
            Poster(
                title=title,
                category=cat,
                student_name=f"Student {n:03d}",
                leaderboard_track=track,
                qr_code=str(uuid.uuid4()),
            )
        )
        created += 1
    return created, skipped


def sync_event_settings(db) -> None:
    row = db.query(EventSetting).filter(EventSetting.id == 1).first()
    if not row:
        return
    row.confirmed_external = 30
    row.confirmed_student = 20


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed LiveSim scale demo data")
    parser.add_argument(
        "--reset",
        action="store_true",
        help=f"Remove LiveSim mock only (posters '{POSTER_TITLE_PREFIX}*', @{EMAIL_DOMAIN} judges, related rows). No re-seed.",
    )
    parser.add_argument(
        "--refresh",
        action="store_true",
        help="Same wipe as --reset, then run full seed (posters + judges + optional flags).",
    )
    parser.add_argument(
        "--sync-event-settings",
        action="store_true",
        help="Set event_settings confirmed_external=30, confirmed_student=20 (id=1)",
    )
    parser.add_argument("--posters-only", action="store_true")
    parser.add_argument("--judges-only", action="store_true")
    args = parser.parse_args()

    db = SessionLocal()
    hp = hash_password(DEFAULT_PASSWORD)
    try:
        if args.refresh:
            pp, pu = reset_livesim(db)
            print(
                f"Refresh: cleared {pu} judge(s) (@{EMAIL_DOMAIN}), {pp} poster(s); re-seeding…"
            )
        elif args.reset:
            pp, pu = reset_livesim(db)
            db.commit()
            print(
                f"Cleared LiveSim mock: {pu} judge(s) (@{EMAIL_DOMAIN}), {pp} poster(s), "
                "plus related assignments/evaluations/history."
            )
            print("Done.")
            return

        if not args.judges_only:
            pc, ps = seed_posters(db)
            print(f"Posters: created {pc}, skipped (already present) {ps} (target 60 titles).")

        if not args.posters_only:
            jc = seed_judges(db, hp)
            print(
                "Judges created (new rows only): "
                f"ext regular {jc['ext_r']}, stu regular {jc['stu_r']}, "
                f"ext backup {jc['ext_b']}, stu backup {jc['stu_b']}"
            )

        if args.sync_event_settings:
            sync_event_settings(db)
            print("event_settings id=1: confirmed_external=30, confirmed_student=20")

        db.commit()
        print("Done. Password for new judges: 1234")
    except Exception as e:
        db.rollback()
        print(f"Error: {e}")
        raise
    finally:
        db.close()


if __name__ == "__main__":
    main()
