import asyncio
import csv
import hashlib
import io
import json
import time
from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from sqlalchemy import Integer, cast, distinct, func
from sqlalchemy.orm import Session

try:
    from backend.app.api.routes.predictions import invalidate_observability_caches
    from backend.app.api.routes.ws import connection_manager
    from backend.app.core.cache import prediction_cache
    from backend.app.core.security import get_optional_current_user
    from backend.app.core.spatial import latlng_to_h3
    from backend.app.db.session import get_db
    from backend.app.models.checkin import CheckIn
    from backend.app.models.place import Place
    from backend.app.models.privacy import PrivacyConsent
    from backend.app.models.session import Session as UserSession
    from backend.app.models.user import User
    from backend.app.schemas.checkin import (
        CheckInCreate,
        CheckInOut,
        HistoryItemOut,
        HistoryResponse,
    )
except ImportError:
    from app.api.routes.ws import connection_manager
    from app.core.cache import prediction_cache
    from app.core.security import get_optional_current_user
    from app.core.spatial import latlng_to_h3
    from app.db.session import get_db
    from app.models.checkin import CheckIn
    from app.models.place import Place
    from app.models.privacy import PrivacyConsent
    from app.models.session import Session as UserSession
    from app.models.user import User
    from app.schemas.checkin import (
        CheckInCreate,
        CheckInOut,
        HistoryItemOut,
        HistoryResponse,
    )

router = APIRouter(tags=["Check-ins & History"])


@router.post("/checkin", status_code=status.HTTP_201_CREATED)
def record_checkin(
    request: CheckInCreate,
    current_user: Optional[User] = Depends(get_optional_current_user),
    db: Session = Depends(get_db),
):
    """
    Records a user check-in at a place or coordinates:
    1. Verifies DPDP/GDPR location tracking consent (HTTP 403 if missing).
    2. Matches existing place_id OR creates custom place if place_name & category are supplied.
    3. Computes H3 cell index (res 8).
    4. Segments check-ins into sessions (inactivity gap > 24h triggers new session).
    5. Increments place popularity count.
    """
    user_id = request.user_id or (current_user.id if current_user else None)
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="user_id is required either in request payload or via Bearer authorization.",
        )

    # Verify user exists
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} does not exist.",
        )

    # Verify DPDP / GDPR Privacy Consent
    consent = (
        db.query(PrivacyConsent).filter(PrivacyConsent.user_id == user_id).first()
    )
    if not consent or not consent.location_tracking_allowed:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Location tracking consent required.",
        )

    # Resolve place and coordinates
    place: Optional[Place] = None
    if request.place_id:
        place = db.query(Place).filter(Place.place_id == request.place_id).first()
        if not place and (request.lat is None or request.lon is None):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Place ID '{request.place_id}' was not found and coordinates were not provided.",
            )
        if place:
            lat = request.lat if request.lat is not None else place.lat
            lon = request.lon if request.lon is not None else place.lon
            place_id = place.place_id
        else:
            lat, lon = request.lat, request.lon
            place_id = request.place_id
    elif request.place_name and request.category and request.lat is not None and request.lon is not None:
        slug = request.place_name.lower().strip().replace(" ", "_")[:24]
        place_id = f"plc_custom_{slug}_{int(time.time())}"
        h3_c = latlng_to_h3(request.lat, request.lon, res=8)
        place = Place(
            place_id=place_id,
            name=request.place_name.strip(),
            category=request.category.strip(),
            lat=request.lat,
            lon=request.lon,
            h3_cell=h3_c,
            poi_density_500m=0,
            nearest_transit_dist=0.0,
            popularity_count=0,
            unique_users_count=0,
        )
        db.add(place)
        db.flush()
        lat, lon = request.lat, request.lon
    elif request.lat is not None and request.lon is not None:
        lat, lon = request.lat, request.lon
        place_id = f"plc_loc_{round(lat, 4)}_{round(lon, 4)}"
        place = db.query(Place).filter(Place.place_id == place_id).first()
        if not place:
            h3_c = latlng_to_h3(lat, lon, res=8)
            place = Place(
                place_id=place_id,
                name="Custom Location",
                category="Custom",
                lat=lat,
                lon=lon,
                h3_cell=h3_c,
                poi_density_500m=0,
                nearest_transit_dist=0.0,
                popularity_count=0,
                unique_users_count=0,
            )
            db.add(place)
            db.flush()
    else:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Must provide either place_id, coordinates (lat, lon), or custom place_name + category + lat + lon.",
        )

    h3_cell = latlng_to_h3(lat, lon, res=8)
    ts = request.timestamp or datetime.now(timezone.utc).replace(tzinfo=None)

    # Increment place popularity
    if place:
        place.popularity_count += 1

    # Session Management: Check last check-in gap
    latest_chk = (
        db.query(CheckIn)
        .filter(CheckIn.user_id == user_id)
        .order_by(CheckIn.timestamp.desc())
        .first()
    )

    session_id = None
    if (
        latest_chk
        and latest_chk.session_id
        and (ts - latest_chk.timestamp) <= timedelta(hours=24)
    ):
        session_id = latest_chk.session_id
        user_sess = db.query(UserSession).filter(UserSession.id == session_id).first()
        if user_sess:
            user_sess.end_time = max(user_sess.end_time, ts)
            user_sess.checkin_count += 1
            try:
                seq = json.loads(user_sess.place_sequence_json)
            except Exception:
                seq = []
            seq.append(place_id)
            user_sess.place_sequence_json = json.dumps(seq)
    else:
        new_sess = UserSession(
            user_id=user_id,
            start_time=ts,
            end_time=ts,
            place_sequence_json=json.dumps([place_id]),
            checkin_count=1,
            split_tag="train",
        )
        db.add(new_sess)
        db.flush()
        session_id = new_sess.id

    new_chk = CheckIn(
        user_id=user_id,
        place_id=place_id,
        lat=lat,
        lon=lon,
        h3_cell=h3_cell,
        timestamp=ts,
        session_id=session_id,
        split_tag="train",
        temperature=request.temperature,
        is_raining=request.is_raining or False,
    )
    db.add(new_chk)
    db.commit()
    db.refresh(new_chk)

    # 1. Invalidate any cached predictions for this user and observability stats
    prediction_cache.invalidate_user(user_id)
    invalidate_observability_caches()

    # 2. Asynchronously notify any active WebSocket subscribers
    ws_event = {
        "type": "new_checkin",
        "user_id": user_id,
        "place_id": place_id,
        "place_name": place.name if place else "Unknown Venue",
        "category": place.category if place else "Unknown",
        "timestamp": ts.isoformat(),
    }
    try:
        loop = asyncio.get_event_loop()
        if loop.is_running():
            asyncio.create_task(connection_manager.broadcast_to_user(user_id, ws_event))
    except Exception:
        pass

    return {
        "status": "ok",
        "checkin": CheckInOut(
            id=new_chk.id,
            user_id=new_chk.user_id,
            place_id=new_chk.place_id,
            place_name=place.name if place else None,
            category=place.category if place else None,
            lat=new_chk.lat,
            lon=new_chk.lon,
            h3_cell=new_chk.h3_cell,
            timestamp=new_chk.timestamp,
            session_id=new_chk.session_id,
            split_tag=new_chk.split_tag,
            temperature=new_chk.temperature,
            is_raining=new_chk.is_raining,
            created_at=new_chk.created_at,
        ),
    }


def _build_history_query(
    db: Session,
    user_id: int,
    start_date: Optional[datetime],
    end_date: Optional[datetime],
    category: Optional[str],
    weekday: Optional[int],
):
    query = (
        db.query(
            CheckIn.id,
            CheckIn.place_id,
            Place.name.label("place_name"),
            Place.category,
            CheckIn.lat,
            CheckIn.lon,
            CheckIn.h3_cell,
            CheckIn.timestamp,
            CheckIn.session_id,
            CheckIn.split_tag,
            CheckIn.temperature,
            CheckIn.is_raining,
        )
        .join(Place, CheckIn.place_id == Place.place_id)
        .filter(CheckIn.user_id == user_id)
    )

    if start_date:
        query = query.filter(CheckIn.timestamp >= start_date)
    if end_date:
        query = query.filter(CheckIn.timestamp <= end_date)
    if category:
        query = query.filter(Place.category.ilike(f"%{category.strip()}%"))
    if weekday is not None:
        # SQLite strftime('%w'): 0=Sunday, 1=Monday ... 6=Saturday
        # Python weekday: 0=Monday ... 6=Sunday -> SQLite %w is (weekday + 1) % 7
        sqlite_w = (weekday + 1) % 7
        query = query.filter(
            cast(func.strftime("%w", CheckIn.timestamp), Integer) == sqlite_w
        )

    return query


@router.get("/history/{user_id}", response_model=HistoryResponse)
def get_user_history(
    user_id: int,
    limit: int = Query(50, ge=1, le=1000),
    offset: int = Query(0, ge=0),
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    category: Optional[str] = None,
    weekday: Optional[int] = Query(None, ge=0, le=6),
    order: str = Query("desc", pattern="^(asc|desc)$"),
    db: Session = Depends(get_db),
):
    """
    Fetches paginated, filterable check-in history joined with venue details.
    Filters: start_date, end_date, category, weekday (0=Mon..6=Sun), sorting order.
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} was not found.",
        )

    query = _build_history_query(db, user_id, start_date, end_date, category, weekday)
    total_count = query.count()

    if order.lower() == "asc":
        query = query.order_by(CheckIn.timestamp.asc())
    else:
        query = query.order_by(CheckIn.timestamp.desc())

    records = query.offset(offset).limit(limit).all()

    # Get distinct categories visited by this user
    user_categories = [
        c[0]
        for c in db.query(distinct(Place.category))
        .join(CheckIn, Place.place_id == CheckIn.place_id)
        .filter(CheckIn.user_id == user_id)
        .order_by(Place.category.asc())
        .all()
    ]

    items = [
        HistoryItemOut(
            id=r.id,
            place_id=r.place_id,
            place_name=r.place_name,
            category=r.category,
            lat=r.lat,
            lon=r.lon,
            h3_cell=r.h3_cell,
            timestamp=r.timestamp,
            session_id=r.session_id,
            split_tag=r.split_tag,
            temperature=r.temperature,
            is_raining=r.is_raining,
        )
        for r in records
    ]

    return HistoryResponse(
        user_id=user_id,
        total=total_count,
        limit=limit,
        offset=offset,
        categories=user_categories,
        checkins=items,
    )


@router.get("/history/{user_id}/export")
def export_user_history_csv(
    user_id: int,
    start_date: Optional[datetime] = None,
    end_date: Optional[datetime] = None,
    category: Optional[str] = None,
    weekday: Optional[int] = Query(None, ge=0, le=6),
    order: str = Query("asc", pattern="^(asc|desc)$"),
    anonymize: bool = Query(
        False, description="Apply SHA-256 user ID hashing and 3-decimal coordinate rounding"
    ),
    db: Session = Depends(get_db),
):
    """
    Streams filtered check-in history as a downloadable CSV file.
    If anonymize=True, hashes user_id and rounds lat/lon to 3 decimal places (~110m).
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} was not found.",
        )

    query = _build_history_query(db, user_id, start_date, end_date, category, weekday)
    if order.lower() == "desc":
        query = query.order_by(CheckIn.timestamp.desc())
    else:
        query = query.order_by(CheckIn.timestamp.asc())

    records = query.all()

    salt = "dpdp_local_salt_2026"
    user_display = (
        hashlib.sha256(f"{user_id}_{salt}".encode("utf-8")).hexdigest()[:16]
        if anonymize
        else str(user_id)
    )

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow([
        "user_id",
        "checkin_id",
        "place_id",
        "place_name",
        "category",
        "latitude",
        "longitude",
        "h3_cell",
        "timestamp_utc",
        "session_id",
        "split_tag",
        "temperature",
        "is_raining",
    ])

    for r in records:
        lat = round(r.lat, 3) if anonymize else r.lat
        lon = round(r.lon, 3) if anonymize else r.lon
        writer.writerow([
            user_display,
            r.id,
            r.place_id,
            r.place_name,
            r.category,
            lat,
            lon,
            r.h3_cell,
            r.timestamp.isoformat(),
            r.session_id or "",
            r.split_tag or "",
            r.temperature if r.temperature is not None else "",
            r.is_raining,
        ])

    csv_data = output.getvalue()
    filename = f"checkin_history_user_{user_id}.csv"

    return StreamingResponse(
        iter([csv_data]),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
