"""Supabase Storage helper for persistent per-organization invoice PDFs/images/JSONs."""

import mimetypes
import os
from pathlib import Path
from typing import Any, Dict, List, Optional
from urllib.parse import quote

import httpx
from dotenv import load_dotenv

import config

load_dotenv()

ALLOWED_EXTENSIONS = {".pdf", ".json", ".png", ".jpg", ".jpeg", ".webp"}


def _supabase_url() -> str:
    return os.getenv("SUPABASE_URL", "").strip().rstrip("/")


def _supabase_key() -> str:
    return (
        os.getenv("SUPABASE_SECRET_KEY")
        or os.getenv("SUPABASE_SERVICE_ROLE_KEY")
        or ""
    ).strip()


def _bucket() -> str:
    return os.getenv("SUPABASE_INVOICE_BUCKET", "invoices").strip() or "invoices"


def is_storage_enabled() -> bool:
    return bool(_supabase_url() and _supabase_key())


def _headers(extra: Optional[Dict[str, str]] = None) -> Dict[str, str]:
    key = _supabase_key()
    h = {"Authorization": f"Bearer {key}", "apikey": key}
    if extra:
        h.update(extra)
    return h


def _object_key(org_id: int, filename: str) -> str:
    return f"org_{int(org_id)}/{os.path.basename(filename)}"


def _local_org_path(org_id: int, filename: str) -> Path:
    base = Path(config.INVOICE_DIR).resolve()
    org_dir = base if int(org_id) == 1 else (base / f"org_{int(org_id)}").resolve()
    org_dir.mkdir(parents=True, exist_ok=True)
    return org_dir / os.path.basename(filename)


def upload_org_invoice(org_id: int, filename: str, content: bytes) -> None:
    """Upload a private org invoice to Supabase Storage and cache locally."""
    local_path = _local_org_path(org_id, filename)
    local_path.write_bytes(content)

    if int(org_id) == 1 or not is_storage_enabled():
        return

    obj_key = _object_key(org_id, filename)
    ctype = mimetypes.guess_type(filename)[0] or "application/octet-stream"
    url = f"{_supabase_url()}/storage/v1/object/{_bucket()}/{quote(obj_key, safe='/')}"
    r = httpx.post(
        url,
        content=content,
        headers=_headers({"Content-Type": ctype, "x-upsert": "true"}),
        timeout=20.0,
    )
    r.raise_for_status()


def list_org_invoices(org_id: int) -> List[Dict[str, Any]]:
    """List invoices for an org (from Supabase Storage when enabled for org_id > 1)."""
    if int(org_id) == 1 or not is_storage_enabled():
        return []

    url = f"{_supabase_url()}/storage/v1/object/list/{_bucket()}"
    r = httpx.post(
        url,
        json={"prefix": f"org_{int(org_id)}/", "limit": 1000, "sortBy": {"column": "name", "order": "asc"}},
        headers=_headers({"Content-Type": "application/json"}),
        timeout=15.0,
    )
    if r.status_code >= 400:
        return []
    items: List[Dict[str, Any]] = []
    for entry in r.json() or []:
        name = entry.get("name") or ""
        if not name or name.endswith("/"):
            continue
        suffix = Path(name).suffix.lower()
        if suffix not in ALLOWED_EXTENSIONS:
            continue
        meta = entry.get("metadata") or {}
        size = int(meta.get("size") or 0)
        items.append({
            "filename": name,
            "type": suffix.lstrip("."),
            "size_bytes": size,
        })
    return items


def ensure_local_org_invoice(org_id: int, filename: str) -> Path:
    """Return local cached path, downloading from Supabase Storage if missing."""
    local_path = _local_org_path(org_id, filename)
    if local_path.is_file() or int(org_id) == 1 or not is_storage_enabled():
        return local_path

    obj_key = _object_key(org_id, filename)
    url = f"{_supabase_url()}/storage/v1/object/{_bucket()}/{quote(obj_key, safe='/')}"
    r = httpx.get(url, headers=_headers(), timeout=20.0)
    if r.status_code == 200:
        local_path.write_bytes(r.content)
    return local_path


def sync_org_invoices_to_local(org_id: int) -> None:
    """Ensure all Supabase Storage files for org_id > 1 exist in local cache for agent search/read."""
    if int(org_id) == 1 or not is_storage_enabled():
        return
    for item in list_org_invoices(org_id):
        fname = item.get("filename")
        if fname:
            ensure_local_org_invoice(org_id, fname)
