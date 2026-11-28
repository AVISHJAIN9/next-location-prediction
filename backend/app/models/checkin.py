from datetime import datetime
from typing import Optional
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Index, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

try:
    from backend.app.db.base_class import Base
except ImportError:
    from app.db.base_class import Base


class CheckIn(Base):
    """
    CheckIn entity recording a user's presence at a place with spatial and environmental context.
    """
    __tablename__ = "check_ins"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False
    )
    place_id: Mapped[str] = mapped_column(
        String, ForeignKey("places.place_id"), nullable=False
    )
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    h3_cell: Mapped[str] = mapped_column(String, index=True, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(DateTime, index=True, nullable=False)
    session_id: Mapped[Optional[int]] = mapped_column(
        Integer, ForeignKey("sessions.id", ondelete="SET NULL"), nullable=True
    )
    split_tag: Mapped[str] = mapped_column(
        String, index=True, default="train", nullable=False
    )  # 'train' | 'val' | 'test'
    temperature: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    is_raining: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    __table_args__ = (
        Index("ix_checkins_user_timestamp", "user_id", "timestamp"),
    )

    # Relationships
    user = relationship("User", back_populates="check_ins")
    place = relationship("Place", back_populates="check_ins")
    session = relationship("Session", back_populates="check_ins")
