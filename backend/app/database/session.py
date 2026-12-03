"""PostgreSQL database engine, session factory, and FastAPI dependency."""

import logging
from typing import Generator, Tuple
from urllib.parse import unquote
from sqlalchemy import create_engine, event, text
from sqlalchemy.engine import URL
from sqlalchemy.orm import sessionmaker, Session
from backend.app.config import settings

logger = logging.getLogger(__name__)


def get_normalized_database_url(url: str) -> str:
    """Normalize connection string for SQLAlchemy with psycopg3.
    
    Converts legacy postgres:// or standard postgresql:// to postgresql+psycopg://,
    strips accidental whitespace, and safely percent-encodes unescaped '@' characters
    inside passwords so SQLAlchemy parses the target hostname accurately.
    """
    if not url or not url.strip():
        return "postgresql+psycopg://postgres:postgres@localhost:5432/resume_builder"

    cleaned = url.strip()
    if cleaned.startswith("sqlite"):
        return cleaned

    if cleaned.startswith("postgres://"):
        cleaned = cleaned.replace("postgres://", "postgresql+psycopg://", 1)
    elif cleaned.startswith("postgresql://") and not cleaned.startswith("postgresql+"):
        cleaned = cleaned.replace("postgresql://", "postgresql+psycopg://", 1)

    if "://" in cleaned and "@" in cleaned:
        scheme, rest = cleaned.split("://", 1)
        if rest.count("@") > 1:
            creds_part, target_part = rest.rsplit("@", 1)
            if ":" in creds_part:
                user_raw, pwd_raw = creds_part.split(":", 1)
                user = unquote(user_raw)
                pwd = unquote(pwd_raw) if "%" in pwd_raw else pwd_raw
                host_port, _, db_and_query = target_part.partition("/")
                host, _, port_str = host_port.partition(":")
                db_name, _, query_str = db_and_query.partition("?")
                query_dict = {}
                if query_str:
                    for pair in query_str.split("&"):
                        if "=" in pair:
                            k, v = pair.split("=", 1)
                            query_dict[unquote(k)] = unquote(v)
                return URL.create(
                    drivername=scheme,
                    username=user,
                    password=pwd,
                    host=host,
                    port=int(port_str) if port_str.isdigit() else None,
                    database=db_name or None,
                    query=query_dict,
                ).render_as_string(hide_password=False)

    return cleaned


def create_db_engine(db_url: str):
    """Instantiate a resilient SQLAlchemy 2.0 engine."""
    normalized_url = get_normalized_database_url(db_url)
    
    if normalized_url.startswith("sqlite"):
        sqlite_engine = create_engine(
            normalized_url,
            connect_args={"check_same_thread": False},
        )
        @event.listens_for(sqlite_engine, "connect")
        def _attach_sqlite_auth(dbapi_con, con_record):
            if type(dbapi_con).__module__ == "sqlite3":
                cursor = dbapi_con.cursor()
                try:
                    cursor.execute("ATTACH DATABASE ':memory:' AS auth")
                except Exception:
                    pass
                finally:
                    cursor.close()
        return sqlite_engine
    
    return create_engine(
        normalized_url,
        pool_size=5,
        max_overflow=5,
        pool_pre_ping=True,
        pool_recycle=300,
        connect_args={"connect_timeout": 10},
    )


# Primary application engine and sessionmaker
engine = create_db_engine(settings.database_url)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    """FastAPI dependency for yielding transactional database sessions.
    
    Ensures safe lifecycle management: session rolls back on unhandled error and is always closed.
    """
    db = SessionLocal()
    try:
        yield db
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


def check_db_connection(target_engine=None) -> Tuple[bool, str]:
    """Verify live database connectivity by executing a lightweight query.
    
    Returns:
        Tuple of (is_healthy: bool, status_message: str)
    """
    eng = target_engine or engine
    try:
        with eng.connect() as conn:
            conn.execute(text("SELECT 1"))
        return True, "Database connection healthy"
    except Exception as exc:
        logger.warning("Database connectivity check failed: %s", exc)
        return False, str(exc)
