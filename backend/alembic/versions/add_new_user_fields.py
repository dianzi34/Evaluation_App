"""Add judge_role, account_status, token_version, checkin_phone to users

Revision ID: d4e5f6a7b8c9
Revises: c3d4e5f6a7b8
Create Date: 2026-03-19

"""
from alembic import op
import sqlalchemy as sa

revision = 'd4e5f6a7b8c9'
down_revision = 'c3d4e5f6a7b8'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('users', sa.Column('judge_role', sa.String(20), nullable=True))
    op.add_column('users', sa.Column('account_status', sa.String(20), nullable=True))
    op.add_column('users', sa.Column('token_version', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('users', sa.Column('checkin_phone', sa.String(50), nullable=True))


def downgrade() -> None:
    op.drop_column('users', 'checkin_phone')
    op.drop_column('users', 'token_version')
    op.drop_column('users', 'account_status')
    op.drop_column('users', 'judge_role')
