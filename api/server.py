"""FastAPI backend with real-time SSE streaming and SPA static serving."""

import asyncio
import json
import os
import queue
import sqlite3
import threading
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, HTTPException, Response as FastAPIResponse, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import config
from agent.core import AutonomousAgent, LITELLM_AVAILABLE
from agent.verifier import OutcomeVerifier
from company_system.setup_db import initialize_database, reset_database
from tools.approval import request_user_approval, set_approval_callback
from tools.ledger import insert_ledger_entry

BASE_DIR = Path(__file__).resolve().parent.parent
INVOICE_DIR = Path(config.INVOICE_DIR).resolve()
FRONTEND_DIST = BASE_DIR / "frontend" / "dist"

initialize_database()

app = FastAPI(
    title="Autonomous Finance Clerk API",
    description="PS-1 Invoice Processing API with real-time stage streaming",
    version="2.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class StartRunRequest(BaseModel):
    task: str
    filename: Optional[str] = None
    context: Optional[str] = None
    model_name: Optional[str] = None
    approval_threshold: Optional[float] = None
    auto_approve: bool = False


class ApprovalRequest(BaseModel):
    approved: bool


class StartBatchRequest(BaseModel):
    filenames: List[str]
    model_name: Optional[str] = None
    approval_threshold: Optional[float] = None
    auto_approve: bool = False


_RUN_LOCK = threading.Lock()
_RUNS: Dict[str, Dict[str, Any]] = {}
_BATCH_LOCK = threading.Lock()
_BATCHES: Dict[str, Dict[str, Any]] = {}


def _query_table(table_name: str, order_by: str = "id DESC") -> List[Dict[str, Any]]:
    conn = sqlite3.connect(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        rows = conn.execute(f"SELECT * FROM {table_name} ORDER BY {order_by}").fetchall()
        return [dict(r) for r in rows]
    finally:
        conn.close()


def _safe_invoice_path(filename: str) -> Path:
    safe_name = os.path.basename(filename)
    candidate = (INVOICE_DIR / safe_name).resolve()
    try:
        candidate.relative_to(INVOICE_DIR)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid invoice path")
    return candidate


@app.get("/api/health")
def health() -> Dict[str, Any]:
    agent = AutonomousAgent()
    return {
        "status": "ok",
        "model_name": config.MODEL_NAME,
        "litellm_available": LITELLM_AVAILABLE,
        "has_api_key": agent._check_api_credentials(),
        "approval_threshold": config.APPROVAL_THRESHOLD,
    }


@app.post("/api/auth/demo")
def login_demo(response: FastAPIResponse) -> Dict[str, Any]:
    """Issue a lightweight demo session cookie for the pre-seeded workspace."""
    response.set_cookie(
        key="afc_session",
        value="demo_radha_madhav",
        httponly=True,
        samesite="lax",
    )
    return {
        "authenticated": True,
        "mode": "demo",
        "user": "Demo User",
        "workspace": "Radha Madhav Enterprises",
    }


@app.post("/api/auth/logout")
def logout_demo(response: FastAPIResponse) -> Dict[str, Any]:
    response.delete_cookie("afc_session")
    return {"authenticated": False}


ALLOWED_EXTENSIONS = {".pdf", ".json", ".png", ".jpg", ".jpeg", ".webp"}
IMAGE_MEDIA_TYPES = {
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
}


@app.get("/api/invoices")
def list_invoices() -> Dict[str, Any]:
    INVOICE_DIR.mkdir(parents=True, exist_ok=True)
    items = []
    for entry in sorted(INVOICE_DIR.iterdir()):
        if entry.is_file() and entry.suffix.lower() in ALLOWED_EXTENSIONS:
            items.append({
                "filename": entry.name,
                "type": entry.suffix.lower().lstrip("."),
                "size_bytes": entry.stat().st_size,
            })
    return {"invoices": items}


@app.get("/api/invoices/file/{filename}")
def get_invoice_file(filename: str):
    path = _safe_invoice_path(filename)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Invoice file not found")
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        media_type = "application/pdf"
    elif suffix in IMAGE_MEDIA_TYPES:
        media_type = IMAGE_MEDIA_TYPES[suffix]
    else:
        media_type = "application/json"
    return FileResponse(
        path=str(path),
        media_type=media_type,
        headers={"Content-Disposition": f'inline; filename="{path.name}"'},
    )


@app.get("/api/invoices/thumbnail/{filename}")
def get_invoice_thumbnail(filename: str):
    path = _safe_invoice_path(filename)
    if not path.is_file():
        raise HTTPException(status_code=404, detail="Invoice file not found")
    suffix = path.suffix.lower()
    if suffix in IMAGE_MEDIA_TYPES:
        return FileResponse(
            path=str(path),
            media_type=IMAGE_MEDIA_TYPES[suffix],
            headers={"Cache-Control": "no-store"},
        )
    if suffix != ".pdf":
        raise HTTPException(status_code=404, detail="Thumbnail only available for PDF and image invoices")
    try:
        import pymupdf
        doc = pymupdf.open(str(path))
        if len(doc) == 0:
            raise HTTPException(status_code=400, detail="Empty PDF")
        pix = doc[0].get_pixmap(dpi=72)
        png_bytes = pix.tobytes("png")
        doc.close()
        return FastAPIResponse(
            content=png_bytes,
            media_type="image/png",
            headers={"Cache-Control": "no-store"},
        )
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Thumbnail error: {exc}")


@app.post("/api/invoices/upload")
async def upload_invoice(file: UploadFile = File(...)) -> Dict[str, Any]:
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided")
    safe_name = os.path.basename(file.filename)
    if Path(safe_name).suffix.lower() not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only .pdf, .png, .jpg, .jpeg, .webp, and .json invoices are supported",
        )
    dest = _safe_invoice_path(safe_name)
    INVOICE_DIR.mkdir(parents=True, exist_ok=True)
    content = await file.read()
    dest.write_bytes(content)
    return {"filename": safe_name, "size_bytes": len(content)}


@app.post("/api/invoices/upload-batch")
async def upload_invoices_batch(files: List[UploadFile] = File(...)) -> Dict[str, Any]:
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    uploaded: List[Dict[str, Any]] = []
    INVOICE_DIR.mkdir(parents=True, exist_ok=True)
    for file in files:
        if not file.filename:
            continue
        safe_name = os.path.basename(file.filename)
        if Path(safe_name).suffix.lower() not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file '{safe_name}'. Only .pdf, .png, .jpg, .jpeg, .webp, and .json are supported.",
            )
        dest = _safe_invoice_path(safe_name)
        content = await file.read()
        dest.write_bytes(content)
        uploaded.append({"filename": safe_name, "size_bytes": len(content)})
    return {"uploaded": uploaded, "filenames": [u["filename"] for u in uploaded]}


def _derive_decision(result: Dict[str, Any]) -> str:
    if result.get("success"):
        has_ledger = any(
            s.get("tool") == "insert_ledger_entry" and s.get("status") == "success"
            for s in result.get("steps", [])
        )
        return "Approved & Posted" if has_ledger else "Query Completed"
    status = result.get("status")
    if status == "DUPLICATE_BLOCKED":
        return "Duplicate Blocked"
    if status == "APPROVAL_REJECTED":
        return "Approval Declined"
    if status == "MALFORMED_BLOCKED":
        return "Malformed · Held"
    return "Held for AP Review"


def _execute_run_worker(run_id: str, req: StartRunRequest) -> None:
    run_state = _RUNS[run_id]
    ev_queue: queue.Queue = run_state["queue"]

    def emit(event_type: str, payload: Dict[str, Any]) -> None:
        ev_queue.put({"event": event_type, "data": payload})

    emit("run_started", {
        "run_id": run_id,
        "task": req.task,
        "filename": req.filename,
    })

    def approval_handler(question: str, context: Dict[str, Any]) -> bool:
        if req.auto_approve:
            emit("approval_resolved", {"approved": True, "source": "auto_approve", "context": context})
            return True
        approval_event = threading.Event()
        run_state["approval_event"] = approval_event
        run_state["approval_result"] = False
        emit("approval_required", {"question": question, "context": context})
        approval_event.wait(timeout=300)
        approved = bool(run_state.get("approval_result", False))
        emit("approval_resolved", {"approved": approved, "source": "human_ui", "context": context})
        return approved

    with _RUN_LOCK:
        if req.approval_threshold is not None:
            config.APPROVAL_THRESHOLD = req.approval_threshold
        set_approval_callback(approval_handler)
        try:
            model = None if req.model_name == "Deterministic Engine" else req.model_name
            agent = AutonomousAgent(model_name=model)
            effective_task = (
                f"{req.task}\n\n[Prior Context: {req.context}]"
                if req.context
                else req.task
            )
            result = agent.run(
                effective_task,
                verbose=False,
                on_step=lambda step_data: emit("step", step_data),
            )
        except Exception as exc:
            result = {
                "success": False,
                "status": "FAILED",
                "final_response": str(exc),
                "steps": [],
                "facts": {},
                "reasoning": {"source": "error", "llm_decisions": 0, "fallback_decisions": 0},
                "verification": {"passed": False, "reason": str(exc)},
                "report": f"# Run Failed\n\n{exc}",
            }
        finally:
            set_approval_callback(None)

    read_step = next((s for s in result.get("steps", []) if s.get("tool") == "read_invoice"), None)
    invoice_data = (read_step or {}).get("result", {})
    decision = _derive_decision(result)
    reasons = [
        s.get("result", {}).get("error") or s.get("result", {}).get("reason")
        for s in result.get("steps", [])
        if s.get("status") != "success"
    ]
    reason_text = " | ".join(filter(None, reasons)) or result.get("final_response")

    conn = sqlite3.connect(config.DB_PATH)
    try:
        conn.execute(
            """INSERT INTO process_runs (task, invoice_number, vendor_name, amount, status, decision, reason, report)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                req.task,
                invoice_data.get("invoice_number"),
                invoice_data.get("vendor_name"),
                invoice_data.get("total_amount"),
                result.get("status", "UNKNOWN"),
                decision,
                reason_text,
                result.get("report"),
            ),
        )
        conn.commit()
    finally:
        conn.close()

    final_payload = {
        "run_id": run_id,
        "success": result.get("success", False),
        "status": result.get("status"),
        "decision": decision,
        "reason": reason_text,
        "final_response": result.get("final_response"),
        "invoice": {k: v for k, v in invoice_data.items() if k != "raw_text"} if invoice_data else None,
        "steps": result.get("steps", []),
        "reasoning": result.get("reasoning"),
        "token_usage": result.get("token_usage"),
        "verification": result.get("verification"),
        "report": result.get("report"),
    }
    run_state["result"] = final_payload
    emit("run_completed", final_payload)
    ev_queue.put(None)  # Sentinel


@app.post("/api/runs/start")
def start_run(req: StartRunRequest) -> Dict[str, Any]:
    run_id = uuid.uuid4().hex[:12]
    _RUNS[run_id] = {
        "queue": queue.Queue(),
        "result": None,
        "approval_event": None,
        "approval_result": False,
    }
    thread = threading.Thread(target=_execute_run_worker, args=(run_id, req), daemon=True)
    thread.start()
    return {"run_id": run_id}


@app.get("/api/runs/{run_id}/stream")
async def stream_run(run_id: str):
    if run_id not in _RUNS:
        raise HTTPException(status_code=404, detail="Run not found")

    async def event_generator():
        ev_queue: queue.Queue = _RUNS[run_id]["queue"]
        while True:
            try:
                item = ev_queue.get_nowait()
            except queue.Empty:
                await asyncio.sleep(0.1)
                continue
            if item is None:
                break
            yield f"event: {item['event']}\ndata: {json.dumps(item['data'], default=str)}\n\n"

    return StreamingResponse(event_generator(), media_type="text/event-stream")


@app.post("/api/runs/{run_id}/approve")
def approve_run(run_id: str, body: ApprovalRequest) -> Dict[str, Any]:
    run_state = _RUNS.get(run_id)
    if not run_state or not run_state.get("approval_event"):
        raise HTTPException(status_code=404, detail="No pending approval for this run")
    run_state["approval_result"] = body.approved
    run_state["approval_event"].set()
    return {"ok": True, "approved": body.approved}


@app.get("/api/runs")
def list_runs() -> Dict[str, Any]:
    return {"runs": _query_table("process_runs")}


@app.get("/api/erp/state")
def get_erp_state() -> Dict[str, Any]:
    return {
        "vendors": _query_table("vendors", "id ASC"),
        "purchase_orders": _query_table("purchase_orders", "id ASC"),
        "ledger": _query_table("ledger", "id DESC"),
        "processed_invoices": _query_table("processed_invoices", "id DESC"),
        "approval_events": _query_table("approval_events", "id DESC"),
    }


@app.post("/api/erp/reset")
def reset_erp() -> Dict[str, Any]:
    reset_database()
    with _BATCH_LOCK:
        _BATCHES.clear()
        conn = sqlite3.connect(config.DB_PATH)
        try:
            conn.execute("DELETE FROM batch_runs")
            conn.commit()
        except sqlite3.OperationalError:
            pass
        finally:
            conn.close()
    return {"ok": True, "message": "Company ERP database reset to clean seed state."}


@app.post("/api/audio/transcribe")
async def transcribe_audio(file: UploadFile = File(...)) -> Dict[str, Any]:
    """Transcribe voice commands using Groq Whisper (whisper-large-v3-turbo) or OpenAI Whisper."""
    import httpx

    groq_key = os.getenv("GROQ_API_KEY")
    openai_key = os.getenv("OPENAI_API_KEY")
    if not groq_key and not openai_key:
        raise HTTPException(
            status_code=503,
            detail="Voice transcription requires GROQ_API_KEY or OPENAI_API_KEY.",
        )

    audio_bytes = await file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio recording.")

    url = (
        "https://api.groq.com/openai/v1/audio/transcriptions"
        if groq_key
        else "https://api.openai.com/v1/audio/transcriptions"
    )
    api_key = groq_key or openai_key
    model = "whisper-large-v3-turbo" if groq_key else "whisper-1"
    filename = file.filename or "command.webm"
    content_type = file.content_type or "audio/webm"

    domain_prompt = (
        "Accounts Payable invoice processing for Tata Consultancy Services, "
        "Mahindra Logistics, Raymond Limited, Blue Dart, PO number, invoice number, ledger."
    )

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                url,
                headers={"Authorization": f"Bearer {api_key}"},
                data={"model": model, "language": "en", "prompt": domain_prompt},
                files={"file": (filename, audio_bytes, content_type)},
            )
        if resp.status_code != 200:
            raise HTTPException(status_code=502, detail=f"Transcription error: {resp.text[:200]}")
        data = resp.json()
        return {"text": str(data.get("text", "")).strip(), "model": model}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {exc}")


def _record_process_run(
    task: str,
    invoice_number: Optional[str],
    vendor_name: Optional[str],
    amount: Optional[float],
    status: str,
    decision: str,
    reason: Optional[str],
    report: Optional[str],
) -> None:
    conn = sqlite3.connect(config.DB_PATH)
    try:
        conn.execute(
            """INSERT INTO process_runs (task, invoice_number, vendor_name, amount, status, decision, reason, report)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)""",
            (task, invoice_number, vendor_name, amount, status, decision, reason, report),
        )
        conn.commit()
    finally:
        conn.close()


def _resolve_vendor_id(vendor_name: str, steps: List[Dict[str, Any]]) -> Optional[int]:
    """Resolve vendor_id from query_database steps or directly from SQLite vendors table."""
    vendor_key = (vendor_name or "").strip().casefold()
    if not vendor_key:
        return None
    for s in steps:
        if s.get("tool") == "query_database" and s.get("status") == "success":
            for v in s.get("result", {}).get("rows", []):
                if isinstance(v, dict) and "name" in v and "id" in v:
                    vname = str(v["name"]).casefold()
                    if (
                        vendor_key == vname
                        or vendor_key.startswith(vname)
                        or vname.startswith(vendor_key)
                        or vendor_key.split()[:1] == vname.split()[:1]
                    ):
                        return int(v["id"])
    rows = _query_table("vendors", "id ASC")
    for v in rows:
        vname = str(v.get("name", "")).casefold()
        if (
            vendor_key == vname
            or vendor_key.startswith(vname)
            or vname.startswith(vendor_key)
            or vendor_key.split()[:1] == vname.split()[:1]
        ):
            return int(v["id"])
    return None


def _execute_batch_worker(batch_id: str, req: StartBatchRequest) -> None:
    """Non-blocking Park & Resume batch worker: never stalls the queue on human approval."""
    with _BATCH_LOCK:
        item_ids = [item["item_id"] for item in _BATCHES[batch_id]["items"]]

    for item_id in item_ids:
        with _BATCH_LOCK:
            item = next(i for i in _BATCHES[batch_id]["items"] if i["item_id"] == item_id)
            filename = item["filename"]
            item["status"] = "PROCESSING"
            item["decision"] = "Processing..."

        parked_approval: Dict[str, Any] = {}

        def non_blocking_approval_handler(question: str, context: Dict[str, Any]) -> bool:
            if req.auto_approve:
                return True
            parked_approval["question"] = question
            parked_approval["context"] = context
            # Immediately return False so the worker parks this invoice without blocking the rest
            return False

        with _RUN_LOCK:
            if req.approval_threshold is not None:
                config.APPROVAL_THRESHOLD = req.approval_threshold
            set_approval_callback(non_blocking_approval_handler)
            try:
                model = None if req.model_name == "Deterministic Engine" else req.model_name
                agent = AutonomousAgent(model_name=model)
                result = agent.run(f"Process {filename}", verbose=False)
            except Exception as exc:
                result = {
                    "success": False,
                    "status": "FAILED",
                    "final_response": str(exc),
                    "steps": [],
                    "facts": {},
                    "reasoning": {"source": "error", "llm_decisions": 0, "fallback_decisions": 0},
                    "verification": {"passed": False, "reason": str(exc)},
                    "report": f"# Run Failed\n\n{exc}",
                }
            finally:
                set_approval_callback(None)

        steps = result.get("steps", [])
        read_step = next((s for s in steps if s.get("tool") == "read_invoice"), None)
        invoice_data = (read_step or {}).get("result", {})
        inv_num = invoice_data.get("invoice_number") or result.get("facts", {}).get("invoice_number")
        vendor_name = invoice_data.get("vendor_name") or result.get("facts", {}).get("vendor_name")
        amount = invoice_data.get("total_amount")
        if amount is None:
            amount = result.get("facts", {}).get("total_amount")

        item_tokens = result.get("token_usage") or {
            "prompt_tokens": 0,
            "completion_tokens": 0,
            "total_tokens": 0,
            "llm_calls": 0,
        }

        if parked_approval:
            vendor_id = _resolve_vendor_id(str(vendor_name or ""), steps)
            with _BATCH_LOCK:
                item["status"] = "WAITING_FOR_APPROVAL"
                item["decision"] = "Awaiting Approval"
                item["reason"] = parked_approval["question"]
                item["invoice_number"] = inv_num
                item["vendor_name"] = vendor_name
                item["amount"] = amount
                item["currency"] = invoice_data.get("currency", "USD")
                item["po_number"] = invoice_data.get("po_number")
                item["token_usage"] = item_tokens
                item["pending_payload"] = {
                    "invoice_number": inv_num,
                    "vendor_id": vendor_id,
                    "vendor_name": vendor_name,
                    "amount": amount,
                    "currency": invoice_data.get("currency", "USD"),
                    "due_date": invoice_data.get("due_date"),
                    "po_number": invoice_data.get("po_number"),
                    "notes": invoice_data.get("notes"),
                    "file_path": invoice_data.get("file_path"),
                    "question": parked_approval["question"],
                }
                _save_batch_db(_BATCHES[batch_id])
            continue

        decision = _derive_decision(result)
        reasons = [
            s.get("result", {}).get("error") or s.get("result", {}).get("reason")
            for s in steps
            if s.get("status") != "success"
        ]
        reason_text = " | ".join(filter(None, reasons)) or result.get("final_response")
        final_status = result.get("status", "UNKNOWN")

        _record_process_run(
            task=f"[Batch {batch_id}] Process {filename}",
            invoice_number=inv_num,
            vendor_name=vendor_name,
            amount=amount,
            status=final_status,
            decision=decision,
            reason=reason_text,
            report=result.get("report"),
        )

        with _BATCH_LOCK:
            item["status"] = final_status
            item["decision"] = decision
            item["reason"] = reason_text
            item["invoice_number"] = inv_num
            item["vendor_name"] = vendor_name
            item["amount"] = amount
            item["currency"] = invoice_data.get("currency", "USD")
            item["po_number"] = invoice_data.get("po_number")
            item["ledger_entry_id"] = result.get("facts", {}).get("ledger_entry_id")
            item["token_usage"] = item_tokens
            _save_batch_db(_BATCHES[batch_id])

    with _BATCH_LOCK:
        _BATCHES[batch_id]["completed"] = True
        _save_batch_db(_BATCHES[batch_id])


def _ensure_batch_table() -> None:
    conn = sqlite3.connect(config.DB_PATH)
    try:
        conn.execute(
            """CREATE TABLE IF NOT EXISTS batch_runs (
                batch_id TEXT PRIMARY KEY,
                created_at TEXT NOT NULL,
                completed INTEGER NOT NULL DEFAULT 0,
                payload_json TEXT NOT NULL,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )"""
        )
        conn.commit()
    finally:
        conn.close()


def _save_batch_db(batch: Dict[str, Any]) -> None:
    _ensure_batch_table()
    conn = sqlite3.connect(config.DB_PATH)
    try:
        conn.execute(
            """INSERT OR REPLACE INTO batch_runs (batch_id, created_at, completed, payload_json, updated_at)
               VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)""",
            (
                batch["batch_id"],
                batch["created_at"],
                1 if batch.get("completed") else 0,
                json.dumps(batch),
            ),
        )
        conn.commit()
    finally:
        conn.close()


def _load_batches_db() -> None:
    _ensure_batch_table()
    conn = sqlite3.connect(config.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT batch_id, payload_json FROM batch_runs ORDER BY rowid ASC"
        ).fetchall()
        for batch_id, payload_json in rows:
            if batch_id not in _BATCHES:
                _BATCHES[batch_id] = json.loads(payload_json)
    finally:
        conn.close()


def _serialize_batch(batch: Dict[str, Any]) -> Dict[str, Any]:
    items = batch["items"]
    counts = {
        "total": len(items),
        "queued": sum(1 for i in items if i["status"] == "QUEUED"),
        "processing": sum(1 for i in items if i["status"] == "PROCESSING"),
        "waiting_for_approval": sum(1 for i in items if i["status"] == "WAITING_FOR_APPROVAL"),
        "completed": sum(1 for i in items if i["status"] == "COMPLETED"),
        "blocked_or_failed": sum(
            1 for i in items if i["status"] not in {"QUEUED", "PROCESSING", "WAITING_FOR_APPROVAL", "COMPLETED"}
        ),
    }
    token_usage = {
        "prompt_tokens": sum(int((i.get("token_usage") or {}).get("prompt_tokens", 0)) for i in items),
        "completion_tokens": sum(int((i.get("token_usage") or {}).get("completion_tokens", 0)) for i in items),
        "total_tokens": sum(int((i.get("token_usage") or {}).get("total_tokens", 0)) for i in items),
        "llm_calls": sum(int((i.get("token_usage") or {}).get("llm_calls", 0)) for i in items),
    }
    public_items = [{k: v for k, v in i.items() if k != "pending_payload"} for i in items]
    return {
        "batch_id": batch["batch_id"],
        "created_at": batch["created_at"],
        "completed": batch["completed"],
        "counts": counts,
        "token_usage": token_usage,
        "items": public_items,
    }


@app.post("/api/batch/start")
def start_batch(req: StartBatchRequest) -> Dict[str, Any]:
    if not req.filenames:
        raise HTTPException(status_code=400, detail="Select at least one invoice file to queue.")
    clean_names: List[str] = []
    for name in req.filenames:
        safe = os.path.basename(name)
        path = _safe_invoice_path(safe)
        if not path.is_file():
            raise HTTPException(status_code=404, detail=f"Invoice '{safe}' not found.")
        clean_names.append(safe)

    batch_id = uuid.uuid4().hex[:10]
    from datetime import datetime, timezone
    created_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")

    items = [
        {
            "item_id": f"{batch_id}_{idx + 1}",
            "filename": fname,
            "status": "QUEUED",
            "decision": "Queued",
            "reason": "Waiting in queue...",
            "invoice_number": None,
            "vendor_name": None,
            "amount": None,
            "currency": "USD",
            "po_number": None,
            "ledger_entry_id": None,
            "pending_payload": None,
        }
        for idx, fname in enumerate(clean_names)
    ]

    with _BATCH_LOCK:
        _BATCHES[batch_id] = {
            "batch_id": batch_id,
            "created_at": created_at,
            "completed": False,
            "items": items,
        }
        _save_batch_db(_BATCHES[batch_id])

    thread = threading.Thread(target=_execute_batch_worker, args=(batch_id, req), daemon=True)
    thread.start()
    return _serialize_batch(_BATCHES[batch_id])


@app.get("/api/batches")
def list_batches() -> Dict[str, Any]:
    with _BATCH_LOCK:
        _load_batches_db()
        batches = [_serialize_batch(b) for b in reversed(list(_BATCHES.values()))]
    return {"batches": batches}


@app.get("/api/batch/{batch_id}")
def get_batch(batch_id: str) -> Dict[str, Any]:
    with _BATCH_LOCK:
        _load_batches_db()
        batch = _BATCHES.get(batch_id)
        if not batch:
            raise HTTPException(status_code=404, detail="Batch not found")
        return _serialize_batch(batch)


def _decide_batch_item_locked(batch_id: str, item: Dict[str, Any], approved: bool) -> None:
    """Resolve a parked WAITING_FOR_APPROVAL item (Phase 2: Ledger Insert + Verification)."""
    payload = item.get("pending_payload") or {}
    filename = item["filename"]
    if not approved:
        item["status"] = "APPROVAL_REJECTED"
        item["decision"] = "Approval Declined"
        item["reason"] = "User denied approval for invoice processing."
        item["pending_payload"] = None
        _record_process_run(
            task=f"[Batch {batch_id}] Process {filename}",
            invoice_number=payload.get("invoice_number"),
            vendor_name=payload.get("vendor_name"),
            amount=payload.get("amount"),
            status="APPROVAL_REJECTED",
            decision="Approval Declined",
            reason=item["reason"],
            report=None,
        )
        return

    vendor_id = payload.get("vendor_id")
    if vendor_id is None:
        item["status"] = "REVIEW_REQUIRED"
        item["decision"] = "Held for AP Review"
        item["reason"] = f"Vendor '{payload.get('vendor_name')}' not found in ERP vendors table."
        item["pending_payload"] = None
        return

    with _RUN_LOCK:
        set_approval_callback(lambda _q, _ctx: True)
        try:
            approval_res = request_user_approval(
                question=payload.get("question")
                or f"Approve invoice {payload['invoice_number']} for ${float(payload['amount']):,.2f}",
                context={
                    "vendor": payload.get("vendor_name"),
                    "amount": float(payload["amount"]),
                    "invoice": payload["invoice_number"],
                },
            )
        finally:
            set_approval_callback(None)

        if not approval_res.get("approved"):
            item["status"] = "APPROVAL_REJECTED"
            item["decision"] = "Approval Declined"
            item["reason"] = "Approval could not be recorded."
            item["pending_payload"] = None
            return

        ledger_res = insert_ledger_entry(
            invoice_number=payload["invoice_number"],
            vendor_id=vendor_id,
            amount=float(payload["amount"]),
            currency=payload.get("currency") or "USD",
            due_date=payload.get("due_date"),
            po_number=payload.get("po_number"),
            notes=payload.get("notes"),
            file_path=payload.get("file_path"),
            user_approved=True,
        )
        if not ledger_res.get("success"):
            item["status"] = "REVIEW_REQUIRED"
            item["decision"] = "Held for AP Review"
            item["reason"] = ledger_res.get("error", "Ledger validation failed.")
            item["pending_payload"] = None
            _record_process_run(
                task=f"[Batch {batch_id}] Process {filename}",
                invoice_number=payload.get("invoice_number"),
                vendor_name=payload.get("vendor_name"),
                amount=payload.get("amount"),
                status="REVIEW_REQUIRED",
                decision="Held for AP Review",
                reason=item["reason"],
                report=None,
            )
            return

        entry_id = ledger_res.get("ledger_entry_id")
        audit = OutcomeVerifier.audit_ledger_entry(
            ledger_entry_id=entry_id,
            expected={
                "invoice_number": payload["invoice_number"],
                "amount": float(payload["amount"]),
            },
        )
        if not audit.get("verified"):
            item["status"] = "FAILED"
            item["decision"] = "Failed"
            item["reason"] = audit.get("error", "Ledger verification failed.")
            item["pending_payload"] = None
            return

    item["status"] = "COMPLETED"
    item["decision"] = "Approved & Posted"
    item["ledger_entry_id"] = entry_id
    item["reason"] = (
        f"Approved by user and entered into ledger (#{entry_id}) for "
        f"${float(payload['amount']):,.2f} {payload.get('currency') or 'USD'}."
    )
    item["pending_payload"] = None
    _record_process_run(
        task=f"[Batch {batch_id}] Process {filename}",
        invoice_number=payload.get("invoice_number"),
        vendor_name=payload.get("vendor_name"),
        amount=payload.get("amount"),
        status="COMPLETED",
        decision="Approved & Posted",
        reason=item["reason"],
        report=None,
    )


@app.post("/api/batch/{batch_id}/items/{item_id}/decide")
def decide_batch_item(batch_id: str, item_id: str, body: ApprovalRequest) -> Dict[str, Any]:
    with _BATCH_LOCK:
        _load_batches_db()
        batch = _BATCHES.get(batch_id)
        if not batch:
            raise HTTPException(status_code=404, detail="Batch not found")
        item = next((i for i in batch["items"] if i["item_id"] == item_id), None)
        if not item:
            raise HTTPException(status_code=404, detail="Batch item not found")
        if item["status"] != "WAITING_FOR_APPROVAL":
            raise HTTPException(status_code=400, detail="Item is not waiting for approval")
        _decide_batch_item_locked(batch_id, item, body.approved)
        _save_batch_db(batch)
        return _serialize_batch(batch)


@app.post("/api/batch/{batch_id}/approve-all")
def approve_all_batch_items(batch_id: str) -> Dict[str, Any]:
    with _BATCH_LOCK:
        _load_batches_db()
        batch = _BATCHES.get(batch_id)
        if not batch:
            raise HTTPException(status_code=404, detail="Batch not found")
        for item in batch["items"]:
            if item["status"] == "WAITING_FOR_APPROVAL":
                _decide_batch_item_locked(batch_id, item, True)
        _save_batch_db(batch)
        return _serialize_batch(batch)


@app.post("/api/ledger/{ledger_id}/pay")
def pay_ledger_entry(ledger_id: int) -> Dict[str, Any]:
    """Simulate a B2B payout for an approved/pending ledger entry and mark it paid."""
    conn = sqlite3.connect(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            "SELECT id, invoice_number, vendor_id, amount, currency, status, notes FROM ledger WHERE id = ?",
            (ledger_id,),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Ledger entry not found")
        current_status = (row["status"] or "").lower()
        if current_status == "paid":
            raise HTTPException(status_code=400, detail="Ledger entry is already paid")
        if current_status == "rejected":
            raise HTTPException(status_code=400, detail="Rejected ledger entries cannot be paid")

        payment_ref = f"PAY-2026-{uuid.uuid4().hex[:6].upper()}"
        existing_notes = (row["notes"] or "").strip()
        payment_note = f"Simulated ACH/Wire Disbursement · Ref: {payment_ref}"
        updated_notes = f"{existing_notes} | {payment_note}" if existing_notes else payment_note

        conn.execute(
            "UPDATE ledger SET status = 'paid', notes = ? WHERE id = ?",
            (updated_notes, ledger_id),
        )
        conn.commit()
        return {
            "ok": True,
            "ledger_id": ledger_id,
            "invoice_number": row["invoice_number"],
            "amount": row["amount"],
            "currency": row["currency"] or "USD",
            "status": "paid",
            "payment_reference": payment_ref,
        }
    finally:
        conn.close()


# Serve built Vite React frontend when present (single-URL deployment)
if FRONTEND_DIST.is_dir():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.is_dir():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        if full_path.startswith("api/"):
            raise HTTPException(status_code=404, detail="API route not found")
        candidate = (FRONTEND_DIST / full_path).resolve()
        if full_path and candidate.is_file() and str(candidate).startswith(str(FRONTEND_DIST.resolve())):
            return FileResponse(str(candidate))
        index_file = FRONTEND_DIST / "index.html"
        return HTMLResponse(index_file.read_text(encoding="utf-8"))
