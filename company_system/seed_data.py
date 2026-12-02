"""Seed the company database with realistic test data."""

import os
try:
    from company_system.db_adapter import get_connection, sync_pg_sequences
except ImportError:
    from db_adapter import get_connection, sync_pg_sequences


def seed_database(db_path: str) -> None:
    """Populate the database with sample vendors, purchase orders, and one existing ledger entry."""
    conn = get_connection(db_path)
    cursor = conn.cursor()

    # --- Default Demo Organization & User ---
    cursor.execute(
        "INSERT OR IGNORE INTO organizations (id, name, slug) VALUES (1, 'Radha Madhav Enterprises', 'radha-madhav')"
    )
    cursor.execute(
        """INSERT OR IGNORE INTO users (id, email, name, password_hash, auth_provider, org_id, role)
           VALUES (1, 'demo@radhamadhav.com', 'Demo User', NULL, 'demo', 1, 'admin')"""
    )

    # --- Vendors ---
    vendors = [
        ('Acme Corp', 'TAX-AC-2024-001', 'billing@acmecorp.com', 'NET30', 'active', 'Chase Business Banking', '4091827364', '021000021', 'acmecorp@okicici'),
        ('Globex International', 'TAX-GX-2024-002', 'invoices@globex.com', 'NET45', 'active', 'Citibank N.A.', '8812039485', '021000089', 'globex@okhdfcbank'),
        ('Initech Solutions', 'TAX-IN-2024-003', 'accounts@initech.io', 'NET30', 'active', 'Bank of America', '5520193847', '026009593', 'initech@okaxis'),
        ('Umbrella Industries', 'TAX-UI-2024-004', 'finance@umbrella.com', 'NET60', 'suspended', 'Wells Fargo', '7749201834', '121000248', None),
        ('Wayne Enterprises', 'TAX-WE-2024-005', 'ap@wayne.com', 'NET30', 'active', 'JPMorgan Chase', '9910293847', '021000021', 'wayne@okicici'),
        ('Tata Consultancy Services Ltd.', 'TAX-TCS-27AAACT', 'billing@tcs.com', 'NET30', 'active', 'State Bank of India', '30918273645', 'SBIN0000300', 'tcs@okaxis'),
        ('Mahindra Logistics Ltd.', 'TAX-MLL-27AABCM', 'ar@mahindralogistics.com', 'NET45', 'active', 'Kotak Mahindra Bank', '61928374650', 'KKBK0000958', 'mahindra@kotak'),
        ('Raymond Limited', 'TAX-RAY-27AAACR', 'invoices@raymond.in', 'NET30', 'active', 'HDFC Bank', '502000192837', 'HDFC0000060', 'raymond@okhdfcbank'),
        ('Blue Dart Express Ltd.', 'TAX-BDE-27AAACB', 'accounts@bluedart.com', 'NET30', 'suspended', 'ICICI Bank', '000405019283', 'ICIC0000004', None),
        ('Bharti Airtel Ltd.', 'TAX-AIR-27AAACB', 'enterprise@airtel.in', 'NET30', 'active', 'Axis Bank', '91802001928374', 'UTIB0000007', 'airtel@okaxis'),
        ('Lenovo India Pvt. Ltd.', 'TAX-LEN-29AABCL', 'ar@lenovo.com', 'NET30', 'active', 'Standard Chartered', '52205192837', 'SCBL0036001', 'lenovo@okicici'),
        ('Atlassian Pty Ltd.', 'TAX-ATL-99USAT1', 'billing@atlassian.com', 'NET30', 'active', 'Silicon Valley Commercial Bank', '4410293847', '121140399', 'atlassian@okicici'),
        ('Datadog Inc.', 'TAX-DDG-99USDD2', 'ar@datadoghq.com', 'NET30', 'active', 'JPMorgan Chase', '3109283746', '021000021', 'datadog@okhdfcbank'),
        ('Slack Technologies LLC', 'TAX-SLK-99USSL3', 'billing@slack.com', 'NET30', 'active', 'Wells Fargo', '6610293847', '121000248', 'slack@okaxis'),
        ('Zoom Video Communications', 'TAX-ZOM-99USZM4', 'ar@zoom.us', 'NET30', 'active', 'Citibank N.A.', '7710293847', '021000089', 'zoom@okicici'),
        ('Zoho Corporation', 'TAX-ZOH-33AAACZ', 'accounts@zohocorp.com', 'NET30', 'active', 'ICICI Bank', '000905019284', 'ICIC0000009', 'zoho@okicici'),
        ('HCL Technologies Ltd.', 'TAX-HCL-07AAACH', 'invoices@hcltech.com', 'NET45', 'active', 'HDFC Bank', '502000293847', 'HDFC0000003', 'hcl@okhdfcbank'),
        ('Hyundai Motor India Ltd.', 'TAX-HYU-33AAACH', 'fleet.ar@hyundai.co.in', 'NET30', 'active', 'State Bank of India', '33918273645', 'SBIN0000800', 'hyundai@okaxis'),
        ('Amazon Web Services', 'TAX-AWS-99USAWS', 'aws-receivables@amazon.com', 'NET30', 'active', 'Bank of America', '8810293847', '026009593', 'aws@okicici'),
        ('Dell Technologies', 'TAX-DEL-29AAACD', 'ar@dell.com', 'NET30', 'active', 'Citibank India', '5192837465', 'CITI0000002', 'dell@okhdfcbank'),
        ('Infosys Limited', 'TAX-INF-29AAACI', 'billing@infosys.com', 'NET30', 'active', 'ICICI Bank', '000205019285', 'ICIC0000002', 'infosys@okicici'),
        ('Wipro Limited', 'TAX-WIP-29AAACW', 'ar@wipro.com', 'NET30', 'active', 'HDFC Bank', '502000394857', 'HDFC0000009', 'wipro@okhdfcbank'),
        ('Snowflake Inc.', 'TAX-SNW-99USSNW', 'billing@snowflake.com', 'NET30', 'active', 'JPMorgan Chase', '2210293847', '021000021', 'snowflake@okaxis'),
        ('Cloudflare Inc.', 'TAX-CFL-99USCFL', 'billing@cloudflare.com', 'NET30', 'active', 'Silicon Valley Commercial Bank', '5510293847', '121140399', 'cloudflare@okicici'),
        ('Zamp AI Inc.', 'TAX-ZMP-99USZMP', 'receivables@zamp.ai', 'NET30', 'active', 'Silicon Valley Commercial Bank', '3301948271', '121140399', 'zamp@okicici'),
        ('Gopi Gifts', 'TAX-GG-06NITKK', 'sunculp@gopigifts.in', 'NET30', 'active', 'UNION BANK OF INDIA', '710702120004772', 'UBIN0571075', 'sunculpshukla@okaxis'),
    ]
    existing_cols = {row[1] for row in cursor.execute("PRAGMA table_info(vendors)").fetchall()}
    for col in ("bank_name", "bank_account", "ifsc_or_routing", "upi_id"):
        if col not in existing_cols:
            cursor.execute(f"ALTER TABLE vendors ADD COLUMN {col} TEXT")

    cursor.executemany(
        """INSERT OR IGNORE INTO vendors
           (name, tax_id, email, payment_terms, status, bank_name, bank_account, ifsc_or_routing, upi_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
        vendors
    )

    tax_to_id = {
        row[1]: row[0]
        for row in cursor.execute("SELECT id, tax_id FROM vendors WHERE org_id = 1 AND tax_id IS NOT NULL").fetchall()
    }
    idx_to_id = {idx + 1: tax_to_id[v[1]] for idx, v in enumerate(vendors) if v[1] in tax_to_id}

    # --- Purchase Orders ---
    purchase_orders = [
        ('PO-2024-001', 1, 'Monthly widget supply - Q4', 5000.00, 'open'),
        ('PO-2024-002', 2, 'Cloud infrastructure services', 12000.00, 'open'),
        ('PO-2024-003', 3, 'Software license renewal', 3500.00, 'open'),
        ('PO-2024-004', 1, 'Emergency parts order', 800.00, 'open'),
        ('PO-2024-005', 5, 'Security consulting engagement', 15000.00, 'open'),
        ('PO-2026-101', 6, 'Enterprise Cloud Migration & Support', 6500.00, 'open'),
        ('PO-2026-102', 7, 'Q4 Regional Fleet & Freight', 2400.00, 'open'),
        ('PO-2026-103', 8, 'Corporate Uniforms & Merchandising', 4800.00, 'open'),
        ('PO-2026-104', 9, 'Priority Air Freight', 1200.00, 'open'),
        ('PO-2026-201', 10, 'Enterprise Fiber & SIP Trunking', 2500.00, 'open'),
        ('PO-2026-202', 11, 'ThinkPad Docks & Workstations', 5000.00, 'open'),
        ('PO-2026-203', 12, 'Jira & Confluence Annual Seats', 1500.00, 'open'),
        ('PO-2026-204', 13, 'APM & Log Observability', 3000.00, 'open'),
        ('PO-2026-205', 14, 'Slack Enterprise Grid', 2000.00, 'open'),
        ('PO-2026-206', 15, 'Zoom Rooms & Webinar Licenses', 1200.00, 'open'),
        ('PO-2026-207', 16, 'Zoho People & CRM Add-ons', 2000.00, 'open'),
        ('PO-2026-208', 17, 'SAP & Cloud Managed Ops', 6000.00, 'open'),
        ('PO-2026-209', 18, 'Executive EV Fleet Lease', 4500.00, 'open'),
        ('PO-2026-210', 19, 'AWS Production Cloud Usage', 8000.00, 'open'),
        ('PO-2026-211', 20, 'PowerEdge Server Upgrade', 4000.00, 'open'),
        ('PO-2026-212', 21, 'QA Automation & Testing Services', 4000.00, 'open'),
        ('PO-2026-213', 22, 'SOC Security Monitoring', 2200.00, 'open'),
        ('PO-RME-2026-07', 25, 'Zamp AI Employee & ERP Integration', 20000.00, 'open'),
    ]
    resolved_pos = [
        (po_num, idx_to_id.get(v_idx, v_idx), desc, amt, status)
        for po_num, v_idx, desc, amt, status in purchase_orders
    ]
    cursor.executemany(
        "INSERT OR IGNORE INTO purchase_orders (po_number, vendor_id, description, approved_amount, status) VALUES (?, ?, ?, ?, ?)",
        resolved_pos
    )
    gg_row = cursor.execute("SELECT id FROM vendors WHERE org_id = 1 AND name = 'Gopi Gifts'").fetchone()
    if gg_row:
        cursor.execute(
            "INSERT OR IGNORE INTO purchase_orders (org_id, po_number, vendor_id, description, approved_amount, status) VALUES (1, 'PO-2026-GG01', ?, 'Gopi Gifts Corporate Merchandise (NIT Kurukshetra)', 500.00, 'open')",
            (gg_row[0],),
        )
        cursor.execute(
            "UPDATE purchase_orders SET vendor_id = ? WHERE org_id = 1 AND po_number = 'PO-2026-GG01'",
            (gg_row[0],),
        )

    # --- One existing ledger entry (for duplicate detection testing) ---
    seed_invoice_number = 'INV-2024-0035'
    globex_id = idx_to_id.get(2, 2)
    cursor.execute(
        """INSERT INTO ledger (invoice_number, vendor_id, po_number, amount, currency, due_date, status, notes)
           SELECT ?, ?, 'PO-2024-002', 3200.00, 'USD', '2024-11-15', 'paid', 'Cloud services - September'
           WHERE NOT EXISTS (
               SELECT 1 FROM ledger WHERE UPPER(invoice_number) = UPPER(?) AND org_id = 1
           )""",
        (seed_invoice_number, globex_id, seed_invoice_number)
    )
    cursor.execute(
        "SELECT id FROM ledger WHERE UPPER(invoice_number) = UPPER(?) AND org_id = 1 ORDER BY id LIMIT 1",
        (seed_invoice_number,)
    )
    seed_ledger_entry_id = cursor.fetchone()[0]
    cursor.execute(
        """INSERT OR IGNORE INTO processed_invoices (invoice_number, vendor_id, file_path, ledger_entry_id)
           VALUES (?, ?, 'invoices/globex_INV-2024-0035.json', ?)""",
        (seed_invoice_number, globex_id, seed_ledger_entry_id)
    )

    conn.commit()
    sync_pg_sequences(conn)
    conn.commit()
    conn.close()
    print(f"Database seeded successfully at {db_path}")


if __name__ == "__main__":
    db_path = os.path.join(os.path.dirname(__file__), "company.db")
    seed_database(db_path)
