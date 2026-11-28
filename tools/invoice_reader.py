"""Invoice reader tool to extract and validate invoice details from files."""

import base64
import json
import os
from pathlib import Path
import re
from typing import Dict, Any, List, Optional
import config

try:
    import litellm
    _LITELLM_AVAILABLE = True
except ImportError:
    litellm = None
    _LITELLM_AVAILABLE = False


def _has_llm_credentials() -> bool:
    return _LITELLM_AVAILABLE and any(
        os.getenv(k) for k in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY", "GROQ_API_KEY")
    )


def _extract_with_llm(text: Optional[str] = None, image_b64_list: Optional[List[str]] = None) -> Optional[Dict[str, Any]]:
    """Use LiteLLM (text or multimodal vision) to extract structured invoice fields."""
    if not _has_llm_credentials():
        return None

    schema_prompt = (
        "Extract invoice fields into a single valid JSON object with keys: "
        "invoice_number (string or null), vendor_name (string or null), vendor_tax_id (string or null), "
        "invoice_date (string or null), due_date (string or null), po_number (string or null), "
        "currency (3-letter code, default 'USD'), subtotal (number or null), tax (number or null), "
        "total_amount (number or null), line_items (list of {description, quantity, unit_price, amount}), "
        "notes (string summarizing any embedded tax, implied PO, or ambiguities). "
        "Return ONLY raw JSON, no markdown fences."
    )

    content: Any
    if image_b64_list:
        content = [{"type": "text", "text": schema_prompt + "\nExtract from these scanned invoice page(s):"}]
        for b64 in image_b64_list[:2]:
            content.append({"type": "image_url", "image_url": {"url": f"data:image/png;base64,{b64}"}})
    else:
        content = f"{schema_prompt}\n\nINVOICE TEXT:\n{text or ''}"

    try:
        model = config.MODEL_NAME
        if os.getenv("GROQ_API_KEY") and not model.startswith("groq/") and (
            "gpt-oss" in model or "llama" in model or "qwen" in model
        ):
            model = f"groq/{model}"
        resp = litellm.completion(
            model=model,
            messages=[{"role": "user", "content": content}],
            temperature=0.0,
            timeout=config.LLM_TIMEOUT_SECONDS,
        )
        raw = resp.choices[0].message.content or ""
        cleaned = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw.strip(), flags=re.IGNORECASE)
        parsed = json.loads(cleaned)
        return parsed if isinstance(parsed, dict) else None
    except Exception:
        return None


def _extract_pdf_text(path: Path) -> str:
    """Extract text from a digital PDF using pdfplumber first, falling back to pypdf."""
    text_parts: List[str] = []
    try:
        import pdfplumber
        with pdfplumber.open(str(path)) as pdf:
            for page in pdf.pages:
                page_txt = page.extract_text() or ""
                if page_txt.strip():
                    text_parts.append(page_txt)
        if text_parts:
            return "\n".join(text_parts)
    except Exception:
        pass

    from pypdf import PdfReader
    reader = PdfReader(str(path))
    return "\n".join(page.extract_text() or "" for page in reader.pages)


def _render_pdf_pages_b64(path: Path, max_pages: int = 2) -> List[str]:
    """Render PDF pages to base64 PNGs for multimodal Vision OCR."""
    try:
        import pymupdf as fitz
        doc = fitz.open(str(path))
        images: List[str] = []
        for idx in range(min(len(doc), max_pages)):
            pix = doc[idx].get_pixmap(dpi=150)
            images.append(base64.b64encode(pix.tobytes("png")).decode("ascii"))
        doc.close()
        return images
    except Exception:
        return []


def _read_pdf(path: Path) -> Dict[str, Any]:
    """Hybrid PDF invoice extraction: digital text (regex + LLM) and scanned Vision OCR."""
    try:
        text = _extract_pdf_text(path)
    except ImportError:
        return {
            "success": False,
            "is_malformed": True,
            "error": "PDF support requires pdfplumber/pypdf. Install the dependencies in requirements.txt.",
            "file_path": str(path),
        }
    except Exception as exc:
        return {"success": False, "is_malformed": True, "error": f"Could not read PDF: {exc}", "file_path": str(path)}

    # Path A: Scanned / image-only PDF (no selectable text)
    if not text.strip():
        images_b64 = _render_pdf_pages_b64(path)
        if images_b64:
            vision_data = _extract_with_llm(image_b64_list=images_b64)
            if vision_data:
                vision_data.setdefault("currency", "USD")
                vision_data["source_type"] = "pdf_vision_ocr"
                vision_data["extraction_method"] = "Multimodal Vision OCR"
                vision_data["file_path"] = str(path)
                return _validate_invoice(vision_data)

        return {
            "success": False,
            "is_malformed": True,
            "needs_review": True,
            "source_type": "pdf_scan_unreadable",
            "extraction_method": "Scanned PDF (OCR required)",
            "error": "No selectable text found (scanned/image PDF). Configure an LLM vision key or route to manual AP review.",
            "file_path": str(path),
        }

    # Path B: Digital PDF — fast regex pass first
    labels = {
        "invoice_number": r"(?:invoice\s*(?:number|no\.?|#)|invoice\s*id)\s*[:#-]\s*([^\n]+)",
        "vendor_name": r"(?:^|\n)\s*(?:vendor|supplier|bill\s*from|remit\s*to)\s*[:#-]\s*([^\n]+)",
        "invoice_date": r"invoice\s*date\s*[:#-]\s*([^\n]+)",
        "due_date": r"due\s*date\s*[:#-]\s*([^\n]+)",
        "po_number": r"\b(?:purchase\s*order|po)\s*(?:number|no\.?|#)\s*[:#-]\s*([^\n]+)",
        "currency": r"currency\s*[:#-]\s*([A-Z]{3})\b",
    }
    extracted: Dict[str, Any] = {}
    for key, pattern in labels.items():
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            val = match.group(1).strip().strip("$")
            # Strip template brackets like [INV-2026-0008] or [PO-2026-8841]
            if val.startswith("[") and val.endswith("]") and len(val) > 2:
                val = val[1:-1].strip()
            extracted[key] = val

    amount_match = re.search(
        r"(?:^|\n)\s*(?:total\s*(?:due|amount)?|amount\s*due|grand\s*total)\s*(?:\([A-Z]{3}\))?\s*[:#-]?\s*(?:USD\s*)?\$?\s*([\d,]+(?:\.\d{2})?)",
        text,
        flags=re.IGNORECASE,
    )
    if amount_match:
        extracted["total_amount"] = float(amount_match.group(1).replace(",", ""))

    def _looks_invalid(val: Any) -> bool:
        if not val or not isinstance(val, str):
            return True
        s = val.strip()
        return len(s) < 2 or s.startswith(("/", ")", "(", "[", "{")) or "supplier legal name" in s.lower()

    extraction_method = "Digital PDF (Structured Regex)"
    # If key fields are missing or look like section headers/placeholders, enrich with LLM structured extraction
    if (
        _looks_invalid(extracted.get("vendor_name"))
        or not all(extracted.get(k) for k in ("invoice_number", "total_amount", "po_number"))
    ):
        llm_data = _extract_with_llm(text=text)
        if llm_data:
            for k, v in llm_data.items():
                if v is not None and (not extracted.get(k) or (k == "vendor_name" and _looks_invalid(extracted.get(k)))):
                    if isinstance(v, str) and v.startswith("[") and v.endswith("]") and len(v) > 2:
                        v = v[1:-1].strip()
                    extracted[k] = v
            extraction_method = "Digital PDF (LLM Structured Extraction)"

    extracted.setdefault("currency", "USD")
    extracted["source_type"] = "pdf_text"
    extracted["extraction_method"] = extraction_method
    extracted["file_path"] = str(path)
    extracted["raw_text"] = text
    return _validate_invoice(extracted)


def _validate_invoice(data: Dict[str, Any]) -> Dict[str, Any]:
    """Validate normalized invoice fields from JSON or PDF."""
    missing_fields = [field for field in ("invoice_number", "vendor_name", "total_amount")
                      if data.get(field) is None or str(data.get(field)).strip() == ""]
    if missing_fields:
        return {
            "success": False,
            "error": f"Malformed invoice: Missing required field(s): {', '.join(missing_fields)}",
            "is_malformed": True,
            "file_path": data.get("file_path"),
            "partial_data": data,
            "needs_review": True,
        }
    try:
        amount = float(data["total_amount"])
        if amount <= 0:
            raise ValueError
    except (ValueError, TypeError):
        return {"success": False, "error": "Invoice total must be a positive number.", "is_malformed": True,
                "file_path": data.get("file_path"), "partial_data": data, "needs_review": True}
    return {
        "success": True,
        "is_malformed": False,
        "file_path": data.get("file_path"),
        "source_type": data.get("source_type", "json"),
        "extraction_method": data.get("extraction_method", "Structured JSON"),
        "invoice_number": str(data["invoice_number"]).strip(),
        "vendor_name": str(data["vendor_name"]).strip(),
        "vendor_tax_id": data.get("vendor_tax_id"),
        "invoice_date": data.get("invoice_date"),
        "due_date": data.get("due_date"),
        "currency": data.get("currency", "USD"),
        "total_amount": amount,
        "subtotal": data.get("subtotal"),
        "tax": data.get("tax"),
        "po_number": data.get("po_number"),
        "line_items": data.get("line_items", []),
        "notes": data.get("notes", ""),
        "raw_text": data.get("raw_text"),
        "needs_review": not bool(data.get("po_number")),
        "review_reasons": ["Purchase order reference is missing"] if not data.get("po_number") else [],
    }


def read_invoice(file_path: str) -> Dict[str, Any]:
    """Read and validate an invoice file.
    
    Args:
        file_path: Absolute or relative path to the invoice JSON file.
        
    Returns:
        Dict containing parsed invoice fields or error details if malformed.
    """
    invoice_root = Path(config.INVOICE_DIR).resolve()
    requested_path = Path(file_path)
    try:
        candidate = requested_path if requested_path.is_absolute() else invoice_root / requested_path
        try:
            resolved_path = candidate.resolve(strict=True)
        except FileNotFoundError:
            # Also accept project-root-relative paths such as invoices/example.json.
            if requested_path.is_absolute():
                raise
            resolved_path = (Path.cwd() / requested_path).resolve(strict=True)
        resolved_path.relative_to(invoice_root)
    except ValueError:
        return {
            "success": False,
            "blocked": True,
            "error": "Invoice path must point to a file inside the configured invoice directory.",
            "is_malformed": False
        }
    except FileNotFoundError:
        return {
            "success": False,
            "error": "Invoice file not found in the configured invoice directory.",
            "is_malformed": False
        }
    except OSError:
        return {
            "success": False,
            "blocked": True,
            "error": "Invoice path could not be safely resolved.",
            "is_malformed": False
        }

    if not resolved_path.is_file() or resolved_path.suffix.lower() not in {".json", ".pdf"}:
        return {
            "success": False,
            "blocked": True,
            "error": "Only JSON and PDF invoice files inside the configured invoice directory can be read.",
            "is_malformed": False
        }
    file_path = str(resolved_path)

    if resolved_path.suffix.lower() == ".pdf":
        return _read_pdf(resolved_path)

    try:
        with open(file_path, "r") as f:
            data = json.load(f)
    except json.JSONDecodeError as e:
        return {
            "success": False,
            "error": f"Invalid JSON syntax in invoice: {str(e)}",
            "is_malformed": True,
            "file_path": file_path
        }
    except Exception as e:
        return {
            "success": False,
            "error": f"Error opening invoice file: {str(e)}",
            "is_malformed": True,
            "file_path": file_path
        }

    if not isinstance(data, dict):
        return {
            "success": False,
            "error": "Malformed invoice: expected a JSON object.",
            "is_malformed": True,
            "file_path": file_path
        }

    data["file_path"] = file_path
    return _validate_invoice(data)
