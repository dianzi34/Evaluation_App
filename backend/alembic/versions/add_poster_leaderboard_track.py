"""Add posters.leaderboard_track for dual leaderboards (Type1 / Type2)

Revision ID: e5f6a7b8c9d0
Revises: d4e5f6a7b8c9
Create Date: 2026-03-20

"""
from alembic import op
import sqlalchemy as sa

revision = "e5f6a7b8c9d0"
down_revision = "d4e5f6a7b8c9"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "posters",
        sa.Column(
            "leaderboard_track",
            sa.String(length=32),
            nullable=False,
            server_default="research_innovation",
        ),
    )
    op.execute(
        """
        ALTER TABLE posters DROP CONSTRAINT IF EXISTS ck_posters_leaderboard_track;
        ALTER TABLE posters ADD CONSTRAINT ck_posters_leaderboard_track
        CHECK (leaderboard_track IN ('research_innovation', 'discovery'));
        """
    )


def downgrade() -> None:
    op.execute("ALTER TABLE posters DROP CONSTRAINT IF EXISTS ck_posters_leaderboard_track")
    op.drop_column("posters", "leaderboard_track")
