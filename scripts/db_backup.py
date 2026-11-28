#!/usr/bin/env python3
"""
scripts/db_backup.py
Creates an online, non-blocking backup of the NextLoc SQLite database.
"""
import os
import sys

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.abspath(os.path.join(CURRENT_DIR, ".."))
if ROOT_DIR not in sys.path:
    sys.path.insert(0, ROOT_DIR)

from scripts.db_maintenance import perform_backup


if __name__ == "__main__":
    backup_path = perform_backup()
    print(f"Database successfully backed up to: {backup_path}")
