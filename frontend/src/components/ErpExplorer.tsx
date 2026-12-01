import { useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, Database, Download, Plus, Search, X } from 'lucide-react';
import type { ErpState } from '../types';
import { downloadCsv, formatLocalTime } from '../utils/format';
import type { PaymentTarget } from './PaymentModal';

export type SectionKey = 'purchase_orders' | 'ledger' | 'vendors' | 'approval_events';

interface ErpExplorerProps {
  erpState: ErpState | null;
  loading: boolean;
  activeSection: SectionKey;
  onSectionChange: (section: SectionKey) => void;
  onPayNow: (target: PaymentTarget) => void;
  onRefreshData: () => Promise<void> | void;
  onShowToast: (type: 'success' | 'error', message: string) => void;
}

export function ErpExplorer({
  erpState,
  loading,
  activeSection,
  onSectionChange,
  onPayNow,
  onRefreshData,
  onShowToast,
}: ErpExplorerProps) {
  const [search, setSearch] = useState('');
  const [showAddVendor, setShowAddVendor] = useState(false);
  const [vendorName, setVendorName] = useState('');
  const [vendorTaxId, setVendorTaxId] = useState('');
  const [vendorEmail, setVendorEmail] = useState('');
  const [vendorTerms, setVendorTerms] = useState('NET30');
  const [vendorBankName, setVendorBankName] = useState('');
  const [vendorBankAccount, setVendorBankAccount] = useState('');
  const [vendorIfsc, setVendorIfsc] = useState('');
  const [vendorUpiId, setVendorUpiId] = useState('');
  const [savingVendor, setSavingVendor] = useState(false);

  const [showAddPo, setShowAddPo] = useState(false);
  const [poNumber, setPoNumber] = useState('');
  const [poVendorId, setPoVendorId] = useState<string>('');
  const [poAmount, setPoAmount] = useState('');
  const [poDesc, setPoDesc] = useState('');
  const [savingPo, setSavingPo] = useState(false);

  const handleCreateVendor = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingVendor(true);
    try {
      const res = await fetch('/api/erp/vendors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: vendorName,
          tax_id: vendorTaxId || null,
          email: vendorEmail || null,
          payment_terms: vendorTerms,
          bank_name: vendorBankName || null,
          bank_account: vendorBankAccount || null,
          ifsc_or_routing: vendorIfsc || null,
          upi_id: vendorUpiId || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowToast('error', data.detail || 'Could not create vendor.');
        return;
      }
      setVendorName('');
      setVendorTaxId('');
      setVendorEmail('');
      setVendorBankName('');
      setVendorBankAccount('');
      setVendorIfsc('');
      setVendorUpiId('');
      setShowAddVendor(false);
      await onRefreshData();
      onShowToast('success', `Vendor '${data.vendor?.name}' added to workspace.`);
    } catch {
      onShowToast('error', 'Failed to create vendor.');
    } finally {
      setSavingVendor(false);
    }
  };

  const handleToggleVendorStatus = async (vendorId: number, currentStatus: string) => {
    const nextStatus = currentStatus === 'active' ? 'suspended' : 'active';
    try {
      const res = await fetch(`/api/erp/vendors/${vendorId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowToast('error', data.detail || 'Could not update vendor status.');
        return;
      }
      await onRefreshData();
      onShowToast('success', `Vendor status updated to ${nextStatus}.`);
    } catch {
      onShowToast('error', 'Failed to update vendor status.');
    }
  };

  const handleCreatePo = async (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackVendorId = erpState?.vendors?.[0]?.id;
    const vid = Number(poVendorId || fallbackVendorId);
    if (!vid) {
      onShowToast('error', 'Create at least one vendor before creating a PO.');
      return;
    }
    setSavingPo(true);
    try {
      const res = await fetch('/api/erp/purchase-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          po_number: poNumber,
          vendor_id: vid,
          approved_amount: Number(poAmount),
          description: poDesc,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowToast('error', data.detail || 'Could not create PO.');
        return;
      }
      setPoNumber('');
      setPoAmount('');
      setPoDesc('');
      setShowAddPo(false);
      await onRefreshData();
      onShowToast('success', `Purchase Order ${data.purchase_order?.po_number} created.`);
    } catch {
      onShowToast('error', 'Failed to create purchase order.');
    } finally {
      setSavingPo(false);
    }
  };

  const sections = useMemo(() => {
    if (!erpState) return [];
    const all: Array<{ key: SectionKey; title: string; rows: Array<Record<string, unknown>> }> = [
      { key: 'purchase_orders', title: 'Purchase Orders', rows: erpState.purchase_orders },
      { key: 'ledger', title: 'AP Ledger Entries', rows: erpState.ledger },
      { key: 'vendors', title: 'Approved Vendors', rows: erpState.vendors },
      { key: 'approval_events', title: 'Approval Audit Trail', rows: erpState.approval_events },
    ];
    return all.filter((s) => s.key === activeSection);
  }, [erpState, activeSection]);

  const filterRows = (rows: Array<Record<string, unknown>>) => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      Object.values(row).some((val) => String(val ?? '').toLowerCase().includes(q))
    );
  };

  return (
    <div className="space-y-6">
      {/* Search & Section Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter vendors, PO numbers, invoices..."
            aria-label="Filter ERP records"
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:border-[#111827] focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['purchase_orders', 'Purchase Orders', erpState?.purchase_orders.length ?? 0],
              ['ledger', 'AP Ledger', erpState?.ledger.length ?? 0],
              ['vendors', 'Vendors', erpState?.vendors.length ?? 0],
              ['approval_events', 'Approval Trail', erpState?.approval_events.length ?? 0],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => onSectionChange(key)}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition ${
                activeSection === key
                  ? 'bg-[#111827] text-white'
                  : 'bg-[#F1F5F9] text-[#64748B] hover:text-[#172033]'
              }`}
            >
              <span>{label}</span>
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold ${
                  activeSection === key
                    ? 'bg-white/20 text-white'
                    : 'bg-[#E2E8F0] text-[#172033]'
                }`}
              >
                {count}
              </span>
            </button>
          ))}
        </div>
      </div>

      {loading && !erpState ? (
        <div className="space-y-4">
          {Array.from({ length: 3 }).map((_, idx) => (
            <div
              key={idx}
              className="h-40 animate-pulse rounded-xl border border-[#E2E8F0] bg-white p-4"
            />
          ))}
        </div>
      ) : !erpState ? (
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-10 text-center">
          <Database className="mx-auto h-7 w-7 text-[#CBD5E1]" />
          <p className="mt-2 text-xs text-[#64748B]">
            ERP database state is currently unavailable.
          </p>
        </div>
      ) : (
        sections.map((section) => {
          const rows = filterRows(section.rows);
          return (
            <section
              key={section.key}
              className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
                <div className="flex items-center gap-2">
                  <h2 className="text-xs font-semibold text-[#172033]">
                    {section.title}
                  </h2>
                  <span className="rounded-full bg-[#E2E8F0] px-2 py-0.5 text-[10px] font-semibold text-[#172033]">
                    {rows.length}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={rows.length === 0}
                    onClick={() => downloadCsv(`${section.key}.csv`, rows)}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#172033] hover:bg-[#F1F5F9] disabled:opacity-40"
                  >
                    <Download className="h-3 w-3 text-[#64748B]" />
                    <span>Export CSV</span>
                  </button>
                  {section.key === 'vendors' && (
                    <button
                      type="button"
                      onClick={() => setShowAddVendor((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#111827] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1F2937]"
                    >
                      {showAddVendor ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      <span>{showAddVendor ? 'Cancel' : 'Add Vendor'}</span>
                    </button>
                  )}
                  {section.key === 'purchase_orders' && (
                    <button
                      type="button"
                      onClick={() => setShowAddPo((v) => !v)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#111827] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1F2937]"
                    >
                      {showAddPo ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}
                      <span>{showAddPo ? 'Cancel' : 'Create PO'}</span>
                    </button>
                  )}
                </div>
              </div>

              {section.key === 'vendors' && showAddVendor && (
                <form
                  onSubmit={handleCreateVendor}
                  className="grid grid-cols-1 gap-2 border-b border-[#E2E8F0] bg-[#FAFAFA] p-4 sm:grid-cols-5"
                >
                  <input
                    type="text"
                    required
                    value={vendorName}
                    onChange={(e) => setVendorName(e.target.value)}
                    placeholder="Vendor Name *"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={vendorTaxId}
                    onChange={(e) => setVendorTaxId(e.target.value)}
                    placeholder="Tax ID (optional)"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <input
                    type="email"
                    value={vendorEmail}
                    onChange={(e) => setVendorEmail(e.target.value)}
                    placeholder="Billing Email"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <select
                    value={vendorTerms}
                    onChange={(e) => setVendorTerms(e.target.value)}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  >
                    <option value="NET15">NET15</option>
                    <option value="NET30">NET30</option>
                    <option value="NET45">NET45</option>
                    <option value="NET60">NET60</option>
                  </select>
                  <input
                    type="text"
                    value={vendorBankName}
                    onChange={(e) => setVendorBankName(e.target.value)}
                    placeholder="Bank Name (optional)"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={vendorBankAccount}
                    onChange={(e) => setVendorBankAccount(e.target.value)}
                    placeholder="Account No. (optional)"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={vendorIfsc}
                    onChange={(e) => setVendorIfsc(e.target.value)}
                    placeholder="IFSC / Routing (optional)"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={vendorUpiId}
                    onChange={(e) => setVendorUpiId(e.target.value)}
                    placeholder="UPI ID (e.g. name@okaxis)"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingVendor}
                    className="rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50"
                  >
                    {savingVendor ? 'Saving...' : 'Save Vendor'}
                  </button>
                </form>
              )}

              {section.key === 'purchase_orders' && showAddPo && (
                <form
                  onSubmit={handleCreatePo}
                  className="grid grid-cols-1 gap-2 border-b border-[#E2E8F0] bg-[#FAFAFA] p-4 sm:grid-cols-5"
                >
                  <input
                    type="text"
                    required
                    value={poNumber}
                    onChange={(e) => setPoNumber(e.target.value)}
                    placeholder="PO Number (e.g. PO-2026-901) *"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <select
                    value={poVendorId || String(erpState?.vendors?.[0]?.id ?? '')}
                    onChange={(e) => setPoVendorId(e.target.value)}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  >
                    {(erpState?.vendors || []).map((v) => (
                      <option key={String(v.id)} value={String(v.id)}>
                        {String(v.name)}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    min="1"
                    required
                    value={poAmount}
                    onChange={(e) => setPoAmount(e.target.value)}
                    placeholder="Approved Limit (USD) *"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <input
                    type="text"
                    value={poDesc}
                    onChange={(e) => setPoDesc(e.target.value)}
                    placeholder="Description"
                    className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs focus:border-[#111827] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingPo}
                    className="rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1F2937] disabled:opacity-50"
                  >
                    {savingPo ? 'Creating...' : 'Save PO'}
                  </button>
                </form>
              )}
              <div className="overflow-x-auto">
                {rows.length === 0 ? (
                  <p className="p-6 text-center text-xs text-[#64748B]">
                    No matching records found.
                  </p>
                ) : (
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
                      <tr>
                        {Object.keys(rows[0]).map((col) => (
                          <th key={col} className="whitespace-nowrap px-4 py-2.5 font-semibold">
                            {col}
                          </th>
                        ))}
                        {(section.key === 'ledger' || section.key === 'vendors') && (
                          <th className="whitespace-nowrap px-4 py-2.5 text-right font-semibold">
                            Action
                          </th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E8F0]">
                      {rows.map((row, idx) => {
                        const rowStatus = String(row.status || '').toLowerCase();
                        const canPay =
                          section.key === 'ledger' &&
                          (rowStatus === 'pending' || rowStatus === 'approved');
                        return (
                          <tr key={idx} className="transition hover:bg-[#F8FAFC]">
                            {Object.values(row).map((val, cIdx) => (
                              <td key={cIdx} className="px-4 py-2.5 text-[#172033]">
                                {formatLocalTime(val)}
                              </td>
                            ))}
                            {section.key === 'vendors' && (
                              <td className="whitespace-nowrap px-4 py-2.5 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleToggleVendorStatus(Number(row.id), rowStatus)}
                                  className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#172033] hover:bg-[#F1F5F9]"
                                >
                                  {rowStatus === 'active' ? 'Suspend' : 'Activate'}
                                </button>
                              </td>
                            )}
                            {section.key === 'ledger' && (
                              <td className="whitespace-nowrap px-4 py-2.5 text-right">
                                {rowStatus === 'paid' ? (
                                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#16A34A]">
                                    <CheckCircle2 className="h-3 w-3" /> Paid
                                  </span>
                                ) : canPay ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      onPayNow({
                                        ledgerId: Number(row.id),
                                        invoiceNumber: String(row.invoice_number || ''),
                                        vendorName: row.vendor_name ? String(row.vendor_name) : undefined,
                                        amount: Number(row.amount || 0),
                                        currency: String(row.currency || 'USD'),
                                        bankName: row.vendor_bank_name ? String(row.vendor_bank_name) : undefined,
                                        bankAccount: row.vendor_bank_account ? String(row.vendor_bank_account) : undefined,
                                        ifsc: row.vendor_ifsc ? String(row.vendor_ifsc) : undefined,
                                        upiId: row.vendor_upi_id ? String(row.vendor_upi_id) : undefined,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-md bg-[#111827] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1F2937]"
                                  >
                                    <CreditCard className="h-3 w-3" /> Pay Now
                                  </button>
                                ) : (
                                  <span className="text-[11px] text-[#64748B]">—</span>
                                )}
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
