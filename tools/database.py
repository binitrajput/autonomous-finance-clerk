"""Database tool for querying company database."""

from contextvars import ContextVar
import re
from typing import Dict, Any, List
import config
from company_system.db_adapter import get_connection

CURRENT_ORG_ID: ContextVar[int] = ContextVar("current_org_id", default=1)


def get_current_org_id() -> int:
    """Return the active organization ID for the current request/worker context."""
    return CURRENT_ORG_ID.get()


def set_current_org_id(org_id: int):
    """Set the active organization ID and return the ContextVar reset token."""
    return CURRENT_ORG_ID.set(int(org_id or 1))


def get_db_connection():
    """Get a connection to the database (PostgreSQL if DATABASE_URL is set, else SQLite)."""
    return get_connection(config.DB_PATH)


def query_database(query: str, params: List[Any] = None) -> Dict[str, Any]:
    """Execute a safe read query against the company database.
    
    Args:
        query: SQL SELECT query to execute.
        params: Optional query parameters for parameterized queries.
    
    Returns:
        Dict with rows (list of dicts), count, and execution status.
    """
    clean_query = query.strip()
    
    # Safety guard: only allow SELECT queries
    if not re.match(r"^SELECT\b", clean_query, re.IGNORECASE):
        return {
            "success": False,
            "error": "Security restriction: Only SELECT queries are permitted through this tool.",
            "rows": [],
            "count": 0
        }

    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        
        if params:
            cursor.execute(clean_query, params)
        else:
            cursor.execute(clean_query)
            
        rows = [dict(row) for row in cursor.fetchall()]
        conn.close()
        
        return {
            "success": True,
            "count": len(rows),
            "rows": rows
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Database query error: {str(e)}",
            "rows": [],
            "count": 0
        }
