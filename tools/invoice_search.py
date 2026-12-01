"""Invoice search tool to discover invoice files in the invoices directory."""

import os
import json
import re
from typing import Dict, Any, List
import config
from tools.database import get_current_org_id
from tools.supabase_storage import sync_org_invoices_to_local


def search_invoices(vendor_name: str = "", query: str = "") -> Dict[str, Any]:
    """Search the invoices directory for files matching a vendor name, filename, or query.
    
    Args:
        vendor_name: Optional vendor name to filter by (e.g. 'Acme', 'Globex').
        query: Optional free-form search query or filename.
        
    Returns:
        Dict with list of matching file paths, their metadata, and count.
    """
    base_dir = os.path.abspath(config.INVOICE_DIR)
    org_id = get_current_org_id()
    if org_id > 1:
        sync_org_invoices_to_local(org_id)
    invoice_dir = base_dir if org_id == 1 else os.path.join(base_dir, f"org_{org_id}")
    if not os.path.exists(invoice_dir):
        return {"success": False, "error": f"Invoice directory not found: {invoice_dir}", "files": []}

    matches: List[Dict[str, Any]] = []
    
    # Check if any exact filename in invoices/ is referenced in query or vendor_name
    combined_query = f"{vendor_name} {query}".lower()
    target_file_ref = None
    for candidate in sorted(os.listdir(invoice_dir), key=len, reverse=True):
        if candidate.lower().endswith((".json", ".pdf", ".png", ".jpg", ".jpeg", ".webp")) and candidate.lower() in combined_query:
            target_file_ref = candidate.lower()
            break

    # If an exact filename was referenced, find and return that exact file
    if target_file_ref:
        for filename in sorted(os.listdir(invoice_dir)):
            if filename.lower() == target_file_ref:
                file_path = os.path.join(invoice_dir, filename)
                meta = {"file_name": filename, "file_path": file_path}
                try:
                    with open(file_path, "r") as f:
                        content = json.load(f)
                        meta["invoice_number"] = content.get("invoice_number", "UNKNOWN")
                        meta["vendor_name"] = content.get("vendor_name", "UNKNOWN")
                        meta["invoice_date"] = content.get("invoice_date", "")
                        meta["total_amount"] = content.get("total_amount")
                except Exception:
                    meta["read_error"] = "Corrupted or unreadable file"
                return {
                    "success": True,
                    "count": 1,
                    "query": target_file_ref,
                    "files": [meta]
                }

    # Keyword terms for search
    search_text = (vendor_name or query).strip().lower()
    keywords = [w for w in re.split(r"\W+", search_text) if len(w) > 2 and w not in ["process", "invoice", "the", "from", "and", "our", "system", "into", "enter"]]

    for filename in sorted(os.listdir(invoice_dir)):
        if not filename.lower().endswith((".json", ".pdf", ".png", ".jpg", ".jpeg", ".webp")):
            continue

        file_path = os.path.join(invoice_dir, filename)
        file_matched = False
        meta = {"file_name": filename, "file_path": file_path}

        # Check keyword in filename
        if any(k in filename.lower() for k in keywords):
            file_matched = True

        # Peek inside file for content match
        try:
            if filename.lower().endswith(".json"):
                with open(file_path, "r") as f:
                    content = json.load(f)
                meta["invoice_number"] = content.get("invoice_number", "UNKNOWN")
                meta["vendor_name"] = content.get("vendor_name", "UNKNOWN")
                meta["invoice_date"] = content.get("invoice_date", "")
                meta["total_amount"] = content.get("total_amount")
                v_inside = str(content.get("vendor_name", "")).lower()
                if any(k in v_inside for k in keywords):
                    file_matched = True
            else:
                from tools.invoice_reader import read_invoice
                content = read_invoice(file_path)
                if content.get("success"):
                    meta.update({key: content.get(key) for key in ("invoice_number", "vendor_name", "invoice_date", "total_amount")})
                    if any(k in str(content.get("vendor_name", "")).lower() for k in keywords):
                        file_matched = True
                else:
                    meta["read_error"] = content.get("error", "Could not extract PDF text")
        except Exception:
            meta["read_error"] = "Corrupted or unreadable file"

        # If no search terms given, match all
        if not keywords and not target_file_ref:
            file_matched = True

        if file_matched:
            matches.append(meta)

    # Sort matches by invoice_date descending (latest first)
    matches.sort(key=lambda x: str(x.get("invoice_date", "")), reverse=True)

    return {
        "success": True,
        "count": len(matches),
        "query": search_text,
        "files": matches
    }
