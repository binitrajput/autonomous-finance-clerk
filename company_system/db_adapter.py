"""Unified database adapter supporting Supabase PostgreSQL (when DATABASE_URL is set) and local SQLite."""

import os
import queue
import re
import sqlite3
from datetime import date, datetime
from decimal import Decimal
from typing import Any, Iterable, Optional, Sequence
from urllib.parse import quote, unquote

from dotenv import load_dotenv

import config

load_dotenv()

try:
    import psycopg
    from psycopg.rows import dict_row
    PG_AVAILABLE = True
    IntegrityError = (sqlite3.IntegrityError, psycopg.IntegrityError)
    OperationalError = (sqlite3.OperationalError, psycopg.OperationalError)
except ImportError:
    psycopg = None  # type: ignore
    dict_row = None  # type: ignore
    PG_AVAILABLE = False
    IntegrityError = (sqlite3.IntegrityError,)
    OperationalError = (sqlite3.OperationalError,)


def is_postgres() -> bool:
    return bool(os.getenv("DATABASE_URL", "").strip())


def _safe_pg_dsn(raw_url: str) -> str:
    raw = raw_url.strip()
    if "://" not in raw or "@" not in raw:
        return raw
    scheme, rest = raw.split("://", 1)
    creds, hostpart = rest.rsplit("@", 1)
    if ":" not in creds:
        return raw
    user, pwd = creds.split(":", 1)
    encoded_pwd = quote(unquote(pwd), safe="")
    return f"{scheme}://{user}:{encoded_pwd}@{hostpart}"


def _normalize_pg_val(v: Any) -> Any:
    if isinstance(v, datetime):
        return v.strftime("%Y-%m-%d %H:%M:%S")
    if isinstance(v, date):
        return v.isoformat()
    if isinstance(v, Decimal):
        return float(v)
    return v


class RowCompat(dict):
    """Dict-like row that also supports integer indexing like sqlite3.Row."""

    def __init__(self, mapping: dict):
        cleaned = {k: _normalize_pg_val(v) for k, v in mapping.items()}
        super().__init__(cleaned)
        self._values = list(cleaned.values())

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, int):
            return self._values[key]
        return super().__getitem__(key)


def _translate_qmarks(sql: str) -> str:
    """Replace SQLite '?' placeholders with Postgres '%s' outside single-quoted literals."""
    out = []
    in_single = False
    i = 0
    while i < len(sql):
        ch = sql[i]
        if ch == "'":
            if in_single and i + 1 < len(sql) and sql[i + 1] == "'":
                out.append("''")
                i += 2
                continue
            in_single = not in_single
            out.append(ch)
        elif ch == "?" and not in_single:
            out.append("%s")
        else:
            out.append(ch)
        i += 1
    return "".join(out)


def _translate_sql_for_pg(sql: str) -> tuple[str, bool]:
    """Translate common SQLite SQL idioms into PostgreSQL equivalents. Returns (sql, is_insert)."""
    s = sql.strip()

    if re.match(r"^BEGIN\s+(IMMEDIATE|EXCLUSIVE)\s*;?$", s, flags=re.IGNORECASE):
        return "BEGIN", False

    # PRAGMA table_info(table_name) -> mimic sqlite3 columns (cid, name, type, notnull, dflt_value, pk)
    pragma_m = re.match(r"^PRAGMA\s+table_info\(\s*([a-zA-Z0-9_]+)\s*\)\s*;?$", s, flags=re.IGNORECASE)
    if pragma_m:
        tname = pragma_m.group(1).lower()
        pg_sql = (
            "SELECT ordinal_position - 1 AS cid, column_name AS name, data_type AS type, "
            "0 AS notnull, column_default AS dflt_value, 0 AS pk "
            f"FROM information_schema.columns WHERE table_schema = 'public' AND table_name = '{tname}' "
            "ORDER BY ordinal_position"
        )
        return pg_sql, False

    s = re.sub(r"\bINSERT\s+OR\s+IGNORE\s+INTO\b", "INSERT INTO", s, flags=re.IGNORECASE)
    was_insert_or_ignore = bool(re.search(r"\bINSERT\s+OR\s+IGNORE\s+INTO\b", sql, flags=re.IGNORECASE))
    if was_insert_or_ignore and "ON CONFLICT" not in s.upper():
        s = s.rstrip(";") + " ON CONFLICT DO NOTHING"

    is_insert = bool(re.match(r"^INSERT\s+INTO\b", s, flags=re.IGNORECASE))
    # Add RETURNING id for simple single-row INSERTs on tables with an id column
    if is_insert and "RETURNING" not in s.upper() and "ON CONFLICT" not in s.upper():
        tbl_m = re.match(r"^INSERT\s+INTO\s+([a-zA-Z0-9_]+)", s, flags=re.IGNORECASE)
        if tbl_m and tbl_m.group(1).lower() != "batch_runs":
            s = s.rstrip(";") + " RETURNING id"

    s = _translate_qmarks(s)
    return s, is_insert


class PgCursorWrapper:
    def __init__(self, cur: Any, lastrowid: Optional[int] = None):
        self._cur = cur
        self.lastrowid = lastrowid
        self.rowcount = getattr(cur, "rowcount", -1)

    @property
    def description(self) -> Any:
        return self._cur.description

    def fetchone(self) -> Optional[RowCompat]:
        row = self._cur.fetchone()
        return RowCompat(row) if isinstance(row, dict) else row

    def fetchall(self) -> list[Any]:
        rows = self._cur.fetchall()
        return [RowCompat(r) if isinstance(r, dict) else r for r in rows]


class PgBoundCursor:
    """Cursor-like object matching sqlite3.Cursor (.execute, .executemany, .fetchone, .fetchall, .lastrowid)."""

    def __init__(self, wrapper: "PgConnectionWrapper"):
        self._wrapper = wrapper
        self._last_cur: Optional[PgCursorWrapper] = None
        self.lastrowid: Optional[int] = None
        self.rowcount: int = -1

    def execute(self, sql: str, params: Sequence[Any] = ()) -> "PgBoundCursor":
        self._last_cur = self._wrapper.execute(sql, params)
        self.lastrowid = self._last_cur.lastrowid
        self.rowcount = self._last_cur.rowcount
        return self

    def executemany(self, sql: str, seq_of_params: Iterable[Sequence[Any]]) -> None:
        self._wrapper.executemany(sql, seq_of_params)

    def fetchone(self) -> Optional[RowCompat]:
        return self._last_cur.fetchone() if self._last_cur else None

    def fetchall(self) -> list[Any]:
        return self._last_cur.fetchall() if self._last_cur else []


_PG_POOL: "queue.LifoQueue[Any]" = queue.LifoQueue(maxsize=6)


class PgConnectionWrapper:
    def __init__(self, conn: Any, pooled: bool = False):
        self._conn = conn
        self._pooled = pooled
        self.row_factory = None

    def cursor(self) -> PgBoundCursor:
        return PgBoundCursor(self)

    def execute(self, sql: str, params: Sequence[Any] = ()) -> PgCursorWrapper:
        pg_sql, is_insert = _translate_sql_for_pg(sql)
        cur = self._conn.execute(pg_sql, tuple(params) if params else None)
        lastrowid = None
        if is_insert and "RETURNING id" in pg_sql:
            row = cur.fetchone()
            if row and "id" in row:
                lastrowid = row["id"]
        return PgCursorWrapper(cur, lastrowid=lastrowid)

    def executemany(self, sql: str, seq_of_params: Iterable[Sequence[Any]]) -> None:
        pg_sql, _ = _translate_sql_for_pg(sql)
        # Strip RETURNING id for executemany
        pg_sql = re.sub(r"\s+RETURNING\s+id\s*$", "", pg_sql, flags=re.IGNORECASE)
        with self._conn.cursor() as cur:
            cur.executemany(pg_sql, [tuple(p) for p in seq_of_params])

    def executescript(self, script: str) -> None:
        for stmt in script.split(";"):
            stmt = stmt.strip()
            if stmt:
                self._conn.execute(stmt)

    def commit(self) -> None:
        self._conn.commit()

    def rollback(self) -> None:
        self._conn.rollback()

    def close(self) -> None:
        if not self._pooled:
            self._conn.close()
            return
        try:
            if not self._conn.closed:
                self._conn.rollback()
                _PG_POOL.put_nowait(self._conn)
                return
        except Exception:
            pass
        try:
            self._conn.close()
        except Exception:
            pass


def get_connection(db_path: Optional[str] = None) -> Any:
    """Return a PostgreSQL connection wrapper (pooled) if DATABASE_URL is set, else sqlite3 connection."""
    if is_postgres():
        if not PG_AVAILABLE:
            raise RuntimeError("psycopg[binary] is required when DATABASE_URL is set.")
        while True:
            try:
                raw_conn = _PG_POOL.get_nowait()
                if not raw_conn.closed:
                    return PgConnectionWrapper(raw_conn, pooled=True)
            except queue.Empty:
                break
        dsn = _safe_pg_dsn(os.environ["DATABASE_URL"])
        conn = psycopg.connect(dsn, row_factory=dict_row)
        return PgConnectionWrapper(conn, pooled=True)
    path = db_path or config.DB_PATH
    os.makedirs(os.path.dirname(path), exist_ok=True)
    conn = sqlite3.connect(path)
    conn.row_factory = sqlite3.Row
    return conn


def sync_pg_sequences(conn: Any) -> None:
    """Ensure PostgreSQL SERIAL sequences are >= MAX(id) after explicit-ID seed inserts."""
    if not is_postgres():
        return
    for tbl in (
        "organizations",
        "users",
        "vendors",
        "purchase_orders",
        "ledger",
        "processed_invoices",
        "approval_events",
        "process_runs",
    ):
        try:
            conn.execute(
                f"SELECT setval(pg_get_serial_sequence('{tbl}', 'id'), COALESCE((SELECT MAX(id) FROM {tbl}), 1), true)"
            )
        except Exception:
            conn.rollback()
