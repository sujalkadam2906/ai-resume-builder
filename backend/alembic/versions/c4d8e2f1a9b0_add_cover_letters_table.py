"""add_cover_letters_table

Revision ID: c4d8e2f1a9b0
Revises: 9b2d4e6f8a1c
Create Date: 2026-12-03 22:00:00.000000

Adds:
- cover_letters table linked to auth.users(id), resumes(id), and candidate_profiles(id)
- PostgreSQL cross-schema FK to auth.users(id) and Row-Level Security (RLS) policy
"""
from typing import Sequence, Union

from alembic import context, op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "c4d8e2f1a9b0"
down_revision: Union[str, Sequence[str], None] = "9b2d4e6f8a1c"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _json_type(dialect_name: str):
    if dialect_name == "postgresql":
        return postgresql.JSONB(astext_type=sa.Text())
    return sa.JSON()


def upgrade() -> None:
    bind = op.get_bind()
    dialect = bind.dialect.name
    is_offline = context.is_offline_mode()
    json_col = _json_type(dialect)
    empty_json_default = sa.text("'{}'::jsonb") if dialect == "postgresql" else sa.text("'{}'")

    op.create_table(
        "cover_letters",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("resume_id", sa.Uuid(), nullable=False),
        sa.Column("profile_id", sa.Uuid(), nullable=True),
        sa.Column("job_title", sa.String(length=255), nullable=False),
        sa.Column("company_name", sa.String(length=255), nullable=False),
        sa.Column(
            "recipient_name",
            sa.String(length=255),
            server_default="Hiring Manager",
            nullable=False,
        ),
        sa.Column("raw_jd_text", sa.Text(), nullable=False),
        sa.Column("generated_content", sa.Text(), nullable=False),
        sa.Column("edited_content", sa.Text(), nullable=True),
        sa.Column("structured_sections", json_col, server_default=empty_json_default, nullable=False),
        sa.Column("matched_highlights", json_col, server_default=empty_json_default, nullable=False),
        sa.Column("model_used", sa.String(length=100), server_default="offline", nullable=False),
        sa.Column("generation_count", sa.Integer(), server_default=sa.text("1"), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()") if dialect == "postgresql" else sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.Column(
            "updated_at",
            sa.DateTime(timezone=True),
            server_default=sa.text("now()") if dialect == "postgresql" else sa.text("CURRENT_TIMESTAMP"),
            nullable=False,
        ),
        sa.ForeignKeyConstraint(["resume_id"], ["resumes.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["profile_id"], ["candidate_profiles.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )

    op.create_index("ix_cover_letters_user_id", "cover_letters", ["user_id"], unique=False)
    op.create_index("ix_cover_letters_resume_id", "cover_letters", ["resume_id"], unique=False)
    op.create_index("ix_cover_letters_profile_id", "cover_letters", ["profile_id"], unique=False)

    if dialect == "postgresql":
        attach_fk = is_offline
        if not is_offline:
            attach_fk = bool(
                bind.execute(
                    sa.text(
                        "SELECT 1 FROM information_schema.tables "
                        "WHERE table_schema = 'auth' AND table_name = 'users'"
                    )
                ).scalar()
            )
        if attach_fk:
            op.create_foreign_key(
                "fk_cover_letters_user_id_auth_users",
                "cover_letters",
                "users",
                ["user_id"],
                ["id"],
                referent_schema="auth",
                ondelete="CASCADE",
            )

        op.execute("ALTER TABLE cover_letters ENABLE ROW LEVEL SECURITY;")
        op.execute('DROP POLICY IF EXISTS "cover_letters_owner_policy" ON cover_letters;')
        op.execute("""
            CREATE POLICY "cover_letters_owner_policy" ON cover_letters
            FOR ALL
            USING (auth.uid() IS NOT NULL AND user_id = auth.uid())
            WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());
        """)


def downgrade() -> None:
    bind = op.get_bind()
    dialect = bind.dialect.name

    if dialect == "postgresql":
        op.execute('DROP POLICY IF EXISTS "cover_letters_owner_policy" ON cover_letters;')
        op.execute("ALTER TABLE cover_letters DISABLE ROW LEVEL SECURITY;")

    op.drop_index("ix_cover_letters_profile_id", table_name="cover_letters")
    op.drop_index("ix_cover_letters_resume_id", table_name="cover_letters")
    op.drop_index("ix_cover_letters_user_id", table_name="cover_letters")
    op.drop_table("cover_letters")
