"""SQLAlchemy database engine and session helpers for PostgreSQL (Supabase) and MySQL."""

from collections.abc import Generator
import logging
from typing import Any

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.engine import make_url
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.config import get_settings

logger = logging.getLogger(__name__)


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models."""


settings = get_settings()
db_url = settings.resolved_database_url
parsed_url = make_url(db_url)
driver_name = parsed_url.drivername or ""

connect_args: dict[str, Any] = {}
if driver_name.startswith("postgresql"):
    host = (parsed_url.host or "").lower()
    has_sslmode = "sslmode" in (parsed_url.query or {})
    if not has_sslmode and host not in ("", "localhost", "127.0.0.1"):
        connect_args["sslmode"] = "require"
elif driver_name.startswith("mysql") and settings.mysql_ssl:
    connect_args["ssl"] = {"ssl_mode": "REQUIRED"}

engine = create_engine(
    db_url,
    pool_pre_ping=True,
    pool_recycle=1800,
    echo=False,
    connect_args=connect_args,
)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)


def get_db() -> Generator[Session, None, None]:
    """Yield a scoped database session per FastAPI request."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_database_tables() -> bool:
    """Create missing database tables if the configured database is reachable."""
    try:
        # Import ORM models so Base.metadata knows all tables before create_all
        import app.db.models  # noqa: F401

        Base.metadata.create_all(bind=engine)
        return True
    except Exception as exc:
        logger.warning("Database table initialization skipped or failed: %s", exc)
        return False


def check_database_connection() -> dict[str, Any]:
    """Verify database connectivity and inspect schema tables."""
    db_name = parsed_url.database or settings.mysql_database
    dialect = parsed_url.get_backend_name()
    try:
        with engine.connect() as connection:
            connection.execute(text("SELECT 1"))
            tables = sorted(inspect(connection).get_table_names())
        return {
            "connected": True,
            "dialect": dialect,
            "database": db_name,
            "tables": tables,
            "error": None,
        }
    except Exception as exc:
        logger.warning("Database connection check failed (%s): %s", dialect, exc)
        return {
            "connected": False,
            "dialect": dialect,
            "database": db_name,
            "tables": [],
            "error": str(exc),
        }
