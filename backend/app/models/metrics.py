from datetime import datetime
from sqlalchemy import Boolean, DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

try:
    from backend.app.db.base_class import Base
except ImportError:
    from app.db.base_class import Base


class ModelMetric(Base):
    """
    ModelMetric entity tracking offline and online evaluation scores across model architectures.
    """
    __tablename__ = "model_metrics"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    model_name: Mapped[str] = mapped_column(String, nullable=False)
    model_version: Mapped[str] = mapped_column(String, nullable=False)
    acc_at_1: Mapped[float] = mapped_column(Float, nullable=False)
    acc_at_5: Mapped[float] = mapped_column(Float, nullable=False)
    acc_at_10: Mapped[float] = mapped_column(Float, nullable=False)
    mrr: Mapped[float] = mapped_column(Float, nullable=False)
    avg_latency_ms: Mapped[float] = mapped_column(Float, nullable=False)
    source: Mapped[str] = mapped_column(String, default="test_set_final", nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    evaluated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, nullable=False
    )
