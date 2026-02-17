"""Initial migration with judge types and constraints

Revision ID: 0abb2396f35d
Revises: 
Create Date: 2026-02-17 11:08:51.298868

"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision = '0abb2396f35d'
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    # Create enum types
    user_role_enum = postgresql.ENUM('judge', 'organizer', name='userrole', create_type=False)
    user_role_enum.create(op.get_bind(), checkfirst=True)
    
    judge_type_enum = postgresql.ENUM('external', 'student', name='judgetype', create_type=False)
    judge_type_enum.create(op.get_bind(), checkfirst=True)
    
    poster_category_enum = postgresql.ENUM(
        'AI', 'Web Development', 'Mobile App', 'Data Science', 
        'Cybersecurity', 'Game Development', 'UX/UI Design', 'Other',
        name='postercategory', create_type=False
    )
    poster_category_enum.create(op.get_bind(), checkfirst=True)

    # Create users table
    op.create_table(
        'users',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('email', sa.String(), nullable=False),
        sa.Column('hashed_password', sa.String(), nullable=False),
        sa.Column('name', sa.String(), nullable=False),
        sa.Column('role', user_role_enum, nullable=False),
        sa.Column('judge_type', judge_type_enum, nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_users_id'), 'users', ['id'], unique=False)
    op.create_index(op.f('ix_users_email'), 'users', ['email'], unique=True)

    # Create posters table
    op.create_table(
        'posters',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('title', sa.String(), nullable=False),
        sa.Column('category', poster_category_enum, nullable=False),
        sa.Column('student_name', sa.String(), nullable=False),
        sa.Column('qr_code', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_posters_id'), 'posters', ['id'], unique=False)
    op.create_index('ix_posters_qr_code', 'posters', ['qr_code'], unique=True)

    # Create assignments table
    op.create_table(
        'assignments',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('poster_id', sa.Integer(), nullable=False),
        sa.Column('judge_id', sa.Integer(), nullable=False),
        sa.Column('is_confirmed', sa.Boolean(), nullable=True),
        sa.Column('assignment_type', sa.String(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['judge_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['poster_id'], ['posters.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('poster_id', 'judge_id', name='unique_poster_judge_assignment')
    )
    op.create_index(op.f('ix_assignments_id'), 'assignments', ['id'], unique=False)

    # Create assignment_history table
    op.create_table(
        'assignment_history',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('assignment_id', sa.Integer(), nullable=False),
        sa.Column('poster_id', sa.Integer(), nullable=False),
        sa.Column('judge_id', sa.Integer(), nullable=False),
        sa.Column('action', sa.String(), nullable=False),
        sa.Column('assignment_type', sa.String(), nullable=True),
        sa.Column('changed_by', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['assignment_id'], ['assignments.id'], ),
        sa.ForeignKeyConstraint(['changed_by'], ['users.id'], ),
        sa.ForeignKeyConstraint(['judge_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['poster_id'], ['posters.id'], ),
        sa.PrimaryKeyConstraint('id')
    )
    op.create_index(op.f('ix_assignment_history_id'), 'assignment_history', ['id'], unique=False)

    # Create evaluations table
    op.create_table(
        'evaluations',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('poster_id', sa.Integer(), nullable=False),
        sa.Column('judge_id', sa.Integer(), nullable=False),
        sa.Column('criteria1', sa.Integer(), nullable=False),
        sa.Column('criteria2', sa.Integer(), nullable=False),
        sa.Column('criteria3', sa.Integer(), nullable=False),
        sa.Column('criteria_details', postgresql.JSON(astext_type=sa.Text()), nullable=True),
        sa.Column('comments', sa.String(), nullable=True),
        sa.Column('submitted_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        sa.ForeignKeyConstraint(['judge_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['poster_id'], ['posters.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('poster_id', 'judge_id', name='unique_poster_judge_evaluation')
    )
    op.create_index(op.f('ix_evaluations_id'), 'evaluations', ['id'], unique=False)

    # Create poster_scores table
    op.create_table(
        'poster_scores',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('poster_id', sa.Integer(), nullable=False),
        sa.Column('external_avg_score', sa.Float(), nullable=True),
        sa.Column('student_avg_score', sa.Float(), nullable=True),
        sa.Column('overall_score', sa.Float(), nullable=True),
        sa.Column('external_count', sa.Integer(), nullable=True),
        sa.Column('student_count', sa.Integer(), nullable=True),
        sa.Column('calculated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=True),
        sa.ForeignKeyConstraint(['poster_id'], ['posters.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('poster_id')
    )
    op.create_index(op.f('ix_poster_scores_id'), 'poster_scores', ['id'], unique=False)


def downgrade() -> None:
    # Drop tables in reverse order
    op.drop_index(op.f('ix_poster_scores_id'), table_name='poster_scores')
    op.drop_table('poster_scores')
    
    op.drop_index(op.f('ix_evaluations_id'), table_name='evaluations')
    op.drop_table('evaluations')
    
    op.drop_index(op.f('ix_assignment_history_id'), table_name='assignment_history')
    op.drop_table('assignment_history')
    
    op.drop_index(op.f('ix_assignments_id'), table_name='assignments')
    op.drop_table('assignments')
    
    op.drop_index('ix_posters_qr_code', table_name='posters')
    op.drop_index(op.f('ix_posters_id'), table_name='posters')
    op.drop_table('posters')
    
    op.drop_index(op.f('ix_users_email'), table_name='users')
    op.drop_index(op.f('ix_users_id'), table_name='users')
    op.drop_table('users')
    
    # Drop enum types
    sa.Enum(name='postercategory').drop(op.get_bind(), checkfirst=True)
    sa.Enum(name='judgetype').drop(op.get_bind(), checkfirst=True)
    sa.Enum(name='userrole').drop(op.get_bind(), checkfirst=True)
