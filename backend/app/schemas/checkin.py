from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator


class CheckInCreate(BaseModel):
    """
    Schema for recording a new user check-in.
    Accepts explicit coordinates OR place_id OR custom place name & category.
    """
    user_id: Optional[int] = None
    place_id: Optional[str] = None
    place_name: Optional[str] = None
    category: Optional[str] = None
    lat: Optional[float] = Field(None, ge=-90.0, le=90.0, description="WGS84 latitude")
    lon: Optional[float] = Field(None, ge=-180.0, le=180.0, description="WGS84 longitude")
    timestamp: Optional[datetime] = None
    temperature: Optional[float] = Field(None, ge=-50.0, le=60.0)
    is_raining: Optional[bool] = False

    @field_validator("timestamp")
    @classmethod
    def validate_timestamp(cls, v: Optional[datetime]) -> Optional[datetime]:
        if v is not None:
            # Normalize to UTC naive for consistent database checks
            now = datetime.now(timezone.utc)
            cmp_v = v if v.tzinfo is not None else v.replace(tzinfo=timezone.utc)
            if cmp_v > now + timedelta(hours=24):
                raise ValueError("Check-in timestamp cannot be more than 24 hours in the future.")
            if v.tzinfo is not None:
                return v.astimezone(timezone.utc).replace(tzinfo=None)
        return v

    @field_validator("lat", "lon")
    @classmethod
    def validate_coords_precision(cls, v: Optional[float]) -> Optional[float]:
        if v is not None:
            return round(v, 6)
        return v


class CheckInOut(BaseModel):
    """Response schema for recorded check-in."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    place_id: str
    place_name: Optional[str] = None
    category: Optional[str] = None
    lat: float
    lon: float
    h3_cell: str
    timestamp: datetime
    session_id: Optional[int] = None
    split_tag: Optional[str] = "train"
    temperature: Optional[float] = None
    is_raining: bool = False
    created_at: datetime


class HistoryFilterParams(BaseModel):
    """Query parameter validation for history filtering."""
    limit: int = Field(50, ge=1, le=1000)
    offset: int = Field(0, ge=0)
    start_date: Optional[datetime] = None
    end_date: Optional[datetime] = None
    category: Optional[str] = None
    weekday: Optional[int] = Field(None, ge=0, le=6, description="0=Monday, 6=Sunday")
    order: str = Field("desc", pattern="^(asc|desc)$")


class HistoryItemOut(BaseModel):
    """Detailed history row joined with place metadata."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    place_id: str
    place_name: str
    category: str
    lat: float
    lon: float
    h3_cell: str
    timestamp: datetime
    session_id: Optional[int] = None
    split_tag: Optional[str] = None
    temperature: Optional[float] = None
    is_raining: bool = False


class HistoryResponse(BaseModel):
    """Paginated user check-in history response with available category filters."""
    user_id: int
    total: int
    limit: int
    offset: int
    categories: List[str]
    checkins: List[HistoryItemOut]
