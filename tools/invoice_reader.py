"""Invoice reader tool to extract and validate invoice details from files."""

import base64
import json
import os
from pathlib import Path
import re
from typing import Dict, Any, List, Optional
import config
from tools.database import get_current_org_id
from tools.supabase_storage import ensure_local_org_invoice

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

    for attempt in range(2):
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
            if not isinstance(parsed, dict):
                return None
            usage = getattr(resp, "usage", None)
            if usage is not None:
                p_tok = int((usage.get("prompt_tokens") if isinstance(usage, dict) else getattr(usage, "prompt_tokens", 0)) or 0)
                c_tok = int((usage.get("completion_tokens") if isinstance(usage, dict) else getattr(usage, "completion_tokens", 0)) or 0)
                t_tok = int((usage.get("total_tokens") if isinstance(usage, dict) else getattr(usage, "total_tokens", 0)) or (p_tok + c_tok))
                parsed["_llm_usage"] = {
                    "prompt_tokens": p_tok,
                    "completion_tokens": c_tok,
                    "total_tokens": t_tok,
                    "llm_calls": 1,
                }
            return parsed
        except Exception as exc:
            if attempt == 0:
                import time
                err_txt = str(exc).lower()
                is_rl = "429" in err_txt or "rate limit" in err_txt or "ratelimit" in type(exc).__name__.lower()
                time.sleep(2.0 if is_rl else 0.8)
                continue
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


_OCR_ENGINE = None


def _get_ocr_engine():
    global _OCR_ENGINE
    if _OCR_ENGINE is None:
        from rapidocr_onnxruntime import RapidOCR
        _OCR_ENGINE = RapidOCR()
    return _OCR_ENGINE


def _ocr_pdf_pages(path: Path, max_pages: int = 2) -> str:
    """Run local RapidOCR on rendered PDF pages when selectable text is absent."""
    try:
        import pymupdf as fitz
        ocr = _get_ocr_engine()
        doc = fitz.open(str(path))
        lines: List[str] = []
        for idx in range(min(len(doc), max_pages)):
            pix = doc[idx].get_pixmap(dpi=150)
            result, _ = ocr(pix.tobytes("png"))
            if result:
                for item in result:
                    if len(item) >= 2 and item[1]:
                        lines.append(str(item[1]))
        doc.close()
        return "\n".join(lines)
    except Exception:
        return ""


def _parse_text_invoice(
    text: str, path: Path, is_scanned: bool = False, source_label: str = "Digital PDF"
) -> Dict[str, Any]:
    """Parse extracted text (from PDF or OCR) into normalized invoice fields."""
    labels = {
        "invoice_number": r"(?:invoice\s*(?:number|no\.?|#)|invoice\s*id)\s*[:#-]\s*([^\n]+)",
        "vendor_name": r"(?:^|\n)\s*(?:vendor|wendor|supplier|bill\s*from|remit\s*to|payable\s*to)\s*[:#-]\s*([^\n]+)",
        "invoice_date": r"invoice\s*date\s*[:#-]\s*([^\n]+)",
        "due_date": r"due\s*date\s*[:#-]\s*([^\n]+)",
        "po_number": r"(?:\b(?:purchase\s*order|po)\s*(?:number|no\.?|#)\s*[:#-]\s*|\b(?:purchase\s*order|po)\s*[:#]\s*)\[?([A-Z0-9][A-Z0-9._/-]{2,})\]?|\b(PO-[A-Z0-9][A-Z0-9-]{2,})\b",
        "currency": r"currency\s*[:#-]\s*([A-Z]{3})\b",
    }
    extracted: Dict[str, Any] = {}
    for key, pattern in labels.items():
        match = re.search(pattern, text, flags=re.IGNORECASE)
        if match:
            raw_val = next((g for g in match.groups() if g), "")
            val = raw_val.strip().strip("$")
            if val.startswith("[") and val.endswith("]") and len(val) > 2:
                val = val[1:-1].strip()
            extracted[key] = val

    if not extracted.get("invoice_number"):
        inv_fallback = re.search(r"\b(INV[-_][A-Z0-9-]{4,})\b", text, flags=re.IGNORECASE)
        if inv_fallback:
            extracted["invoice_number"] = inv_fallback.group(1).strip()

    if not extracted.get("vendor_name"):
        remit_match = re.search(
            r"\b(?:remit\s*to|payable\s*to)\s*[:#-]\s*([^\n([]+)",
            text,
            flags=re.IGNORECASE,
        )
        if remit_match:
            extracted["vendor_name"] = remit_match.group(1).strip().rstrip(",.")
    if not extracted.get("vendor_name"):
        from_bill_match = re.search(
            r"\bFROM\s+BILL\s+TO\s*\n([^\n]+)",
            text,
            flags=re.IGNORECASE,
        )
        if from_bill_match:
            line = from_bill_match.group(1).strip()
            co_match = re.match(
                r"^(.*?\b(?:Inc\.?|LLC|Ltd\.?|Pvt\.?\s*Ltd\.?|Corp\.?|Corporation|Limited|Solutions(?:\s*,\s*Inc\.?)?))\b",
                line,
                flags=re.IGNORECASE,
            )
            extracted["vendor_name"] = (co_match.group(1) if co_match else line).strip()
    if not extracted.get("vendor_name"):
        payable_match = re.search(
            r"(?:checks\s+should\s+be\s+made\s+payable\s+to|authorized\s+signatory,\s*)\s*([A-Za-z0-9 &.,-]+?)(?:,|\n|$)",
            text,
            flags=re.IGNORECASE,
        )
        if payable_match:
            extracted["vendor_name"] = payable_match.group(1).strip()

    amount_match = re.search(
        r"\b(?:total\s*(?:due|amount)|amount\s*due|grand\s*total|invoice\s*amount)\s*(?:\([A-Z]{3}\))?\s*[:#-]?\s*(?:(?:USD|INR|Rs\.?)\s*)?[\$\u20B9]\s*([\d,]+(?:\.\d{2})?)",
        text,
        flags=re.IGNORECASE,
    )
    if not amount_match:
        amount_match = re.search(
            r"(?:^|\n)\s*(?:total\s*(?:due|amount)?|amount\s*due|grand\s*total|invoice\s*amount)\s*(?:\([A-Z]{3}\))?\s*[:#-]?\s*(?:(?:USD|INR|Rs\.?)\s*)?[\$\u20B9]?\s*([\d,]+(?:\.\d{2})?)",
            text,
            flags=re.IGNORECASE,
        )
    if amount_match:
        extracted["total_amount"] = float(amount_match.group(1).replace(",", ""))
    if not extracted.get("currency"):
        if re.search(r"(\u20B9|\bINR\b|\bRs\.?\s*\d)", text, flags=re.IGNORECASE):
            extracted["currency"] = "INR"

    def _looks_invalid(val: Any) -> bool:
        if not val or not isinstance(val, str):
            return True
        s = val.strip()
        return len(s) < 2 or s.startswith(("/", ")", "(", "[", "{")) or "supplier legal name" in s.lower()

    extraction_method = f"{source_label} (RapidOCR)" if is_scanned else f"{source_label} (Structured Regex)"
    if (
        _looks_invalid(extracted.get("vendor_name"))
        or not all(extracted.get(k) for k in ("invoice_number", "total_amount", "po_number"))
    ):
        llm_data = _extract_with_llm(text=text)
        if llm_data:
            llm_usage = llm_data.pop("_llm_usage", None)
            if llm_usage:
                extracted["llm_usage"] = llm_usage
            for k, v in llm_data.items():
                if v is not None and (not extracted.get(k) or (k == "vendor_name" and _looks_invalid(extracted.get(k)))):
                    if isinstance(v, str) and v.startswith("[") and v.endswith("]") and len(v) > 2:
                        v = v[1:-1].strip()
                    extracted[k] = v
            extraction_method = (
                f"{source_label} (RapidOCR + LLM)"
                if is_scanned
                else f"{source_label} (LLM Structured Extraction)"
            )

    extracted.setdefault("currency", "USD")
    extracted["source_type"] = "pdf_ocr" if is_scanned else "pdf_text"
    extracted["extraction_method"] = extraction_method
    extracted["file_path"] = str(path)
    extracted["raw_text"] = text
    return _validate_invoice(extracted)


def _read_image(path: Path) -> Dict[str, Any]:
    """Extract structured invoice fields from a camera/scanned image (.png/.jpg/.webp)."""
    img_bytes = path.read_bytes()
    has_vision_key = any(os.getenv(k) for k in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"))
    if has_vision_key:
        b64 = base64.b64encode(img_bytes).decode("ascii")
        vision_data = _extract_with_llm(image_b64_list=[b64])
        if vision_data:
            llm_usage = vision_data.pop("_llm_usage", None)
            if llm_usage:
                vision_data["llm_usage"] = llm_usage
            vision_data.setdefault("currency", "USD")
            vision_data["source_type"] = "image_vision_ocr"
            vision_data["extraction_method"] = "Image (Multimodal Vision OCR)"
            vision_data["file_path"] = str(path)
            return _validate_invoice(vision_data)

    try:
        ocr = _get_ocr_engine()
        result, _ = ocr(img_bytes)
        lines = [str(item[1]) for item in (result or []) if len(item) >= 2 and item[1]]
        text = "\n".join(lines)
    except Exception as exc:
        return {"success": False, "is_malformed": True, "needs_review": True, "error": f"Image OCR failed: {exc}", "file_path": str(path)}

    if not text.strip():
        return {
            "success": False,
            "is_malformed": True,
            "needs_review": True,
            "source_type": "image_unreadable",
            "extraction_method": "Image (OCR unreadable)",
            "error": "No readable text found in the uploaded image; manual AP review is required.",
            "file_path": str(path),
        }
    return _parse_text_invoice(text, path, is_scanned=True, source_label="Camera/Scan Image")


def _read_pdf(path: Path) -> Dict[str, Any]:
    """Hybrid PDF invoice extraction: digital text, Vision OCR, and local RapidOCR."""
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

    is_scanned = False
    if not text.strip():
        is_scanned = True
        has_vision_key = any(os.getenv(k) for k in ("GEMINI_API_KEY", "GOOGLE_API_KEY", "OPENAI_API_KEY", "ANTHROPIC_API_KEY"))
        if has_vision_key:
            images_b64 = _render_pdf_pages_b64(path)
            if images_b64:
                vision_data = _extract_with_llm(image_b64_list=images_b64)
                if vision_data:
                    vision_data.setdefault("currency", "USD")
                    vision_data["source_type"] = "pdf_vision_ocr"
                    vision_data["extraction_method"] = "Scanned PDF (Multimodal Vision OCR)"
                    vision_data["file_path"] = str(path)
                    return _validate_invoice(vision_data)

        text = _ocr_pdf_pages(path)
        if not text.strip():
            return {
                "success": False,
                "is_malformed": True,
                "needs_review": True,
                "source_type": "pdf_scan_unreadable",
                "extraction_method": "Scanned PDF (OCR unreadable)",
                "error": "No text could be extracted from this scanned PDF; manual AP review is required.",
                "file_path": str(path),
            }

    return _parse_text_invoice(text, path, is_scanned=is_scanned, source_label="Scanned PDF" if is_scanned else "Digital PDF")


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
    base_root = Path(config.INVOICE_DIR).resolve()
    org_id = get_current_org_id()
    if org_id > 1 and not Path(file_path).is_absolute():
        ensure_local_org_invoice(org_id, os.path.basename(file_path))
    invoice_root = base_root if org_id == 1 else (base_root / f"org_{org_id}").resolve()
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

    if not resolved_path.is_file() or resolved_path.suffix.lower() not in {".json", ".pdf", ".png", ".jpg", ".jpeg", ".webp"}:
        return {
            "success": False,
            "blocked": True,
            "error": "Only JSON, PDF, and image (.png, .jpg, .jpeg, .webp) invoice files inside the configured invoice directory can be read.",
            "is_malformed": False
        }
    file_path = str(resolved_path)

    suffix = resolved_path.suffix.lower()
    if suffix == ".pdf":
        return _read_pdf(resolved_path)
    if suffix in {".png", ".jpg", ".jpeg", ".webp"}:
        return _read_image(resolved_path)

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
