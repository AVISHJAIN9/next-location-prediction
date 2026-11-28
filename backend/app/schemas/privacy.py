from datetime import datetime
from typing import Dict, Optional
from pydantic import BaseModel, ConfigDict, Field


class ConsentUpdateRequest(BaseModel):
    """Schema for updating DPDP/GDPR location & analytics consent."""
    location_tracking_allowed: bool
    analytics_allowed: Optional[bool] = False
    consent_version: Optional[str] = "1.0"


class ConsentOut(BaseModel):
    """Schema for privacy consent status."""
    model_config = ConfigDict(from_attributes=True)

    user_id: int
    location_tracking_allowed: bool
    analytics_allowed: bool
    consent_version: str
    updated_at: datetime


class DataDeletionResponse(BaseModel):
    """Schema returned after a Right-to-be-Forgotten purge."""
    status: str
    user_id: int
    records_deleted: Dict[str, int]
    timestamp: datetime
