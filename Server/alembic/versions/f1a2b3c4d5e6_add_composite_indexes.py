"""add composite indexes on documents and sections

Revision ID: f1a2b3c4d5e6
Revises: e9f2a1b3c4d5
Create Date: 2026-05-15 12:00:00.000000

"""
from alembic import op

revision = 'f1a2b3c4d5e6'
down_revision = 'e9f2a1b3c4d5'
branch_labels = None
depends_on = None


def upgrade():
    op.create_index('ix_documents_user_id_status', 'documents', ['user_id', 'status'])
    op.create_index('ix_sections_document_id_section_index', 'document_sections', ['document_id', 'section_index'])


def downgrade():
    op.drop_index('ix_sections_document_id_section_index', table_name='document_sections')
    op.drop_index('ix_documents_user_id_status', table_name='documents')
