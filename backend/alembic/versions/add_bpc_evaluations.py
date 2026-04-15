"""add bpc_evaluations table for BPC Award scoring (4 criteria, 0-3 scale)."""

from alembic import op
import sqlalchemy as sa

revision = "add_bpc_evaluations"
down_revision = "eval_c2_null"
depends_on = None


def upgrade() -> None:
    op.create_table(
        "bpc_evaluations",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("poster_id", sa.Integer(), sa.ForeignKey("posters.id"), nullable=False),
        sa.Column("judge_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("criteria1", sa.Integer(), nullable=False),
        sa.Column("criteria2", sa.Integer(), nullable=False),
        sa.Column("criteria3", sa.Integer(), nullable=False),
        sa.Column("criteria4", sa.Integer(), nullable=False),
        sa.Column("submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("submission_version", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("first_submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_submitted_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.func.now(), onupdate=sa.func.now()),
        sa.UniqueConstraint("poster_id", "judge_id", name="unique_bpc_poster_judge"),
    )


def downgrade() -> None:
    op.drop_table("bpc_evaluations")
