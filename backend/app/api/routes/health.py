import time
from typing import Any, Dict
from fastapi import APIRouter, Depends
from sqlalchemy import func, text
from sqlalchemy.orm import Session

try:
    from backend.app.core.config import settings
    from backend.app.db.session import get_db
    from backend.app.models.checkin import CheckIn
    from backend.app.models.feature_store import FeatureStore
    from backend.app.models.place import Place
    from backend.app.models.session import Session as UserSession
    from backend.app.models.user import User
except ImportError:
    from app.core.config import settings
    from app.db.session import get_db
    from app.models.checkin import CheckIn
    from app.models.feature_store import FeatureStore
    from app.models.place import Place
    from app.models.session import Session as UserSession
    from app.models.user import User

router = APIRouter(tags=["System & Health"])

SERVER_START_TIME = time.time()


@router.get("/health", response_model=Dict[str, Any])
def health_check(db: Session = Depends(get_db)) -> Dict[str, Any]:
    """
    Health check endpoint returning system status, version, uptime,
    live database connection status, and table row counts.
    """
    uptime = round(time.time() - SERVER_START_TIME, 2)
    db_status = "connected"
    counts = {
        "users": 0,
        "places": 0,
        "check_ins": 0,
        "sessions": 0,
        "feature_store_entries": 0,
    }

    try:
        # Verify database connection with SELECT 1
        db.execute(text("SELECT 1"))

        # Query table row counts
        counts["users"] = db.query(func.count(User.id)).scalar() or 0
        counts["places"] = db.query(func.count(Place.place_id)).scalar() or 0
        counts["check_ins"] = db.query(func.count(CheckIn.id)).scalar() or 0
        counts["sessions"] = db.query(func.count(UserSession.id)).scalar() or 0
        counts["feature_store_entries"] = db.query(func.count(FeatureStore.id)).scalar() or 0
    except Exception as exc:
        db_status = f"disconnected: {str(exc)}"

    return {
        "status": "healthy" if db_status == "connected" else "degraded",
        "version": settings.VERSION,
        "uptime_seconds": uptime,
        "db_status": db_status,
        "database_records": counts,
    }
