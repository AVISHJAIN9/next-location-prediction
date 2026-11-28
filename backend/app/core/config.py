import json
import os
from typing import List, Union
from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """
    Application configuration with safe localhost defaults.
    Reads environment variables from backend/.env or .env.
    """
    model_config = SettingsConfigDict(
        env_file=(".env", "backend/.env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    PROJECT_NAME: str = "Next Location Prediction API"
    VERSION: str = "1.0.0"
    API_V1_STR: str = "/api"

    # Database
    SQLITE_URL: str = "sqlite:///./next_location.db"

    # JWT Authentication
    JWT_SECRET_KEY: str = "local-dev-jwt-secret-key-32-chars-min-change-me!"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # CORS & Networking
    CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

    # In-memory Rate Limiting & Caching
    RATE_LIMIT_PER_MIN: int = 600
    CACHE_TTL_SECONDS: int = 60

    # Latency Budget & Observability
    LATENCY_BUDGET_MS: int = 300
    LOG_LEVEL: str = "INFO"

    # Weather Service
    ENABLE_LIVE_WEATHER: bool = True

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            v_stripped = v.strip()
            if v_stripped.startswith("[") and v_stripped.endswith("]"):
                try:
                    parsed = json.loads(v_stripped)
                    if isinstance(parsed, list):
                        return [str(item) for item in parsed]
                except Exception:
                    pass
            return [i.strip() for i in v_stripped.split(",") if i.strip()]
        return v


settings = Settings()
