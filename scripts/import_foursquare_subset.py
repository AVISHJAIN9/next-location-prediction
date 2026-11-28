#!/usr/bin/env python3
"""
scripts/import_foursquare_subset.py
Imports and aligns the Foursquare TSMC2014 NYC and Tokyo datasets into the NextLoc database.
Applies exact cleaning and filtering to match the trained model population:
  - 600 venueIds in place_to_idx
  - 2,682 users in user_to_idx (with "NYC_<id>" and "TKY_<id>" prefixes)
  - Chronological per-user 80/10/10 train/val/test splits (181,666 train / 23,004 val / 24,444 test)
  - Rebuilds user sessions with >24h inactivity partitions
  - Bulk inserts into users, places, check_ins, sessions (idempotent, safe to re-run).
"""
import argparse
import csv
from datetime import datetime, timedelta, timezone
import json
import os
import sys
import time
from typing import Any, Dict, List, Optional, Tuple

_repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
if _repo_root not in sys.path:
    sys.path.insert(0, _repo_root)

from sqlalchemy import func
from sqlalchemy.orm import Session
from backend.app.core.spatial import latlng_to_h3
from backend.app.db.session import SessionLocal, engine
from backend.app.models.checkin import CheckIn
from backend.app.models.place import Place
from backend.app.models.session import Session as UserSession
from backend.app.models.user import User

ARTIFACT_DIR = os.path.join(_repo_root, "ml_models", "artifacts", "v3_ensemble")


def load_artifacts_metadata():
    idx_path = os.path.join(ARTIFACT_DIR, "place_index.json")
    with open(idx_path, "r", encoding="utf-8") as f:
        meta = json.load(f)

    places_csv = os.path.join(ARTIFACT_DIR, "places_meta.csv")
    places_meta = {}
    with open(places_csv, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for r in reader:
            places_meta[r["venueId"]] = r

    return meta["place_to_idx"], meta["user_to_idx"], places_meta


def parse_tsmc_file(file_path: str, city_prefix: str) -> List[Dict[str, Any]]:
    """
    Parses tab-separated Foursquare TSMC2014 dataset file.
    Columns:
      0: User ID (int)
      1: Venue ID (str)
      2: Venue category ID (str)
      3: Venue category name (str)
      4: Latitude (float)
      5: Longitude (float)
      6: Timezone offset in minutes (int)
      7: UTC time string (e.g. 'Tue Apr 03 18:00:09 +0000 2012')
    """
    records = []
    if not os.path.exists(file_path):
        return records

    with open(file_path, "r", encoding="latin-1") as f:
        for line in f:
            parts = line.strip().split("\t")
            if len(parts) < 8:
                continue

            user_raw = parts[0].strip()
            user_id_str = f"{city_prefix}_{user_raw}"
            venue_id = parts[1].strip()
            cat_name = parts[3].strip()
            try:
                lat = float(parts[4])
                lon = float(parts[5])
                tz_offset = int(parts[6])
                ts_str = parts[7].strip()
                dt = datetime.strptime(ts_str, "%a %b %d %H:%M:%S +0000 %Y")
            except Exception:
                continue

            records.append({
                "user_id_str": user_id_str,
                "venue_id": venue_id,
                "category": cat_name,
                "lat": lat,
                "lon": lon,
                "tz_offset": tz_offset,
                "timestamp": dt,
                "city": city_prefix,
            })
    return records


def ingest(nyc_path: str, tky_path: str, db: Session):
    place_to_idx, user_to_idx, places_meta = load_artifacts_metadata()

    print(f"Loading raw files:\n  NYC: {nyc_path}\n  TKY: {tky_path}")
    raw_nyc = parse_tsmc_file(nyc_path, "NYC")
    raw_tky = parse_tsmc_file(tky_path, "TKY")
    all_raw = raw_nyc + raw_tky
    print(f"Parsed {len(raw_nyc)} NYC check-ins and {len(raw_tky)} TKY check-ins (Total: {len(all_raw)})")

    # Filter to only the 600 venues in place_to_idx and 2,682 users in user_to_idx
    filtered = [
        r for r in all_raw
        if r["venue_id"] in place_to_idx and r["user_id_str"] in user_to_idx
    ]
    print(f"Filtered to population: {len(filtered)} check-ins")

    # Group chronologically per user and dedupe consecutive identical visits (same user, venue, timestamp)
    user_records = {}
    for uid_str in user_to_idx.keys():
        user_records[uid_str] = []

    for r in filtered:
        user_records[r["user_id_str"]].append(r)

    total_deduped_count = 0
    for uid_str, recs in user_records.items():
        recs.sort(key=lambda x: x["timestamp"])
        deduped = []
        for r in recs:
            if not deduped or not (deduped[-1]["venue_id"] == r["venue_id"] and deduped[-1]["timestamp"] == r["timestamp"]):
                deduped.append(r)
        user_records[uid_str] = deduped
        total_deduped_count += len(deduped)

    print(f"Deduplicated check-ins: {total_deduped_count} (Expected: 231,796)")

    # Assign chronological 80/10/10 splits
    # recs[0]: initial context/seed check-in (no prev_place_1 history)
    # recs[1:train_cutoff]: supervised train targets -> 181,666 check-ins
    # recs[train_cutoff:val_cutoff]: val targets -> 23,004 check-ins
    # recs[val_cutoff:]: test targets -> 24,444 check-ins
    total_train, total_val, total_test, total_seed = 0, 0, 0, 0
    all_assigned = []

    for uid_str, recs in user_records.items():
        n = len(recs)
        train_cutoff = int(n * 0.8)
        val_cutoff = int(n * 0.9)

        for i, r in enumerate(recs):
            if i == 0:
                split = "seed"
                total_seed += 1
            elif i < train_cutoff:
                split = "train"
                total_train += 1
            elif i < val_cutoff:
                split = "val"
                total_val += 1
            else:
                split = "test"
                total_test += 1
            r["split_tag"] = split
            all_assigned.append(r)

    print("\nPopulation Summary:")
    print(f"  Users: {len(user_records)} (Expected: 2,682)")
    print(f"  Places: {len(set(r['venue_id'] for r in all_assigned))} (Expected: 600)")
    print(f"  Check-ins: {len(all_assigned)} (Expected: 231,796)")
    print(f"  Splits:")
    print(f"    Train: {total_train} (Expected: 181,666)")
    print(f"    Val:   {total_val} (Expected: 23,004)")
    print(f"    Test:  {total_test} (Expected: 24,444)")
    print(f"    Seed:  {total_seed} (Initial context visits, 1 per user)")
    print(f"    Sum:   {total_train + total_val + total_test + total_seed} check-ins")

    assert len(user_records) == 2682, f"Expected 2682 users, got {len(user_records)}"
    assert len(set(r['venue_id'] for r in all_assigned)) == 600, f"Expected 600 places, got {len(set(r['venue_id'] for r in all_assigned))}"
    assert len(all_assigned) == 231796, f"Expected 231796 check-ins, got {len(all_assigned)}"
    assert total_train == 181666, f"Expected 181666 train, got {total_train}"
    assert total_val == 23004, f"Expected 23004 val, got {total_val}"
    assert total_test == 24444, f"Expected 24444 test, got {total_test}"

    # Database Loading (Idempotent)
    print("\n" + "=" * 70)
    print("DATABASE LOADING (Idempotent Bulk Upsert)")
    print("=" * 70)

    # 1. Clean existing Foursquare records if re-running
    foursquare_user_names = set(user_to_idx.keys())
    existing_fq_user_ids = [
        u_id for (u_id,) in db.query(User.id).filter(User.name.in_(foursquare_user_names)).all()
    ]
    if existing_fq_user_ids:
        print(f"Cleaning {len(existing_fq_user_ids)} existing Foursquare users for idempotent re-run...")
        db.query(CheckIn).filter(CheckIn.user_id.in_(existing_fq_user_ids)).delete(synchronize_session=False)
        db.query(UserSession).filter(UserSession.user_id.in_(existing_fq_user_ids)).delete(synchronize_session=False)
        db.query(User).filter(User.id.in_(existing_fq_user_ids)).delete(synchronize_session=False)
        db.commit()
        print("  Existing Foursquare check-ins, sessions, and users cleared cleanly.")

    # 2. Insert Users (User IDs start at 10 to protect demo personas 1..5)
    print(f"\nInserting {len(user_to_idx)} Users...")
    user_db_id_map = {}
    users_to_insert = []
    dummy_created_at = datetime(2012, 4, 1, 0, 0, 0)

    for uid_str, u_idx in sorted(user_to_idx.items(), key=lambda x: x[1]):
        user_db_id = 10 + u_idx
        user_db_id_map[uid_str] = user_db_id
        users_to_insert.append({
            "id": user_db_id,
            "name": uid_str,
            "email": f"{uid_str.lower()}@foursquare.local",
            "password_hash": "$2b$12$eXFoursquareDemoPasswordHashNextLoc2026",
            "is_demo": False,
            "created_at": dummy_created_at,
        })

    db.bulk_insert_mappings(User, users_to_insert)
    db.commit()
    print("  Users inserted successfully.")

    # 3. Upsert Places (600 venues with H3 resolution 8 cells)
    print(f"\nUpserting {len(places_meta)} Places...")
    places_to_insert = []
    for venue_id, p_info in places_meta.items():
        lat = float(p_info["lat"])
        lon = float(p_info["lon"])
        h3_cell = latlng_to_h3(lat, lon, res=8)
        cat = p_info["category"]
        city = p_info.get("city", "NYC")
        name = f"{cat} ({city})"
        train_visits = int(p_info.get("train_visits", 0))

        existing_p = db.query(Place).filter(Place.place_id == venue_id).first()
        if not existing_p:
            places_to_insert.append({
                "place_id": venue_id,
                "name": name,
                "category": cat,
                "lat": lat,
                "lon": lon,
                "h3_cell": h3_cell,
                "poi_density_500m": 0,
                "nearest_transit_dist": 0.0,
                "popularity_count": train_visits,
                "unique_users_count": 0,
                "created_at": dummy_created_at,
            })
        else:
            existing_p.name = name
            existing_p.category = cat
            existing_p.lat = lat
            existing_p.lon = lon
            existing_p.h3_cell = h3_cell
            existing_p.popularity_count = train_visits

    if places_to_insert:
        db.bulk_insert_mappings(Place, places_to_insert)
    db.commit()
    print("  Places upserted successfully.")

    # 4. Partition sessions & prepare check-ins for bulk insert
    print("\nPartitioning sessions and preparing check-ins...")
    max_session_id = db.query(func.max(UserSession.id)).scalar() or 28
    current_session_id = max_session_id + 1

    sessions_to_insert = []
    checkins_to_insert = []
    max_checkin_id = db.query(func.max(CheckIn.id)).scalar() or 1252
    current_checkin_id = max_checkin_id + 1

    for uid_str, recs in user_records.items():
        user_db_id = user_db_id_map[uid_str]
        cur_session_recs = []

        for r in recs:
            if not cur_session_recs:
                cur_session_recs.append(r)
            else:
                gap = r["timestamp"] - cur_session_recs[-1]["timestamp"]
                if gap > timedelta(hours=24):
                    # Finalize current session
                    s_obj = {
                        "id": current_session_id,
                        "user_id": user_db_id,
                        "start_time": cur_session_recs[0]["timestamp"],
                        "end_time": cur_session_recs[-1]["timestamp"],
                        "place_sequence_json": json.dumps([x["venue_id"] for x in cur_session_recs]),
                        "checkin_count": len(cur_session_recs),
                        "split_tag": cur_session_recs[-1]["split_tag"],
                    }
                    sessions_to_insert.append(s_obj)

                    for x in cur_session_recs:
                        checkins_to_insert.append({
                            "id": current_checkin_id,
                            "user_id": user_db_id,
                            "place_id": x["venue_id"],
                            "lat": x["lat"],
                            "lon": x["lon"],
                            "h3_cell": latlng_to_h3(x["lat"], x["lon"], res=8),
                            "timestamp": x["timestamp"],
                            "session_id": current_session_id,
                            "split_tag": x["split_tag"],
                            "temperature": None,
                            "is_raining": False,
                            "created_at": x["timestamp"],
                        })
                        current_checkin_id += 1

                    current_session_id += 1
                    cur_session_recs = [r]
                else:
                    cur_session_recs.append(r)

        if cur_session_recs:
            s_obj = {
                "id": current_session_id,
                "user_id": user_db_id,
                "start_time": cur_session_recs[0]["timestamp"],
                "end_time": cur_session_recs[-1]["timestamp"],
                "place_sequence_json": json.dumps([x["venue_id"] for x in cur_session_recs]),
                "checkin_count": len(cur_session_recs),
                "split_tag": cur_session_recs[-1]["split_tag"],
            }
            sessions_to_insert.append(s_obj)

            for x in cur_session_recs:
                checkins_to_insert.append({
                    "id": current_checkin_id,
                    "user_id": user_db_id,
                    "place_id": x["venue_id"],
                    "lat": x["lat"],
                    "lon": x["lon"],
                    "h3_cell": latlng_to_h3(x["lat"], x["lon"], res=8),
                    "timestamp": x["timestamp"],
                    "session_id": current_session_id,
                    "split_tag": x["split_tag"],
                    "temperature": None,
                    "is_raining": False,
                    "created_at": x["timestamp"],
                })
                current_checkin_id += 1

            current_session_id += 1

    print(f"Generated {len(sessions_to_insert)} Sessions and {len(checkins_to_insert)} CheckIns.")

    # 5. Bulk insert Sessions
    t0 = time.time()
    print("Bulk inserting sessions...")
    db.bulk_insert_mappings(UserSession, sessions_to_insert)
    db.commit()
    print(f"  Sessions committed in {round(time.time() - t0, 2)}s.")

    # 6. Bulk insert CheckIns in batches of 25,000
    t0 = time.time()
    print("Bulk inserting check-ins in batches of 25,000...")
    batch_size = 25000
    for i in range(0, len(checkins_to_insert), batch_size):
        batch = checkins_to_insert[i : i + batch_size]
        db.bulk_insert_mappings(CheckIn, batch)
        db.commit()
        print(f"  Inserted batch {i // batch_size + 1}/{(len(checkins_to_insert) + batch_size - 1) // batch_size} ({min(i + batch_size, len(checkins_to_insert))}/{len(checkins_to_insert)})")
    print(f"  All check-ins committed in {round(time.time() - t0, 2)}s.")

    # 7. Print final summary table and database size
    print_database_summary(db)


def print_database_summary(db: Session):
    db_path = os.path.join(_repo_root, "backend", "next_location.db")
    db_size_mb = round(os.path.getsize(db_path) / (1024 * 1024), 2) if os.path.exists(db_path) else 0.0

    # Total and Foursquare counts
    fq_users = db.query(User).filter(User.id >= 10).count()
    demo_users = db.query(User).filter(User.id < 10).count()

    fq_places = db.query(Place).filter(~Place.place_id.like("plc_%")).count()
    demo_places = db.query(Place).filter(Place.place_id.like("plc_%")).count()

    fq_checkins = db.query(CheckIn).filter(CheckIn.user_id >= 10).count()
    demo_checkins = db.query(CheckIn).filter(CheckIn.user_id < 10).count()

    fq_train = db.query(CheckIn).filter(CheckIn.user_id >= 10, CheckIn.split_tag == "train").count()
    fq_val = db.query(CheckIn).filter(CheckIn.user_id >= 10, CheckIn.split_tag == "val").count()
    fq_test = db.query(CheckIn).filter(CheckIn.user_id >= 10, CheckIn.split_tag == "test").count()
    fq_seed = db.query(CheckIn).filter(CheckIn.user_id >= 10, CheckIn.split_tag == "seed").count()

    total_sessions = db.query(UserSession).count()

    print("\n" + "=" * 70)
    print("FINAL DATABASE INGESTION SUMMARY")
    print("=" * 70)
    print(f"{'Metric':<30} | {'Expected':<12} | {'Actual (FQ)':<12} | {'Status':<8}")
    print("-" * 70)
    print(f"{'Foursquare Users':<30} | {'2,682':<12} | {f'{fq_users:,}':<12} | {'MATCH' if fq_users == 2682 else 'MISMATCH'}")
    print(f"{'Foursquare Places':<30} | {'600':<12} | {f'{fq_places:,}':<12} | {'MATCH' if fq_places == 600 else 'MISMATCH'}")
    print(f"{'Foursquare Check-ins':<30} | {'231,796':<12} | {f'{fq_checkins:,}':<12} | {'MATCH' if fq_checkins == 231796 else 'MISMATCH'}")
    print(f"{'Train Split Check-ins':<30} | {'181,666':<12} | {f'{fq_train:,}':<12} | {'MATCH' if fq_train == 181666 else 'MISMATCH'}")
    print(f"{'Val Split Check-ins':<30} | {'23,004':<12} | {f'{fq_val:,}':<12} | {'MATCH' if fq_val == 23004 else 'MISMATCH'}")
    print(f"{'Test Split Check-ins':<30} | {'24,444':<12} | {f'{fq_test:,}':<12} | {'MATCH' if fq_test == 24444 else 'MISMATCH'}")
    print(f"{'Seed Check-ins (index 0)':<30} | {'2,682':<12} | {f'{fq_seed:,}':<12} | {'MATCH' if fq_seed == 2682 else 'MISMATCH'}")
    print("-" * 70)
    print(f"{'Preserved Demo Personas':<30} | {'5':<12} | {f'{demo_users:,}':<12} | {'PRESERVED'}")
    print(f"{'Preserved Demo Places':<30} | {'40':<12} | {f'{demo_places:,}':<12} | {'PRESERVED'}")
    print(f"{'Preserved Demo Check-ins':<30} | {'1,252':<12} | {f'{demo_checkins:,}':<12} | {'PRESERVED'}")
    print(f"{'Total Sessions Created':<30} | {'-':<12} | {f'{total_sessions:,}':<12} | {'OK'}")
    print(f"{'Database File Size on Disk':<30} | {'-':<12} | {f'{db_size_mb} MB':<12} | {'OK'}")
    print("=" * 70)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Import Foursquare TSMC2014 dataset")
    parser.add_argument("--nyc", default="data/raw/dataset_TSMC2014_NYC.txt", help="Path to NYC raw file")
    parser.add_argument("--tky", default="data/raw/dataset_TSMC2014_TKY.txt", help="Path to TKY raw file")
    args = parser.parse_args()

    if not os.path.exists(args.nyc) or not os.path.exists(args.tky):
        print(f"ERROR: Raw files missing!\n  NYC: {args.nyc}\n  TKY: {args.tky}")
        print("Please place dataset_TSMC2014_NYC.txt and dataset_TSMC2014_TKY.txt into data/raw/")
        sys.exit(1)

    db = SessionLocal()
    try:
        ingest(args.nyc, args.tky, db)
    finally:
        db.close()
