"""Generate realistic formatted B2B vendor invoice PDFs for PS-1 live demos."""

from pathlib import Path
import pymupdf as fitz


def _build_invoice_pdf(
    output_path: Path,
    vendor_name: str,
    vendor_address: str,
    vendor_email: str,
    vendor_tax_id: str,
    invoice_number: str,
    invoice_date: str,
    due_date: str,
    po_number: str | None,
    line_items: list[tuple[str, int, float]],
    tax_rate: float = 0.08,
    notes: str = "",
    as_scanned_image: bool = False,
) -> None:
    doc = fitz.open()
    page = doc.new_page(width=612, height=792)

    # Header band
    page.draw_rect(fitz.Rect(0, 0, 612, 95), color=(0.09, 0.13, 0.22), fill=(0.09, 0.13, 0.22))
    page.insert_text((44, 42), vendor_name, fontsize=18, color=(1, 1, 1), fontname="helv")
    page.insert_text((44, 62), f"{vendor_address}  |  {vendor_email}", fontsize=9, color=(0.82, 0.86, 0.92))
    page.insert_text((44, 76), f"Tax ID: {vendor_tax_id}", fontsize=9, color=(0.82, 0.86, 0.92))
    page.insert_text((470, 50), "INVOICE", fontsize=20, color=(1, 1, 1), fontname="helv")

    # Bill To & Invoice Metadata
    page.insert_text((44, 130), "BILL TO", fontsize=9, color=(0.45, 0.50, 0.58))
    page.insert_text((44, 146), "Radha Madhav Enterprises", fontsize=11, color=(0.1, 0.12, 0.16))
    page.insert_text((44, 162), "450 Market Street, Suite 1400", fontsize=9.5, color=(0.3, 0.35, 0.42))
    page.insert_text((44, 176), "San Francisco, CA 94105", fontsize=9.5, color=(0.3, 0.35, 0.42))

    meta_x = 365
    page.draw_rect(fitz.Rect(meta_x - 12, 115, 568, 210), color=(0.86, 0.88, 0.92), fill=(0.97, 0.98, 0.99))
    page.insert_text((meta_x, 134), f"Invoice Number: {invoice_number}", fontsize=10, color=(0.1, 0.12, 0.16))
    page.insert_text((meta_x, 152), f"Invoice Date: {invoice_date}", fontsize=10, color=(0.25, 0.30, 0.36))
    page.insert_text((meta_x, 170), f"Due Date: {due_date}", fontsize=10, color=(0.25, 0.30, 0.36))
    if po_number:
        page.insert_text((meta_x, 188), f"PO Number: {po_number}", fontsize=10, color=(0.1, 0.12, 0.16))
    else:
        page.insert_text((meta_x, 188), "Project Code: Internal-Eng", fontsize=10, color=(0.65, 0.25, 0.15))

    # Table Header
    y = 245
    page.draw_rect(fitz.Rect(44, y, 568, y + 24), color=(0.92, 0.94, 0.96), fill=(0.92, 0.94, 0.96))
    page.insert_text((52, y + 16), "Description", fontsize=9.5, color=(0.2, 0.24, 0.3))
    page.insert_text((350, y + 16), "Qty", fontsize=9.5, color=(0.2, 0.24, 0.3))
    page.insert_text((410, y + 16), "Unit Price", fontsize=9.5, color=(0.2, 0.24, 0.3))
    page.insert_text((498, y + 16), "Amount", fontsize=9.5, color=(0.2, 0.24, 0.3))

    y += 38
    subtotal = 0.0
    for desc, qty, unit_price in line_items:
        amt = qty * unit_price
        subtotal += amt
        page.insert_text((52, y), desc, fontsize=10, color=(0.15, 0.18, 0.22))
        page.insert_text((352, y), str(qty), fontsize=10, color=(0.25, 0.30, 0.36))
        page.insert_text((410, y), f"${unit_price:,.2f}", fontsize=10, color=(0.25, 0.30, 0.36))
        page.insert_text((498, y), f"${amt:,.2f}", fontsize=10, color=(0.15, 0.18, 0.22))
        page.draw_line(fitz.Point(44, y + 8), fitz.Point(568, y + 8), color=(0.91, 0.93, 0.95))
        y += 26

    tax_amount = round(subtotal * tax_rate, 2)
    total_amount = round(subtotal + tax_amount, 2)

    # Totals box
    y += 18
    page.insert_text((400, y), f"Subtotal: ${subtotal:,.2f}", fontsize=10, color=(0.25, 0.30, 0.36))
    page.insert_text((400, y + 18), f"Tax ({int(tax_rate * 100)}%): ${tax_amount:,.2f}", fontsize=10, color=(0.25, 0.30, 0.36))
    page.draw_rect(fitz.Rect(390, y + 28, 568, y + 54), color=(0.09, 0.13, 0.22), fill=(0.09, 0.13, 0.22))
    page.insert_text((400, y + 45), f"Total Due: ${total_amount:,.2f}", fontsize=11.5, color=(1, 1, 1))

    if notes:
        page.insert_text((44, y + 85), f"Vendor: {vendor_name}", fontsize=9.5, color=(0.25, 0.30, 0.36))
        page.insert_text((44, y + 101), f"Notes & Remittance: {notes}", fontsize=9, color=(0.25, 0.30, 0.36))

    page.insert_text((44, 745), f"Thank you for your business. Please remit payment to {vendor_name}.", fontsize=8.5, color=(0.5, 0.55, 0.62))

    if as_scanned_image:
        pix = page.get_pixmap(dpi=150)
        scan_doc = fitz.open()
        scan_page = scan_doc.new_page(width=612, height=792)
        scan_page.insert_image(scan_page.rect, pixmap=pix)
        scan_doc.save(str(output_path))
        scan_doc.close()
    else:
        doc.save(str(output_path))
    doc.close()


def main() -> None:
    inv_dir = Path(__file__).resolve().parent.parent / "invoices"
    inv_dir.mkdir(parents=True, exist_ok=True)

    # 1. Happy Path (Tata Consultancy Services Ltd., $3,888.00 <= PO-2026-101 $6,500.00)
    _build_invoice_pdf(
        inv_dir / "tcs_INV-2026-4410.pdf",
        vendor_name="Tata Consultancy Services Ltd.",
        vendor_address="TCS House, Raveline Street, Fort, Mumbai 400001",
        vendor_email="billing@tcs.com",
        vendor_tax_id="TAX-TCS-27AAACT",
        invoice_number="INV-2026-4410",
        invoice_date="2026-11-20",
        due_date="2026-12-20",
        po_number="PO-2026-101",
        line_items=[
            ("Enterprise Cloud Migration (Prod - Nov)", 1, 2400.00),
            ("24x7 Managed SRE Support (500 hrs)", 1, 1200.00),
        ],
        notes="Terms: NET30. Wire Ref: HDFC-0000240 | Account: ****4819",
    )

    # 2. Scanned / Image-Only PDF (Mahindra Logistics Ltd., $1,944.00 <= PO-2026-102 $2,400.00)
    _build_invoice_pdf(
        inv_dir / "mahindra_INV-2026-8821_scanned.pdf",
        vendor_name="Mahindra Logistics Ltd.",
        vendor_address="Arena Space, Jogeshwari-Vikhroli Link Rd, Mumbai 400060",
        vendor_email="ar@mahindralogistics.com",
        vendor_tax_id="TAX-MLL-27AABCM",
        invoice_number="INV-2026-8821",
        invoice_date="2026-11-22",
        due_date="2027-01-06",
        po_number="PO-2026-102",
        line_items=[
            ("Regional Fleet Linehaul (West Zone)", 4, 380.00),
            ("Warehouse Cross-Docking & Fuel Surcharge", 1, 280.00),
        ],
        notes="Scanned copy from carrier portal. Terms: NET45.",
        as_scanned_image=True,
    )

    # 3. PO Overrun (Raymond Limited, $6,264.00 > PO-2026-103 $4,800.00)
    _build_invoice_pdf(
        inv_dir / "raymond_INV-2026-3092_overrun.pdf",
        vendor_name="Raymond Limited",
        vendor_address="Pokhran Road No. 1, Jekegram, Thane 400606",
        vendor_email="invoices@raymond.in",
        vendor_tax_id="TAX-RAY-27AAACR",
        invoice_number="INV-2026-3092",
        invoice_date="2026-11-24",
        due_date="2026-12-24",
        po_number="PO-2026-103",
        line_items=[
            ("Corporate Uniforms Batch (300 units)", 1, 4500.00),
            ("Express Tailoring & Rush Dispatch", 1, 1300.00),
        ],
        notes="Includes unapproved rush dispatch surcharge.",
    )

    # 4. Missing PO Reference (Tata Consultancy Services Ltd., $918.00)
    _build_invoice_pdf(
        inv_dir / "tcs_INV-2026-4415_missing_po.pdf",
        vendor_name="Tata Consultancy Services Ltd.",
        vendor_address="TCS House, Raveline Street, Fort, Mumbai 400001",
        vendor_email="billing@tcs.com",
        vendor_tax_id="TAX-TCS-27AAACT",
        invoice_number="INV-2026-4415",
        invoice_date="2026-11-26",
        due_date="2026-12-26",
        po_number=None,
        line_items=[
            ("Ad-hoc AI Sandbox Consulting (Nov)", 1, 850.00),
        ],
        notes="Requested by Engineering; direct approval required.",
    )

    print("Generated 4 realistic B2B invoice PDFs in", inv_dir)


if __name__ == "__main__":
    main()
