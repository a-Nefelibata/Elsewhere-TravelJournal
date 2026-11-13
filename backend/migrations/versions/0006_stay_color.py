"""Persist a palette color for each stay, defaulting existing stays to pink.

Revision ID: 0006
Revises: 0005
"""
from alembic import op
import sqlalchemy as sa

revision = '0006'
down_revision = '0005'
branch_labels = None
depends_on = None


def upgrade():
    op.add_column('stays', sa.Column('color', sa.String(10), nullable=False, server_default='pink'))
    op.create_check_constraint(op.f('ck_stays_color'), 'stays', "color IN ('pink','purple','blue','yellow','green','orange')")


def downgrade():
    op.drop_constraint(op.f('ck_stays_color'), 'stays', type_='check')
    op.drop_column('stays', 'color')
