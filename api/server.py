"""FastAPI backend with real-time SSE streaming and SPA static serving."""

import asyncio
import hashlib
import hmac
import json
import os
import queue
import sqlite3
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import httpx

from fastapi import FastAPI, File, HTTPException, Request, Response as FastAPIResponse, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, HTMLResponse, Response, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

import config
from agent.core import AutonomousAgent, LITELLM_AVAILABLE
from agent.verifier import OutcomeVerifier
from api.auth import (
    create_jwt,
    decode_jwt,
    hash_password,
    verify_google_id_token,
    verify_password,
)
from company_system.db_adapter import (
    IntegrityError as DBIntegrityError,
    OperationalError as DBOperationalError,
    get_connection,
    is_postgres,
)
from company_system.setup_db import initialize_database, reset_database, reset_demo_org
from tools.supabase_storage import (
    ensure_local_org_invoice,
    is_storage_enabled,
    list_org_invoices,
    upload_org_invoice,
)
from tools.approval import record_approval_decision, request_user_approval, set_approval_callback
from tools.database import set_current_org_id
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
    agent_mode: Optional[str] = None
    approval_threshold: Optional[float] = None
    auto_approve: bool = False


class ApprovalRequest(BaseModel):
    approved: bool


class StartBatchRequest(BaseModel):
    filenames: List[str]
    model_name: Optional[str] = None
    agent_mode: Optional[str] = None
    approval_threshold: Optional[float] = None
    auto_approve: bool = False


class CreateVendorRequest(BaseModel):
    name: str
    tax_id: Optional[str] = None
    email: Optional[str] = None
    payment_terms: str = "NET30"
    status: str = "active"
    bank_name: Optional[str] = None
    bank_account: Optional[str] = None
    ifsc_or_routing: Optional[str] = None
    upi_id: Optional[str] = None


class VendorStatusRequest(BaseModel):
    status: str


class CreatePORequest(BaseModel):
    po_number: str
    vendor_id: int
    description: str = ""
    approved_amount: float
    status: str = "open"


class SignupRequest(BaseModel):
    name: str
    email: str
    password: str
    organization_name: str


class LoginRequest(BaseModel):
    email: str
    password: str


class GoogleAuthRequest(BaseModel):
    id_token: str
    organization_name: Optional[str] = None


class UpdateAvatarRequest(BaseModel):
    avatar_url: Optional[str] = None


class UpdateOrganizationRequest(BaseModel):
    organization_name: str


_RUN_LOCK = threading.Lock()
_RUNS: Dict[str, Dict[str, Any]] = {}
_BATCH_LOCK = threading.Lock()
_BATCHES: Dict[str, Dict[str, Any]] = {}
_BATCHES_LOADED = False


def _get_auth_context(request: Request) -> Dict[str, Any]:
    """Extract and verify JWT from cookie or Authorization header; default org_id=1 for demo/tests."""
    token = request.cookies.get("afc_jwt")
    if not token:
        auth_header = request.headers.get("Authorization", "")
        if auth_header.lower().startswith("bearer "):
            token = auth_header[7:].strip()
    if token:
        claims = decode_jwt(token)
        if claims and claims.get("org_id"):
            return {
                "authenticated": True,
                "user_id": claims.get("user_id"),
                "email": claims.get("email"),
                "name": claims.get("name"),
                "org_id": int(claims["org_id"]),
                "org_name": claims.get("org_name"),
                "mode": claims.get("mode", "jwt"),
                "picture": claims.get("picture"),
            }
    return {
        "authenticated": False,
        "user_id": None,
        "email": None,
        "name": "Demo User",
        "org_id": 1,
        "org_name": "Radha Madhav Enterprises",
        "mode": "demo",
    }


def _issue_auth_cookie(response: FastAPIResponse, claims: Dict[str, Any]) -> str:
    token = create_jwt(claims, expires_hours=24)
    response.set_cookie(
        key="afc_jwt",
        value=token,
        httponly=True,
        samesite="lax",
        max_age=86400,
    )
    return token


def _query_table(
    table_name: str, order_by: str = "id DESC", org_id: int = 1, conn: Any = None
) -> List[Dict[str, Any]]:
    owns_conn = conn is None
    if owns_conn:
        conn = get_connection(config.DB_PATH)
    try:
        rows = conn.execute(
            f"SELECT * FROM {table_name} WHERE org_id = ? ORDER BY {order_by}",
            (org_id,),
        ).fetchall()
        return [dict(r) for r in rows]
    finally:
        if owns_conn:
            conn.close()


def _org_invoice_dir(org_id: int) -> Path:
    if int(org_id) == 1:
        return INVOICE_DIR
    return (INVOICE_DIR / f"org_{int(org_id)}").resolve()


def _safe_invoice_path(filename: str, org_id: int = 1) -> Path:
    org_dir = _org_invoice_dir(org_id)
    safe_name = os.path.basename(filename)
    candidate = (org_dir / safe_name).resolve()
    try:
        candidate.relative_to(org_dir)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid invoice path")
    return candidate


@app.get("/api/health")
def health(request: Request) -> Dict[str, Any]:
    agent = AutonomousAgent()
    org_id = _get_auth_context(request)["org_id"]
    return {
        "status": "ok",
        "model_name": config.MODEL_NAME,
        "agent_mode": config.AGENT_MODE,
        "litellm_available": LITELLM_AVAILABLE,
        "has_api_key": agent._check_api_credentials(),
        "approval_threshold": config.APPROVAL_THRESHOLD,
        "google_client_id": os.getenv("GOOGLE_CLIENT_ID", "").strip() or None,
        "razorpay_configured": _has_razorpay_keys(org_id),
    }


_SCHEMA_DONE: set[str] = set()


def _ensure_avatar_column() -> None:
    if "avatar" in _SCHEMA_DONE:
        return
    conn = get_connection(config.DB_PATH)
    try:
        cols = {row[1] for row in conn.execute("PRAGMA table_info(users)").fetchall()}
        if "avatar_url" not in cols:
            conn.execute("ALTER TABLE users ADD COLUMN avatar_url TEXT")
            conn.commit()
        _SCHEMA_DONE.add("avatar")
    finally:
        conn.close()


def _get_user_avatar(user_id: Optional[int], mode: str = "jwt") -> Optional[str]:
    if not user_id:
        return "/profile-avatar.png" if mode == "demo" else None
    _ensure_avatar_column()
    conn = get_connection(config.DB_PATH)
    try:
        row = conn.execute("SELECT avatar_url FROM users WHERE id = ?", (user_id,)).fetchone()
        if row and row[0]:
            return str(row[0])
        return "/profile-avatar.png" if mode == "demo" else None
    finally:
        conn.close()


@app.get("/api/auth/me")
def auth_me(request: Request) -> Dict[str, Any]:
    ctx = _get_auth_context(request)
    if ctx.get("authenticated"):
        ctx["avatar_url"] = _get_user_avatar(ctx.get("user_id"), ctx.get("mode", "jwt"))
    return ctx


@app.post("/api/auth/avatar")
def update_avatar(req: UpdateAvatarRequest, request: Request) -> Dict[str, Any]:
    ctx = _get_auth_context(request)
    if not ctx.get("authenticated") or not ctx.get("user_id"):
        raise HTTPException(status_code=401, detail="Authentication required.")
    avatar = (req.avatar_url or "").strip() or None
    if avatar and len(avatar) > 600_000:
        raise HTTPException(status_code=400, detail="Logo image is too large (max ~400 KB).")
    if avatar is None and ctx.get("mode") == "google" and ctx.get("picture"):
        avatar = str(ctx["picture"])
    _ensure_avatar_column()
    conn = get_connection(config.DB_PATH)
    try:
        conn.execute("UPDATE users SET avatar_url = ? WHERE id = ?", (avatar, ctx["user_id"]))
        conn.commit()
    finally:
        conn.close()
    return {
        "ok": True,
        "avatar_url": avatar or ("/profile-avatar.png" if ctx.get("mode") == "demo" else None),
    }


@app.post("/api/auth/organization")
def update_organization(
    req: UpdateOrganizationRequest, request: Request, response: FastAPIResponse
) -> Dict[str, Any]:
    ctx = _get_auth_context(request)
    if not ctx.get("authenticated") or not ctx.get("org_id"):
        raise HTTPException(status_code=401, detail="Authentication required.")
    if ctx.get("mode") == "demo" or int(ctx["org_id"]) == 1:
        raise HTTPException(status_code=403, detail="Demo workspace name cannot be modified.")

    org_name = req.organization_name.strip()
    if not org_name:
        raise HTTPException(status_code=400, detail="Organization name cannot be empty.")
    if len(org_name) > 100:
        raise HTTPException(status_code=400, detail="Organization name must be 100 characters or fewer.")

    conn = get_connection(config.DB_PATH)
    try:
        conn.execute("UPDATE organizations SET name = ? WHERE id = ?", (org_name, int(ctx["org_id"])))
        conn.commit()
    finally:
        conn.close()

    claims = {
        "user_id": ctx.get("user_id"),
        "email": ctx.get("email"),
        "name": ctx.get("name"),
        "org_id": int(ctx["org_id"]),
        "org_name": org_name,
        "mode": ctx.get("mode", "jwt"),
        "picture": ctx.get("picture"),
    }
    _issue_auth_cookie(response, claims)
    return {"ok": True, "org_name": org_name, "workspace": org_name}


@app.post("/api/auth/signup")
def signup(req: SignupRequest, response: FastAPIResponse) -> Dict[str, Any]:
    email = req.email.strip().lower()
    name = req.name.strip()
    org_name = req.organization_name.strip()
    if not email or "@" not in email:
        raise HTTPException(status_code=400, detail="Valid email is required.")
    if len(req.password) < 6:
        raise HTTPException(status_code=400, detail="Password must be at least 6 characters.")
    if not name or not org_name:
        raise HTTPException(status_code=400, detail="Name and organization name are required.")

    import re as _re
    base_slug = _re.sub(r"[^a-z0-9]+", "-", org_name.lower()).strip("-") or "org"
    slug = f"{base_slug}-{uuid.uuid4().hex[:6]}"
    pw_hash = hash_password(req.password)

    conn = get_connection(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        existing = conn.execute("SELECT id FROM users WHERE email = ?", (email,)).fetchone()
        if existing:
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        cur = conn.execute(
            "INSERT INTO organizations (name, slug) VALUES (?, ?)",
            (org_name, slug),
        )
        org_id = cur.lastrowid
        u_cur = conn.execute(
            """INSERT INTO users (email, name, password_hash, auth_provider, org_id, role)
               VALUES (?, ?, ?, 'local', ?, 'admin')""",
            (email, name, pw_hash, org_id),
        )
        user_id = u_cur.lastrowid
        conn.commit()
    finally:
        conn.close()

    claims = {
        "user_id": user_id,
        "email": email,
        "name": name,
        "org_id": org_id,
        "org_name": org_name,
        "mode": "jwt",
    }
    _issue_auth_cookie(response, claims)
    return {"authenticated": True, **claims, "workspace": org_name, "user": name, "avatar_url": None}


@app.post("/api/auth/login")
def login(req: LoginRequest, response: FastAPIResponse) -> Dict[str, Any]:
    _ensure_avatar_column()
    email = req.email.strip().lower()
    conn = get_connection(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            """SELECT u.id, u.email, u.name, u.password_hash, u.avatar_url, u.org_id, o.name AS org_name
               FROM users u
               JOIN organizations o ON u.org_id = o.id
               WHERE u.email = ?""",
            (email,),
        ).fetchone()
    finally:
        conn.close()

    if not row or not row["password_hash"] or not verify_password(req.password, row["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    claims = {
        "user_id": row["id"],
        "email": row["email"],
        "name": row["name"],
        "org_id": row["org_id"],
        "org_name": row["org_name"],
        "mode": "jwt",
    }
    _issue_auth_cookie(response, claims)
    return {
        "authenticated": True,
        **claims,
        "workspace": row["org_name"],
        "user": row["name"],
        "avatar_url": row["avatar_url"],
    }


@app.post("/api/auth/google")
def login_google(req: GoogleAuthRequest, response: FastAPIResponse) -> Dict[str, Any]:
    _ensure_avatar_column()
    info = verify_google_id_token(req.id_token)
    if not info or not info.get("email"):
        raise HTTPException(status_code=401, detail="Invalid or unconfigured Google ID token.")
    email = str(info["email"]).strip().lower()
    name = str(info.get("name") or email.split("@")[0]).strip()
    google_picture = str(info.get("picture") or "").strip() or None

    conn = get_connection(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            """SELECT u.id, u.email, u.name, u.avatar_url, u.org_id, o.name AS org_name
               FROM users u
               JOIN organizations o ON u.org_id = o.id
               WHERE u.email = ?""",
            (email,),
        ).fetchone()
        if row:
            is_new_user = False
            user_id, org_id, org_name = row["id"], row["org_id"], row["org_name"]
            avatar_url = row["avatar_url"] or google_picture
            if not row["avatar_url"] and google_picture:
                conn.execute("UPDATE users SET avatar_url = ? WHERE id = ?", (google_picture, user_id))
                conn.commit()
        else:
            is_new_user = True
            org_name = (req.organization_name or f"{name}'s Workspace").strip()
            import re as _re
            base_slug = _re.sub(r"[^a-z0-9]+", "-", org_name.lower()).strip("-") or "org"
            slug = f"{base_slug}-{uuid.uuid4().hex[:6]}"
            org_id = conn.execute(
                "INSERT INTO organizations (name, slug) VALUES (?, ?)",
                (org_name, slug),
            ).lastrowid
            user_id = conn.execute(
                """INSERT INTO users (email, name, password_hash, auth_provider, avatar_url, org_id, role)
                   VALUES (?, ?, NULL, 'google', ?, ?, 'admin')""",
                (email, name, google_picture, org_id),
            ).lastrowid
            avatar_url = google_picture
            conn.commit()
    finally:
        conn.close()

    claims = {
        "user_id": user_id,
        "email": email,
        "name": name,
        "org_id": org_id,
        "org_name": org_name,
        "mode": "google",
        "picture": google_picture,
    }
    _issue_auth_cookie(response, claims)
    return {
        "authenticated": True,
        **claims,
        "workspace": org_name,
        "user": name,
        "avatar_url": avatar_url,
        "is_new_user": is_new_user,
    }


@app.post("/api/auth/demo")
def login_demo(response: FastAPIResponse) -> Dict[str, Any]:
    """Issue a signed JWT session cookie for the pre-seeded Demo Organization (org_id=1)."""
    claims = {
        "user_id": 1,
        "email": "demo@radhamadhav.com",
        "name": "Demo User",
        "org_id": 1,
        "org_name": "Radha Madhav Enterprises",
        "mode": "demo",
    }
    _issue_auth_cookie(response, claims)
    return {
        "authenticated": True,
        **claims,
        "user": "Demo User",
        "workspace": "Radha Madhav Enterprises",
        "avatar_url": _get_user_avatar(1, "demo"),
    }


@app.post("/api/auth/logout")
def logout_demo(response: FastAPIResponse) -> Dict[str, Any]:
    response.delete_cookie("afc_jwt")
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
def list_invoices(request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    if int(org_id) > 1 and is_storage_enabled():
        remote_items = list_org_invoices(org_id)
        seen = {i["filename"]: i for i in remote_items}
        org_dir = _org_invoice_dir(org_id)
        if org_dir.is_dir():
            for entry in sorted(org_dir.iterdir()):
                if entry.is_file() and entry.suffix.lower() in ALLOWED_EXTENSIONS and entry.name not in seen:
                    seen[entry.name] = {
                        "filename": entry.name,
                        "type": entry.suffix.lower().lstrip("."),
                        "size_bytes": entry.stat().st_size,
                    }
        return {"invoices": sorted(seen.values(), key=lambda x: x["filename"])}

    org_dir = _org_invoice_dir(org_id)
    org_dir.mkdir(parents=True, exist_ok=True)
    items = []
    for entry in sorted(org_dir.iterdir()):
        if entry.is_file() and entry.suffix.lower() in ALLOWED_EXTENSIONS:
            items.append({
                "filename": entry.name,
                "type": entry.suffix.lower().lstrip("."),
                "size_bytes": entry.stat().st_size,
            })
    return {"invoices": items}


@app.get("/api/invoices/file/{filename}")
def get_invoice_file(filename: str, request: Request):
    org_id = _get_auth_context(request)["org_id"]
    path = _safe_invoice_path(filename, org_id)
    if not path.is_file() and int(org_id) > 1:
        ensure_local_org_invoice(org_id, path.name)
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
def get_invoice_thumbnail(filename: str, request: Request):
    org_id = _get_auth_context(request)["org_id"]
    path = _safe_invoice_path(filename, org_id)
    if not path.is_file() and int(org_id) > 1:
        ensure_local_org_invoice(org_id, path.name)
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
async def upload_invoice(request: Request, file: UploadFile = File(...)) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided")
    safe_name = os.path.basename(file.filename)
    if Path(safe_name).suffix.lower() not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Only .pdf, .png, .jpg, .jpeg, .webp, and .json invoices are supported",
        )
    content = await file.read()
    _safe_invoice_path(safe_name, org_id)
    upload_org_invoice(org_id, safe_name, content)
    return {"filename": safe_name, "size_bytes": len(content)}


@app.post("/api/invoices/upload-batch")
async def upload_invoices_batch(
    request: Request, files: List[UploadFile] = File(...)
) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    if not files:
        raise HTTPException(status_code=400, detail="No files provided")
    uploaded: List[Dict[str, Any]] = []
    for file in files:
        if not file.filename:
            continue
        safe_name = os.path.basename(file.filename)
        if Path(safe_name).suffix.lower() not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file '{safe_name}'. Only .pdf, .png, .jpg, .jpeg, .webp, and .json are supported.",
            )
        _safe_invoice_path(safe_name, org_id)
        content = await file.read()
        upload_org_invoice(org_id, safe_name, content)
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


def _execute_run_worker(run_id: str, req: StartRunRequest, org_id: int = 1) -> None:
    set_current_org_id(org_id)
    run_started_ts = time.time()
    approval_wait_sec = 0.0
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
        nonlocal approval_wait_sec
        if req.auto_approve:
            emit("approval_resolved", {"approved": True, "source": "auto_approve", "context": context})
            return True
        approval_event = threading.Event()
        run_state["approval_event"] = approval_event
        run_state["approval_result"] = False
        emit("approval_required", {"question": question, "context": context})
        wait_started = time.time()
        approval_event.wait(timeout=300)
        approval_wait_sec += time.time() - wait_started
        approved = bool(run_state.get("approval_result", False))
        emit("approval_resolved", {"approved": approved, "source": "human_ui", "context": context})
        return approved

    with _RUN_LOCK:
        if req.approval_threshold is not None:
            config.APPROVAL_THRESHOLD = req.approval_threshold
        set_approval_callback(approval_handler)
        try:
            model = None if req.model_name == "Deterministic Engine" else req.model_name
            agent = AutonomousAgent(model_name=model, mode=req.agent_mode)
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

    _record_process_run(
        task=req.task,
        invoice_number=invoice_data.get("invoice_number"),
        vendor_name=invoice_data.get("vendor_name"),
        amount=invoice_data.get("total_amount"),
        status=result.get("status", "UNKNOWN"),
        decision=decision,
        reason=reason_text,
        report=result.get("report"),
        org_id=org_id,
        duration_sec=round(max(0.0, time.time() - run_started_ts - approval_wait_sec), 2),
    )

    if result.get("success") and decision == "Approved & Posted":
        insert_step = next(
            (s for s in result.get("steps", []) if s.get("tool") == "insert_ledger_entry" and s.get("status") == "success"),
            None,
        )
        lid = (insert_step or {}).get("result", {}).get("ledger_entry_id") or (insert_step or {}).get("result", {}).get("id")
        _sync_batch_items_on_approval(org_id, invoice_data.get("invoice_number"), lid)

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
def start_run(req: StartRunRequest, request: Request) -> Dict[str, Any]:
    auth = _get_auth_context(request)
    run_id = uuid.uuid4().hex[:12]
    _RUNS[run_id] = {
        "queue": queue.Queue(),
        "result": None,
        "approval_event": None,
        "approval_result": False,
    }
    thread = threading.Thread(
        target=_execute_run_worker,
        args=(run_id, req, auth["org_id"]),
        daemon=True,
    )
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
def list_runs(request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    return {"runs": _query_table("process_runs", org_id=org_id)}


_VENDOR_BANK_BACKFILL = {
    "Acme Corp": ("Chase Business Banking", "4091827364", "021000021", "acmecorp@okicici"),
    "Globex International": ("Citibank N.A.", "8812039485", "021000089", "globex@okhdfcbank"),
    "Initech Solutions": ("Bank of America", "5520193847", "026009593", "initech@okaxis"),
    "Umbrella Industries": ("Wells Fargo", "7749201834", "121000248", None),
    "Wayne Enterprises": ("JPMorgan Chase", "9910293847", "021000021", "wayne@okicici"),
    "Tata Consultancy Services Ltd.": ("State Bank of India", "30918273645", "SBIN0000300", "tcs@okaxis"),
    "Mahindra Logistics Ltd.": ("Kotak Mahindra Bank", "61928374650", "KKBK0000958", "mahindra@kotak"),
    "Raymond Limited": ("HDFC Bank", "502000192837", "HDFC0000060", "raymond@okhdfcbank"),
    "Blue Dart Express Ltd.": ("ICICI Bank", "000405019283", "ICIC0000004", None),
    "Bharti Airtel Ltd.": ("Axis Bank", "91802001928374", "UTIB0000007", "airtel@okaxis"),
    "Lenovo India Pvt. Ltd.": ("Standard Chartered", "52205192837", "SCBL0036001", "lenovo@okicici"),
    "Atlassian Pty Ltd.": ("Silicon Valley Commercial Bank", "4410293847", "121140399", "atlassian@okicici"),
    "Datadog Inc.": ("JPMorgan Chase", "3109283746", "021000021", "datadog@okhdfcbank"),
    "Slack Technologies LLC": ("Wells Fargo", "6610293847", "121000248", "slack@okaxis"),
    "Zoom Video Communications": ("Citibank N.A.", "7710293847", "021000089", "zoom@okicici"),
    "Zoho Corporation": ("ICICI Bank", "000905019284", "ICIC0000009", "zoho@okicici"),
    "HCL Technologies Ltd.": ("HDFC Bank", "502000293847", "HDFC0000003", "hcl@okhdfcbank"),
    "Hyundai Motor India Ltd.": ("State Bank of India", "33918273645", "SBIN0000800", "hyundai@okaxis"),
    "Amazon Web Services": ("Bank of America", "8810293847", "026009593", "aws@okicici"),
    "Dell Technologies": ("Citibank India", "5192837465", "CITI0000002", "dell@okhdfcbank"),
    "Infosys Limited": ("ICICI Bank", "000205019285", "ICIC0000002", "infosys@okicici"),
    "Wipro Limited": ("HDFC Bank", "502000394857", "HDFC0000009", "wipro@okhdfcbank"),
    "Snowflake Inc.": ("JPMorgan Chase", "2210293847", "021000021", "snowflake@okaxis"),
    "Cloudflare Inc.": ("Silicon Valley Commercial Bank", "5510293847", "121140399", "cloudflare@okicici"),
    "Zamp AI Inc.": ("Silicon Valley Commercial Bank", "3301948271", "121140399", "zamp@okicici"),
    "Gopi Gifts": ("UNION BANK OF INDIA", "710702120004772", "UBIN0571075", "sunculpshukla@okaxis"),
}


def _ensure_vendor_bank_columns() -> None:
    if "vendor_bank" in _SCHEMA_DONE:
        return
    conn = get_connection(config.DB_PATH)
    try:
        cols = {row[1] for row in conn.execute("PRAGMA table_info(vendors)").fetchall()}
        for col in ("bank_name", "bank_account", "ifsc_or_routing", "upi_id"):
            if col not in cols:
                conn.execute(f"ALTER TABLE vendors ADD COLUMN {col} TEXT")

        for vname, (bname, acct, ifsc, upi) in _VENDOR_BANK_BACKFILL.items():
            conn.execute(
                """UPDATE vendors
                   SET bank_name = COALESCE(bank_name, ?),
                       bank_account = COALESCE(bank_account, ?),
                       ifsc_or_routing = COALESCE(ifsc_or_routing, ?),
                       upi_id = COALESCE(upi_id, ?)
                   WHERE org_id = 1 AND name = ?""",
                (bname, acct, ifsc, upi, vname),
            )

        # Ensure Gopi Gifts + PO-2026-GG01 exist in Demo org_id=1
        gg = conn.execute(
            "SELECT id FROM vendors WHERE org_id = 1 AND name = 'Gopi Gifts'"
        ).fetchone()
        if not gg:
            gg_id = conn.execute(
                """INSERT INTO vendors
                   (org_id, name, tax_id, email, payment_terms, status, bank_name, bank_account, ifsc_or_routing, upi_id)
                   VALUES (1, 'Gopi Gifts', 'TAX-GG-06NITKK', 'sunculp@gopigifts.in', 'NET30', 'active',
                           'UNION BANK OF INDIA', '710702120004772', 'UBIN0571075', 'sunculpshukla@okaxis')"""
            ).lastrowid
        else:
            gg_id = gg[0]
        conn.execute(
            """INSERT OR IGNORE INTO purchase_orders (org_id, po_number, vendor_id, description, approved_amount, status)
               VALUES (1, 'PO-2026-GG01', ?, 'Gopi Gifts Corporate Merchandise (NIT Kurukshetra)', 500.00, 'open')""",
            (gg_id,),
        )
        conn.execute(
            "UPDATE purchase_orders SET vendor_id = ? WHERE org_id = 1 AND po_number = 'PO-2026-GG01'",
            (gg_id,),
        )
        conn.commit()
        _SCHEMA_DONE.add("vendor_bank")
    finally:
        conn.close()


@app.get("/api/erp/state")
def get_erp_state(request: Request) -> Dict[str, Any]:
    _ensure_vendor_bank_columns()
    org_id = _get_auth_context(request)["org_id"]
    conn = get_connection(config.DB_PATH)
    try:
        vendors = _query_table("vendors", "id ASC", org_id=org_id, conn=conn)
        vendor_by_id = {v["id"]: v for v in vendors}
        ledger = _query_table("ledger", "id DESC", org_id=org_id, conn=conn)
        for entry in ledger:
            v = vendor_by_id.get(entry.get("vendor_id"))
            if v:
                entry["vendor_name"] = entry.get("vendor_name") or v.get("name")
                entry["vendor_bank_name"] = v.get("bank_name")
                entry["vendor_bank_account"] = v.get("bank_account")
                entry["vendor_ifsc"] = v.get("ifsc_or_routing")
                entry["vendor_upi_id"] = v.get("upi_id")
        return {
            "vendors": vendors,
            "purchase_orders": _query_table("purchase_orders", "id ASC", org_id=org_id, conn=conn),
            "ledger": ledger,
            "processed_invoices": _query_table("processed_invoices", "id DESC", org_id=org_id, conn=conn),
            "approval_events": _query_table("approval_events", "id DESC", org_id=org_id, conn=conn),
        }
    finally:
        conn.close()


@app.post("/api/erp/vendors")
def create_vendor(req: CreateVendorRequest, request: Request) -> Dict[str, Any]:
    _ensure_vendor_bank_columns()
    org_id = _get_auth_context(request)["org_id"]
    name = req.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Vendor name is required.")
    status = req.status.strip().lower()
    if status not in {"active", "suspended", "blacklisted"}:
        raise HTTPException(status_code=400, detail="Invalid vendor status.")
    tax_id = req.tax_id.strip() if req.tax_id and req.tax_id.strip() else None
    email = req.email.strip() if req.email and req.email.strip() else None
    bank_name = req.bank_name.strip() if req.bank_name and req.bank_name.strip() else None
    bank_account = req.bank_account.strip() if req.bank_account and req.bank_account.strip() else None
    ifsc_or_routing = req.ifsc_or_routing.strip() if req.ifsc_or_routing and req.ifsc_or_routing.strip() else None
    upi_id = req.upi_id.strip() if req.upi_id and req.upi_id.strip() else None

    conn = get_connection(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        cur = conn.execute(
            """INSERT INTO vendors
               (org_id, name, tax_id, email, payment_terms, status, bank_name, bank_account, ifsc_or_routing, upi_id)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (
                org_id,
                name,
                tax_id,
                email,
                req.payment_terms.strip() or "NET30",
                status,
                bank_name,
                bank_account,
                ifsc_or_routing,
                upi_id,
            ),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM vendors WHERE id = ?", (cur.lastrowid,)).fetchone()
        return {"vendor": dict(row)}
    except DBIntegrityError:
        raise HTTPException(status_code=409, detail="A vendor with that Tax ID already exists in this organization.")
    finally:
        conn.close()


@app.patch("/api/erp/vendors/{vendor_id}/status")
def update_vendor_status(vendor_id: int, req: VendorStatusRequest, request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    status = req.status.strip().lower()
    if status not in {"active", "suspended", "blacklisted"}:
        raise HTTPException(status_code=400, detail="Status must be active, suspended, or blacklisted.")
    conn = get_connection(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        cur = conn.execute(
            "UPDATE vendors SET status = ? WHERE id = ? AND org_id = ?",
            (status, vendor_id, org_id),
        )
        conn.commit()
        if cur.rowcount == 0:
            raise HTTPException(status_code=404, detail="Vendor not found in organization.")
        row = conn.execute("SELECT * FROM vendors WHERE id = ?", (vendor_id,)).fetchone()
        return {"vendor": dict(row)}
    finally:
        conn.close()


@app.post("/api/erp/purchase-orders")
def create_purchase_order(req: CreatePORequest, request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    po_number = req.po_number.strip()
    if not po_number:
        raise HTTPException(status_code=400, detail="PO number is required.")
    if req.approved_amount <= 0:
        raise HTTPException(status_code=400, detail="Approved amount must be greater than zero.")
    po_status = req.status.strip().lower()
    if po_status not in {"open", "fulfilled", "cancelled"}:
        raise HTTPException(status_code=400, detail="Invalid PO status.")

    conn = get_connection(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        vendor = conn.execute(
            "SELECT id FROM vendors WHERE id = ? AND org_id = ?",
            (req.vendor_id, org_id),
        ).fetchone()
        if not vendor:
            raise HTTPException(status_code=404, detail="Vendor not found in organization.")
        cur = conn.execute(
            """INSERT INTO purchase_orders (org_id, po_number, vendor_id, description, approved_amount, status)
               VALUES (?, ?, ?, ?, ?, ?)""",
            (org_id, po_number, req.vendor_id, req.description.strip(), float(req.approved_amount), po_status),
        )
        conn.commit()
        row = conn.execute("SELECT * FROM purchase_orders WHERE id = ?", (cur.lastrowid,)).fetchone()
        return {"purchase_order": dict(row)}
    except DBIntegrityError:
        raise HTTPException(status_code=409, detail=f"PO '{po_number}' already exists in this organization.")
    finally:
        conn.close()


@app.post("/api/erp/reset")
def reset_erp(request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    if int(org_id) != 1:
        raise HTTPException(status_code=403, detail="Database reset is only available in Demo mode.")
    reset_demo_org(config.DB_PATH)
    with _BATCH_LOCK:
        _load_batches_db()
        demo_batch_ids = [
            bid for bid, b in _BATCHES.items() if int(b.get("org_id", 1)) == 1
        ]
        for bid in demo_batch_ids:
            _BATCHES.pop(bid, None)
        if demo_batch_ids:
            conn = get_connection(config.DB_PATH)
            try:
                for bid in demo_batch_ids:
                    conn.execute("DELETE FROM batch_runs WHERE batch_id = ?", (bid,))
                conn.commit()
            except DBOperationalError:
                pass
            finally:
                conn.close()
    return {"ok": True, "message": "Demo ERP database reset to clean seed state."}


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


def _sync_batch_items_on_approval(
    org_id: int, invoice_number: Optional[str], ledger_entry_id: Optional[int]
) -> None:
    """Mark any matching WAITING_FOR_APPROVAL batch items as COMPLETED when approved in Live Run."""
    inv_norm = (invoice_number or "").strip().upper()
    if not inv_norm:
        return
    snapshots: List[Dict[str, Any]] = []
    with _BATCH_LOCK:
        for batch in _BATCHES.values():
            if int(batch.get("org_id", 1)) != int(org_id):
                continue
            changed = False
            for item in batch.get("items", []):
                item_inv = (item.get("invoice_number") or "").strip().upper()
                if item.get("status") == "WAITING_FOR_APPROVAL" and item_inv == inv_norm:
                    item["status"] = "COMPLETED"
                    item["decision"] = "Approved & Posted"
                    item["reason"] = "Approved and posted to ledger via Live Run."
                    if ledger_entry_id is not None:
                        item["ledger_entry_id"] = ledger_entry_id
                    changed = True
            if changed:
                batch["completed"] = all(
                    i.get("status") not in {"QUEUED", "PROCESSING", "WAITING_FOR_APPROVAL"}
                    for i in batch.get("items", [])
                )
                snapshots.append(_make_batch_snapshot(batch))
    for snap in snapshots:
        _save_batch_snapshot(snap)


def _ensure_duration_column() -> None:
    if "duration" in _SCHEMA_DONE:
        return
    conn = get_connection(config.DB_PATH)
    try:
        cols = {row[1] for row in conn.execute("PRAGMA table_info(process_runs)").fetchall()}
        if "duration_sec" not in cols:
            conn.execute("ALTER TABLE process_runs ADD COLUMN duration_sec REAL")
            conn.commit()
        _SCHEMA_DONE.add("duration")
    finally:
        conn.close()


def _record_process_run(
    task: str,
    invoice_number: Optional[str],
    vendor_name: Optional[str],
    amount: Optional[float],
    status: str,
    decision: str,
    reason: Optional[str],
    report: Optional[str],
    org_id: int = 1,
    duration_sec: Optional[float] = None,
) -> None:
    _ensure_duration_column()
    conn = get_connection(config.DB_PATH)
    try:
        conn.execute(
            """INSERT INTO process_runs (org_id, task, invoice_number, vendor_name, amount, status, decision, reason, report, duration_sec)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (org_id, task, invoice_number, vendor_name, amount, status, decision, reason, report, duration_sec),
        )
        conn.commit()
    finally:
        conn.close()


def _resolve_vendor_id(vendor_name: str, steps: List[Dict[str, Any]], org_id: int = 1) -> Optional[int]:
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
    rows = _query_table("vendors", "id ASC", org_id=org_id)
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


def _execute_batch_worker(batch_id: str, req: StartBatchRequest, org_id: int = 1) -> None:
    """Non-blocking Park & Resume batch worker: never stalls the queue on human approval."""
    set_current_org_id(org_id)
    batch_started_ts = time.time()
    with _BATCH_LOCK:
        item_ids = [item["item_id"] for item in _BATCHES[batch_id]["items"]]

    for idx, item_id in enumerate(item_ids):
        if idx > 0 and len(item_ids) > 15 and req.model_name != "Deterministic Engine":
            # Gentle pacing for large batches (>15 PDFs) to avoid provider RPM rate limits
            time.sleep(1.5)
        item_started_ts = time.time()
        with _BATCH_LOCK:
            item = next(i for i in _BATCHES[batch_id]["items"] if i["item_id"] == item_id)
            filename = item["filename"]
            item["status"] = "PROCESSING"
            item["decision"] = "Processing..."
            item["started_at_ts"] = item_started_ts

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
                agent = AutonomousAgent(model_name=model, mode=req.agent_mode)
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
            vendor_id = _resolve_vendor_id(str(vendor_name or ""), steps, org_id=org_id)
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
                snap = _make_batch_snapshot(_BATCHES[batch_id])
            _save_batch_snapshot(snap)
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
            org_id=org_id,
            duration_sec=round(time.time() - item_started_ts, 2),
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
            item["duration_sec"] = round(time.time() - item_started_ts, 1)
            snap = _make_batch_snapshot(_BATCHES[batch_id])
        _save_batch_snapshot(snap)

    with _BATCH_LOCK:
        _BATCHES[batch_id]["completed"] = True
        _BATCHES[batch_id]["elapsed_seconds"] = round(time.time() - batch_started_ts, 1)
        snap = _make_batch_snapshot(_BATCHES[batch_id])
    _save_batch_snapshot(snap)


def _ensure_batch_table() -> None:
    if "batch_table" in _SCHEMA_DONE:
        return
    conn = get_connection(config.DB_PATH)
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
        _SCHEMA_DONE.add("batch_table")
    finally:
        conn.close()


def _make_batch_snapshot(batch: Dict[str, Any]) -> Dict[str, Any]:
    return {
        "batch_id": batch["batch_id"],
        "created_at": batch["created_at"],
        "completed": 1 if batch.get("completed") else 0,
        "payload_json": json.dumps(batch),
    }


def _save_batch_snapshot(snapshot: Dict[str, Any]) -> None:
    _ensure_batch_table()
    conn = get_connection(config.DB_PATH)
    try:
        conn.execute(
            """INSERT INTO batch_runs (batch_id, created_at, completed, payload_json, updated_at)
               VALUES (?, ?, ?, ?, CURRENT_TIMESTAMP)
               ON CONFLICT(batch_id) DO UPDATE SET
                 completed = excluded.completed,
                 payload_json = excluded.payload_json,
                 updated_at = CURRENT_TIMESTAMP""",
            (
                snapshot["batch_id"],
                snapshot["created_at"],
                snapshot["completed"],
                snapshot["payload_json"],
            ),
        )
        conn.commit()
    finally:
        conn.close()


def _save_batch_db(batch: Dict[str, Any]) -> None:
    _save_batch_snapshot(_make_batch_snapshot(batch))


def _load_batches_db() -> None:
    global _BATCHES_LOADED
    if _BATCHES_LOADED:
        return
    _ensure_batch_table()
    conn = get_connection(config.DB_PATH)
    try:
        rows = conn.execute(
            "SELECT batch_id, payload_json FROM batch_runs ORDER BY created_at ASC"
        ).fetchall()
        for row in rows:
            batch_id = row["batch_id"]
            if batch_id not in _BATCHES:
                _BATCHES[batch_id] = json.loads(row["payload_json"])
        _BATCHES_LOADED = True
    finally:
        conn.close()


def _warm_batches_cache() -> None:
    try:
        with _BATCH_LOCK:
            _load_batches_db()
    except Exception:
        pass


threading.Thread(target=_warm_batches_cache, daemon=True).start()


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
        "elapsed_seconds": batch.get("elapsed_seconds"),
        "counts": counts,
        "token_usage": token_usage,
        "items": public_items,
    }


@app.post("/api/batch/start")
def start_batch(req: StartBatchRequest, request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    if not req.filenames:
        raise HTTPException(status_code=400, detail="Select at least one invoice file to queue.")
    clean_names: List[str] = []
    for name in req.filenames:
        safe = os.path.basename(name)
        path = _safe_invoice_path(safe, org_id)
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
            "org_id": org_id,
            "created_at": created_at,
            "completed": False,
            "items": items,
        }
        snap = _make_batch_snapshot(_BATCHES[batch_id])
        serialized = _serialize_batch(_BATCHES[batch_id])
    _save_batch_snapshot(snap)

    thread = threading.Thread(
        target=_execute_batch_worker,
        args=(batch_id, req, org_id),
        daemon=True,
    )
    thread.start()
    return serialized


@app.get("/api/batches")
def list_batches(request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    with _BATCH_LOCK:
        _load_batches_db()
        batches = [
            _serialize_batch(b)
            for b in reversed(list(_BATCHES.values()))
            if int(b.get("org_id", 1)) == org_id
        ]
    return {"batches": batches}


@app.get("/api/batch/{batch_id}")
def get_batch(batch_id: str, request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    with _BATCH_LOCK:
        _load_batches_db()
        batch = _BATCHES.get(batch_id)
        if not batch or int(batch.get("org_id", 1)) != org_id:
            raise HTTPException(status_code=404, detail="Batch not found")
        return _serialize_batch(batch)


def _resolve_batch_item_decision(
    batch_id: str,
    filename: str,
    payload: Dict[str, Any],
    approved: bool,
    org_id: int = 1,
) -> Dict[str, Any]:
    """Resolve a parked WAITING_FOR_APPROVAL item without holding _RUN_LOCK or _BATCH_LOCK."""
    set_current_org_id(org_id)
    if not approved:
        reason = "User denied approval for invoice processing."
        _record_process_run(
            task=f"[Batch {batch_id}] Process {filename}",
            invoice_number=payload.get("invoice_number"),
            vendor_name=payload.get("vendor_name"),
            amount=payload.get("amount"),
            status="APPROVAL_REJECTED",
            decision="Approval Declined",
            reason=reason,
            report=None,
            org_id=org_id,
        )
        return {
            "status": "APPROVAL_REJECTED",
            "decision": "Approval Declined",
            "reason": reason,
        }

    vendor_id = payload.get("vendor_id")
    if vendor_id is None:
        return {
            "status": "REVIEW_REQUIRED",
            "decision": "Held for AP Review",
            "reason": f"Vendor '{payload.get('vendor_name')}' not found in ERP vendors table.",
        }

    approved_ok = record_approval_decision(
        context={
            "vendor": payload.get("vendor_name"),
            "amount": float(payload["amount"]),
            "invoice": payload["invoice_number"],
        },
        approved=True,
        decision_source="batch_ui",
    )
    if not approved_ok:
        return {
            "status": "APPROVAL_REJECTED",
            "decision": "Approval Declined",
            "reason": "Approval could not be recorded.",
        }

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
        reason = ledger_res.get("error", "Ledger validation failed.")
        _record_process_run(
            task=f"[Batch {batch_id}] Process {filename}",
            invoice_number=payload.get("invoice_number"),
            vendor_name=payload.get("vendor_name"),
            amount=payload.get("amount"),
            status="REVIEW_REQUIRED",
            decision="Held for AP Review",
            reason=reason,
            report=None,
            org_id=org_id,
        )
        return {
            "status": "REVIEW_REQUIRED",
            "decision": "Held for AP Review",
            "reason": reason,
        }

    entry_id = ledger_res.get("ledger_entry_id")
    audit = OutcomeVerifier.audit_ledger_entry(
        ledger_entry_id=entry_id,
        expected={
            "invoice_number": payload["invoice_number"],
            "amount": float(payload["amount"]),
        },
    )
    if not audit.get("verified"):
        return {
            "status": "FAILED",
            "decision": "Failed",
            "reason": audit.get("error", "Ledger verification failed."),
        }

    reason = (
        f"Approved by user and entered into ledger (#{entry_id}) for "
        f"${float(payload['amount']):,.2f} {payload.get('currency') or 'USD'}."
    )
    _record_process_run(
        task=f"[Batch {batch_id}] Process {filename}",
        invoice_number=payload.get("invoice_number"),
        vendor_name=payload.get("vendor_name"),
        amount=payload.get("amount"),
        status="COMPLETED",
        decision="Approved & Posted",
        reason=reason,
        report=None,
        org_id=org_id,
    )
    return {
        "status": "COMPLETED",
        "decision": "Approved & Posted",
        "ledger_entry_id": entry_id,
        "reason": reason,
    }


def _apply_item_outcome(item: Dict[str, Any], outcome: Dict[str, Any]) -> None:
    item["status"] = outcome["status"]
    item["decision"] = outcome["decision"]
    item["reason"] = outcome["reason"]
    if "ledger_entry_id" in outcome:
        item["ledger_entry_id"] = outcome["ledger_entry_id"]
    item["pending_payload"] = None


@app.post("/api/batch/{batch_id}/items/{item_id}/decide")
def decide_batch_item(batch_id: str, item_id: str, body: ApprovalRequest, request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    with _BATCH_LOCK:
        _load_batches_db()
        batch = _BATCHES.get(batch_id)
        if not batch or int(batch.get("org_id", 1)) != org_id:
            raise HTTPException(status_code=404, detail="Batch not found")
        item = next((i for i in batch["items"] if i["item_id"] == item_id), None)
        if not item:
            raise HTTPException(status_code=404, detail="Batch item not found")
        if item["status"] != "WAITING_FOR_APPROVAL":
            raise HTTPException(status_code=400, detail="Item is not waiting for approval")
        filename = item["filename"]
        payload = dict(item.get("pending_payload") or {})
        item["status"] = "PROCESSING"

    try:
        outcome = _resolve_batch_item_decision(
            batch_id=batch_id,
            filename=filename,
            payload=payload,
            approved=body.approved,
            org_id=org_id,
        )
    except Exception:
        with _BATCH_LOCK:
            item["status"] = "WAITING_FOR_APPROVAL"
        raise

    with _BATCH_LOCK:
        _apply_item_outcome(item, outcome)
        snap = _make_batch_snapshot(batch)
        serialized = _serialize_batch(batch)
    _save_batch_snapshot(snap)
    return serialized


@app.post("/api/batch/{batch_id}/approve-all")
def approve_all_batch_items(batch_id: str, request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    pending: List[tuple] = []
    with _BATCH_LOCK:
        _load_batches_db()
        batch = _BATCHES.get(batch_id)
        if not batch or int(batch.get("org_id", 1)) != org_id:
            raise HTTPException(status_code=404, detail="Batch not found")
        for item in batch["items"]:
            if item["status"] == "WAITING_FOR_APPROVAL":
                pending.append((item, item["filename"], dict(item.get("pending_payload") or {})))
                item["status"] = "PROCESSING"

    outcomes: List[tuple] = []
    for item, filename, payload in pending:
        try:
            outcome = _resolve_batch_item_decision(
                batch_id=batch_id,
                filename=filename,
                payload=payload,
                approved=True,
                org_id=org_id,
            )
            outcomes.append((item, outcome))
        except Exception:
            outcomes.append((item, None))

    with _BATCH_LOCK:
        for item, outcome in outcomes:
            if outcome is None:
                item["status"] = "WAITING_FOR_APPROVAL"
            else:
                _apply_item_outcome(item, outcome)
        snap = _make_batch_snapshot(batch)
        serialized = _serialize_batch(batch)
    _save_batch_snapshot(snap)
    return serialized


class PayLedgerRequest(BaseModel):
    payment_ref: Optional[str] = None
    method: Optional[str] = None


class RazorpayOrderRequest(BaseModel):
    currency: Optional[str] = None


class RazorpayVerifyRequest(BaseModel):
    razorpay_order_id: str
    razorpay_payment_id: str
    razorpay_signature: str


class RazorpayConfigRequest(BaseModel):
    key_id: str = ""
    key_secret: str = ""


def _ensure_org_razorpay_columns() -> None:
    if "org_razorpay" in _SCHEMA_DONE:
        return
    conn = get_connection(config.DB_PATH)
    try:
        cols = {row[1] for row in conn.execute("PRAGMA table_info(organizations)").fetchall()}
        for col in ("razorpay_key_id", "razorpay_key_secret"):
            if col not in cols:
                conn.execute(f"ALTER TABLE organizations ADD COLUMN {col} TEXT")
        conn.commit()
        _SCHEMA_DONE.add("org_razorpay")
    finally:
        conn.close()


def _get_org_razorpay_keys(org_id: int) -> tuple[str, str, bool]:
    """Return (key_id, key_secret, from_org_db)."""
    _ensure_org_razorpay_columns()
    conn = get_connection(config.DB_PATH)
    try:
        row = conn.execute(
            "SELECT razorpay_key_id, razorpay_key_secret FROM organizations WHERE id = ?",
            (int(org_id),),
        ).fetchone()
        if row:
            org_kid = (row["razorpay_key_id"] or "").strip()
            org_sec = (row["razorpay_key_secret"] or "").strip()
            if org_kid and org_sec:
                return org_kid, org_sec, True
    finally:
        conn.close()
    if int(org_id) == 1:
        env_kid = os.getenv("RAZORPAY_KEY_ID", "").strip()
        env_sec = os.getenv("RAZORPAY_KEY_SECRET", "").strip()
        if env_kid and env_sec:
            return env_kid, env_sec, False
    return "", "", False


def _has_razorpay_keys(org_id: int) -> bool:
    kid, sec, _ = _get_org_razorpay_keys(org_id)
    return bool(kid and sec)


def _razorpay_keys(org_id: int = 1) -> tuple[str, str]:
    key_id, key_secret, _ = _get_org_razorpay_keys(org_id)
    if not key_id or not key_secret:
        raise HTTPException(
            status_code=503,
            detail="Razorpay is not configured for this organization. Add your Key ID and Key Secret in System Settings.",
        )
    return key_id, key_secret


@app.get("/api/org/razorpay")
def get_org_razorpay(request: Request) -> Dict[str, Any]:
    org_id = _get_auth_context(request)["org_id"]
    key_id, key_secret, from_org = _get_org_razorpay_keys(org_id)
    return {
        "configured": bool(key_id and key_secret),
        "key_id": key_id if from_org else "",
        "using_demo_default": bool(int(org_id) == 1 and not from_org and key_id and key_secret),
    }


@app.post("/api/org/razorpay")
def save_org_razorpay(req: RazorpayConfigRequest, request: Request) -> Dict[str, Any]:
    _ensure_org_razorpay_columns()
    org_id = _get_auth_context(request)["org_id"]
    kid = req.key_id.strip()
    sec = req.key_secret.strip()
    conn = get_connection(config.DB_PATH)
    try:
        if not kid:
            conn.execute(
                "UPDATE organizations SET razorpay_key_id = NULL, razorpay_key_secret = NULL WHERE id = ?",
                (int(org_id),),
            )
            conn.commit()
            return {"ok": True, "configured": _has_razorpay_keys(org_id), "key_id": ""}
        if not sec:
            row = conn.execute(
                "SELECT razorpay_key_secret FROM organizations WHERE id = ?",
                (int(org_id),),
            ).fetchone()
            existing_sec = (row["razorpay_key_secret"] or "").strip() if row else ""
            if not existing_sec:
                raise HTTPException(status_code=400, detail="Razorpay Key Secret is required.")
            sec = existing_sec
        conn.execute(
            "UPDATE organizations SET razorpay_key_id = ?, razorpay_key_secret = ? WHERE id = ?",
            (kid, sec, int(org_id)),
        )
        conn.commit()
        return {"ok": True, "configured": True, "key_id": kid}
    finally:
        conn.close()


def _mark_ledger_paid_atomic(
    conn: Any,
    ledger_id: int,
    org_id: Optional[int],
    payment_ref: str,
    note_label: str,
) -> Dict[str, Any]:
    if org_id is not None:
        row = conn.execute(
            "SELECT id, invoice_number, vendor_id, amount, currency, status, notes FROM ledger WHERE id = ? AND org_id = ?",
            (ledger_id, org_id),
        ).fetchone()
    else:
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

    existing_notes = (row["notes"] or "").strip()
    payment_note = f"{note_label} · Ref: {payment_ref}"
    updated_notes = f"{existing_notes} | {payment_note}" if existing_notes else payment_note

    if org_id is not None:
        cur = conn.execute(
            "UPDATE ledger SET status = 'paid', notes = ? WHERE id = ? AND org_id = ? AND LOWER(status) != 'paid'",
            (updated_notes, ledger_id, org_id),
        )
    else:
        cur = conn.execute(
            "UPDATE ledger SET status = 'paid', notes = ? WHERE id = ? AND LOWER(status) != 'paid'",
            (updated_notes, ledger_id),
        )
    if cur.rowcount == 0:
        conn.rollback()
        raise HTTPException(status_code=409, detail="Ledger entry is already paid")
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


@app.post("/api/ledger/{ledger_id}/razorpay/order")
def create_razorpay_order(
    ledger_id: int, request: Request, req: Optional[RazorpayOrderRequest] = None
) -> Dict[str, Any]:
    """Create a real Razorpay Order via /v1/orders before opening Checkout."""
    org_id = _get_auth_context(request)["org_id"]
    key_id, key_secret = _razorpay_keys(org_id)
    conn = get_connection(config.DB_PATH)
    try:
        row = conn.execute(
            "SELECT id, invoice_number, amount, currency, status FROM ledger WHERE id = ? AND org_id = ?",
            (ledger_id, org_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Ledger entry not found")
        current_status = (row["status"] or "").lower()
        if current_status == "paid":
            raise HTTPException(status_code=400, detail="Ledger entry is already paid")
        if current_status == "rejected":
            raise HTTPException(status_code=400, detail="Rejected ledger entries cannot be paid")

        currency = ((req.currency if req and req.currency else None) or row["currency"] or "INR").strip().upper()
        amount_subunits = max(100, int(round(float(row["amount"] or 1.0) * 100)))
        payload = {
            "amount": amount_subunits,
            "currency": currency,
            "receipt": f"ledger_{ledger_id}_{uuid.uuid4().hex[:6]}",
            "notes": {
                "ledger_id": str(ledger_id),
                "org_id": str(org_id),
                "invoice_number": str(row["invoice_number"]),
            },
        }
        r = httpx.post(
            "https://api.razorpay.com/v1/orders",
            auth=(key_id, key_secret),
            json=payload,
            timeout=15.0,
        )
        if r.status_code >= 400:
            err = r.json().get("error", {}).get("description") if r.headers.get("content-type", "").startswith("application/json") else r.text
            raise HTTPException(status_code=400, detail=f"Razorpay order error: {err}")
        order = r.json()
        return {
            "order_id": order["id"],
            "amount": order["amount"],
            "currency": order["currency"],
            "key_id": key_id,
            "ledger_id": ledger_id,
            "invoice_number": row["invoice_number"],
        }
    finally:
        conn.close()


@app.post("/api/ledger/{ledger_id}/razorpay/verify")
def verify_razorpay_payment(
    ledger_id: int, req: RazorpayVerifyRequest, request: Request
) -> Dict[str, Any]:
    """Verify Razorpay HMAC-SHA256 signature and atomically mark ledger paid."""
    org_id = _get_auth_context(request)["org_id"]
    _, key_secret = _razorpay_keys(org_id)
    expected_sig = hmac.new(
        key_secret.encode("utf-8"),
        f"{req.razorpay_order_id}|{req.razorpay_payment_id}".encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()
    if not hmac.compare_digest(expected_sig, req.razorpay_signature.strip()):
        raise HTTPException(status_code=400, detail="Invalid Razorpay payment signature (HMAC check failed).")

    conn = get_connection(config.DB_PATH)
    try:
        return _mark_ledger_paid_atomic(
            conn=conn,
            ledger_id=ledger_id,
            org_id=org_id,
            payment_ref=req.razorpay_payment_id.strip(),
            note_label="Razorpay HMAC-Verified Settlement",
        )
    finally:
        conn.close()


@app.post("/api/webhooks/razorpay")
async def razorpay_webhook(request: Request) -> Dict[str, Any]:
    """Optional Razorpay webhook handler verifying X-Razorpay-Signature."""
    secret = (os.getenv("RAZORPAY_WEBHOOK_SECRET") or os.getenv("RAZORPAY_KEY_SECRET") or "").strip()
    if not secret:
        raise HTTPException(status_code=503, detail="Razorpay webhook secret not configured.")
    raw_body = await request.body()
    sig = request.headers.get("X-Razorpay-Signature", "").strip()
    expected = hmac.new(secret.encode("utf-8"), raw_body, hashlib.sha256).hexdigest()
    if not sig or not hmac.compare_digest(expected, sig):
        raise HTTPException(status_code=400, detail="Invalid X-Razorpay-Signature")

    event = json.loads(raw_body.decode("utf-8") or "{}")
    if event.get("event") == "payment.captured":
        payment = event.get("payload", {}).get("payment", {}).get("entity", {})
        notes = payment.get("notes") or {}
        lid = notes.get("ledger_id")
        pid = payment.get("id")
        if lid and pid:
            conn = get_connection(config.DB_PATH)
            try:
                _mark_ledger_paid_atomic(
                    conn=conn,
                    ledger_id=int(lid),
                    org_id=int(notes["org_id"]) if notes.get("org_id") else None,
                    payment_ref=str(pid),
                    note_label="Razorpay Webhook Settlement",
                )
            except HTTPException:
                pass
            finally:
                conn.close()
    return {"ok": True}


@app.post("/api/ledger/{ledger_id}/pay")
def pay_ledger_entry(
    ledger_id: int, request: Request, req: Optional[PayLedgerRequest] = None
) -> Dict[str, Any]:
    """Settle an approved/pending ledger entry atomically and mark it paid."""
    org_id = _get_auth_context(request)["org_id"]
    conn = get_connection(config.DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        row = conn.execute(
            "SELECT id, invoice_number, vendor_id, amount, currency, status, notes FROM ledger WHERE id = ? AND org_id = ?",
            (ledger_id, org_id),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Ledger entry not found")
        current_status = (row["status"] or "").lower()
        if current_status == "paid":
            raise HTTPException(status_code=400, detail="Ledger entry is already paid")
        if current_status == "rejected":
            raise HTTPException(status_code=400, detail="Rejected ledger entries cannot be paid")

        custom_ref = req.payment_ref.strip() if req and req.payment_ref and req.payment_ref.strip() else None
        method = (req.method or "bank").strip().lower() if req and req.method else "bank"
        payment_ref = custom_ref or f"PAY-2026-{uuid.uuid4().hex[:6].upper()}"
        existing_notes = (row["notes"] or "").strip()
        label = "UPI Settlement" if method == "upi" else "Simulated ACH/Wire Disbursement"
        payment_note = f"{label} · Ref: {payment_ref}"
        updated_notes = f"{existing_notes} | {payment_note}" if existing_notes else payment_note

        cur = conn.execute(
            "UPDATE ledger SET status = 'paid', notes = ? WHERE id = ? AND org_id = ? AND LOWER(status) != 'paid'",
            (updated_notes, ledger_id, org_id),
        )
        if cur.rowcount == 0:
            conn.rollback()
            raise HTTPException(status_code=409, detail="Ledger entry is already paid")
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
