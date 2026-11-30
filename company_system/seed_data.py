"""Seed the company database with realistic test data."""

import sqlite3
import os


def seed_database(db_path: str) -> None:
    """Populate the database with sample vendors, purchase orders, and one existing ledger entry."""
    conn = sqlite3.connect(db_path)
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
        ('Acme Corp', 'TAX-AC-2024-001', 'billing@acmecorp.com', 'NET30', 'active'),
        ('Globex International', 'TAX-GX-2024-002', 'invoices@globex.com', 'NET45', 'active'),
        ('Initech Solutions', 'TAX-IN-2024-003', 'accounts@initech.io', 'NET30', 'active'),
        ('Umbrella Industries', 'TAX-UI-2024-004', 'finance@umbrella.com', 'NET60', 'suspended'),
        ('Wayne Enterprises', 'TAX-WE-2024-005', 'ap@wayne.com', 'NET30', 'active'),
        ('Tata Consultancy Services Ltd.', 'TAX-TCS-27AAACT', 'billing@tcs.com', 'NET30', 'active'),
        ('Mahindra Logistics Ltd.', 'TAX-MLL-27AABCM', 'ar@mahindralogistics.com', 'NET45', 'active'),
        ('Raymond Limited', 'TAX-RAY-27AAACR', 'invoices@raymond.in', 'NET30', 'active'),
        ('Blue Dart Express Ltd.', 'TAX-BDE-27AAACB', 'accounts@bluedart.com', 'NET30', 'suspended'),
        ('Bharti Airtel Ltd.', 'TAX-AIR-27AAACB', 'enterprise@airtel.in', 'NET30', 'active'),
        ('Lenovo India Pvt. Ltd.', 'TAX-LEN-29AABCL', 'ar@lenovo.com', 'NET30', 'active'),
        ('Atlassian Pty Ltd.', 'TAX-ATL-99USAT1', 'billing@atlassian.com', 'NET30', 'active'),
        ('Datadog Inc.', 'TAX-DDG-99USDD2', 'ar@datadoghq.com', 'NET30', 'active'),
        ('Slack Technologies LLC', 'TAX-SLK-99USSL3', 'billing@slack.com', 'NET30', 'active'),
        ('Zoom Video Communications', 'TAX-ZOM-99USZM4', 'ar@zoom.us', 'NET30', 'active'),
        ('Zoho Corporation', 'TAX-ZOH-33AAACZ', 'accounts@zohocorp.com', 'NET30', 'active'),
        ('HCL Technologies Ltd.', 'TAX-HCL-07AAACH', 'invoices@hcltech.com', 'NET45', 'active'),
        ('Hyundai Motor India Ltd.', 'TAX-HYU-33AAACH', 'fleet.ar@hyundai.co.in', 'NET30', 'active'),
        ('Amazon Web Services', 'TAX-AWS-99USAWS', 'aws-receivables@amazon.com', 'NET30', 'active'),
        ('Dell Technologies', 'TAX-DEL-29AAACD', 'ar@dell.com', 'NET30', 'active'),
        ('Infosys Limited', 'TAX-INF-29AAACI', 'billing@infosys.com', 'NET30', 'active'),
        ('Wipro Limited', 'TAX-WIP-29AAACW', 'ar@wipro.com', 'NET30', 'active'),
        ('Snowflake Inc.', 'TAX-SNW-99USSNW', 'billing@snowflake.com', 'NET30', 'active'),
        ('Cloudflare Inc.', 'TAX-CFL-99USCFL', 'billing@cloudflare.com', 'NET30', 'active'),
        ('Zamp AI Inc.', 'TAX-ZMP-99USZMP', 'receivables@zamp.ai', 'NET30', 'active'),
    ]
    cursor.executemany(
        "INSERT OR IGNORE INTO vendors (name, tax_id, email, payment_terms, status) VALUES (?, ?, ?, ?, ?)",
        vendors
    )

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
    cursor.executemany(
        "INSERT OR IGNORE INTO purchase_orders (po_number, vendor_id, description, approved_amount, status) VALUES (?, ?, ?, ?, ?)",
        purchase_orders
    )

    # --- One existing ledger entry (for duplicate detection testing) ---
    seed_invoice_number = 'INV-2024-0035'
    cursor.execute(
        """INSERT INTO ledger (invoice_number, vendor_id, po_number, amount, currency, due_date, status, notes)
           SELECT ?, 2, 'PO-2024-002', 3200.00, 'USD', '2024-11-15', 'paid', 'Cloud services - September'
           WHERE NOT EXISTS (
               SELECT 1 FROM ledger WHERE UPPER(invoice_number) = UPPER(?)
           )""",
        (seed_invoice_number, seed_invoice_number)
    )
    cursor.execute(
        "SELECT id FROM ledger WHERE UPPER(invoice_number) = UPPER(?) ORDER BY id LIMIT 1",
        (seed_invoice_number,)
    )
    seed_ledger_entry_id = cursor.fetchone()[0]
    cursor.execute(
        """INSERT OR IGNORE INTO processed_invoices (invoice_number, vendor_id, file_path, ledger_entry_id)
           VALUES (?, 2, 'invoices/globex_INV-2024-0035.json', ?)""",
        (seed_invoice_number, seed_ledger_entry_id)
    )

    conn.commit()
    conn.close()
    print(f"Database seeded successfully at {db_path}")


if __name__ == "__main__":
    db_path = os.path.join(os.path.dirname(__file__), "company.db")
    seed_database(db_path)
