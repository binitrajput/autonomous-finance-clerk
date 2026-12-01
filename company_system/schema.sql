-- Autonomous Finance Clerk: Multi-Tenant Company Database Schema
-- Simulates an internal ERP / Accounting system with Organization Isolation

CREATE TABLE IF NOT EXISTS organizations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    password_hash TEXT,
    auth_provider TEXT NOT NULL DEFAULT 'local',
    avatar_url TEXT,
    org_id INTEGER NOT NULL REFERENCES organizations(id),
    role TEXT NOT NULL DEFAULT 'admin',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS vendors (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL DEFAULT 1 REFERENCES organizations(id),
    name TEXT NOT NULL,
    tax_id TEXT,
    email TEXT,
    payment_terms TEXT DEFAULT 'NET30',
    status TEXT DEFAULT 'active' CHECK(status IN ('active', 'suspended', 'blacklisted')),
    bank_name TEXT,
    bank_account TEXT,
    ifsc_or_routing TEXT,
    upi_id TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(org_id, tax_id)
);

CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL DEFAULT 1 REFERENCES organizations(id),
    po_number TEXT NOT NULL,
    vendor_id INTEGER REFERENCES vendors(id),
    description TEXT,
    approved_amount REAL NOT NULL,
    status TEXT DEFAULT 'open' CHECK(status IN ('open', 'fulfilled', 'cancelled')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(org_id, po_number)
);

CREATE TABLE IF NOT EXISTS ledger (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL DEFAULT 1 REFERENCES organizations(id),
    invoice_number TEXT NOT NULL,
    vendor_id INTEGER REFERENCES vendors(id),
    po_number TEXT,
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'USD',
    due_date TEXT,
    status TEXT DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'paid', 'rejected')),
    entered_by TEXT DEFAULT 'ai-clerk',
    entered_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notes TEXT
);

-- The same vendor invoice must not be posted twice within an organization, even if requests race.
CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_vendor_invoice_unique
    ON ledger(org_id, vendor_id, UPPER(invoice_number));

CREATE TABLE IF NOT EXISTS processed_invoices (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL DEFAULT 1 REFERENCES organizations(id),
    invoice_number TEXT NOT NULL,
    vendor_id INTEGER REFERENCES vendors(id),
    file_path TEXT,
    processed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    ledger_entry_id INTEGER REFERENCES ledger(id),
    UNIQUE(org_id, invoice_number)
);

-- Durable record of human approval decisions for high-value actions.
CREATE TABLE IF NOT EXISTS approval_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL DEFAULT 1 REFERENCES organizations(id),
    invoice_number TEXT NOT NULL,
    amount REAL NOT NULL,
    decision TEXT NOT NULL CHECK(decision IN ('approved', 'rejected')),
    decision_source TEXT NOT NULL,
    context_json TEXT NOT NULL DEFAULT '{}',
    decided_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Durable case-study run history, including safe holds and failed validations.
CREATE TABLE IF NOT EXISTS process_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    org_id INTEGER NOT NULL DEFAULT 1 REFERENCES organizations(id),
    task TEXT NOT NULL,
    invoice_number TEXT,
    vendor_name TEXT,
    amount REAL,
    status TEXT NOT NULL,
    decision TEXT NOT NULL,
    reason TEXT,
    report TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
