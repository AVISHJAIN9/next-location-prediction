from datetime import datetime
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

try:
    from backend.app.db.base_class import Base
except ImportError:
    from app.db.base_class import Base


class PrivacyConsent(Base):
    """
    PrivacyConsent entity enforcing DPDP/GDPR location tracking and analytics permissions.
    """
    __tablename__ = "privacy_consents"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False
    )
    location_tracking_allowed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    analytics_allowed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    consent_version: Mapped[str] = mapped_column(String, default="1.0", nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )

    # Relationships
    user = relationship("User", back_populates="privacy_consent")
