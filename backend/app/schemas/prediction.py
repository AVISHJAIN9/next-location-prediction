from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field


class ExplanationItem(BaseModel):
    """SHAP-style explainability factor."""
    feature: str
    value: Any
    impact: float
    label: str


class PredictedPlaceItem(BaseModel):
    """Individual place prediction with calibrated confidence."""
    place_id: str
    name: str
    category: str
    lat: float
    lon: float
    h3_cell: str
    prob: float
    distance_km: float
    explanations: List[ExplanationItem] = []


class HeatmapCellItem(BaseModel):
    """Spatial H3 polygon confidence overlay."""
    h3_cell: str
    weight: float
    polygon: List[List[float]]


class PredictRequest(BaseModel):
    """Next location inference request payload."""
    user_id: int
    top_k: int = Field(5, ge=1, le=20, description="Top K places to rank (1 to 20)")
    current_lat: Optional[float] = Field(None, ge=-90.0, le=90.0)
    current_lon: Optional[float] = Field(None, ge=-180.0, le=180.0)
    timestamp: Optional[datetime] = None
    as_of: Optional[datetime] = None
    model_override: Optional[str] = None
    include_heatmap: bool = True
    include_features: bool = False


class PredictResponse(BaseModel):
    """Full next location prediction response."""
    prediction_id: Optional[int] = None
    user_id: int
    model_name: str
    model_version: str
    ab_variant: str
    latency_ms: float
    is_cold_start: bool
    cache_hit: bool = False
    weather_source: Optional[str] = "offline_default"
    predictions: List[PredictedPlaceItem]
    heatmap_cells: Optional[List[HeatmapCellItem]] = None
    context_features: Optional[Dict[str, Any]] = None


class BatchPredictRequest(BaseModel):
    """Batch prediction launch request."""
    user_ids: List[int] = Field(..., min_length=1, max_length=100)
    top_k: int = Field(5, ge=1, le=20)


class BatchJobStatusResponse(BaseModel):
    """Status and results of an asynchronous batch prediction job."""
    job_id: str
    status: str  # 'queued' | 'running' | 'completed' | 'failed'
    total_users: int
    completed_users: int
    results: Optional[Dict[str, Any]] = None
    created_at: datetime
    completed_at: Optional[datetime] = None


class FeedbackCreate(BaseModel):
    """User feedback submission validating a previous prediction."""
    prediction_id: int
    is_correct: bool
    actual_place_id: Optional[str] = None
    comment: Optional[str] = None


class FeedbackOut(BaseModel):
    """Persisted user feedback response."""
    model_config = ConfigDict(from_attributes=True)

    id: int
    prediction_id: int
    user_id: int
    is_correct: bool
    actual_place_id: Optional[str] = None
    comment: Optional[str] = None
    created_at: datetime


class ModelMetricOut(BaseModel):
    """Evaluation score card for registered model architectures."""
    model_name: str
    model_version: str
    acc_at_1: float
    acc_at_5: float
    acc_at_10: float
    mrr: float
    avg_latency_ms: float
    source: str = "test_set_final"
    is_active: bool


class ABVariantStats(BaseModel):
    """Live A/B experiment telemetry summary."""
    ab_variant: str
    model_version: str
    total_predictions: int
    feedback_count: int
    correct_count: int
    live_accuracy_pct: float
    avg_latency_ms: float


class MetricsDashboardResponse(BaseModel):
    """Unified metrics dashboard payload."""
    active_model_version: str
    ab_testing_enabled: bool
    models: List[ModelMetricOut]
    ab_summary: List[ABVariantStats]
    total_predictions_logged: int
    total_feedback_received: int


class ModelVersionSwitchRequest(BaseModel):
    """Admin request to change active model or toggle A/B traffic split."""
    model_version: str
    ab_testing_enabled: Optional[bool] = None


class RetrainStatusResponse(BaseModel):
    """Status of local data pipeline and feature store refresh."""
    status: str
    message: str
    session_stats: Optional[Dict[str, Any]] = None
    feature_counts: Optional[Dict[str, Any]] = None
    timestamp: datetime


class TelemetryResponse(BaseModel):
    """Real-time system health and latency budget compliance telemetry."""
    uptime_seconds: float
    total_requests: int
    ring_buffer_size: int
    total_errors: int
    error_rate_pct: float
    p50_latency_ms: float
    p95_latency_ms: float
    p99_latency_ms: float
    prediction_requests_count: int
    prediction_p50_ms: float
    prediction_p95_ms: float
    latency_budget_ms: int
    budget_compliance_pct: float
    active_websocket_connections: int
    cache_stats: Dict[str, Any]
    top_endpoints: List[Dict[str, Any]]
