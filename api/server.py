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

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import config
from agent.core import AutonomousAgent, LITELLM_AVAILABLE
from company_system.setup_db import initialize_database, reset_database
from tools.approval import set_approval_callback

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
    model_name: Optional[str] = None
    approval_threshold: Optional[float] = None
    auto_approve: bool = False


class ApprovalRequest(BaseModel):
    approved: bool


_RUN_LOCK = threading.Lock()
_RUNS: Dict[str, Dict[str, Any]] = {}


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


@app.get("/api/invoices")
def list_invoices() -> Dict[str, Any]:
    INVOICE_DIR.mkdir(parents=True, exist_ok=True)
    items = []
    for entry in sorted(INVOICE_DIR.iterdir()):
        if entry.is_file() and entry.suffix.lower() in {".pdf", ".json"}:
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
    media_type = "application/pdf" if path.suffix.lower() == ".pdf" else "application/json"
    return FileResponse(
        path=str(path),
        media_type=media_type,
        headers={"Content-Disposition": f'inline; filename="{path.name}"'},
    )


@app.get("/api/invoices/thumbnail/{filename}")
def get_invoice_thumbnail(filename: str):
    path = _safe_invoice_path(filename)
    if not path.is_file() or path.suffix.lower() != ".pdf":
        raise HTTPException(status_code=404, detail="PDF invoice not found")
    try:
        import pymupdf
        doc = pymupdf.open(str(path))
        if len(doc) == 0:
            raise HTTPException(status_code=400, detail="Empty PDF")
        pix = doc[0].get_pixmap(dpi=72)
        png_bytes = pix.tobytes("png")
        doc.close()
        return Response(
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
    if not safe_name.lower().endswith((".pdf", ".json")):
        raise HTTPException(status_code=400, detail="Only .pdf and .json invoices are supported")
    dest = _safe_invoice_path(safe_name)
    INVOICE_DIR.mkdir(parents=True, exist_ok=True)
    content = await file.read()
    dest.write_bytes(content)
    return {"filename": safe_name, "size_bytes": len(content)}


def _derive_decision(result: Dict[str, Any]) -> str:
    if result.get("success"):
        return "Approved & Posted"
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
            result = agent.run(
                req.task,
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
    return {"ok": True, "message": "Company ERP database reset to clean seed state."}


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
