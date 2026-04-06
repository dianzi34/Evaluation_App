"""Add users.checkin_personal_email for judge personal email at check-in

Revision ID: n1o2p3q4r5s6
Revises: m1n2o3p4q5r6
Create Date: 2026-03-31

"""
from alembic import op
import sqlalchemy as sa

revision = "n1o2p3q4r5s6"
down_revision = "m1n2o3p4q5r6"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("checkin_personal_email", sa.String(255), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "checkin_personal_email")
