import argparse
import csv
import hashlib
import os
import sqlite3
import sys
from datetime import datetime, timedelta, timezone

# Add backend and workspace root to path
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
BACKEND_DIR = os.path.join(ROOT_DIR, "backend")
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from backend.app.db.session import SessionLocal, get_sqlite_url
from backend.app.models.checkin import CheckIn
from backend.app.models.feedback import Feedback
from backend.app.models.prediction import PredictionLog


def get_raw_sqlite_path() -> str:
    """Extracts raw filesystem path from SQLite URL."""
    url = get_sqlite_url()
    if url.startswith("sqlite:///"):
        return url.replace("sqlite:///", "")
    return os.path.join(BACKEND_DIR, "next_location.db")


def perform_backup() -> str:
    """
    Performs an online, non-blocking SQLite database backup using sqlite3.backup().
    Saves the snapshot into backend/backups/next_location_backup_YYYYMMDD_HHMMSS.db.
    """
    source_db_path = get_raw_sqlite_path()
    if not os.path.exists(source_db_path):
        raise FileNotFoundError(f"Source database file not found at {source_db_path}")

    backup_dir = os.path.join(BACKEND_DIR, "backups")
    os.makedirs(backup_dir, exist_ok=True)

    timestamp_str = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    backup_file = f"next_location_backup_{timestamp_str}.db"
    backup_db_path = os.path.join(backup_dir, backup_file)

    source_conn = sqlite3.connect(source_db_path)
    dest_conn = sqlite3.connect(backup_db_path)

    try:
        with dest_conn:
            source_conn.backup(dest_conn, pages=100, progress=None)
    finally:
        dest_conn.close()
        source_conn.close()

    backup_size_kb = round(os.path.getsize(backup_db_path) / 1024, 2)
    print(f"[BACKUP SUCCESS] Created SQLite snapshot:")
    print(f"  Source: {source_db_path}")
    print(f"  Backup: {backup_db_path} ({backup_size_kb} KB)")
    return backup_db_path


def prune_predictions_retention(days: int) -> int:
    """
    Deletes predictions_log records older than N days.
    Associated feedback records cascade delete via foreign key constraints.
    """
    db = SessionLocal()
    try:
        cutoff_date = datetime.now(timezone.utc).replace(tzinfo=None) - timedelta(days=days)
        deleted_count = (
            db.query(PredictionLog)
            .filter(PredictionLog.created_at < cutoff_date)
            .delete(synchronize_session=False)
        )
        db.commit()
        print(f"[RETENTION PURGE] Deleted {deleted_count} prediction logs older than {days} days (before {cutoff_date.isoformat()}).")
        return deleted_count
    finally:
        db.close()


def export_anonymized_checkins(filepath: str, salt: str = "dpdp_local_salt_2026") -> int:
    """
    Exports check-ins to CSV applying DPDP/GDPR privacy-preserving transformations:
    1. User ID is replaced with SHA-256 salted pseudonym (first 16 hex chars).
    2. Coordinates are rounded to 3 decimal places (~110m spatial resolution).
    """
    db = SessionLocal()
    try:
        checkins = db.query(CheckIn).order_by(CheckIn.timestamp.asc()).all()
        os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)

        with open(filepath, mode="w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow([
                "anonymized_user_hash",
                "place_id",
                "lat_rounded",
                "lon_rounded",
                "h3_cell",
                "timestamp_utc",
                "split_tag",
                "temperature",
                "is_raining",
            ])

            for chk in checkins:
                user_hash = hashlib.sha256(f"{chk.user_id}_{salt}".encode("utf-8")).hexdigest()[:16]
                lat_rnd = round(chk.lat, 3)
                lon_rnd = round(chk.lon, 3)
                writer.writerow([
                    user_hash,
                    chk.place_id,
                    lat_rnd,
                    lon_rnd,
                    chk.h3_cell,
                    chk.timestamp.isoformat(),
                    chk.split_tag,
                    chk.temperature,
                    chk.is_raining,
                ])

        print(f"[ANONYMIZE EXPORT] Successfully exported {len(checkins)} anonymized records to: {filepath}")
        return len(checkins)
    finally:
        db.close()


def main():
    parser = argparse.ArgumentParser(description="Next Location Prediction SQLite Maintenance CLI")
    parser.add_argument("--backup", action="store_true", help="Perform online SQLite database backup")
    parser.add_argument("--retention-days", type=int, help="Prune predictions_log older than N days")
    parser.add_argument("--anonymize-export", type=str, help="Export check-ins with salted hashed user_id and 3-decimal rounded coordinates to CSV")

    args = parser.parse_args()

    if not (args.backup or args.retention_days is not None or args.anonymize_export):
        parser.print_help()
        sys.exit(1)

    if args.backup:
        perform_backup()

    if args.retention_days is not None:
        prune_predictions_retention(args.retention_days)

    if args.anonymize_export:
        export_anonymized_checkins(args.anonymize_export)


if __name__ == "__main__":
    main()
