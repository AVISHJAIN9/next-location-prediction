from typing import List
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

try:
    from backend.app.core.config import settings
    from backend.app.core.security import (
        create_access_token,
        get_current_user,
        hash_password,
        verify_password,
    )
    from backend.app.db.session import get_db
    from backend.app.models.checkin import CheckIn
    from backend.app.models.privacy import PrivacyConsent
    from backend.app.models.user import User
    from backend.app.schemas.auth import (
        DemoUserOut,
        LoginRequest,
        RegisterRequest,
        TokenResponse,
        UserOut,
    )
    from backend.app.schemas.privacy import ConsentOut
except ImportError:
    from app.core.config import settings
    from app.core.security import (
        create_access_token,
        get_current_user,
        hash_password,
        verify_password,
    )
    from app.db.session import get_db
    from app.models.checkin import CheckIn
    from app.models.privacy import PrivacyConsent
    from app.models.user import User
    from app.schemas.auth import (
        DemoUserOut,
        LoginRequest,
        RegisterRequest,
        TokenResponse,
        UserOut,
    )
    from app.schemas.privacy import ConsentOut

router = APIRouter(prefix="/auth", tags=["Auth"])


def _build_user_out(user: User, db: Session) -> UserOut:
    checkin_count = (
        db.query(func.count(CheckIn.id)).filter(CheckIn.user_id == user.id).scalar()
        or 0
    )
    consent = user.privacy_consent
    if not consent:
        consent = (
            db.query(PrivacyConsent).filter(PrivacyConsent.user_id == user.id).first()
        )

    consent_out = None
    if consent:
        consent_out = ConsentOut(
            user_id=consent.user_id,
            location_tracking_allowed=consent.location_tracking_allowed,
            analytics_allowed=consent.analytics_allowed,
            consent_version=consent.consent_version,
            updated_at=consent.updated_at,
        )

    return UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        is_demo=user.is_demo,
        created_at=user.created_at,
        checkin_count=checkin_count,
        consent=consent_out,
    )


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(request: RegisterRequest, db: Session = Depends(get_db)):
    """Registers a new user profile with bcrypt credentials and initializes privacy consent."""
    existing_user = db.query(User).filter(User.email == request.email.lower()).first()
    if existing_user:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email address already exists.",
        )

    new_user = User(
        name=request.name.strip(),
        email=request.email.lower().strip(),
        password_hash=hash_password(request.password),
        is_demo=False,
    )
    db.add(new_user)
    db.flush()

    # Create default privacy consent (opt-in required)
    default_consent = PrivacyConsent(
        user_id=new_user.id,
        location_tracking_allowed=False,
        analytics_allowed=False,
        consent_version="1.0",
    )
    db.add(default_consent)
    db.commit()
    db.refresh(new_user)

    access_token = create_access_token(new_user.id)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_build_user_out(new_user, db),
    )


@router.post("/login", response_model=TokenResponse)
def login(request: LoginRequest, db: Session = Depends(get_db)):
    """Authenticates email & password, returning signed JWT and user metadata."""
    user = db.query(User).filter(User.email == request.email.lower().strip()).first()
    if not user or not verify_password(request.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access_token = create_access_token(user.id)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_build_user_out(user, db),
    )


@router.get("/me", response_model=UserOut)
def get_current_user_profile(
    current_user: User = Depends(get_current_user), db: Session = Depends(get_db)
):
    """Returns the authenticated user's profile, check-in count, and privacy consent status."""
    return _build_user_out(current_user, db)


@router.get("/demo-users", response_model=List[DemoUserOut])
def list_demo_users(db: Session = Depends(get_db)):
    """Returns all seeded demo personas for the Frontend Profile Switcher."""
    demo_users = db.query(User).filter(User.is_demo.is_(True)).order_by(User.id.asc()).all()
    results = []
    for u in demo_users:
        checkin_count = (
            db.query(func.count(CheckIn.id)).filter(CheckIn.user_id == u.id).scalar()
            or 0
        )
        consent = (
            db.query(PrivacyConsent).filter(PrivacyConsent.user_id == u.id).first()
        )
        consent_given = consent.location_tracking_allowed if consent else False
        results.append(
            DemoUserOut(
                id=u.id,
                name=u.name,
                email=u.email,
                is_demo=u.is_demo,
                checkin_count=checkin_count,
                consent_given=consent_given,
            )
        )
    return results


@router.post("/demo-switch/{user_id}", response_model=TokenResponse)
def switch_demo_persona(user_id: int, db: Session = Depends(get_db)):
    """
    Issues a valid local JWT for any demo persona (is_demo=True) in 1 click
    without password re-entry. Rejects non-demo users with HTTP 403.
    """
    user = db.query(User).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {user_id} was not found.",
        )

    if not user.is_demo:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Single-click demo switching is restricted to seeded demo personas.",
        )

    access_token = create_access_token(user.id)
    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        expires_in_seconds=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        user=_build_user_out(user, db),
    )
