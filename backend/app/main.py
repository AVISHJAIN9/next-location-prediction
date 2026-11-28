import logging
import sqlite3
import sys
import time
import uuid
from typing import Callable
from fastapi import APIRouter, FastAPI, Request, Response, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy.exc import OperationalError as SQLAlchemyOperationalError

try:
    from backend.app.api.routes.auth import router as auth_router
    from backend.app.api.routes.checkins import router as checkins_router
    from backend.app.api.routes.health import router as health_router
    from backend.app.api.routes.places import router as places_router
    from backend.app.api.routes.predictions import router as predictions_router
    from backend.app.api.routes.privacy import router as privacy_router
    from backend.app.api.routes.ws import router as ws_router
    from backend.app.core.config import settings
    from backend.app.core.logging_config import setup_logging
    from backend.app.core.rate_limit import RateLimiter, get_client_identifier, rate_limiter
    from backend.app.core.telemetry import telemetry_store
except ImportError:
    from app.api.routes.auth import router as auth_router
    from app.api.routes.checkins import router as checkins_router
    from app.api.routes.health import router as health_router
    from app.api.routes.places import router as places_router
    from app.api.routes.predictions import router as predictions_router
    from app.api.routes.privacy import router as privacy_router
    from app.api.routes.ws import router as ws_router
    from app.core.config import settings
    from app.core.logging_config import setup_logging
    from app.core.rate_limit import RateLimiter, get_client_identifier, rate_limiter
    from app.core.telemetry import telemetry_store

# Initialize structured logging
logger = setup_logging(settings.LOG_LEVEL)

# Strict rate limiter for authentication routes (20 req/min brute force protection)
auth_rate_limiter = RateLimiter(requests_per_minute=20)

# Initialize FastAPI application
app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description="Next Location Prediction API - Strictly Localhost Full-Stack ML Architecture",
    docs_url="/docs",
    redoc_url="/redoc",
    openapi_url="/openapi.json",
)

# Configure CORS Middleware for frontend access
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
    expose_headers=["*"],
)


@app.middleware("http")
async def request_telemetry_and_latency_middleware(
    request: Request, call_next: Callable
) -> Response:
    """
    Middleware that:
    1. Enforces sliding-window rate limiting per client IP / auth token.
    2. Generates or propagates an X-Request-ID header.
    3. Measures total processing latency in milliseconds (X-Process-Time-Ms).
    4. Records live telemetry in TelemetryStore ring buffer.
    5. Emits structured JSON logs and flags any request exceeding the 300ms SLA.
    """
    path = request.url.path

    # Rate limiting (exempt documentation, health checks, and static files)
    is_exempt = (
        path in ("/health", "/api/health", "/api/v1/health", "/docs", "/redoc", "/openapi.json")
        or path.startswith(("/static", "/favicon"))
    )

    remaining_quota = rate_limiter._current_limit
    if not is_exempt:
        client_key = get_client_identifier(request)
        if path in ("/auth/login", "/auth/register"):
            allowed, remaining_quota, retry_after = auth_rate_limiter.check(client_key)
            if not allowed:
                return JSONResponse(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    content={"detail": "Authentication rate limit exceeded. Please wait before retrying."},
                    headers={
                        "Retry-After": str(retry_after),
                        "X-RateLimit-Limit": str(auth_rate_limiter._current_limit),
                        "X-RateLimit-Remaining": "0",
                    },
                )
        else:
            allowed, remaining_quota, retry_after = rate_limiter.check(client_key)
            if not allowed:
                return JSONResponse(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    content={"detail": "Rate limit exceeded. Please wait before making more requests."},
                    headers={
                        "Retry-After": str(retry_after),
                        "X-RateLimit-Limit": str(rate_limiter._current_limit),
                        "X-RateLimit-Remaining": "0",
                    },
                )

    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    start_time = time.perf_counter()

    try:
        response = await call_next(request)
    except Exception as exc:
        latency_ms = round((time.perf_counter() - start_time) * 1000, 2)
        budget_exceeded = latency_ms > settings.LATENCY_BUDGET_MS

        record = logging.LogRecord(
            name="app.request",
            level=logging.ERROR,
            pathname=__file__,
            lineno=75,
            msg=f"Unhandled exception during {request.method} {path}: {exc}",
            args=(),
            exc_info=sys.exc_info(),
        )
        record.request_id = request_id
        record.latency_ms = latency_ms
        record.path = path
        record.method = request.method
        record.status_code = 500
        record.budget_exceeded = budget_exceeded
        record.budget_threshold_ms = settings.LATENCY_BUDGET_MS
        logger.handle(record)

        telemetry_store.record(
            path=path,
            method=request.method,
            status_code=500,
            latency_ms=latency_ms,
            is_prediction=("/predict" in path),
        )
        telemetry_store.record_error(
            path=path,
            method=request.method,
            status_code=500,
            error_type=exc.__class__.__name__,
            message=str(exc),
            request_id=request_id,
            latency_ms=latency_ms,
        )
        raise exc

    latency_ms = round((time.perf_counter() - start_time) * 1000, 2)
    budget_exceeded = latency_ms > settings.LATENCY_BUDGET_MS

    # Attach performance, tracking, and rate limiting headers
    response.headers["X-Request-ID"] = request_id
    response.headers["X-Process-Time-Ms"] = str(latency_ms)
    response.headers["X-RateLimit-Limit"] = str(
        auth_rate_limiter._current_limit if path in ("/auth/login", "/auth/register") else rate_limiter._current_limit
    )
    response.headers["X-RateLimit-Remaining"] = str(max(0, remaining_quota))

    # Record in telemetry ring buffer
    telemetry_store.record(
        path=path,
        method=request.method,
        status_code=response.status_code,
        latency_ms=latency_ms,
        is_prediction=("/predict" in path),
    )

    if response.status_code >= 400:
        telemetry_store.record_error(
            path=path,
            method=request.method,
            status_code=response.status_code,
            error_type=f"HTTP_{response.status_code}",
            message=f"HTTP status {response.status_code} returned for {request.method} {path}",
            request_id=request_id,
            latency_ms=latency_ms,
        )

    log_level = logging.WARNING if budget_exceeded else logging.INFO
    log_message = (
        f"{request.method} {path} -> HTTP {response.status_code} ({latency_ms} ms)"
        + (" [WARNING: LATENCY BUDGET EXCEEDED > 300ms]" if budget_exceeded else "")
    )

    record = logging.LogRecord(
        name="app.request",
        level=log_level,
        pathname=__file__,
        lineno=110,
        msg=log_message,
        args=(),
        exc_info=None,
    )
    record.request_id = request_id
    record.latency_ms = latency_ms
    record.path = path
    record.method = request.method
    record.status_code = response.status_code
    record.budget_exceeded = budget_exceeded
    record.budget_threshold_ms = settings.LATENCY_BUDGET_MS
    logger.handle(record)

    return response


# Assemble API routers
api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(auth_router)
api_router.include_router(privacy_router)
api_router.include_router(checkins_router)
api_router.include_router(places_router)
api_router.include_router(predictions_router)

# Mount API routers under /api/v1, /api, and root level for flexible routing
app.include_router(api_router, prefix="/api/v1")
app.include_router(api_router, prefix=settings.API_V1_STR)
app.include_router(api_router)

# Register WebSocket routers
app.include_router(ws_router)
app.include_router(ws_router, prefix="/api/v1")
app.include_router(ws_router, prefix=settings.API_V1_STR)


@app.get("/", tags=["System & Health"])
def root():
    return {
        "name": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "docs": "/docs",
        "health": "/health",
    }


@app.on_event("startup")
def startup_model_prewarm():
    """
    Warms up model registry and preloads ML artifacts (XGBoost, GRU, Markov tables)
    into RAM at boot to eliminate cold-start latency spikes on the first user request.
    """
    try:
        from backend.app.services.model_registry import ModelRegistry
        reg = ModelRegistry()
        active = reg.get_active_model()
        logger.info(f"ModelRegistry warmed up. Active model: {active.model_name} ({active.model_version})")
    except Exception as e:
        logger.warning(f"ModelRegistry startup warmup skipped or failed: {e}")


# Global SQLite Busy & Concurrency Exception Handlers (Clean HTTP 503 Envelope)
@app.exception_handler(SQLAlchemyOperationalError)
async def sqlalchemy_operational_error_handler(request: Request, exc: SQLAlchemyOperationalError):
    logger.warning(f"SQLAlchemy OperationalError on {request.method} {request.url.path}: {exc}")
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "detail": "Database is temporarily busy. Please retry in a moment.",
            "code": "DB_BUSY",
        },
        headers={"Retry-After": "1"},
    )


@app.exception_handler(sqlite3.OperationalError)
async def sqlite_operational_error_handler(request: Request, exc: sqlite3.OperationalError):
    logger.warning(f"SQLite OperationalError on {request.method} {request.url.path}: {exc}")
    return JSONResponse(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        content={
            "detail": "Database is temporarily busy. Please retry in a moment.",
            "code": "DB_BUSY",
        },
        headers={"Retry-After": "1"},
    )
