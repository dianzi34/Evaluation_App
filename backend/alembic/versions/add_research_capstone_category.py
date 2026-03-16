"""Add Research/Capstone to poster category enum

Revision ID: a1b2c3d4e5f6
Revises: 0abb2396f35d
Create Date: 2026-02-23

"""
from alembic import op

revision = 'a1b2c3d4e5f6'
down_revision = '0abb2396f35d'
branch_labels = None
depends_on = None


def upgrade() -> None:
    # PostgreSQL: add new value to existing enum (cannot remove value in downgrade easily)
    op.execute("ALTER TYPE postercategory ADD VALUE IF NOT EXISTS 'Research/Capstone'")


def downgrade() -> None:
    # PostgreSQL enum values cannot be dropped without recreating the type.
    # Leave as no-op; full downgrade would require recreating postercategory and the posters table.
    pass
