"""add feature trial quotas to users

Revision ID: e3f4a5b6c7d8
Revises: d1e2f3a4b5c6
Create Date: 2026-05-21

"""
from __future__ import annotations

from typing import Union

import sqlalchemy as sa
from alembic import op

revision: str = 'e3f4a5b6c7d8'
down_revision: Union[str, None] = 'd1e2f3a4b5c6'
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column('users', sa.Column('url_imports_used', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('users', sa.Column('gap_sessions_used', sa.Integer(), nullable=False, server_default='0'))
    op.add_column('users', sa.Column('mentor_sessions_used', sa.Integer(), nullable=False, server_default='0'))


def downgrade() -> None:
    op.drop_column('users', 'mentor_sessions_used')
    op.drop_column('users', 'gap_sessions_used')
    op.drop_column('users', 'url_imports_used')
