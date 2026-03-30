"""Phase A PRD: poster slots, track rename, assignment slot_type, evaluation submit meta,
gap_pool, event_settings activity fields, judge_presence_status.

Revision ID: h1i2j3k4l5m6
Revises: g7h8i9j0k1l2
"""

from alembic import op
import sqlalchemy as sa

revision = "h1i2j3k4l5m6"
down_revision = "g7h8i9j0k1l2"
branch_labels = None
depends_on = None


def upgrade() -> None:
    # --- posters: slots + leaderboard_track values (research / discovery_seeds) ---
    op.add_column(
        "posters",
        sa.Column("external_slots", sa.Integer(), nullable=False, server_default="3"),
    )
    op.add_column(
        "posters",
        sa.Column("student_slots", sa.Integer(), nullable=False, server_default="2"),
    )
    op.execute("ALTER TABLE posters DROP CONSTRAINT IF EXISTS ck_posters_leaderboard_track")
    op.execute(
        """
        UPDATE posters SET leaderboard_track = 'research'
        WHERE leaderboard_track = 'research_innovation';
        UPDATE posters SET leaderboard_track = 'discovery_seeds'
        WHERE leaderboard_track = 'discovery';
        """
    )
    op.execute(
        """
        ALTER TABLE posters ADD CONSTRAINT ck_posters_leaderboard_track
        CHECK (leaderboard_track IN ('research', 'discovery_seeds'));
        """
    )
    op.alter_column("posters", "external_slots", server_default=None)
    op.alter_column("posters", "student_slots", server_default=None)

    # --- assignments: slot_type (backfill from judge judge_type) ---
    op.add_column(
        "assignments",
        sa.Column("slot_type", sa.String(length=20), nullable=True),
    )
    op.execute(
        """
        UPDATE assignments AS a
        SET slot_type = u.judge_type::text
        FROM users AS u
        WHERE a.judge_id = u.id AND u.judge_type IS NOT NULL;
        """
    )
    op.execute(
        """
        UPDATE assignments SET slot_type = 'external' WHERE slot_type IS NULL;
        """
    )
    op.alter_column("assignments", "slot_type", nullable=False)
    op.create_index(
        "ix_assignments_poster_slot",
        "assignments",
        ["poster_id", "slot_type"],
        unique=False,
    )

    # --- evaluations: first/last submit + version ---
    op.add_column(
        "evaluations",
        sa.Column("submission_version", sa.Integer(), nullable=False, server_default="0"),
    )
    op.add_column(
        "evaluations",
        sa.Column("first_submitted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.add_column(
        "evaluations",
        sa.Column("last_submitted_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.execute(
        """
        UPDATE evaluations
        SET first_submitted_at = submitted_at,
            last_submitted_at = submitted_at,
            submission_version = 1
        WHERE submitted_at IS NOT NULL;
        """
    )
    op.create_index(
        "ix_evaluations_judge_first_submitted",
        "evaluations",
        ["judge_id", "first_submitted_at"],
        unique=False,
    )

    # --- gap_pool ---
    op.create_table(
        "gap_pool",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("poster_id", sa.Integer(), sa.ForeignKey("posters.id"), nullable=False),
        sa.Column("slot_type", sa.String(length=20), nullable=False),
        sa.Column("status", sa.String(length=20), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.Column("reason", sa.String(length=32), nullable=False),
        sa.CheckConstraint(
            "slot_type IN ('external', 'student')", name="ck_gap_pool_slot_type"
        ),
        sa.CheckConstraint("status IN ('free', 'reserved')", name="ck_gap_pool_status"),
        sa.CheckConstraint(
            "reason IN ('phase2_trigger', 'judge_left')", name="ck_gap_pool_reason"
        ),
    )
    op.create_index(
        "ix_gap_pool_slot_status",
        "gap_pool",
        ["slot_type", "status"],
        unique=False,
    )
    op.create_index(op.f("ix_gap_pool_id"), "gap_pool", ["id"], unique=False)
    op.create_index(op.f("ix_gap_pool_poster_id"), "gap_pool", ["poster_id"], unique=False)

    # --- event_settings: activity config (single row id=1) ---
    op.add_column("event_settings", sa.Column("start_time", sa.DateTime(timezone=True), nullable=True))
    op.add_column("event_settings", sa.Column("total_posters", sa.Integer(), nullable=True))
    op.add_column("event_settings", sa.Column("confirmed_external", sa.Integer(), nullable=True))
    op.add_column("event_settings", sa.Column("confirmed_student", sa.Integer(), nullable=True))
    op.add_column(
        "event_settings",
        sa.Column("target_external_per_poster", sa.Integer(), nullable=True, server_default="3"),
    )
    op.add_column(
        "event_settings",
        sa.Column("target_student_per_poster", sa.Integer(), nullable=True, server_default="2"),
    )
    op.add_column(
        "event_settings",
        sa.Column("arrival_buffer", sa.Float(), nullable=True, server_default="0.9"),
    )
    op.add_column(
        "event_settings",
        sa.Column("arrival_threshold", sa.Float(), nullable=True, server_default="0.8"),
    )
    op.add_column("event_settings", sa.Column("initial_tasks_external", sa.Integer(), nullable=True))
    op.add_column("event_settings", sa.Column("initial_tasks_student", sa.Integer(), nullable=True))
    op.add_column("event_settings", sa.Column("max_load_external", sa.Integer(), nullable=True))
    op.add_column("event_settings", sa.Column("max_load_student", sa.Integer(), nullable=True))
    op.add_column(
        "event_settings",
        sa.Column("min_external_per_poster", sa.Integer(), nullable=False, server_default="2"),
    )
    op.add_column(
        "event_settings",
        sa.Column("min_student_per_poster", sa.Integer(), nullable=False, server_default="2"),
    )
    op.add_column(
        "event_settings",
        sa.Column("degraded_mode", sa.Boolean(), nullable=False, server_default=sa.text("false")),
    )
    op.add_column(
        "event_settings", sa.Column("phase2_triggered_at", sa.DateTime(timezone=True), nullable=True)
    )
    op.alter_column("event_settings", "target_external_per_poster", server_default=None)
    op.alter_column("event_settings", "target_student_per_poster", server_default=None)
    op.alter_column("event_settings", "arrival_buffer", server_default=None)
    op.alter_column("event_settings", "arrival_threshold", server_default=None)
    op.alter_column("event_settings", "min_external_per_poster", server_default=None)
    op.alter_column("event_settings", "min_student_per_poster", server_default=None)
    op.alter_column("event_settings", "degraded_mode", server_default=None)

    # --- users: judge left / active ---
    op.add_column(
        "users",
        sa.Column("judge_presence_status", sa.String(length=20), nullable=True),
    )
    op.execute(
        """
        ALTER TABLE users ADD CONSTRAINT ck_users_judge_presence_status
        CHECK (judge_presence_status IS NULL OR judge_presence_status IN ('active', 'left'));
        """
    )


def downgrade() -> None:
    op.execute("ALTER TABLE users DROP CONSTRAINT IF EXISTS ck_users_judge_presence_status")
    op.drop_column("users", "judge_presence_status")

    op.drop_column("event_settings", "phase2_triggered_at")
    op.drop_column("event_settings", "degraded_mode")
    op.drop_column("event_settings", "min_student_per_poster")
    op.drop_column("event_settings", "min_external_per_poster")
    op.drop_column("event_settings", "max_load_student")
    op.drop_column("event_settings", "max_load_external")
    op.drop_column("event_settings", "initial_tasks_student")
    op.drop_column("event_settings", "initial_tasks_external")
    op.drop_column("event_settings", "arrival_threshold")
    op.drop_column("event_settings", "arrival_buffer")
    op.drop_column("event_settings", "target_student_per_poster")
    op.drop_column("event_settings", "target_external_per_poster")
    op.drop_column("event_settings", "confirmed_student")
    op.drop_column("event_settings", "confirmed_external")
    op.drop_column("event_settings", "total_posters")
    op.drop_column("event_settings", "start_time")

    op.drop_index("ix_gap_pool_poster_id", table_name="gap_pool")
    op.drop_index("ix_gap_pool_id", table_name="gap_pool")
    op.drop_index("ix_gap_pool_slot_status", table_name="gap_pool")
    op.drop_table("gap_pool")

    op.drop_index("ix_evaluations_judge_first_submitted", table_name="evaluations")
    op.drop_column("evaluations", "last_submitted_at")
    op.drop_column("evaluations", "first_submitted_at")
    op.drop_column("evaluations", "submission_version")

    op.drop_index("ix_assignments_poster_slot", table_name="assignments")
    op.drop_column("assignments", "slot_type")

    op.execute("ALTER TABLE posters DROP CONSTRAINT IF EXISTS ck_posters_leaderboard_track")
    op.execute(
        """
        UPDATE posters SET leaderboard_track = 'research_innovation'
        WHERE leaderboard_track = 'research';
        UPDATE posters SET leaderboard_track = 'discovery'
        WHERE leaderboard_track = 'discovery_seeds';
        """
    )
    op.execute(
        """
        ALTER TABLE posters ADD CONSTRAINT ck_posters_leaderboard_track
        CHECK (leaderboard_track IN ('research_innovation', 'discovery'));
        """
    )
    op.drop_column("posters", "student_slots")
    op.drop_column("posters", "external_slots")
