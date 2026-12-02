"""Initialize the company database (SQLite or PostgreSQL) from schema and seed data."""

import os
try:
    from company_system.db_adapter import get_connection, is_postgres
    from company_system.seed_data import seed_database
except ImportError:
    from db_adapter import get_connection, is_postgres
    from seed_data import seed_database


def initialize_database(db_path: str = None) -> str:
    """Create database tables and seed with test data."""
    if db_path is None:
        db_path = os.path.join(os.path.dirname(__file__), "company.db")

    schema_path = os.path.join(os.path.dirname(__file__), "schema.sql")
    with open(schema_path, 'r') as f:
        schema_sql = f.read()

    if is_postgres():
        schema_sql = schema_sql.replace("INTEGER PRIMARY KEY AUTOINCREMENT", "SERIAL PRIMARY KEY")
        schema_sql = schema_sql.replace(" REAL ", " DOUBLE PRECISION ")
        schema_sql = schema_sql.replace(" REAL,", " DOUBLE PRECISION,")

    conn = get_connection(db_path)
    conn.executescript(schema_sql)
    conn.commit()
    conn.close()

    # Seed data
    seed_database(db_path)

    return db_path


def reset_demo_org(db_path: str = None) -> str:
    """Reset only the Demo organization (org_id=1) in SQLite or PostgreSQL and re-seed it."""
    if db_path is None:
        db_path = os.path.join(os.path.dirname(__file__), "company.db")

    conn = get_connection(db_path)
    try:
        for table in (
            "processed_invoices",
            "ledger",
            "approval_events",
            "process_runs",
            "purchase_orders",
            "vendors",
        ):
            conn.execute(f"DELETE FROM {table} WHERE org_id = 1")
        conn.commit()
    finally:
        conn.close()

    seed_database(db_path)
    return db_path


def reset_database(db_path: str = None) -> str:
    """Drop and recreate the database (for testing)."""
    if db_path is None:
        db_path = os.path.join(os.path.dirname(__file__), "company.db")

    if is_postgres():
        return reset_demo_org(db_path)

    if os.path.exists(db_path):
        os.remove(db_path)

    return initialize_database(db_path)


if __name__ == "__main__":
    path = reset_database()
    print(f"Database initialized at: {path}")
