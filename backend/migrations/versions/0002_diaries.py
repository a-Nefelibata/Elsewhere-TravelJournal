"""Diary documents, stay associations, and local media metadata.

Revision ID: 0002
Revises: 0001
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = '0002'
down_revision = '0001'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('diaries',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('trip_id', sa.Integer(), sa.ForeignKey('trips.id', ondelete='CASCADE'), nullable=False),
        sa.Column('title', sa.String(200), nullable=False),
        sa.Column('start_date', sa.Date(), nullable=False),
        sa.Column('end_date', sa.Date(), nullable=False),
        sa.Column('body', postgresql.JSONB(), nullable=False),
        sa.Column('starred', sa.Boolean(), nullable=False),
        sa.Column('word_count', sa.Integer(), nullable=False),
        sa.Column('has_content', sa.Boolean(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint('end_date >= start_date', name=op.f('ck_diaries_dates')),
    )
    op.create_index('ix_diaries_trip_id', 'diaries', ['trip_id'])
    op.create_table('diary_stays',
        sa.Column('diary_id', sa.Integer(), sa.ForeignKey('diaries.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('stay_id', sa.Integer(), sa.ForeignKey('stays.id', ondelete='CASCADE'), primary_key=True),
    )
    op.create_table('media',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('storage_key', sa.String(80), nullable=False, unique=True),
        sa.Column('mime_type', sa.String(30), nullable=False),
        sa.Column('byte_size', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
    )


def downgrade():
    op.drop_table('media')
    op.drop_table('diary_stays')
    op.drop_index('ix_diaries_trip_id', table_name='diaries')
    op.drop_table('diaries')
