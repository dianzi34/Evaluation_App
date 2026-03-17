"""Add event_settings table (evaluation_open for scoring window)

Revision ID: c3d4e5f6a7b8
Revises: b2c3d4e5f6a7
Create Date: 2026-02-24

"""
from alembic import op
import sqlalchemy as sa

revision = 'c3d4e5f6a7b8'
down_revision = 'b2c3d4e5f6a7'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        'event_settings',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('evaluation_open', sa.Boolean(), nullable=False, server_default=sa.true()),
        sa.PrimaryKeyConstraint('id'),
    )
    op.execute("INSERT INTO event_settings (id, evaluation_open) VALUES (1, true)")


def downgrade() -> None:
    op.drop_table('event_settings')
