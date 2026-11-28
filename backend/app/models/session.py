from datetime import datetime
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

try:
    from backend.app.db.base_class import Base
except ImportError:
    from app.db.base_class import Base


class Session(Base):
    """
    Session entity grouping consecutive check-ins partitioned by >24 hour gap.
    """
    __tablename__ = "sessions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    user_id: Mapped[int] = mapped_column(
        Integer, ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False
    )
    start_time: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    end_time: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    place_sequence_json: Mapped[str] = mapped_column(Text, nullable=False)
    checkin_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    split_tag: Mapped[str] = mapped_column(String, nullable=False)  # 'train' | 'val' | 'test'

    # Relationships
    user = relationship("User", back_populates="sessions")
    check_ins = relationship("CheckIn", back_populates="session")
