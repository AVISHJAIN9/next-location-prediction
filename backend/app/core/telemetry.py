import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

try:
    from backend.app.core.config import settings
except ImportError:
    from app.core.config import settings


def _calculate_percentile(sorted_values: List[float], percentile: float) -> float:
    """Calculates percentile from a sorted list of numbers."""
    if not sorted_values:
        return 0.0
    k = (len(sorted_values) - 1) * (percentile / 100.0)
    f = math_floor = int(k)
    c = math_ceil = min(f + 1, len(sorted_values) - 1)
    d = k - f
    return round(sorted_values[f] + d * (sorted_values[c] - sorted_values[f]), 2)


class TelemetryStore:
    """
    Thread-safe in-memory ring buffer tracking HTTP request latencies,
    error counts, prediction latency budget compliance, and endpoint summaries.
    """

    def __init__(self, maxlen: int = 1000, error_maxlen: int = 100):
        self._ring: deque = deque(maxlen=maxlen)
        self._error_events: deque = deque(maxlen=error_maxlen)
        self._lock = threading.RLock()
        self._server_start_time = time.time()
        self._total_requests_count = 0
        self._total_errors_count = 0

    def record_error(
        self,
        path: str,
        method: str,
        status_code: int,
        error_type: str,
        message: str,
        request_id: Optional[str] = None,
        latency_ms: float = 0.0,
    ) -> None:
        """Records an error event into the lightweight local Sentry ring buffer."""
        with self._lock:
            self._error_events.append({
                "timestamp": datetime.now(timezone.utc).isoformat(),
                "path": path,
                "method": method,
                "status_code": status_code,
                "error_type": error_type,
                "message": message,
                "request_id": request_id,
                "latency_ms": latency_ms,
            })

    def get_recent_errors(self, limit: int = 50) -> List[Dict[str, Any]]:
        """Returns the most recent errors captured by the local error tracker."""
        with self._lock:
            errors = list(self._error_events)
        return list(reversed(errors))[:limit]

    def record(
        self,
        path: str,
        method: str,
        status_code: int,
        latency_ms: float,
        is_prediction: bool = False,
    ) -> None:
        """Records an HTTP transaction event."""
        with self._lock:
            self._total_requests_count += 1
            if status_code >= 400:
                self._total_errors_count += 1

            self._ring.append({
                "path": path,
                "method": method,
                "status_code": status_code,
                "latency_ms": latency_ms,
                "timestamp": time.time(),
                "is_prediction": is_prediction,
            })

    def stats(self, active_ws_count: int = 0) -> Dict[str, Any]:
        """Computes live telemetry aggregations across the ring buffer."""
        with self._lock:
            records = list(self._ring)

        total_in_ring = len(records)
        all_latencies = sorted([r["latency_ms"] for r in records])
        pred_latencies = sorted([r["latency_ms"] for r in records if r["is_prediction"]])

        p50 = _calculate_percentile(all_latencies, 50)
        p95 = _calculate_percentile(all_latencies, 95)
        p99 = _calculate_percentile(all_latencies, 99)

        pred_p50 = _calculate_percentile(pred_latencies, 50)
        pred_p95 = _calculate_percentile(pred_latencies, 95)

        # Latency budget compliance for predictions (target < 300ms)
        budget_limit = settings.LATENCY_BUDGET_MS
        if pred_latencies:
            compliant = sum(1 for lat in pred_latencies if lat <= budget_limit)
            compliance_pct = round((compliant / len(pred_latencies)) * 100.0, 2)
        else:
            compliance_pct = 100.0

        error_rate_pct = 0.0
        if self._total_requests_count > 0:
            error_rate_pct = round(
                (self._total_errors_count / self._total_requests_count) * 100.0, 2
            )

        # Per-endpoint call breakdown
        endpoint_counts: Dict[str, int] = defaultdict(int)
        for r in records:
            endpoint_counts[f"{r['method']} {r['path']}"] += 1

        top_endpoints = [
            {"endpoint": ep, "count": cnt}
            for ep, cnt in sorted(
                endpoint_counts.items(), key=lambda x: x[1], reverse=True
            )[:8]
        ]

        uptime_seconds = round(time.time() - self._server_start_time, 2)

        return {
            "uptime_seconds": uptime_seconds,
            "total_requests": self._total_requests_count,
            "ring_buffer_size": total_in_ring,
            "total_errors": self._total_errors_count,
            "error_rate_pct": error_rate_pct,
            "p50_latency_ms": p50,
            "p95_latency_ms": p95,
            "p99_latency_ms": p99,
            "prediction_requests_count": len(pred_latencies),
            "prediction_p50_ms": pred_p50,
            "prediction_p95_ms": pred_p95,
            "latency_budget_ms": budget_limit,
            "budget_compliance_pct": compliance_pct,
            "active_websocket_connections": active_ws_count,
            "top_endpoints": top_endpoints,
        }


# Global singleton instance
telemetry_store = TelemetryStore()
