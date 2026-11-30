"""Generate 15 realistic enterprise vendor PDFs with vector logos and varied invoice layouts.

Breakdown of the 15 generated PDFs:
- 7 Auto-Approve (<= $1,000, within PO)
- 4 Approval Required (> $1,000, within PO)
- 2 PO Overrun (exceeds PO approved_amount)
- 1 Missing PO (no PO reference)
- 1 Duplicate (INV-2024-0035, already in ledger)
"""

from pathlib import Path
from typing import Dict, List, Tuple
import pymupdf as fitz

OUT_DIR = Path(__file__).resolve().parent.parent / "invoices"
LOGO_DIR = Path(__file__).resolve().parent / "logos"


def _hex(h: str) -> Tuple[float, float, float]:
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


INVOICES: List[Dict] = [
    # --- 7 Auto-Approve (<= $1,000) ---
    {
        "filename": "airtel_INV-2026-5101.pdf",
        "vendor": "Bharti Airtel Ltd.",
        "short": "airtel",
        "color": "#E40000",
        "pattern": "corporate_grid",
        "invoice_number": "INV-2026-5101",
        "po_number": "PO-2026-201",
        "tax_id": "TAX-AIR-27AAACB",
        "date": "2026-11-05",
        "due_date": "2026-12-05",
        "address": "Airtel Center, Plot No. 16, Udyog Vihar Phase IV, Gurugram",
        "items": [
            ("Dedicated ILL 1Gbps Fiber Circuit (Nov 2026)", 1, 490.00),
            ("Enterprise SIP Trunking (60 Channels)", 1, 150.00),
        ],
        "total": 640.00,
        "notes": "Auto-approvable telecom circuit invoice",
    },
    {
        "filename": "lenovo_INV-2026-5102.pdf",
        "vendor": "Lenovo India Pvt. Ltd.",
        "short": "Lenovo",
        "color": "#E2231A",
        "pattern": "sidebar_modern",
        "invoice_number": "INV-2026-5102",
        "po_number": "PO-2026-202",
        "tax_id": "TAX-LEN-29AABCL",
        "date": "2026-11-06",
        "due_date": "2026-12-06",
        "address": "Ferns Icon, Doddenakundi, Outer Ring Road, Bengaluru",
        "items": [
            ("ThinkPad Universal USB-C Dock Gen 2", 3, 230.00),
            ("ThinkVision 24-inch Ergonomic Stand Kit", 2, 100.00),
        ],
        "total": 890.00,
        "notes": "Hardware accessories batch",
    },
    {
        "filename": "atlassian_INV-2026-5103.pdf",
        "vendor": "Atlassian Pty Ltd.",
        "short": "ATLASSIAN",
        "color": "#0052CC",
        "pattern": "saas_statement",
        "invoice_number": "INV-2026-5103",
        "po_number": "PO-2026-203",
        "tax_id": "TAX-ATL-99USAT1",
        "date": "2026-11-07",
        "due_date": "2026-12-07",
        "address": "341 George Street, Sydney NSW 2000",
        "items": [
            ("Jira Software Standard (40 Users)", 1, 310.00),
            ("Confluence Cloud Add-on Seats", 1, 170.00),
        ],
        "total": 480.00,
        "notes": "Monthly SaaS subscription",
    },
    {
        "filename": "datadog_INV-2026-5104.pdf",
        "vendor": "Datadog Inc.",
        "short": "DATADOG",
        "color": "#632CA6",
        "pattern": "dark_banner",
        "invoice_number": "INV-2026-5104",
        "po_number": "PO-2026-204",
        "tax_id": "TAX-DDG-99USDD2",
        "date": "2026-11-08",
        "due_date": "2026-12-08",
        "address": "620 8th Avenue, 45th Floor, New York, NY",
        "items": [
            ("Infrastructure & APM Hosts (15 Nodes)", 1, 510.00),
            ("Log Ingestion & Retention (100 GB)", 1, 240.00),
        ],
        "total": 750.00,
        "notes": "Observability & telemetry usage",
    },
    {
        "filename": "slack_INV-2026-5105.pdf",
        "vendor": "Slack Technologies LLC",
        "short": "slack",
        "color": "#4A154B",
        "pattern": "saas_statement",
        "invoice_number": "INV-2026-5105",
        "po_number": "PO-2026-205",
        "tax_id": "TAX-SLK-99USSL3",
        "date": "2026-11-09",
        "due_date": "2026-12-09",
        "address": "500 Howard Street, San Francisco, CA",
        "items": [
            ("Slack Business+ Workspace Seats (40)", 1, 520.00),
        ],
        "total": 520.00,
        "notes": "Collaboration workspace renewal",
    },
    {
        "filename": "zoom_INV-2026-5106.pdf",
        "vendor": "Zoom Video Communications",
        "short": "zoom",
        "color": "#2D8CFF",
        "pattern": "hardware_dispatch",
        "invoice_number": "INV-2026-5106",
        "po_number": "PO-2026-206",
        "tax_id": "TAX-ZOM-99USZM4",
        "date": "2026-11-10",
        "due_date": "2026-12-10",
        "address": "55 Almaden Blvd, Suite 600, San Jose, CA",
        "items": [
            ("Zoom Workplace Pro Licenses (15)", 1, 240.00),
            ("Zoom Rooms Connector", 1, 150.00),
        ],
        "total": 390.00,
        "notes": "Video conferencing monthly bill",
    },
    {
        "filename": "zoho_INV-2026-5107.pdf",
        "vendor": "Zoho Corporation",
        "short": "ZOHO",
        "color": "#D92228",
        "pattern": "corporate_grid",
        "invoice_number": "INV-2026-5107",
        "po_number": "PO-2026-207",
        "tax_id": "TAX-ZOH-33AAACZ",
        "date": "2026-11-11",
        "due_date": "2026-12-11",
        "address": "Estancia IT Park, Guduvanchery, Chennai",
        "items": [
            ("Zoho People Enterprise (50 Employees)", 1, 360.00),
            ("Zoho Expense Add-on", 1, 250.00),
        ],
        "total": 610.00,
        "notes": "HR & expense suite billing",
    },
    # --- 4 Need Approval (> $1,000, within PO) ---
    {
        "filename": "hcl_INV-2026-5201.pdf",
        "vendor": "HCL Technologies Ltd.",
        "short": "HCLTech",
        "color": "#006BB6",
        "pattern": "corporate_grid",
        "invoice_number": "INV-2026-5201",
        "po_number": "PO-2026-208",
        "tax_id": "TAX-HCL-07AAACH",
        "date": "2026-11-12",
        "due_date": "2026-12-27",
        "address": "Plot No. 3A, Sector 126, Noida, UP",
        "items": [
            ("SAP S/4HANA Managed Basis Support", 1, 2250.00),
            ("24x7 SRE & Cloud Incident Desk", 1, 1200.00),
        ],
        "total": 3450.00,
        "notes": "Requires manager approval (> $1,000)",
    },
    {
        "filename": "hyundai_INV-2026-5202.pdf",
        "vendor": "Hyundai Motor India Ltd.",
        "short": "HYUNDAI",
        "color": "#002C5F",
        "pattern": "hardware_dispatch",
        "invoice_number": "INV-2026-5202",
        "po_number": "PO-2026-209",
        "tax_id": "TAX-HYU-33AAACH",
        "date": "2026-11-13",
        "due_date": "2026-12-13",
        "address": "Plot C-11, City Centre, Sector 29, Gurugram",
        "items": [
            ("Executive EV Fleet Lease - IONIQ 5 (Monthly)", 2, 1250.00),
            ("Preventive Fleet Telematics & Insurance", 1, 350.00),
        ],
        "total": 2850.00,
        "notes": "Corporate mobility lease invoice",
    },
    {
        "filename": "aws_INV-2026-5203.pdf",
        "vendor": "Amazon Web Services",
        "short": "aws",
        "color": "#FF9900",
        "pattern": "dark_banner",
        "invoice_number": "INV-2026-5203",
        "po_number": "PO-2026-210",
        "tax_id": "TAX-AWS-99USAWS",
        "date": "2026-11-14",
        "due_date": "2026-12-14",
        "address": "410 Terry Ave North, Seattle, WA",
        "items": [
            ("EC2 & EKS Production Compute Clusters", 1, 2740.00),
            ("RDS PostgreSQL Multi-AZ & S3 Storage", 1, 1380.00),
        ],
        "total": 4120.00,
        "notes": "Monthly production cloud infrastructure",
    },
    {
        "filename": "dell_INV-2026-5204.pdf",
        "vendor": "Dell Technologies",
        "short": "DELL",
        "color": "#007DB8",
        "pattern": "sidebar_modern",
        "invoice_number": "INV-2026-5204",
        "po_number": "PO-2026-211",
        "tax_id": "TAX-DEL-29AAACD",
        "date": "2026-11-15",
        "due_date": "2026-12-15",
        "address": "Divyasree Greens, Koramangala, Bengaluru",
        "items": [
            ("PowerEdge R650xs Rack Server Node", 1, 1850.00),
            ("ProSupport Plus 3-Yr On-Site SLA", 1, 350.00),
        ],
        "total": 2200.00,
        "notes": "Data center hardware upgrade",
    },
    # --- 2 PO Overrun ---
    {
        "filename": "infosys_INV-2026-5301_overrun.pdf",
        "vendor": "Infosys Limited",
        "short": "Infosys",
        "color": "#007CC3",
        "pattern": "corporate_grid",
        "invoice_number": "INV-2026-5301",
        "po_number": "PO-2026-212",
        "tax_id": "TAX-INF-29AAACI",
        "date": "2026-11-16",
        "due_date": "2026-12-16",
        "address": "44 Electronics City, Hosur Road, Bengaluru",
        "items": [
            ("Automated Regression & Load Testing Sprint", 1, 4000.00),
            ("Unplanned Security Penetration Retest", 1, 1600.00),
        ],
        "total": 5600.00,
        "notes": "Exceeds PO-2026-212 approved limit ($4,000.00) by $1,600.00",
    },
    {
        "filename": "wipro_INV-2026-5302_overrun.pdf",
        "vendor": "Wipro Limited",
        "short": "wipro",
        "color": "#341F5E",
        "pattern": "sidebar_modern",
        "invoice_number": "INV-2026-5302",
        "po_number": "PO-2026-213",
        "tax_id": "TAX-WIP-29AAACW",
        "date": "2026-11-17",
        "due_date": "2026-12-17",
        "address": "Doddakannelli, Sarjapur Road, Bengaluru",
        "items": [
            ("24x7 SOC Tier-2 Threat Monitoring", 1, 2200.00),
            ("Emergency Incident Response Hours", 1, 900.00),
        ],
        "total": 3100.00,
        "notes": "Exceeds PO-2026-213 approved limit ($2,200.00) by $900.00",
    },
    # --- 1 Missing PO ---
    {
        "filename": "snowflake_INV-2026-5401_missing_po.pdf",
        "vendor": "Snowflake Inc.",
        "short": "snowflake",
        "color": "#29B5E8",
        "pattern": "saas_statement",
        "invoice_number": "INV-2026-5401",
        "po_number": None,
        "tax_id": "TAX-SNW-99USSNW",
        "date": "2026-11-18",
        "due_date": "2026-12-18",
        "address": "106 East Babcock Street, Bozeman, MT",
        "items": [
            ("Data Warehouse Compute Credits (On-Demand)", 1, 1100.00),
            ("Cross-Region Data Replication", 1, 350.00),
        ],
        "total": 1450.00,
        "notes": "Missing PO reference - should be held for AP review",
    },
    # --- 1 Duplicate (INV-2024-0035 already in ledger) ---
    {
        "filename": "cloudflare_INV-2024-0035_duplicate.pdf",
        "vendor": "Cloudflare Inc.",
        "short": "CLOUDFLARE",
        "color": "#F38020",
        "pattern": "dark_banner",
        "invoice_number": "INV-2024-0035",
        "po_number": "PO-2024-002",
        "tax_id": "TAX-CFL-99USCFL",
        "date": "2026-11-19",
        "due_date": "2026-12-19",
        "address": "101 Townsend Street, San Francisco, CA",
        "items": [
            ("Zero Trust WAF & DDoS Enterprise Edge", 1, 3200.00),
        ],
        "total": 3200.00,
        "notes": "Duplicate invoice number INV-2024-0035 test",
    },
    # --- Pre-existing Demo PDFs (upgraded with logos & modern layouts) ---
    {
        "filename": "tcs_INV-2026-4410.pdf",
        "vendor": "Tata Consultancy Services Ltd.",
        "short": "TCS",
        "color": "#0F62FE",
        "pattern": "corporate_grid",
        "invoice_number": "INV-2026-4410",
        "po_number": "PO-2026-101",
        "tax_id": "TAX-TCS-27AAACT",
        "date": "2026-11-20",
        "due_date": "2026-12-20",
        "address": "TCS House, Raveline Street, Fort, Mumbai",
        "items": [
            ("Enterprise Cloud Migration & Architecture", 1, 2688.00),
            ("24x7 Managed Platform Support (Nov 2026)", 1, 1200.00),
        ],
        "total": 3888.00,
        "notes": "Within PO-2026-101 limit ($6,500.00); requires approval (> $1,000)",
    },
    {
        "filename": "tcs_INV-2026-4415_missing_po.pdf",
        "vendor": "Tata Consultancy Services Ltd.",
        "short": "TCS",
        "color": "#0F62FE",
        "pattern": "saas_statement",
        "invoice_number": "INV-2026-4415",
        "po_number": None,
        "tax_id": "TAX-TCS-27AAACT",
        "date": "2026-11-26",
        "due_date": "2026-12-26",
        "address": "TCS House, Raveline Street, Fort, Mumbai",
        "items": [
            ("Ad-Hoc Security Patching & Audit Advisory", 1, 918.00),
        ],
        "total": 918.00,
        "notes": "Missing PO reference - held for AP review",
    },
    {
        "filename": "raymond_INV-2026-3092_overrun.pdf",
        "vendor": "Raymond Limited",
        "short": "Raymond",
        "color": "#B91C1C",
        "pattern": "hardware_dispatch",
        "invoice_number": "INV-2026-3092",
        "po_number": "PO-2026-103",
        "tax_id": "TAX-RAY-27AAACR",
        "date": "2026-11-24",
        "due_date": "2026-12-24",
        "address": "Pokhran Road No. 1, Jekegram, Thane West, Maharashtra",
        "items": [
            ("Executive Corporate Uniforms Batch (240 Sets)", 1, 4800.00),
            ("Custom Embroidery & Express Dispatch", 1, 1464.00),
        ],
        "total": 6264.00,
        "notes": "Exceeds PO-2026-103 approved limit ($4,800.00) by $1,464.00",
    },
]


def _draw_logo(page: fitz.Page, x: float, y: float, short: str, hex_color: str, dark_bg: bool = False) -> None:
    """Render the real vector SVG or PNG logo from scripts/logos/ (with fallback monogram)."""
    logo_key = short.lower().replace("hcltech", "hcl")
    svg_path = LOGO_DIR / f"{logo_key}.svg"
    png_path = LOGO_DIR / f"{logo_key}.png"
    if png_path.is_file():
        pix = fitz.Pixmap(str(png_path))
        max_w, max_h = 110.0, 30.0
        scale = min(max_w / max(pix.width, 1), max_h / max(pix.height, 1))
        draw_w = pix.width * scale
        draw_h = pix.height * scale
        target = fitz.Rect(x, y, x + draw_w, y + draw_h)
        page.insert_image(target, filename=str(png_path))
        return
    if svg_path.is_file():
        svg_bytes = svg_path.read_bytes()
        svg_doc = fitz.open(stream=svg_bytes, filetype="svg")
        pdf_bytes = svg_doc.convert_to_pdf()
        svg_doc.close()
        logo_pdf = fitz.open("pdf", pdf_bytes)
        src_rect = logo_pdf[0].rect
        wordmark_svgs = {"aws", "lenovo", "dell", "hcl", "zoho", "wipro", "tcs"}
        is_wordmark = logo_key in wordmark_svgs
        max_w, max_h = (64.0, 28.0) if is_wordmark else (34.0, 28.0)
        scale = min(max_w / max(src_rect.width, 1.0), max_h / max(src_rect.height, 1.0))
        draw_w = src_rect.width * scale
        draw_h = src_rect.height * scale
        if dark_bg:
            pill = fitz.Rect(x - 4, y - 3, x + draw_w + 4, y + draw_h + 3)
            page.draw_rect(pill, color=(1, 1, 1), fill=(1, 1, 1), radius=0.18)
        target = fitz.Rect(x, y, x + draw_w, y + draw_h)
        page.show_pdf_page(target, logo_pdf, 0)
        logo_pdf.close()
        if not is_wordmark:
            text_color = (1, 1, 1) if dark_bg else _hex("#111827")
            page.insert_text((x + draw_w + 10, y + 19), short, fontsize=15, fontname="helv", color=text_color)
        return

    c = _hex(hex_color)
    badge = fitz.Rect(x, y, x + 28, y + 28)
    page.draw_rect(badge, color=c, fill=c, radius=0.22)
    initials = short[:2].upper()
    page.insert_text(
        (x + 6, y + 19),
        initials,
        fontsize=11,
        fontname="helv",
        color=(1, 1, 1),
    )
    text_color = (1, 1, 1) if dark_bg else _hex("#111827")
    page.insert_text((x + 36, y + 19), short, fontsize=15, fontname="helv", color=text_color)


def _render_invoice_pdf(inv: Dict) -> Path:
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)  # A4
    pattern = inv["pattern"]
    accent = _hex(inv["color"])
    dark = _hex("#111827")
    muted = _hex("#64748B")
    border = _hex("#E2E8F0")
    light_bg = _hex("#F8FAFC")

    if pattern == "dark_banner":
        page.draw_rect(fitz.Rect(0, 0, 595, 115), fill=dark)
        _draw_logo(page, 44, 34, inv["short"], inv["color"], dark_bg=True)
        page.insert_text((44, 84), inv["vendor"], fontsize=10, fontname="helv", color=(0.82, 0.85, 0.90))
        page.insert_text((425, 48), "TAX INVOICE", fontsize=17, fontname="helv", color=(1, 1, 1))
        page.insert_text((425, 68), inv["invoice_number"], fontsize=10, fontname="helv", color=accent)
        y_top = 140
    elif pattern == "sidebar_modern":
        page.draw_rect(fitz.Rect(0, 0, 14, 842), fill=accent)
        _draw_logo(page, 44, 42, inv["short"], inv["color"])
        page.insert_text((44, 84), inv["address"], fontsize=8.5, fontname="helv", color=muted)
        page.insert_text((420, 52), "INVOICE", fontsize=20, fontname="helv", color=accent)
        page.draw_line((44, 108), (551, 108), color=border, width=1)
        y_top = 128
    elif pattern == "saas_statement":
        _draw_logo(page, 44, 38, inv["short"], inv["color"])
        page.insert_text((44, 78), f"Cloud & SaaS Billing Statement · {inv['vendor']}", fontsize=9, fontname="helv", color=muted)
        page.draw_rect(fitz.Rect(405, 36, 551, 78), fill=light_bg, color=border)
        page.insert_text((418, 54), "STATEMENT", fontsize=10, fontname="helv", color=muted)
        page.insert_text((418, 70), inv["invoice_number"], fontsize=10, fontname="helv", color=dark)
        page.draw_line((44, 98), (551, 98), color=accent, width=2)
        y_top = 120
    elif pattern == "hardware_dispatch":
        page.draw_rect(fitz.Rect(44, 34, 551, 98), fill=light_bg, color=border)
        _draw_logo(page, 58, 46, inv["short"], inv["color"])
        page.insert_text((58, 86), inv["address"], fontsize=8, fontname="helv", color=muted)
        page.insert_text((420, 58), "COMMERCIAL INVOICE", fontsize=10.5, fontname="helv", color=dark)
        page.insert_text((420, 74), f"Tax ID: {inv['tax_id']}", fontsize=8.5, fontname="helv", color=muted)
        y_top = 122
    else:  # corporate_grid
        _draw_logo(page, 44, 38, inv["short"], inv["color"])
        page.insert_text((44, 78), inv["address"], fontsize=8.5, fontname="helv", color=muted)
        page.insert_text((435, 52), "INVOICE", fontsize=20, fontname="helv", color=dark)
        page.draw_line((44, 102), (551, 102), color=border, width=1.2)
        y_top = 124

    # Metadata box (clean single-column labeled fields so PDF text extraction never merges columns)
    meta_rect = fitz.Rect(44, y_top, 551, y_top + 132)
    page.draw_rect(meta_rect, fill=light_bg, color=border)

    fields = [
        ("Vendor:", inv["vendor"]),
        ("Invoice Number:", inv["invoice_number"]),
        ("PO Number:", inv["po_number"]) if inv["po_number"] else ("Billing Type:", "On-Demand (No PO)"),
        ("Invoice Date:", inv["date"]),
        ("Due Date:", inv["due_date"]),
        ("Tax ID:", f"{inv['tax_id']}   |   Currency: USD   |   Bill To: Radha Madhav Enterprises"),
    ]
    for idx, (label, val) in enumerate(fields):
        fy = y_top + 20 + idx * 19
        page.insert_text((58, fy), label, fontsize=9, fontname="helv", color=muted)
        page.insert_text((160, fy), val, fontsize=9.5, fontname="helv", color=dark)

    # Line items table
    table_y = y_top + 150
    page.draw_rect(fitz.Rect(44, table_y, 551, table_y + 24), fill=dark)
    page.insert_text((56, table_y + 15), "DESCRIPTION", fontsize=8.5, fontname="helv", color=(1, 1, 1))
    page.insert_text((350, table_y + 15), "QTY", fontsize=8.5, fontname="helv", color=(1, 1, 1))
    page.insert_text((405, table_y + 15), "UNIT PRICE", fontsize=8.5, fontname="helv", color=(1, 1, 1))
    page.insert_text((488, table_y + 15), "AMOUNT", fontsize=8.5, fontname="helv", color=(1, 1, 1))

    row_y = table_y + 24
    for idx, (desc, qty, unit_price) in enumerate(inv["items"]):
        line_total = qty * unit_price
        row_rect = fitz.Rect(44, row_y, 551, row_y + 28)
        if idx % 2 == 1:
            page.draw_rect(row_rect, fill=light_bg)
        page.draw_line((44, row_y + 28), (551, row_y + 28), color=border, width=0.6)
        page.insert_text((56, row_y + 18), desc, fontsize=9.5, fontname="helv", color=dark)
        page.insert_text((354, row_y + 18), str(qty), fontsize=9.5, fontname="helv", color=dark)
        page.insert_text((405, row_y + 18), f"${unit_price:,.2f}", fontsize=9.5, fontname="helv", color=dark)
        page.insert_text((484, row_y + 18), f"${line_total:,.2f}", fontsize=9.5, fontname="helv", color=dark)
        row_y += 28

    # Totals summary
    sum_y = row_y + 24
    page.draw_rect(fitz.Rect(330, sum_y, 551, sum_y + 72), fill=light_bg, color=border)
    page.insert_text((344, sum_y + 22), "Subtotal:", fontsize=9.5, fontname="helv", color=muted)
    page.insert_text((476, sum_y + 22), f"${inv['total']:,.2f}", fontsize=9.5, fontname="helv", color=dark)
    page.insert_text((344, sum_y + 40), "Tax (0%):", fontsize=9.5, fontname="helv", color=muted)
    page.insert_text((476, sum_y + 40), "$0.00", fontsize=9.5, fontname="helv", color=dark)
    page.draw_line((342, sum_y + 48), (539, sum_y + 48), color=border, width=0.8)
    page.insert_text((344, sum_y + 64), "Total Amount:", fontsize=10.5, fontname="helv", color=dark)
    page.insert_text((466, sum_y + 64), f"${inv['total']:,.2f} USD", fontsize=10.5, fontname="helv", color=accent)

    # Notes & footer
    page.insert_text((44, sum_y + 115), f"Notes: {inv['notes']}", fontsize=8.5, fontname="helv", color=muted)
    page.draw_line((44, 780), (551, 780), color=border, width=0.6)
    page.insert_text(
        (44, 796),
        f"Generated Enterprise AP Fixture · {inv['vendor']} · {inv['invoice_number']}",
        fontsize=8,
        fontname="helv",
        color=muted,
    )

    out_path = OUT_DIR / inv["filename"]
    doc.save(str(out_path))
    doc.close()
    return out_path


def main() -> None:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for inv in INVOICES:
        path = _render_invoice_pdf(inv)
        print(f"Generated {path.name} ({inv['vendor']}, ${inv['total']:,.2f}, pattern={inv['pattern']})")


if __name__ == "__main__":
    main()
