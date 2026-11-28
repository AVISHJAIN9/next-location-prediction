from datetime import datetime
from sqlalchemy import DateTime, Float, Integer, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

try:
    from backend.app.db.base_class import Base
except ImportError:
    from app.db.base_class import Base


class Place(Base):
    """
    Place entity representing physical venues, POIs, and transit hubs.
    """
    __tablename__ = "places"

    place_id: Mapped[str] = mapped_column(String, primary_key=True)
    name: Mapped[str] = mapped_column(String, index=True, nullable=False)
    category: Mapped[str] = mapped_column(String, index=True, nullable=False)
    lat: Mapped[float] = mapped_column(Float, nullable=False)
    lon: Mapped[float] = mapped_column(Float, nullable=False)
    h3_cell: Mapped[str] = mapped_column(String, index=True, nullable=False)
    poi_density_500m: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    nearest_transit_dist: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    popularity_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    unique_users_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, nullable=False)

    # Relationships
    check_ins = relationship("CheckIn", back_populates="place")
