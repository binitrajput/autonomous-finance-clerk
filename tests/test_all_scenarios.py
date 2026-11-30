"""Comprehensive test suite for the Autonomous AI Task Worker.
Covers:
  1. Happy Path: End-to-end autonomous invoice processing with human approval
  2. Auto-Approval: Invoices under $1,000 proceed without pausing
  3. Duplicate Detection: Prevents double-processing of existing invoice
  4. Error Handling: Rejects malformed invoice without polluting database
  5. Human Rejection: Safe halt when user denies approval
  6. Fuzzy Matching / Self-Healing: Resolves vendor name variation autonomously
  7. Verification: Outcome verifier confirms physical database state
  8. Generalization: Analytical SQL queries handled seamlessly
"""

import sqlite3
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from types import SimpleNamespace
import pytest

import config
import agent.core as agent_core
from agent.core import AutonomousAgent
from agent.memory import WorkingMemory
from agent.verifier import OutcomeVerifier
from tools.approval import set_approval_callback
from tools.database import get_db_connection
from tools.invoice_reader import read_invoice
from tools.ledger import insert_ledger_entry


def test_1_happy_path_with_approval():
    """Scenario 1: Process Acme invoice ($4,250 > $1,000) with approval callback."""
    # Register approval callback that approves the transaction
    set_approval_callback(lambda q, ctx: True)

    agent = AutonomousAgent()
    result = agent.run("Process the latest invoice from Acme Corp and enter it into our system.", verbose=False)

    assert result["success"] is True
    assert result["verification"]["passed"] is True
    assert result["facts"]["invoice_number"] == "INV-2024-0042"
    assert result["facts"]["total_amount"] == 4250.00

    # Verify physical DB state
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM ledger WHERE invoice_number = 'INV-2024-0042'")
    row = cursor.fetchone()
    conn.close()

    assert row is not None
    assert row["amount"] == 4250.00
    assert row["status"] == "pending"


def test_2_auto_approval_under_threshold():
    """Scenario 2: Process Globex invoice ($802.50 <= $1,000) - auto-approves."""
    approval_called = False

    def mock_approval(q, ctx):
        nonlocal approval_called
        approval_called = True
        return True

    set_approval_callback(mock_approval)

    agent = AutonomousAgent()
    result = agent.run("Process the latest invoice from Globex International.", verbose=False)

    assert result["success"] is True
    assert result["facts"]["total_amount"] == 802.50
    # Approval callback should NOT be triggered because amount <= 1000
    assert approval_called is False

    # Verify ledger row
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM ledger WHERE invoice_number = 'INV-2024-0078'")
    row = cursor.fetchone()
    conn.close()

    assert row is not None
    assert row["amount"] == 802.50


def test_3_duplicate_detection_blocked():
    """Scenario 3: Attempt to process invoice INV-2024-0035 (already in ledger)."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) as cnt FROM ledger")
    initial_count = cursor.fetchone()["cnt"]
    conn.close()

    agent = AutonomousAgent()
    result = agent.run("Process duplicate_invoice.json", verbose=False)

    assert result["status"] == "DUPLICATE_BLOCKED"
    assert result["verification"]["passed"] is False
    assert result["verification"]["safe_halt"] is True

    # Confirm ledger count has NOT changed
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) as cnt FROM ledger")
    after_count = cursor.fetchone()["cnt"]
    conn.close()

    assert initial_count == after_count


def test_4_malformed_invoice_handled_safely():
    """Scenario 4: Attempt to process malformed invoice missing required amount."""
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) as cnt FROM ledger")
    initial_count = cursor.fetchone()["cnt"]
    conn.close()

    agent = AutonomousAgent()
    result = agent.run("Process the invoice from malformed_invoice.json", verbose=False)

    assert result["status"] == "MALFORMED_BLOCKED"
    assert result["verification"]["passed"] is False
    assert result["verification"]["safe_halt"] is True

    # Database must remain untouched
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT COUNT(*) as cnt FROM ledger")
    after_count = cursor.fetchone()["cnt"]
    conn.close()

    assert initial_count == after_count


def test_5_user_denies_approval():
    """Scenario 5: User rejects payment approval - safe halt without DB write."""
    # Register approval callback that rejects the transaction
    set_approval_callback(lambda q, ctx: False)

    agent = AutonomousAgent()
    result = agent.run("Process the latest invoice from Acme Corp", verbose=False)

    assert result["status"] == "APPROVAL_REJECTED"

    # Verify no entry for INV-2024-0042 in database
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM ledger WHERE invoice_number = 'INV-2024-0042'")
    row = cursor.fetchone()
    conn.close()

    assert row is None


def test_6_fuzzy_vendor_matching():
    """Scenario 6: Invoice says 'Acme Corporation', database has 'Acme Corp'."""
    set_approval_callback(lambda q, ctx: True)

    agent = AutonomousAgent()
    result = agent.run("Process fuzzy_vendor_invoice.json", verbose=False)

    assert result["success"] is True
    assert result["facts"]["invoice_number"] == "INV-2024-0099"

    # Confirms record linked correctly to Acme Corp (vendor_id = 1)
    conn = get_db_connection()
    cursor = conn.cursor()
    cursor.execute("SELECT * FROM ledger WHERE invoice_number = 'INV-2024-0099'")
    row = cursor.fetchone()
    conn.close()

    assert row is not None
    assert row["vendor_id"] == 1


def test_7_outcome_verification_catches_discrepancy():
    """Scenario 7: Outcome verifier catches a nonexistent ledger entry ID."""
    verification = OutcomeVerifier.audit_ledger_entry(ledger_entry_id=999999)
    assert verification["verified"] is False
    assert "not found" in verification["error"].lower()


def test_8_generalization_analytical_query():
    """Scenario 8: Agent handles analytical question instead of invoice workflow."""
    agent = AutonomousAgent()
    result = agent.run("How many pending invoices do we have in our ledger?", verbose=False)

    assert result["success"] is True
    assert "pending invoices" in result["final_response"].lower()


def test_9_invoice_listing_is_a_verified_read_only_task():
    """Scenario 9: Listing sample invoices completes without ledger writes."""
    agent = AutonomousAgent()
    result = agent.run("List the available invoices", verbose=False)

    assert result["success"] is True
    assert result["verification"]["invoice_search_verified"] is True
    assert result["verification"]["invoice_count"] > 0
    assert "INV-2024-0042" in result["final_response"]
    assert result["reasoning"]["source"] == "deterministic fallback"
    assert result["reasoning"]["llm_decisions"] == 0


def test_10_processing_task_is_not_verified_by_invoice_search_alone():
    """A discovery step cannot prove a requested ledger write succeeded."""
    memory = WorkingMemory(goal="Process the latest Globex invoice and enter it into the system")
    memory.add_step("search_invoices", {}, {"success": True, "count": 1, "files": [{}]})
    memory.add_step("read_invoice", {}, {"success": True, "invoice_number": "INV-2024-0078"})
    memory.add_step("query_database", {}, {"success": False, "error": "no such column: vendor_id"}, status="error")

    verification = OutcomeVerifier.verify_execution(memory)

    assert verification["passed"] is False
    assert "no verified ledger entry" in verification["reason"].lower()


def test_11_rate_limit_retry_honors_provider_wait_time(monkeypatch):
    """A Groq rate limit response is retried after its suggested delay."""
    class RateLimitError(Exception):
        pass

    attempts = []
    sleeps = []

    def completion(**_kwargs):
        attempts.append(True)
        if len(attempts) == 1:
            raise RateLimitError("Rate limit reached. Please try again in 1.5975s.")
        message = SimpleNamespace(content="Done", tool_calls=None)
        return SimpleNamespace(choices=[SimpleNamespace(message=message)])

    monkeypatch.setattr(agent_core.litellm, "completion", completion)
    monkeypatch.setattr(agent_core.time, "sleep", sleeps.append)
    monkeypatch.setattr(config, "MAX_RETRIES", 2)

    agent = AutonomousAgent(model_name="groq/openai/gpt-oss-120b")
    decision = agent._llm_step([{"role": "user", "content": "hello"}], task="hello", memory=WorkingMemory())

    assert len(attempts) == 2
    assert sleeps == [2]
    assert decision["content"] == "Done"


def test_12_run_reports_when_llm_made_the_decisions(monkeypatch):
    """The run result identifies actual LLM decisions separately from fallback."""
    agent = AutonomousAgent()
    monkeypatch.setattr(agent, "_check_api_credentials", lambda: True)
    decisions = [
        {"tool_calls": [{"name": "search_invoices", "arguments": {"query": ""}}]},
        {"content": "Invoice list complete.", "tool_calls": []}
    ]
    monkeypatch.setattr(agent, "_llm_step", lambda *_args, **_kwargs: decisions.pop(0))

    result = agent.run("List the available invoices", verbose=False)

    assert result["success"] is True
    assert result["reasoning"] == {
        "source": "LLM",
        "model": agent.model_name,
        "llm_decisions": 2,
        "fallback_decisions": 0
    }


def test_13_invoice_reader_blocks_paths_outside_invoice_directory():
    """The invoice tool cannot read a file by traversing outside its data folder."""
    result = read_invoice("../.env")

    assert result["success"] is False
    assert result["blocked"] is True
    assert "GROQ_API_KEY" not in str(result)


def test_14_simultaneous_duplicate_inserts_create_one_ledger_row():
    """The database uniqueness guard makes duplicate writes race-safe."""
    invoice_number = "INV-RACE-0001"
    start_together = Barrier(2)

    def attempt_insert(number):
        start_together.wait()
        return insert_ledger_entry(
            invoice_number=number,
            vendor_id=2,
            amount=100.00,
            currency="USD"
        )

    with ThreadPoolExecutor(max_workers=2) as pool:
        results = list(pool.map(attempt_insert, [invoice_number, invoice_number.lower()]))

    assert sum(result["success"] for result in results) == 1
    assert sum(result.get("is_duplicate", False) for result in results) == 1

    conn = get_db_connection()
    count = conn.execute(
        "SELECT COUNT(*) FROM ledger WHERE UPPER(invoice_number) = UPPER(?)",
        (invoice_number,)
    ).fetchone()[0]
    conn.close()
    assert count == 1


def test_15_ledger_write_enforces_amount_vendor_and_purchase_order_rules(monkeypatch):
    """The ledger rejects invalid amounts, vendors, PO ownership, and PO overruns."""
    monkeypatch.setattr(config, "APPROVAL_THRESHOLD", 10_000.00)

    invalid_amount = insert_ledger_entry("INV-TEST-NEGATIVE", 1, -1.00)
    assert invalid_amount["success"] is False
    assert "positive" in invalid_amount["error"]

    mismatched_po = insert_ledger_entry(
        "INV-TEST-WRONG-PO", vendor_id=1, amount=100.00, po_number="PO-2024-002"
    )
    assert mismatched_po["success"] is False
    assert "different vendor" in mismatched_po["error"]

    over_budget = insert_ledger_entry(
        "INV-TEST-PO-OVERRUN", vendor_id=2, amount=9_000.00, po_number="PO-2024-002"
    )
    assert over_budget["success"] is False
    assert "remaining approved PO amount" in over_budget["error"]

    conn = get_db_connection()
    conn.execute("UPDATE vendors SET status = 'blacklisted' WHERE id = 2")
    conn.commit()
    conn.close()
    inactive_vendor = insert_ledger_entry(
        "INV-TEST-BLACKLISTED", vendor_id=2, amount=100.00, po_number="PO-2024-002"
    )
    assert inactive_vendor["success"] is False
    assert "active vendor" in inactive_vendor["error"]

    conn = get_db_connection()
    count = conn.execute(
        "SELECT COUNT(*) FROM ledger WHERE invoice_number LIKE 'INV-TEST-%'"
    ).fetchone()[0]
    conn.close()
    assert count == 0


def test_16_hybrid_mode_uses_single_intent_call_and_tracks_tokens(monkeypatch):
    """Hybrid mode makes 1 lightweight LLM call and tracks prompt/completion tokens."""
    calls = []

    def completion(**_kwargs):
        calls.append(True)
        message = SimpleNamespace(
            content='{"intent":"query_ledger","vendor_hint":"","file_hint":"","sql_query":"SELECT * FROM ledger WHERE status = \'pending\'"}'
        )
        usage = SimpleNamespace(prompt_tokens=110, completion_tokens=25, total_tokens=135)
        return SimpleNamespace(choices=[SimpleNamespace(message=message)], usage=usage)

    monkeypatch.setattr(agent_core.litellm, "completion", completion)
    agent = AutonomousAgent(model_name="groq/openai/gpt-oss-20b", mode="hybrid")
    monkeypatch.setattr(agent, "_check_api_credentials", lambda: True)

    result = agent.run("How many pending invoices are in the ledger?", verbose=False)

    assert result["success"] is True
    assert len(calls) == 1
    assert result["reasoning"]["source"] == "hybrid: LLM intent + deterministic pipeline"
    assert result["reasoning"]["llm_decisions"] == 1
    assert result["token_usage"] == {
        "prompt_tokens": 110,
        "completion_tokens": 25,
        "total_tokens": 135,
        "llm_calls": 1,
    }


def test_17_batch_queue_non_blocking_park_and_resume():
    """Batch queue parks >threshold invoices without blocking <=threshold items."""
    import time
    from fastapi.testclient import TestClient
    from api.server import app

    client = TestClient(app)
    resp = client.post(
        "/api/batch/start",
        json={
            "filenames": [
                "acme_corp_INV-2024-0042.json",
                "globex_INV-2024-0078.json",
                "duplicate_invoice.json",
            ],
            "model_name": "Deterministic Engine",
            "approval_threshold": 1000.0,
            "auto_approve": False,
        },
    )
    assert resp.status_code == 200
    batch_id = resp.json()["batch_id"]

    batch = {}
    for _ in range(50):
        batch = client.get(f"/api/batch/{batch_id}").json()
        if batch.get("completed"):
            break
        time.sleep(0.1)

    items = {item["filename"]: item for item in batch["items"]}
    assert items["acme_corp_INV-2024-0042.json"]["status"] == "WAITING_FOR_APPROVAL"
    assert items["globex_INV-2024-0078.json"]["status"] == "COMPLETED"
    assert items["duplicate_invoice.json"]["status"] == "DUPLICATE_BLOCKED"

    acme_id = items["acme_corp_INV-2024-0042.json"]["item_id"]
    decided = client.post(f"/api/batch/{batch_id}/items/{acme_id}/decide", json={"approved": True})
    assert decided.status_code == 200
    items_after = {item["filename"]: item for item in decided.json()["items"]}
    assert items_after["acme_corp_INV-2024-0042.json"]["status"] == "COMPLETED"
    assert items_after["acme_corp_INV-2024-0042.json"]["ledger_entry_id"] is not None


def test_18_multi_tenant_jwt_auth_and_erp_crud():
    """Organizations sign up with JWT, manage their own vendors/POs, and stay isolated."""
    from fastapi.testclient import TestClient
    from api.server import app

    client = TestClient(app)
    signup = client.post(
        "/api/auth/signup",
        json={
            "name": "Priya Sharma",
            "email": "priya@zamp-org.io",
            "password": "password123",
            "organization_name": "Zamp Demo Org",
        },
    )
    assert signup.status_code == 200
    assert signup.json()["org_id"] > 1

    # Isolated empty ERP for new organization
    erp = client.get("/api/erp/state").json()
    assert len(erp["vendors"]) == 0
    assert len(erp["purchase_orders"]) == 0

    # Create vendor & PO inside this organization
    v_res = client.post(
        "/api/erp/vendors",
        json={"name": "Bharti Airtel Ltd.", "tax_id": "TAX-ORG2-AIR", "payment_terms": "NET30"},
    )
    assert v_res.status_code == 200
    vendor_id = v_res.json()["vendor"]["id"]

    po_res = client.post(
        "/api/erp/purchase-orders",
        json={
            "po_number": "PO-2026-201",
            "vendor_id": vendor_id,
            "approved_amount": 2500.0,
            "description": "Org-2 Fiber Circuit",
        },
    )
    assert po_res.status_code == 200
    assert po_res.json()["purchase_order"]["po_number"] == "PO-2026-201"

    # Suspend and re-activate vendor
    st1 = client.patch(f"/api/erp/vendors/{vendor_id}/status", json={"status": "suspended"})
    assert st1.status_code == 200
    assert st1.json()["vendor"]["status"] == "suspended"

    st2 = client.patch(f"/api/erp/vendors/{vendor_id}/status", json={"status": "active"})
    assert st2.status_code == 200
    assert st2.json()["vendor"]["status"] == "active"
