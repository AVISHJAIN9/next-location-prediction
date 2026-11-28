from datetime import datetime
from typing import Optional
from sqlalchemy import DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

try:
    from backend.app.db.base_class import Base
except ImportError:
    from app.db.base_class import Base


class PredictionLog(Base):
    """
    Prediction log entity recording inference calls, latency, top-1 and top-k predictions.
    """
    __tablename__ = "predictions_log"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    model_version: Mapped[str] = mapped_column(String, nullable=False)
    model_name: Mapped[str] = mapped_column(String, nullable=False)
    ab_variant: Mapped[str] = mapped_column(String, default="default", nullable=False)
    input_place_id: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    predicted_places_json: Mapped[str] = mapped_column(Text, nullable=False)
    top1_place_id: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    top1_prob: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    actual_place_id: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    latency_ms: Mapped[float] = mapped_column(Float, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, index=True, default=datetime.utcnow, nullable=False
    )

    # Relationships
    user = relationship("User", back_populates="predictions")
    feedbacks = relationship("Feedback", back_populates="prediction", cascade="all, delete-orphan")
