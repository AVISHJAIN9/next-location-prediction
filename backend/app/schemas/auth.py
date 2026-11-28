from datetime import datetime
from typing import Optional
import re
from pydantic import BaseModel, ConfigDict, Field, field_validator

try:
    from backend.app.schemas.privacy import ConsentOut
except ImportError:
    from app.schemas.privacy import ConsentOut

EMAIL_REGEX = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterRequest(BaseModel):
    """Registration request with name, email, and password."""
    name: str = Field(..., min_length=2, max_length=100, description="Full name")
    email: str = Field(..., description="Unique email address")
    password: str = Field(..., min_length=6, max_length=128, description="Account password")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Invalid email format.")
        return cleaned


class LoginRequest(BaseModel):
    """Login request accepting email and password."""
    email: str = Field(..., description="User email")
    password: str = Field(..., description="User password")

    @field_validator("email")
    @classmethod
    def validate_email(cls, v: str) -> str:
        cleaned = v.strip().lower()
        if not EMAIL_REGEX.match(cleaned):
            raise ValueError("Invalid email format.")
        return cleaned


class UserOut(BaseModel):
    """User profile response."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    is_demo: bool
    created_at: datetime
    checkin_count: Optional[int] = 0
    consent: Optional[ConsentOut] = None


class DemoUserOut(BaseModel):
    """Summary of demo personas for frontend profile switcher."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    email: str
    is_demo: bool
    checkin_count: int
    consent_given: bool


class TokenResponse(BaseModel):
    """JWT Token response returned upon login or demo switch."""
    access_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    user: Optional[UserOut] = None
