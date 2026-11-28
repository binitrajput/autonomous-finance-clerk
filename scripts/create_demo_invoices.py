"""Create deterministic, selectable-text PDF fixtures using only Python stdlib."""

from pathlib import Path


ROOT = Path(__file__).resolve().parents[1] / "invoices"


def make_pdf(filename: str, lines: list[str]) -> None:
    def escape(value: str) -> str:
        return value.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")

    commands = ["BT", "/F1 12 Tf", "50 790 Td", "16 TL"]
    for index, line in enumerate(lines):
        if index:
            commands.append("T*")
        commands.append(f"({escape(line)}) Tj")
    commands.append("ET")
    stream = "\n".join(commands).encode("ascii")
    objects = [
        b"<< /Type /Catalog /Pages 2 0 R >>",
        b"<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        b"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        b"<< /Length " + str(len(stream)).encode() + b" >>\nstream\n" + stream + b"\nendstream",
        b"<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ]
    pdf = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for number, obj in enumerate(objects, start=1):
        offsets.append(len(pdf))
        pdf.extend(f"{number} 0 obj\n".encode() + obj + b"\nendobj\n")
    xref_offset = len(pdf)
    pdf.extend(f"xref\n0 {len(offsets)}\n".encode())
    pdf.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode())
    pdf.extend(
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_offset}\n%%EOF\n".encode()
    )
    (ROOT / filename).write_bytes(pdf)


if __name__ == "__main__":
    ROOT.mkdir(exist_ok=True)
    make_pdf("demo_happy_path.pdf", [
        "ACME CORP", "INVOICE", "Vendor: Acme Corp", "Invoice Number: DEMO-AC-1001",
        "Invoice Date: 2026-11-01", "Due Date: 2026-12-01", "Purchase Order: PO-2024-001",
        "Currency: USD", "Subtotal: 4,000.00", "Tax: 250.00", "Total Due: $4,250.00",
        "Description: Q4 widget supply",
    ])
    make_pdf("demo_po_overrun.pdf", [
        "ACME CORP", "INVOICE", "Vendor: Acme Corp", "Invoice Number: DEMO-AC-1002",
        "Invoice Date: 2026-11-03", "Purchase Order: PO-2024-004", "Currency: USD",
        "Total Due: $1,050.00", "Description: Emergency parts order",
    ])
    make_pdf("demo_missing_po.pdf", [
        "GLOBEX INTERNATIONAL", "INVOICE", "Vendor: Globex International",
        "Invoice Number: DEMO-GX-1003", "Invoice Date: 2026-11-04", "Currency: USD",
        "Total Due: $802.50", "Description: Cloud infrastructure services",
    ])
    make_pdf("demo_duplicate.pdf", [
        "GLOBEX INTERNATIONAL", "INVOICE", "Vendor: Globex International",
        "Invoice Number: INV-2024-0035", "Invoice Date: 2024-10-15", "Purchase Order: PO-2024-002",
        "Currency: USD", "Total Due: $3,200.00", "Description: Cloud services - September",
    ])
