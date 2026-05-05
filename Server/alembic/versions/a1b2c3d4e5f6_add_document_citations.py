"""add_document_citations

Revision ID: a1b2c3d4e5f6
Revises: 619a3107a027
Create Date: 2026-05-05 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'a1b2c3d4e5f6'
down_revision: Union[str, None] = '619a3107a027'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'document_citations',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('document_id', sa.Integer(), nullable=False),
        sa.Column('authors', sa.String(length=512), nullable=True),
        sa.Column('title', sa.String(length=512), nullable=True),
        sa.Column('year', sa.String(length=4), nullable=True),
        sa.Column('institution', sa.String(length=255), nullable=True),
        sa.Column('thesis_type', sa.String(length=50), nullable=True),
        sa.Column('doi', sa.String(length=255), nullable=True),
        sa.Column('url', sa.String(length=512), nullable=True),
        sa.Column('source', sa.String(length=20), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['document_id'], ['documents.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('document_id'),
    )
    op.create_index(op.f('ix_document_citations_id'), 'document_citations', ['id'], unique=False)
    op.create_index(op.f('ix_document_citations_document_id'), 'document_citations', ['document_id'], unique=True)


def downgrade() -> None:
    op.drop_index(op.f('ix_document_citations_document_id'), table_name='document_citations')
    op.drop_index(op.f('ix_document_citations_id'), table_name='document_citations')
    op.drop_table('document_citations')
