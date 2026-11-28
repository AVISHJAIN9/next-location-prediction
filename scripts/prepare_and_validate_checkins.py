#!/usr/bin/env python3
"""
scripts/prepare_and_validate_checkins.py
Locates downloaded Foursquare check-in files, formats them to canonical TSMC2014
tab-separated text without header in data/raw/, verifies data integrity, cleans
up duplicate/archive files to preserve disk space, and runs rigorous validation.
"""
import csv
from datetime import datetime
import hashlib
import os
import shutil
import sys

REPO_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
RAW_DIR = os.path.join(REPO_ROOT, "data", "raw")
ARCHIVE_DIR = os.path.join(REPO_ROOT, "archive")
DOWNLOADS_DIR = os.path.expanduser("~/Downloads")
ARCHIVE_ZIP = os.path.join(DOWNLOADS_DIR, "archive.zip")

FILES_TO_PROCESS = [
    ("NYC", "dataset_TSMC2014_NYC.csv", "dataset_TSMC2014_NYC.txt", 227428),
    ("TKY", "dataset_TSMC2014_TKY.csv", "dataset_TSMC2014_TKY.txt", 573703),
]


def sha256_file(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        while chunk := f.read(65536):
            h.update(chunk)
    return h.hexdigest()


def main():
    print("=" * 70)
    print("1. SEARCHING & CONSOLIDATING RAW FOURSQUARE FILES")
    print("=" * 70)

    os.makedirs(RAW_DIR, exist_ok=True)

    for city, csv_name, txt_name, expected_rows in FILES_TO_PROCESS:
        src_csv = os.path.join(ARCHIVE_DIR, csv_name)
        dst_txt = os.path.join(RAW_DIR, txt_name)

        if not os.path.exists(src_csv) and not os.path.exists(dst_txt):
            print(f"ERROR: Neither {src_csv} nor {dst_txt} found!")
            sys.exit(1)

        if os.path.exists(src_csv):
            print(f"\nProcessing {city}: reading {src_csv} -> writing {dst_txt}...")
            # Convert CSV to canonical tab-separated .txt without header
            row_count = 0
            with open(src_csv, "r", encoding="latin-1") as fin, \
                 open(dst_txt, "w", encoding="latin-1", newline="\n") as fout:
                reader = csv.reader(fin)
                header = next(reader)
                assert len(header) == 8, f"Unexpected header length: {header}"
                print(f"  Stripped header: {header}")

                for row in reader:
                    assert len(row) == 8, f"Row {row_count+1} does not have 8 columns: {row}"
                    # Write tab-separated
                    fout.write("\t".join(row) + "\n")
                    row_count += 1

            print(f"  Wrote {row_count} rows to {dst_txt} (expected: {expected_rows})")
            assert row_count == expected_rows, f"Row count mismatch: {row_count} vs {expected_rows}"
            print(f"  SHA-256 of created {txt_name}: {sha256_file(dst_txt)}")

    # Remove extra/duplicate archive files to protect laptop disk space
    print("\n" + "=" * 70)
    print("2. CLEANING UP DUPLICATE / ARCHIVE COPIES")
    print("=" * 70)
    if os.path.exists(ARCHIVE_DIR):
        print(f"Removing duplicate archive directory: {ARCHIVE_DIR}")
        shutil.rmtree(ARCHIVE_DIR)
        print("  Deleted ./archive/")

    if os.path.exists(ARCHIVE_ZIP):
        print(f"Removing downloaded zip: {ARCHIVE_ZIP}")
        os.remove(ARCHIVE_ZIP)
        print("  Deleted ~/Downloads/archive.zip")

    # Verify no duplicate copies exist across ~/Downloads or project
    print("\nChecking for any remaining duplicate copies...")
    duplicates = []
    for search_root in [REPO_ROOT, DOWNLOADS_DIR]:
        for root, dirs, files in os.walk(search_root):
            # Skip the legitimate data/raw directory
            if os.path.abspath(root) == os.path.abspath(RAW_DIR):
                continue
            for f in files:
                if "dataset_TSMC2014" in f:
                    duplicates.append(os.path.join(root, f))
    if duplicates:
        print(f"WARNING: Found unexpected duplicates: {duplicates}")
    else:
        print("CONFIRMED: Exactly ONE copy of each file exists on disk (in data/raw/).")

    # Run complete validation
    print("\n" + "=" * 70)
    print("3. RIGOROUS VALIDATION OF DATA/RAW FILES")
    print("=" * 70)

    for city, _, txt_name, expected_rows in FILES_TO_PROCESS:
        path = os.path.join(RAW_DIR, txt_name)
        print(f"\n--- Validating {city} ({txt_name}) ---")
        assert os.path.exists(path), f"File missing: {path}"

        # 1. First 3 lines
        first_3_lines = []
        with open(path, "r", encoding="latin-1") as f:
            for _ in range(3):
                line = f.readline()
                if line:
                    first_3_lines.append(line.rstrip("\r\n"))

        print("First 3 lines:")
        for idx, line in enumerate(first_3_lines, 1):
            print(f"  Line {idx}: {line}")

        # Check no header: verify first field is numeric userId
        first_fields = first_3_lines[0].split("\t")
        assert first_fields[0].isdigit(), f"Expected numeric userId in line 1, got '{first_fields[0]}'"
        print("  [PASS] No header detected (Line 1 starts with valid numeric userId).")

        # 2. Tab-separated, 8 columns, real row count, latin-1 encoding
        total_rows = 0
        non_8_cols = 0
        timestamps_to_test = []

        with open(path, "r", encoding="latin-1") as f:
            for line_idx, line in enumerate(f, 1):
                raw = line.rstrip("\r\n")
                if not raw:
                    continue
                parts = raw.split("\t")
                if len(parts) != 8:
                    non_8_cols += 1
                if total_rows < 1000:
                    timestamps_to_test.append(parts[7] if len(parts) >= 8 else "")
                total_rows += 1

        print(f"  Total row count: {total_rows} (Expected: {expected_rows})")
        assert total_rows == expected_rows, f"Row count mismatch: {total_rows} vs {expected_rows}"
        print(f"  [PASS] Row count matches standard exactly: {total_rows}")

        assert non_8_cols == 0, f"Found {non_8_cols} lines with column count != 8"
        print("  [PASS] Every row has exactly 8 tab-separated columns.")

        # 3. Parse 1,000 timestamps: %a %b %d %H:%M:%S +0000 %Y
        ts_parsed = 0
        ts_failed = 0
        for ts_str in timestamps_to_test:
            try:
                dt = datetime.strptime(ts_str.strip(), "%a %b %d %H:%M:%S +0000 %Y")
                ts_parsed += 1
            except Exception as e:
                ts_failed += 1
                if ts_failed <= 3:
                    print(f"    Failed timestamp: '{ts_str}' -> {e}")

        print(f"  Parsed {ts_parsed}/1,000 timestamps successfully ({ts_failed} errors).")
        assert ts_parsed == 1000 and ts_failed == 0, f"Timestamp parsing failed: {ts_failed} errors"
        print("  [PASS] Timestamp parsing test (1,000 timestamps) passed 100%.")

    print("\n" + "=" * 70)
    print("ALL VALIDATION CHECKS PASSED.")
    print("=" * 70)


if __name__ == "__main__":
    main()
