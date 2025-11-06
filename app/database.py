"""SQLite database helpers for attachment metadata."""
from __future__ import annotations

import os
import sqlite3
from datetime import datetime
from pathlib import Path
from threading import Lock
from typing import Optional

DB_PATH = Path(os.getenv("ATTACHMENTS_DB_PATH", Path(__file__).resolve().parent.parent / "attachments.db"))

_connection: Optional[sqlite3.Connection] = None
_connection_lock = Lock()


def get_connection() -> sqlite3.Connection:
    """Return a singleton SQLite connection suitable for use across threads."""
    global _connection
    if _connection is None:
        with _connection_lock:
            if _connection is None:
                _connection = sqlite3.connect(DB_PATH, check_same_thread=False)
                _connection.row_factory = sqlite3.Row
    return _connection


def init_db() -> None:
    """Initialize the database schema if it does not already exist."""
    conn = get_connection()
    conn.execute(
        """
        CREATE TABLE IF NOT EXISTS attachments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            notebook_id TEXT NOT NULL,
            note_id TEXT NOT NULL,
            attachment_type TEXT NOT NULL,
            original_filename TEXT NOT NULL,
            stored_filename TEXT NOT NULL,
            relative_path TEXT NOT NULL,
            mime_type TEXT NOT NULL,
            size_bytes INTEGER NOT NULL,
            width INTEGER,
            height INTEGER,
            page_count INTEGER,
            created_at TEXT NOT NULL
        )
        """
    )
    conn.execute(
        """
        CREATE INDEX IF NOT EXISTS idx_attachments_note
        ON attachments(note_id)
        """
    )
    conn.commit()


def close_connection() -> None:
    """Close the singleton database connection if it exists."""
    global _connection
    if _connection is not None:
        with _connection_lock:
            if _connection is not None:
                _connection.close()
                _connection = None


def row_to_dict(row: sqlite3.Row) -> dict:
    """Convert a SQLite Row to a plain dictionary."""
    return {key: row[key] for key in row.keys()}


def current_timestamp() -> str:
    """Return the current UTC timestamp in ISO-8601 format."""
    return datetime.utcnow().replace(microsecond=0).isoformat() + "Z"
