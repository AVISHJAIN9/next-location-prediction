import os
from typing import Generator
from sqlalchemy import create_engine, event
from sqlalchemy.engine import Engine
from sqlalchemy.orm import declarative_base, sessionmaker

try:
    from backend.app.core.config import settings
except ImportError:
    from app.core.config import settings


def get_sqlite_url() -> str:
    """
    Resolves SQLite URL to an absolute path pointing to backend/next_location.db
    if a relative path like sqlite:///./next_location.db is configured.
    """
    url = settings.SQLITE_URL
    if url.startswith("sqlite:///") and not url.startswith("sqlite:////") and ":memory:" not in url:
        path = url[len("sqlite:///"):]
        if path.startswith("./"):
            path = path[2:]
        backend_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
        abs_path = os.path.join(backend_dir, path)
        return f"sqlite:///{abs_path}"
    return url


# Configure SQLite Engine with check_same_thread=False
DATABASE_URL = get_sqlite_url()
engine = create_engine(
    DATABASE_URL,
    connect_args={"check_same_thread": False},
    echo=False,
)


@event.listens_for(engine, "connect")
def set_sqlite_pragma(dbapi_connection, connection_record):
    """
    Enables SQLite WAL (Write-Ahead Logging) mode, foreign key enforcement,
    and optimized synchronous=NORMAL with busy_timeout for concurrency.
    """
    cursor = dbapi_connection.cursor()
    cursor.execute("PRAGMA foreign_keys=ON;")
    cursor.execute("PRAGMA journal_mode=WAL;")
    cursor.execute("PRAGMA synchronous=NORMAL;")
    cursor.execute("PRAGMA busy_timeout=30000;")
    cursor.execute("PRAGMA cache_size=-64000;")
    cursor.execute("PRAGMA temp_store=MEMORY;")
    cursor.execute("PRAGMA mmap_size=268435456;")
    cursor.close()


SessionLocal = sessionmaker(autocommit=False, autoflush=False, expire_on_commit=False, bind=engine)


def get_db() -> Generator:
    """
    FastAPI dependency yielding a scoped database session.
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
