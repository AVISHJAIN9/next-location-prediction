from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session

try:
    from backend.app.core.security import get_current_user
    from backend.app.db.session import get_db
    from backend.app.models.checkin import CheckIn
    from backend.app.models.feature_store import FeatureStore
    from backend.app.models.feedback import Feedback
    from backend.app.models.prediction import PredictionLog
    from backend.app.models.privacy import PrivacyConsent
    from backend.app.models.session import Session as UserSession
    from backend.app.models.user import User
    from backend.app.schemas.privacy import (
        ConsentOut,
        ConsentUpdateRequest,
        DataDeletionResponse,
    )
except ImportError:
    from app.core.security import get_current_user
    from app.db.session import get_db
    from app.models.checkin import CheckIn
    from app.models.feature_store import FeatureStore
    from app.models.feedback import Feedback
    from app.models.prediction import PredictionLog
    from app.models.privacy import PrivacyConsent
    from app.models.session import Session as UserSession
    from app.models.user import User
    from app.schemas.privacy import (
        ConsentOut,
        ConsentUpdateRequest,
        DataDeletionResponse,
    )

router = APIRouter(prefix="/privacy", tags=["Privacy"])


@router.get("/consent", response_model=ConsentOut)
def get_privacy_consent(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Fetches the active user's location tracking & analytics consent status."""
    consent = (
        db.query(PrivacyConsent)
        .filter(PrivacyConsent.user_id == current_user.id)
        .first()
    )
    if not consent:
        consent = PrivacyConsent(
            user_id=current_user.id,
            location_tracking_allowed=False,
            analytics_allowed=False,
            consent_version="1.0",
        )
        db.add(consent)
        db.commit()
        db.refresh(consent)

    return ConsentOut(
        user_id=consent.user_id,
        location_tracking_allowed=consent.location_tracking_allowed,
        analytics_allowed=consent.analytics_allowed,
        consent_version=consent.consent_version,
        updated_at=consent.updated_at,
    )


@router.put("/consent", response_model=ConsentOut)
def update_privacy_consent(
    request: ConsentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Updates user location tracking and analytics permissions."""
    consent = (
        db.query(PrivacyConsent)
        .filter(PrivacyConsent.user_id == current_user.id)
        .first()
    )
    now = datetime.now(timezone.utc).replace(tzinfo=None)

    if not consent:
        consent = PrivacyConsent(
            user_id=current_user.id,
            location_tracking_allowed=request.location_tracking_allowed,
            analytics_allowed=request.analytics_allowed or False,
            consent_version=request.consent_version or "1.0",
            updated_at=now,
        )
        db.add(consent)
    else:
        consent.location_tracking_allowed = request.location_tracking_allowed
        if request.analytics_allowed is not None:
            consent.analytics_allowed = request.analytics_allowed
        if request.consent_version:
            consent.consent_version = request.consent_version
        consent.updated_at = now

    db.commit()
    db.refresh(consent)

    return ConsentOut(
        user_id=consent.user_id,
        location_tracking_allowed=consent.location_tracking_allowed,
        analytics_allowed=consent.analytics_allowed,
        consent_version=consent.consent_version,
        updated_at=consent.updated_at,
    )


@router.delete("/my-data", response_model=DataDeletionResponse)
def right_to_be_forgotten(
    delete_account: bool = Query(
        False, description="Whether to also purge the user account (non-demo only)"
    ),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """
    DPDP/GDPR Right-to-be-Forgotten endpoint:
    Deletes all personal check-ins, sessions, predictions log, feedback, and user-scoped feature store entries.
    If current user is a demo persona, the user profile is preserved and consent is reset.
    If non-demo and delete_account=True, the account row is deleted.
    """
    user_id = current_user.id

    # Count records before deleting
    chk_count = (
        db.query(CheckIn).filter(CheckIn.user_id == user_id).delete(synchronize_session=False)
    )
    sess_count = (
        db.query(UserSession)
        .filter(UserSession.user_id == user_id)
        .delete(synchronize_session=False)
    )
    fb_count = (
        db.query(Feedback).filter(Feedback.user_id == user_id).delete(synchronize_session=False)
    )
    pred_count = (
        db.query(PredictionLog)
        .filter(PredictionLog.user_id == user_id)
        .delete(synchronize_session=False)
    )
    feat_count = (
        db.query(FeatureStore)
        .filter(
            FeatureStore.entity_key == str(user_id),
            FeatureStore.entity_type.in_(["user_profile", "user_transition"]),
        )
        .delete(synchronize_session=False)
    )

    # Reset consent
    consent = (
        db.query(PrivacyConsent).filter(PrivacyConsent.user_id == user_id).first()
    )
    if consent:
        consent.location_tracking_allowed = False
        consent.analytics_allowed = False
        consent.updated_at = datetime.now(timezone.utc).replace(tzinfo=None)

    # If delete_account is requested on non-demo user
    if delete_account and not current_user.is_demo:
        if consent:
            db.delete(consent)
        db.delete(current_user)

    db.commit()

    return DataDeletionResponse(
        status="purged",
        user_id=user_id,
        records_deleted={
            "check_ins": chk_count,
            "sessions": sess_count,
            "predictions_log": pred_count,
            "feedback": fb_count,
            "feature_store": feat_count,
        },
        timestamp=datetime.now(timezone.utc),
    )
