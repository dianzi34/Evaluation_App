"""In-app messages + receipts (organizer -> judges).

Revision ID: m1n2o3p4q5r6
Revises: h1i2j3k4l5m6
"""

from alembic import op
import sqlalchemy as sa

revision = "m1n2o3p4q5r6"
down_revision = "h1i2j3k4l5m6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "messages",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column("title", sa.String(255), nullable=False),
        sa.Column("content", sa.Text(), nullable=False),
        sa.Column("priority", sa.String(20), nullable=False),
        sa.Column("target_role", sa.String(20), nullable=True),
        sa.Column("created_by", sa.Integer(), sa.ForeignKey("users.id"), nullable=True),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()"),
            nullable=False,
        ),
        sa.CheckConstraint(
            "priority IN ('info', 'urgent')", name="ck_messages_priority"
        ),
        sa.CheckConstraint(
            "target_role IS NULL OR target_role IN ('judge', 'organizer')",
            name="ck_messages_target_role",
        ),
    )
    op.create_index(op.f("ix_messages_id"), "messages", ["id"], unique=False)

    op.create_table(
        "message_receipts",
        sa.Column("id", sa.Integer(), primary_key=True, autoincrement=True),
        sa.Column(
            "message_id",
            sa.Integer(),
            sa.ForeignKey("messages.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey("users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("is_read", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("read_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("is_acknowledged", sa.Boolean(), nullable=False, server_default="false"),
        sa.Column("acknowledged_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("delivered_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint(
            "message_id", "user_id", name="uq_message_receipts_message_user"
        ),
    )
    op.create_index(
        op.f("ix_message_receipts_message_id"),
        "message_receipts",
        ["message_id"],
        unique=False,
    )
    op.create_index(
        op.f("ix_message_receipts_user_id"),
        "message_receipts",
        ["user_id"],
        unique=False,
    )


def downgrade() -> None:
    op.drop_index(op.f("ix_message_receipts_user_id"), table_name="message_receipts")
    op.drop_index(op.f("ix_message_receipts_message_id"), table_name="message_receipts")
    op.drop_table("message_receipts")
    op.drop_index(op.f("ix_messages_id"), table_name="messages")
    op.drop_table("messages")
