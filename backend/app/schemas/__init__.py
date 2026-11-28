try:
    from backend.app.schemas.auth import (
        DemoUserOut,
        LoginRequest,
        RegisterRequest,
        TokenResponse,
        UserOut,
    )
    from backend.app.schemas.checkin import (
        CheckInCreate,
        CheckInOut,
        HistoryFilterParams,
        HistoryItemOut,
        HistoryResponse,
    )
    from backend.app.schemas.place import (
        NearbyPlacesResponse,
        PlaceCategoryCount,
        PlaceOut,
        PlaceSearchResponse,
    )
    from backend.app.schemas.prediction import (
        ABVariantStats,
        BatchJobStatusResponse,
        BatchPredictRequest,
        ExplanationItem,
        FeedbackCreate,
        FeedbackOut,
        HeatmapCellItem,
        MetricsDashboardResponse,
        ModelMetricOut,
        ModelVersionSwitchRequest,
        PredictedPlaceItem,
        PredictRequest,
        PredictResponse,
        RetrainStatusResponse,
        TelemetryResponse,
    )
    from backend.app.schemas.privacy import (
        ConsentOut,
        ConsentUpdateRequest,
        DataDeletionResponse,
    )
except ImportError:
    from app.schemas.auth import (
        DemoUserOut,
        LoginRequest,
        RegisterRequest,
        TokenResponse,
        UserOut,
    )
    from app.schemas.checkin import (
        CheckInCreate,
        CheckInOut,
        HistoryFilterParams,
        HistoryItemOut,
        HistoryResponse,
    )
    from app.schemas.place import (
        NearbyPlacesResponse,
        PlaceCategoryCount,
        PlaceOut,
        PlaceSearchResponse,
    )
    from app.schemas.prediction import (
        ABVariantStats,
        BatchJobStatusResponse,
        BatchPredictRequest,
        ExplanationItem,
        FeedbackCreate,
        FeedbackOut,
        HeatmapCellItem,
        MetricsDashboardResponse,
        ModelMetricOut,
        ModelVersionSwitchRequest,
        PredictedPlaceItem,
        PredictRequest,
        PredictResponse,
        RetrainStatusResponse,
        TelemetryResponse,
    )
    from app.schemas.privacy import (
        ConsentOut,
        ConsentUpdateRequest,
        DataDeletionResponse,
    )

__all__ = [
    "RegisterRequest",
    "LoginRequest",
    "TokenResponse",
    "UserOut",
    "DemoUserOut",
    "ConsentUpdateRequest",
    "ConsentOut",
    "DataDeletionResponse",
    "CheckInCreate",
    "CheckInOut",
    "HistoryFilterParams",
    "HistoryItemOut",
    "HistoryResponse",
    "PlaceOut",
    "PlaceSearchResponse",
    "NearbyPlacesResponse",
    "PlaceCategoryCount",
    "ExplanationItem",
    "PredictedPlaceItem",
    "HeatmapCellItem",
    "PredictRequest",
    "PredictResponse",
    "BatchPredictRequest",
    "BatchJobStatusResponse",
    "FeedbackCreate",
    "FeedbackOut",
    "ModelMetricOut",
    "ABVariantStats",
    "MetricsDashboardResponse",
    "ModelVersionSwitchRequest",
    "RetrainStatusResponse",
    "TelemetryResponse",
]
