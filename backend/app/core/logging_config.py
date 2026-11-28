import json
import logging
import sys
from datetime import datetime, timezone
from typing import Any, Dict


class StructuredJSONFormatter(logging.Formatter):
    """
    Structured JSON log formatter that includes timestamp, log level, message,
    request_id, latency_ms, and custom extra metadata fields.
    """

    def format(self, record: logging.LogRecord) -> str:
        log_payload: Dict[str, Any] = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "message": record.getMessage(),
            "logger": record.name,
        }

        # Extract standard contextual attributes attached to the record
        if hasattr(record, "request_id"):
            log_payload["request_id"] = record.request_id

        if hasattr(record, "latency_ms"):
            log_payload["latency_ms"] = record.latency_ms

        if hasattr(record, "path"):
            log_payload["path"] = record.path

        if hasattr(record, "method"):
            log_payload["method"] = record.method

        if hasattr(record, "status_code"):
            log_payload["status_code"] = record.status_code

        if hasattr(record, "budget_exceeded"):
            log_payload["budget_exceeded"] = record.budget_exceeded

        if hasattr(record, "budget_threshold_ms"):
            log_payload["budget_threshold_ms"] = record.budget_threshold_ms

        if record.exc_info:
            log_payload["exception"] = self.formatException(record.exc_info)

        return json.dumps(log_payload)


def setup_logging(log_level: str = "INFO") -> logging.Logger:
    """
    Initializes root application logger with StructuredJSONFormatter.
    """
    numeric_level = getattr(logging, log_level.upper(), logging.INFO)
    logger = logging.getLogger("app")
    logger.setLevel(numeric_level)

    # Avoid duplicate handlers during module reloads
    if not logger.handlers:
        handler = logging.StreamHandler(sys.stdout)
        handler.setFormatter(StructuredJSONFormatter())
        logger.addHandler(handler)
        logger.propagate = False

    return logger
