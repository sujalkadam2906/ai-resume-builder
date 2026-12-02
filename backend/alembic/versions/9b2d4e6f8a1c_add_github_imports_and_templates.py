"""add_github_imports_and_templates

Revision ID: 9b2d4e6f8a1c
Revises: 7a8f9c0d1e2b
Create Date: 2026-12-02 19:25:00.000000

Adds:
- projects.source_type and projects.github_repo_id
- resumes.template_id and resumes.theme_config
- github_connections table (per-user encrypted OAuth connection)
- github_repositories table (discovered repo snapshots & scores, separate from projects)
- resume_imports table (PDF/DOCX extraction review & conflict resolution state)
- PostgreSQL cross-schema foreign keys to auth.users(id) and Row-Level Security (RLS) policies
"""
from typing import Sequence, Union

from alembic import context, op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = "9b2d4e6f8a1c"
down_revision: Union[str, Sequence[str], None] = "7a8f9c0d1e2b"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

NEW_USER_SCOPED_TABLES = [
    "github_connections",
    "github_repositories",
    "resume_imports",
]


def _json_type(dialect_name: str):
    if dialect_name == "postgresql":
        return postgresql.JSONB(astext_type=sa.Text())
    return sa.JSON()


def upgrade() -> None:
    bind = op.get_bind()
    dialect = bind.dialect.name
    is_offline = context.is_offline_mode()
    json_col = _json_type(dialect)

    # 1. Extend existing tables cleanly
    op.add_column(
        "projects",
        sa.Column("source_type", sa.String(length=50), server_default="manual", nullable=False),
    )
    op.add_column(
        "projects",
        sa.Column("github_repo_id", sa.String(length=64), nullable=True),
    )
    op.create_index("ix_projects_github_repo_id", "projects", ["github_repo_id"], unique=False)

    op.add_column(
        "resumes",
        sa.Column(
            "template_id",
            sa.String(length=100),
            server_default="modern_professional",
            nullable=False,
        ),
    )
    op.add_column(
        "resumes",
        sa.Column(
            "theme_config",
            json_col,
            server_default=sa.text("'{}'::jsonb") if dialect == "postgresql" else sa.text("'{}'"),
            nullable=False,
        ),
    )

    # 2. Create github_connections
    op.create_table(
        "github_connections",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("github_user_id", sa.String(length=64), nullable=False),
        sa.Column("github_username", sa.String(length=100), nullable=False),
        sa.Column("avatar_url", sa.String(length=500), nullable=True),
        sa.Column("encrypted_access_token", sa.Text(), nullable=True),
        sa.Column("token_scope", sa.String(length=255), nullable=True),
        sa.Column("allow_private_repos", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("allow_ai_private_analysis", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("connection_status", sa.String(length=50), server_default="connected", nullable=False),
        sa.Column("last_sync_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_sync_status", sa.String(length=50), nullable=True),
        sa.Column("last_sync_error", sa.Text(), nullable=True),
        sa.Column("sync_cursor_etag", sa.String(length=255), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_github_connections_user_id"),
    )
    op.create_index("ix_github_connections_user_id", "github_connections", ["user_id"], unique=True)
    op.create_index("ix_github_connections_github_username", "github_connections", ["github_username"], unique=False)

    # 3. Create github_repositories
    op.create_table(
        "github_repositories",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("connection_id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("github_repo_id", sa.String(length=64), nullable=False),
        sa.Column("full_name", sa.String(length=255), nullable=False),
        sa.Column("name", sa.String(length=255), nullable=False),
        sa.Column("description", sa.Text(), nullable=True),
        sa.Column("html_url", sa.String(length=500), nullable=False),
        sa.Column("homepage_url", sa.String(length=500), nullable=True),
        sa.Column("is_private", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("is_fork", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("is_archived", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("is_deleted_upstream", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("default_branch", sa.String(length=100), nullable=True),
        sa.Column("primary_language", sa.String(length=100), nullable=True),
        sa.Column("languages", json_col, nullable=False),
        sa.Column("topics", json_col, nullable=False),
        sa.Column("stars_count", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("forks_count", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("size_kb", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("repo_created_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("repo_updated_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("repo_pushed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("last_commit_sha", sa.String(length=64), nullable=True),
        sa.Column("last_commit_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("recent_commit_count", sa.Integer(), server_default=sa.text("0"), nullable=False),
        sa.Column("readme_excerpt", sa.Text(), nullable=True),
        sa.Column("readme_sha", sa.String(length=64), nullable=True),
        sa.Column("relevance_score", sa.Float(), server_default=sa.text("0"), nullable=False),
        sa.Column("score_breakdown", json_col, nullable=False),
        sa.Column("ai_summary", json_col, nullable=False),
        sa.Column("discovery_category", sa.String(length=50), server_default="discovered", nullable=False),
        sa.Column("import_status", sa.String(length=50), server_default="pending", nullable=False),
        sa.Column("imported_project_id", sa.Uuid(), nullable=True),
        sa.Column("manual_override", sa.Boolean(), server_default=sa.text("false"), nullable=False),
        sa.Column("last_synced_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.ForeignKeyConstraint(["connection_id"], ["github_connections.id"], ondelete="CASCADE"),
        sa.ForeignKeyConstraint(["imported_project_id"], ["projects.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("connection_id", "github_repo_id", name="uq_github_conn_repo"),
    )
    op.create_index("ix_github_repositories_connection_id", "github_repositories", ["connection_id"], unique=False)
    op.create_index("ix_github_repositories_user_id", "github_repositories", ["user_id"], unique=False)
    op.create_index("ix_github_repositories_github_repo_id", "github_repositories", ["github_repo_id"], unique=False)
    op.create_index("ix_github_repositories_imported_project_id", "github_repositories", ["imported_project_id"], unique=False)

    # 4. Create resume_imports
    op.create_table(
        "resume_imports",
        sa.Column("id", sa.Uuid(), nullable=False),
        sa.Column("user_id", sa.Uuid(), nullable=False),
        sa.Column("target_profile_id", sa.Uuid(), nullable=True),
        sa.Column("source_filename", sa.String(length=255), nullable=False),
        sa.Column("file_type", sa.String(length=20), nullable=False),
        sa.Column("file_size_bytes", sa.Integer(), nullable=False),
        sa.Column("content_sha256", sa.String(length=64), nullable=False),
        sa.Column("status", sa.String(length=50), server_default="pending_review", nullable=False),
        sa.Column("extracted_data", json_col, nullable=False),
        sa.Column("conflicts", json_col, nullable=False),
        sa.Column("extraction_warnings", json_col, nullable=False),
        sa.Column("injection_flags", json_col, nullable=False),
        sa.Column("confirmed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), server_default=sa.text("CURRENT_TIMESTAMP"), nullable=False),
        sa.ForeignKeyConstraint(["target_profile_id"], ["candidate_profiles.id"], ondelete="SET NULL"),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index("ix_resume_imports_user_id", "resume_imports", ["user_id"], unique=False)
    op.create_index("ix_resume_imports_target_profile_id", "resume_imports", ["target_profile_id"], unique=False)

    # 5. PostgreSQL FKs to auth.users(id) and RLS Policies
    if dialect == "postgresql":
        attach_fks = is_offline
        if not is_offline:
            attach_fks = bool(
                bind.execute(
                    sa.text(
                        "SELECT 1 FROM information_schema.tables "
                        "WHERE table_schema = 'auth' AND table_name = 'users'"
                    )
                ).scalar()
            )
        if attach_fks:
            for tbl in NEW_USER_SCOPED_TABLES:
                op.create_foreign_key(
                    f"fk_{tbl}_user_id_auth_users",
                    tbl,
                    "users",
                    ["user_id"],
                    ["id"],
                    referent_schema="auth",
                    ondelete="CASCADE",
                )

        for tbl in NEW_USER_SCOPED_TABLES:
            op.execute(f"ALTER TABLE {tbl} ENABLE ROW LEVEL SECURITY;")
            op.execute(f'DROP POLICY IF EXISTS "{tbl}_owner_policy" ON {tbl};')
            op.execute(f"""
                CREATE POLICY "{tbl}_owner_policy" ON {tbl}
                FOR ALL
                USING (auth.uid() IS NOT NULL AND user_id = auth.uid())
                WITH CHECK (auth.uid() IS NOT NULL AND user_id = auth.uid());
            """)


def downgrade() -> None:
    bind = op.get_bind()
    dialect = bind.dialect.name

    if dialect == "postgresql":
        for tbl in NEW_USER_SCOPED_TABLES:
            op.execute(f'DROP POLICY IF EXISTS "{tbl}_owner_policy" ON {tbl};')

    op.drop_index("ix_resume_imports_target_profile_id", table_name="resume_imports")
    op.drop_index("ix_resume_imports_user_id", table_name="resume_imports")
    op.drop_table("resume_imports")

    op.drop_index("ix_github_repositories_imported_project_id", table_name="github_repositories")
    op.drop_index("ix_github_repositories_github_repo_id", table_name="github_repositories")
    op.drop_index("ix_github_repositories_user_id", table_name="github_repositories")
    op.drop_index("ix_github_repositories_connection_id", table_name="github_repositories")
    op.drop_table("github_repositories")

    op.drop_index("ix_github_connections_github_username", table_name="github_connections")
    op.drop_index("ix_github_connections_user_id", table_name="github_connections")
    op.drop_table("github_connections")

    op.drop_column("resumes", "theme_config")
    op.drop_column("resumes", "template_id")
    op.drop_index("ix_projects_github_repo_id", table_name="projects")
    op.drop_column("projects", "github_repo_id")
    op.drop_column("projects", "source_type")
