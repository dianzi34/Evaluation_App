"""add organizer_users table for named organizer accounts."""

from alembic import op
import sqlalchemy as sa

revision = "add_organizer_users"
down_revision = "add_bpc_evaluations"
depends_on = None


def upgrade() -> None:
    op.create_table(
        "organizer_users",
        sa.Column("id", sa.Integer(), primary_key=True, index=True),
        sa.Column("username", sa.String(), nullable=False),
        sa.Column("display_name", sa.String(), nullable=False),
        sa.Column("password_hash", sa.String(), nullable=False),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey("users.id"), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now()),
        sa.UniqueConstraint("username", name="uq_organizer_users_username"),
        sa.UniqueConstraint("user_id", name="uq_organizer_users_user_id"),
    )


def downgrade() -> None:
    op.drop_table("organizer_users")
