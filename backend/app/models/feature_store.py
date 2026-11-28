from datetime import datetime
from sqlalchemy import DateTime, Index, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

try:
    from backend.app.db.base_class import Base
except ImportError:
    from app.db.base_class import Base


class FeatureStore(Base):
    """
    FeatureStore entity caching precomputed statistics strictly from train data
    (user profiles, transition matrices, place-hour priors, popularity stats).
    """
    __tablename__ = "feature_store"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    entity_type: Mapped[str] = mapped_column(
        String, nullable=False
    )  # 'user_profile'|'user_transition'|'global_transition'|'place_hour'|'place_dow'|'place_stats'
    entity_key: Mapped[str] = mapped_column(String, nullable=False)
    payload_json: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime, default=datetime.utcnow, onupdate=datetime.utcnow, nullable=False
    )

    __table_args__ = (
        Index("uq_feature_store_type_key", "entity_type", "entity_key", unique=True),
    )
