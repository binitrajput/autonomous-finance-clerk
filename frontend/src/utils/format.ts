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

export function downloadCsv(filename: string, rows: Array<Record<string, unknown>>): void {
  if (!rows.length) return;
  const headers = Object.keys(rows[0]);
  const escapeCell = (val: unknown) => {
    const s = val === null || val === undefined ? '' : String(val);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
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
    file: 'zamp_ZMP-2026-1094.pdf',
    vendor: 'Zamp AI',
    scenario: 'Happy Path (Zamp)',
    description: 'Zamp · PO-RME-2026-07',
    amount: '$16,108',
  },
  {
    file: 'gopi_gifts_INV-2026-0001.pdf',
    vendor: 'Gopi Gifts',
    scenario: '₹1 UPI Demo',
    description: 'Gopi Gifts · PO-2026-GG01',
    amount: '₹1.00',
  },
  {
    file: 'tcs_INV-2026-4410.pdf',
    vendor: 'TCS',
    scenario: 'Happy Path',
    description: 'TCS · PO-2026-101',
    amount: '$3,888',
  },
  {
    file: 'mahindra_INV-2026-8821_scanned.pdf',
    vendor: 'Mahindra',
    scenario: 'Scanned PDF',
    description: 'Mahindra · Vision/OCR',
    amount: '$1,944',
  },
  {
    file: 'raymond_INV-2026-3092_overrun.pdf',
    vendor: 'Raymond',
    scenario: 'PO Overrun',
    description: 'Raymond · Over $4.8k PO',
    amount: '$6,264',
  },
  {
    file: 'tcs_INV-2026-4415_missing_po.pdf',
    vendor: 'TCS',
    scenario: 'Missing PO',
    description: 'TCS · Held for Review',
    amount: '$918',
  },
];
