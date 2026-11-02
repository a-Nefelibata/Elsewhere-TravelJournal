"""Custom rankings and atomically ordered city entries.

Revision ID: 0004
Revises: 0003
"""
from alembic import op
import sqlalchemy as sa

revision = '0004'
down_revision = '0003'
branch_labels = None
depends_on = None


def upgrade():
    op.create_table('rankings',
        sa.Column('id', sa.Integer(), primary_key=True),
        sa.Column('name', sa.String(200), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint('length(btrim(name)) > 0', name=op.f('ck_rankings_name')),
    )
    op.create_table('ranking_items',
        sa.Column('ranking_id', sa.Integer(), sa.ForeignKey('rankings.id', ondelete='CASCADE'), primary_key=True),
        sa.Column('city_id', sa.Integer(), sa.ForeignKey('cities.id'), primary_key=True),
        sa.Column('reason', sa.Text(), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.UniqueConstraint('ranking_id', 'position', name='uq_ranking_items_ranking_position'),
        sa.CheckConstraint('position > 0', name=op.f('ck_ranking_items_position')),
        sa.CheckConstraint('length(reason) <= 2000', name=op.f('ck_ranking_items_reason')),
    )


def downgrade():
    op.drop_table('ranking_items')
    op.drop_table('rankings')
