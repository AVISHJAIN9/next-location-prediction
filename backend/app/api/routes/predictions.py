import asyncio
import json
import logging
import threading
import time
import uuid
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy import func
from sqlalchemy.orm import Session

try:
    from backend.app.api.routes.ws import connection_manager
    from backend.app.core.cache import prediction_cache
    from backend.app.core.telemetry import telemetry_store
    from backend.app.db.session import SessionLocal, get_db
    from backend.app.models.feedback import Feedback
    from backend.app.models.metrics import ModelMetric
    from backend.app.models.place import Place
    from backend.app.models.prediction import PredictionLog
    from backend.app.models.user import User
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
    from backend.app.services.ab_testing import (
        assign_ab_variant,
        get_ab_summary,
        is_ab_testing_enabled,
        set_ab_testing_enabled,
    )
    from backend.app.services.drift_monitor import compute_data_drift
    from backend.app.services.feature_builder import FeatureBuilder
    from backend.app.services.model_registry import (
        build_h3_heatmap,
        cold_start_predict,
        model_registry,
    )
    from scripts.data_pipeline import rebuild_feature_store, rebuild_sessions_and_splits
except ImportError:
    from app.api.routes.ws import connection_manager
    from app.core.cache import prediction_cache
    from app.core.telemetry import telemetry_store
    from app.db.session import SessionLocal, get_db
    from app.models.feedback import Feedback
    from app.models.metrics import ModelMetric
    from app.models.place import Place
    from app.models.prediction import PredictionLog
    from app.models.user import User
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
    from app.services.ab_testing import (
        assign_ab_variant,
        get_ab_summary,
        is_ab_testing_enabled,
        set_ab_testing_enabled,
    )
    from app.services.drift_monitor import compute_data_drift
    from app.services.feature_builder import FeatureBuilder
    from app.services.model_registry import (
        build_h3_heatmap,
        cold_start_predict,
        model_registry,
    )
    from scripts.data_pipeline import rebuild_feature_store, rebuild_sessions_and_splits

logger = logging.getLogger("app.prediction")
router = APIRouter(tags=["Prediction & Intelligence"])

# In-memory batch job status registry
_batch_lock = threading.RLock()
_batch_jobs: Dict[str, Dict[str, Any]] = {}

# In-memory observability caches to eliminate full table scans during dashboard auto-polling
_drift_cache: Dict[str, Any] = {"data": None, "expires_at": 0.0, "subsets": {}}
_error_analysis_cache = {"data": None, "expires_at": 0.0}
_obs_lock = threading.Lock()


def invalidate_observability_caches():
    """Invalidates cached drift and error analytics when new feedback or check-ins arrive."""
    with _obs_lock:
        _drift_cache["expires_at"] = 0.0
        _drift_cache["data"] = None
        _drift_cache["subsets"] = {}
        _error_analysis_cache["expires_at"] = 0.0

# Retrain tracking
_latest_retrain: Dict[str, Any] = {
    "status": "idle",
    "message": "Pipeline initialized with seed data",
    "session_stats": None,
    "feature_counts": None,
    "timestamp": datetime.now(timezone.utc),
}


def _execute_batch_job(job_id: str, user_ids: List[int], top_k: int):
    """Background task processor for batch prediction jobs."""
    with _batch_lock:
        if job_id in _batch_jobs:
            _batch_jobs[job_id]["status"] = "running"

    results = {}
    completed = 0
    with SessionLocal() as db:
        places_map = {p.place_id: p for p in db.query(Place).all()}
        for uid in user_ids:
            try:
                f_res = FeatureBuilder.build_features(db, user_id=uid)
                if f_res.is_cold_start:
                    preds = cold_start_predict(db, top_k=top_k)
                    m_name = "ColdStartPopularityFallback"
                    m_ver = "cold_start"
                else:
                    var, m_ver = assign_ab_variant(uid, None)
                    model = model_registry.get_model(m_ver)
                    preds = model.predict(f_res.context_features, f_res.candidate_features, places_map, top_k=top_k)
                    m_name = model.model_name

                results[str(uid)] = {
                    "model_name": m_name,
                    "model_version": m_ver,
                    "top1_place_id": preds[0]["place_id"] if preds else None,
                    "predictions": preds,
                }
            except Exception as e:
                results[str(uid)] = {"error": str(e)}
            completed += 1

            with _batch_lock:
                if job_id in _batch_jobs:
                    _batch_jobs[job_id]["completed_users"] = completed

    with _batch_lock:
        if job_id in _batch_jobs:
            _batch_jobs[job_id]["status"] = "completed"
            _batch_jobs[job_id]["results"] = results
            _batch_jobs[job_id]["completed_at"] = datetime.now(timezone.utc)


@router.post("/predict", response_model=PredictResponse)
def predict_next_location(
    request: PredictRequest,
    as_of: Optional[datetime] = Query(None),
    db: Session = Depends(get_db),
):
    """
    Main prediction endpoint:
    1. Computes cache key and inspects PredictionCache (returns immediately if hit).
    2. Builds 37 real-time features.
    3. If user is cold-start (0 check-ins), invokes popularity fallback.
    4. Otherwise routes via deterministic A/B testing (or explicit model override).
    5. Optionally builds Leaflet H3 confidence heatmap overlay.
    6. Persists prediction log and caches response.
    """
    start_time = time.perf_counter()

    effective_as_of = as_of or request.as_of
    effective_time = effective_as_of or request.timestamp

    # 1. Compute Cache Key
    c_lat_str = str(round(request.current_lat, 3)) if request.current_lat is not None else "none"
    c_lon_str = str(round(request.current_lon, 3)) if request.current_lon is not None else "none"
    ref_hour = effective_time.hour if effective_time else datetime.now(timezone.utc).hour
    asof_str = f":asof_{int(effective_as_of.timestamp())}" if effective_as_of else ""
    cache_key = (
        f"user_{request.user_id}:top_{request.top_k}:lat_{c_lat_str}:lon_{c_lon_str}:"
        f"hr_{ref_hour}{asof_str}:ovr_{request.model_override}:hm_{request.include_heatmap}:feat_{request.include_features}"
    )

    cached_payload = prediction_cache.get(cache_key)
    if cached_payload:
        elapsed_ms = round((time.perf_counter() - start_time) * 1000.0, 2)
        resp_data = dict(cached_payload)
        resp_data["cache_hit"] = True
        resp_data["latency_ms"] = elapsed_ms
        return PredictResponse(**resp_data)

    # Verify user exists
    user = db.query(User).filter(User.id == request.user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"User with ID {request.user_id} was not found.",
        )

    # 2. Load places and Extract Features
    places, places_map = FeatureBuilder.get_candidate_places(db)

    f_res = FeatureBuilder.build_features(
        db=db,
        user_id=request.user_id,
        reference_time=request.timestamp,
        as_of=effective_as_of,
        current_lat=request.current_lat,
        current_lon=request.current_lon,
        candidate_places=places,
    )

    # 3. Model Routing & Evaluation
    if f_res.is_cold_start:
        preds = cold_start_predict(
            db,
            top_k=request.top_k,
            current_lat=request.current_lat,
            current_lon=request.current_lon,
            candidate_places=places,
        )
        model_name = "ColdStartPopularityFallback"
        model_version = "cold_start"
        ab_variant = "cold_start"
    else:
        ab_variant, chosen_version = assign_ab_variant(request.user_id, request.model_override)
        model = model_registry.get_model(chosen_version)
        user_key = (
            user.name
            if user and (user.name.startswith("NYC_") or user.name.startswith("TKY_"))
            else request.user_id
        )
        detected_city = (
            "TKY"
            if user and user.name.startswith("TKY")
            else ("NYC" if user and user.name.startswith("NYC") else getattr(user, "city", "NYC"))
        )

        pred_ctx = dict(f_res.context_features)
        pred_ctx["user_id"] = user_key
        pred_ctx["city"] = detected_city
        pred_ctx["category"] = f_res.context_features.get("current_category", "Unknown")
        pred_ctx["recent_history"] = getattr(f_res, "recent_history", [])
        pred_ctx["timestamp"] = (
            getattr(f_res, "current_timestamp", None) or request.timestamp
        )

        # Only compute 34,800-tree SHAP attribution when explicitly requested (keeps latency < 20ms)
        explain_flag = bool(request.include_features)
        try:
            preds = model.predict(
                pred_ctx,
                f_res.candidate_features,
                places_map,
                top_k=request.top_k,
                explain=explain_flag,
            )
        except TypeError:
            preds = model.predict(
                pred_ctx,
                f_res.candidate_features,
                places_map,
                top_k=request.top_k,
            )
        model_name = model.model_name
        model_version = model.model_version

    # 4. Generate H3 Heatmap Cells
    heatmap_cells = None
    if request.include_heatmap and preds:
        raw_cells = build_h3_heatmap(preds, places_map)
        heatmap_cells = [HeatmapCellItem(**c) for c in raw_cells]

    elapsed_ms = round((time.perf_counter() - start_time) * 1000.0, 2)

    # 5. Persist Prediction Log
    pred_log = PredictionLog(
        user_id=request.user_id,
        model_version=model_version,
        model_name=model_name,
        ab_variant=ab_variant,
        input_place_id=f_res.context_features.get("current_place_id"),
        predicted_places_json=json.dumps(preds),
        top1_place_id=preds[0]["place_id"] if preds else None,
        top1_prob=preds[0]["prob"] if preds else None,
        latency_ms=elapsed_ms,
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(pred_log)
    db.commit()

    pred_items = [
        PredictedPlaceItem(
            place_id=p["place_id"],
            name=p["name"],
            category=p["category"],
            lat=p["lat"],
            lon=p["lon"],
            h3_cell=p["h3_cell"],
            prob=p["prob"],
            distance_km=p["distance_km"],
            explanations=[ExplanationItem(**e) for e in p.get("explanations", [])],
        )
        for p in preds
    ]

    combined_cold_start = bool(
        f_res.is_cold_start or (preds and preds[0].get("is_cold_start"))
    )
    response_dict = {
        "prediction_id": pred_log.id,
        "user_id": request.user_id,
        "model_name": model_name,
        "model_version": model_version,
        "ab_variant": ab_variant,
        "latency_ms": elapsed_ms,
        "is_cold_start": combined_cold_start,
        "cache_hit": False,
        "weather_source": getattr(f_res, "weather_source", "offline_default"),
        "predictions": [p.model_dump() for p in pred_items],
        "heatmap_cells": [c.model_dump() for c in heatmap_cells] if heatmap_cells else None,
        "context_features": f_res.context_features if request.include_features else None,
    }

    # Store in prediction cache
    prediction_cache.set(cache_key, response_dict)

    return PredictResponse(
        prediction_id=pred_log.id,
        user_id=request.user_id,
        model_name=model_name,
        model_version=model_version,
        ab_variant=ab_variant,
        latency_ms=elapsed_ms,
        is_cold_start=combined_cold_start,
        cache_hit=False,
        weather_source=getattr(f_res, "weather_source", "offline_default"),
        predictions=pred_items,
        heatmap_cells=heatmap_cells,
        context_features=f_res.context_features if request.include_features else None,
    )


@router.post("/predict/batch", response_model=BatchJobStatusResponse, status_code=status.HTTP_202_ACCEPTED)
def launch_batch_prediction_job(
    request: BatchPredictRequest, background_tasks: BackgroundTasks
):
    """Enqueues an asynchronous batch next-location prediction job."""
    job_id = f"job_{uuid.uuid4().hex[:12]}"
    now = datetime.now(timezone.utc)
    job_record = {
        "job_id": job_id,
        "status": "queued",
        "total_users": len(request.user_ids),
        "completed_users": 0,
        "results": None,
        "created_at": now,
        "completed_at": None,
    }
    with _batch_lock:
        _batch_jobs[job_id] = job_record

    background_tasks.add_task(
        _execute_batch_job, job_id, request.user_ids, request.top_k
    )

    return BatchJobStatusResponse(**job_record)


@router.get("/predict/batch/{job_id}", response_model=BatchJobStatusResponse)
def get_batch_job_status(job_id: str):
    """Fetches status and computed outputs of a batch prediction job."""
    with _batch_lock:
        job = _batch_jobs.get(job_id)
    if not job:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Batch job '{job_id}' not found.",
        )
    return BatchJobStatusResponse(**job)


@router.post("/feedback", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_prediction_feedback(request: FeedbackCreate, db: Session = Depends(get_db)):
    """
    Records ground-truth user feedback on whether a prediction was accurate,
    updating the corresponding prediction log record.
    """
    pred_log = db.query(PredictionLog).filter(PredictionLog.id == request.prediction_id).first()
    if not pred_log:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Prediction log ID {request.prediction_id} was not found.",
        )

    # Determine ground truth place
    if request.is_correct:
        actual_place_id = request.actual_place_id or pred_log.top1_place_id
    else:
        actual_place_id = request.actual_place_id

    pred_log.actual_place_id = actual_place_id

    fb = Feedback(
        prediction_id=request.prediction_id,
        user_id=pred_log.user_id,
        is_correct=request.is_correct,
        actual_place_id=actual_place_id,
        comment=request.comment,
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)

    # Invalidate error analysis cache on new feedback
    invalidate_observability_caches()

    return FeedbackOut(
        id=fb.id,
        prediction_id=fb.prediction_id,
        user_id=fb.user_id,
        is_correct=fb.is_correct,
        actual_place_id=fb.actual_place_id,
        comment=fb.comment,
        created_at=fb.created_at,
    )


@router.get("/metrics", response_model=MetricsDashboardResponse)
def get_metrics_dashboard(db: Session = Depends(get_db)):
    """
    Returns complete metrics dashboard payload:
    - Active model version and A/B split configuration.
    - Model comparison metrics table (Acc@1, Acc@5, Acc@10, MRR).
    - Live A/B test feedback accuracy and latency summary.
    - Total prediction and feedback volume counts.
    """
    active_model = model_registry.get_active_model()
    db_metrics = db.query(ModelMetric).filter(ModelMetric.source == "test_set_final").all()
    if db_metrics:
        models_out = [
            ModelMetricOut(
                model_name=m.model_name,
                model_version=m.model_version,
                acc_at_1=m.acc_at_1,
                acc_at_5=m.acc_at_5,
                acc_at_10=m.acc_at_10,
                mrr=m.mrr,
                avg_latency_ms=m.avg_latency_ms,
                source=getattr(m, "source", "test_set_final"),
                is_active=(m.model_version == active_model.model_version),
            )
            for m in db_metrics
        ]
    else:
        raw_models = model_registry.list_models(db)
        models_out = [
            ModelMetricOut(
                model_name=m["model_name"],
                model_version=m["model_version"],
                acc_at_1=m["acc_at_1"],
                acc_at_5=m["acc_at_5"],
                acc_at_10=m["acc_at_10"],
                mrr=m["mrr"],
                avg_latency_ms=m["avg_latency_ms"],
                is_active=m["is_active"],
            )
            for m in raw_models
        ]

    ab_stats = get_ab_summary(db)
    ab_out = [ABVariantStats(**s) for s in ab_stats]

    total_preds = db.query(func.count(PredictionLog.id)).scalar() or 0
    total_fb = db.query(func.count(Feedback.id)).scalar() or 0

    return MetricsDashboardResponse(
        active_model_version=active_model.model_version,
        ab_testing_enabled=is_ab_testing_enabled(),
        models=models_out,
        ab_summary=ab_out,
        total_predictions_logged=total_preds,
        total_feedback_received=total_fb,
    )


@router.get("/admin/models")
def list_admin_models(db: Session = Depends(get_db)):
    """Lists registered model adapters and their active status."""
    return {
        "active_model_version": model_registry.get_active_model().model_version,
        "ab_testing_enabled": is_ab_testing_enabled(),
        "models": model_registry.list_models(db),
    }


@router.post("/admin/model-version")
def set_admin_model_version(
    request: ModelVersionSwitchRequest, db: Session = Depends(get_db)
):
    """
    Switches active model version with zero downtime and clears prediction cache.
    Optionally enables or disables A/B traffic splitting.
    """
    switch_res = model_registry.set_active_version(request.model_version, db=db)
    if request.ab_testing_enabled is not None:
        set_ab_testing_enabled(request.ab_testing_enabled)

    # Invalidate cache so new version serves fresh predictions immediately
    prediction_cache.clear()

    return {
        "status": "ok",
        "active_version": switch_res["active_version"],
        "active_model_name": switch_res["active_model_name"],
        "ab_testing_enabled": is_ab_testing_enabled(),
        "message": f"Successfully activated model version {request.model_version}",
    }


@router.post("/admin/retrain-trigger", response_model=RetrainStatusResponse)
def trigger_local_retrain_refresh(db: Session = Depends(get_db)):
    """
    Triggers local data pipeline refresh:
    Recomputes sessions, splits, and feature store statistics from latest check-ins.
    Clears prediction cache.
    """
    global _latest_retrain
    sess_stats = rebuild_sessions_and_splits(db)
    feat_stats = rebuild_feature_store(db)

    # Invalidate caches so fresh mobility stats are utilized
    prediction_cache.clear()
    FeatureBuilder.clear_cache()
    invalidate_observability_caches()

    _latest_retrain = {
        "status": "completed",
        "message": "Local sessions and train-split feature store successfully updated.",
        "session_stats": sess_stats,
        "feature_counts": feat_stats,
        "timestamp": datetime.now(timezone.utc),
    }
    return RetrainStatusResponse(**_latest_retrain)


@router.get("/admin/retrain-status", response_model=RetrainStatusResponse)
def get_retrain_status():
    """Returns the latest status of data pipeline execution."""
    return RetrainStatusResponse(**_latest_retrain)


@router.get("/system/telemetry", response_model=TelemetryResponse)
def get_system_telemetry():
    """
    Returns live in-memory telemetry, p50/p95/p99 latency percentiles,
    prediction SLA compliance (<300ms), and cache metrics.
    """
    active_ws = connection_manager.get_active_count()
    stats_data = telemetry_store.stats(active_ws_count=active_ws)
    stats_data["cache_stats"] = prediction_cache.stats()
    return TelemetryResponse(**stats_data)


@router.get("/system/drift")
def get_system_drift_report(
    user_id: Optional[str] = Query(None, description="Optional user identifier (e.g. NYC_10, TKY_10, or user ID)"),
    city: Optional[str] = Query(None, description="Optional city filter (NYC or TKY)"),
    db: Session = Depends(get_db),
):
    """
    Computes statistical data drift across temporal and categorical features:
    Population Stability Index (PSI), category TVD, and unseen venue rates
    compared against the historical training baseline.
    Cached for 60 seconds to prevent redundant re-evaluations during polling.
    """
    now = time.time()
    if user_id is None and city is None:
        with _obs_lock:
            if _drift_cache.get("data") is not None and now < _drift_cache.get("expires_at", 0.0):
                return _drift_cache["data"]

        report = compute_data_drift(db, user_id=None, city=None)
        with _obs_lock:
            _drift_cache["data"] = report
            _drift_cache["expires_at"] = now + 60.0
        return report

    cache_key = f"{user_id}_{city}"
    with _obs_lock:
        subsets = _drift_cache.setdefault("subsets", {})
        entry = subsets.get(cache_key)
        if entry is not None and now < entry.get("expires_at", 0.0):
            return entry["data"]

    report = compute_data_drift(db, user_id=user_id, city=city)
    with _obs_lock:
        subsets = _drift_cache.setdefault("subsets", {})
        subsets[cache_key] = {"data": report, "expires_at": now + 60.0}
    return report


@router.get("/system/errors")
def get_system_errors(limit: int = 50):
    """
    Returns lightweight in-memory Sentry-style error event logs.
    Captures unhandled exceptions and 4xx/5xx HTTP failures.
    """
    return {
        "total_errors": telemetry_store._total_errors_count,
        "recent_errors": telemetry_store.get_recent_errors(limit=limit),
    }


@router.get("/metrics/error-analysis")
def get_error_analysis(db: Session = Depends(get_db)):
    """
    Performs live error analysis across users and venues:
    Aggregates predictions_log joined with feedback and place metadata.
    Cached for 30s to eliminate full-table scans during dashboard auto-polling.
    """
    now = time.time()
    with _obs_lock:
        if _error_analysis_cache["data"] is not None and now < _error_analysis_cache["expires_at"]:
            return _error_analysis_cache["data"]

    from collections import defaultdict
    logs = db.query(PredictionLog).all()
    feedbacks = db.query(Feedback).all()
    users = db.query(User).all()
    places = db.query(Place).all()

    places_map = {p.place_id: p for p in places}
    users_map = {u.id: u for u in users}
    feedback_by_pred = {f.prediction_id: f for f in feedbacks}

    total_predictions = len(logs)
    total_feedbacks = len(feedbacks)
    overall_correct = sum(1 for f in feedbacks if f.is_correct)
    overall_wrong = sum(1 for f in feedbacks if not f.is_correct)
    overall_error_rate = round((overall_wrong / total_feedbacks * 100.0), 2) if total_feedbacks > 0 else 0.0

    # User breakdown
    user_stats = defaultdict(lambda: {
        "predictions_count": 0,
        "feedback_count": 0,
        "correct_count": 0,
        "wrong_count": 0,
        "confidences": [],
        "latencies": [],
    })

    for log in logs:
        uid = log.user_id
        user_stats[uid]["predictions_count"] += 1
        if log.latency_ms:
            user_stats[uid]["latencies"].append(log.latency_ms)
        if log.top1_prob:
            user_stats[uid]["confidences"].append(log.top1_prob)

        fb = feedback_by_pred.get(log.id)
        if fb:
            user_stats[uid]["feedback_count"] += 1
            if fb.is_correct:
                user_stats[uid]["correct_count"] += 1
            else:
                user_stats[uid]["wrong_count"] += 1

    user_breakdown = []
    for uid, u in users_map.items():
        st = user_stats[uid]
        fb_cnt = st["feedback_count"]
        wr_cnt = st["wrong_count"]
        err_rate = round((wr_cnt / fb_cnt * 100.0), 2) if fb_cnt > 0 else 0.0
        avg_lat = round(sum(st["latencies"]) / len(st["latencies"]), 2) if st["latencies"] else 0.0
        avg_conf = round(sum(st["confidences"]) / len(st["confidences"]), 3) if st["confidences"] else 0.0

        user_breakdown.append({
            "user_id": uid,
            "email": u.email,
            "name": getattr(u, "name", "User"),
            "full_name": getattr(u, "name", "User"),
            "predictions_count": st["predictions_count"],
            "feedback_count": fb_cnt,
            "correct_count": st["correct_count"],
            "wrong_count": wr_cnt,
            "error_rate_pct": err_rate,
            "avg_latency_ms": avg_lat,
            "avg_top1_confidence": avg_conf,
        })

    user_breakdown.sort(key=lambda x: x["predictions_count"], reverse=True)

    # Worst-performing venues (where feedback was incorrect)
    place_wrong_counts = defaultdict(lambda: {"wrong_count": 0, "total_feedback": 0})
    for log in logs:
        fb = feedback_by_pred.get(log.id)
        if fb and log.top1_place_id:
            pid = log.top1_place_id
            place_wrong_counts[pid]["total_feedback"] += 1
            if not fb.is_correct:
                place_wrong_counts[pid]["wrong_count"] += 1

    worst_places = []
    for pid, counts in place_wrong_counts.items():
        p_obj = places_map.get(pid)
        tot_fb = counts["total_feedback"]
        wr_cnt = counts["wrong_count"]
        p_err = round((wr_cnt / tot_fb * 100.0), 2) if tot_fb > 0 else 0.0
        worst_places.append({
            "place_id": pid,
            "name": p_obj.name if p_obj else pid,
            "category": p_obj.category if p_obj else "Unknown",
            "wrong_count": wr_cnt,
            "total_feedback": tot_fb,
            "error_rate_pct": p_err,
        })
    worst_places.sort(key=lambda x: (x["wrong_count"], x["error_rate_pct"]), reverse=True)

    result = {
        "total_predictions_logged": total_predictions,
        "total_feedbacks_received": total_feedbacks,
        "overall_correct_count": overall_correct,
        "overall_wrong_count": overall_wrong,
        "overall_error_rate_pct": overall_error_rate,
        "user_breakdown": user_breakdown,
        "worst_performing_places": worst_places[:10],
    }

    with _obs_lock:
        _error_analysis_cache["data"] = result
        _error_analysis_cache["expires_at"] = now + 30.0

    return result
