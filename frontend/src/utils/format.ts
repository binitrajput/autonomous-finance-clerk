export function formatLocalTime(val: unknown): string {
  if (val === null || val === undefined) return '—';
  const str = String(val);
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(str)) {
    const d = new Date(str.replace(' ', 'T') + 'Z');
    if (!Number.isNaN(d.getTime())) {
      return d.toLocaleString(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    }
  }
  return str;
}

export function formatCurrency(amount: number | null | undefined, currency = 'USD'): string {
  if (amount === null || amount === undefined || Number.isNaN(Number(amount))) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

export const TOOL_META: Record<string, { label: string; description: string }> = {
  search_invoices: {
    label: 'Locate Invoice File',
    description: 'Searches the configured intake directory for the target invoice document.',
  },
  read_invoice: {
    label: 'Extract & Validate Invoice PDF',
    description: 'Extracts vendor, invoice number, PO reference, and totals via text or Vision OCR.',
  },
  check_duplicate: {
    label: 'Check Duplicate Invoices',
    description: 'Verifies whether this invoice number has already been processed in the AP ledger.',
  },
  query_database: {
    label: 'Verify Vendor & PO Balance',
    description: 'Cross-references vendor status and purchase order limits in the ERP database.',
  },
  request_user_approval: {
    label: 'Human Approval Gate',
    description: 'Requests human authorization when the invoice exceeds the policy threshold.',
  },
  insert_ledger_entry: {
    label: 'Post Entry to AP Ledger',
    description: 'Writes the approved payable transaction into the ERP ledger.',
  },
  verify_ledger_entry: {
    label: 'Verify Ledger State',
    description: 'Confirms the posted ledger record matches the validated invoice.',
  },
};

export interface SampleInvoicePreset {
  file: string;
  vendor: string;
  scenario: string;
  description: string;
  amount: string;
}

export const SAMPLE_INVOICES: SampleInvoicePreset[] = [
  {
    file: 'tcs_INV-2026-4410.pdf',
    vendor: 'Tata Consultancy Services Ltd.',
    scenario: 'Happy Path',
    description: 'Matches PO-2026-101 ($6,500 limit)',
    amount: '$3,888.00',
  },
  {
    file: 'mahindra_INV-2026-8821_scanned.pdf',
    vendor: 'Mahindra Logistics Ltd.',
    scenario: 'Scanned PDF',
    description: 'Image-only scan · Vision OCR',
    amount: '$1,944.00',
  },
  {
    file: 'raymond_INV-2026-3092_overrun.pdf',
    vendor: 'Raymond Limited',
    scenario: 'PO Overrun',
    description: 'Exceeds PO-2026-103 ($4,800 limit)',
    amount: '$6,264.00',
  },
  {
    file: 'tcs_INV-2026-4415_missing_po.pdf',
    vendor: 'Tata Consultancy Services Ltd.',
    scenario: 'Missing PO',
    description: 'No PO reference · AP Review hold',
    amount: '$918.00',
  },
];
