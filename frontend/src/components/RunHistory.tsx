import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  FileText,
  History,
  PanelLeft,
  Search,
  X,
  XCircle,
} from 'lucide-react';
import type { InvoiceFile, ProcessRunRecord } from '../types';
import { formatCurrency, formatLocalTime, downloadCsv } from '../utils/format';
import { AuditReportView } from './AuditReportView';
import type { PaymentTarget } from './PaymentModal';

interface RunHistoryProps {
  runs: ProcessRunRecord[];
  ledgerEntries: Array<Record<string, unknown>>;
  invoices?: InvoiceFile[];
  loading: boolean;
  error: string | null;
  onPayNow: (target: PaymentTarget) => void;
}

function extractRunFilename(task: string, invoices: InvoiceFile[] = []): string | null {
  if (!task) return null;
  const lower = task.toLowerCase();
  const sorted = [...invoices].sort((a, b) => b.filename.length - a.filename.length);
  for (const inv of sorted) {
    if (lower.includes(inv.filename.toLowerCase())) {
      return inv.filename;
    }
  }
  const m = task.match(/([^\s/\\]+\.(?:pdf|json|png|jpe?g|webp))/i);
  return m ? m[1] : null;
}

type StatusFilter = 'ALL' | 'APPROVED' | 'REVIEW' | 'BLOCKED';
type SortField = 'date' | 'amount';

function RunStatusPill({ status }: { status: string }) {
  const s = status.toUpperCase();
  if (s === 'COMPLETED' || s.includes('APPROVED')) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#16A34A] ring-1 ring-emerald-600/20">
        <CheckCircle2 className="h-3 w-3" /> {status}
      </span>
    );
  }
  if (s.includes('DUPLICATE') || s.includes('REJECTED') || s.includes('FAILED') || s.includes('MALFORMED')) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#DC2626] ring-1 ring-red-600/20">
        <XCircle className="h-3 w-3" /> {status}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#475569] ring-1 ring-slate-300">
      <AlertTriangle className="h-3 w-3 text-[#64748B]" /> {status}
    </span>
  );
}

export function RunHistory({
  runs,
  ledgerEntries,
  invoices = [],
  loading,
  error,
  onPayNow,
}: RunHistoryProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortField, setSortField] = useState<SortField>('date');
  const [sortAsc, setSortAsc] = useState(false);
  const [selectedRun, setSelectedRun] = useState<ProcessRunRecord | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [showPdf, setShowPdf] = useState(false);

  useEffect(() => {
    if (!selectedRun) return;
    setCopiedReport(false);
    setShowPdf(false);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedRun(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedRun]);

  const getRunLedgerMeta = (r: ProcessRunRecord) => {
    const matchingLedger = r.invoice_number
      ? ledgerEntries.find(
          (l) =>
            String(l.invoice_number || '').toUpperCase() === r.invoice_number!.toUpperCase()
        )
      : undefined;
    const ledgerStatus = String(matchingLedger?.status || '').toLowerCase();
    const isPostedRun =
      r.status === 'COMPLETED' &&
      (r.decision === 'Approved & Posted' || r.decision === 'Approved & Entered');
    const canPay =
      Boolean(
        isPostedRun &&
          matchingLedger &&
          (ledgerStatus === 'pending' || ledgerStatus === 'approved')
      );
    return { matchingLedger, ledgerStatus, isPostedRun, canPay };
  };

  const kpis = useMemo(() => {
    const total = runs.length;
    const approved = runs.filter((r) => r.status === 'COMPLETED').length;
    const held = total - approved;
    const volume = runs
      .filter((r) => r.status === 'COMPLETED' && typeof r.amount === 'number')
      .reduce((acc, r) => acc + (r.amount || 0), 0);
    const timed = runs.filter((r) => typeof r.duration_sec === 'number' && (r.duration_sec || 0) > 0);
    const avgSec =
      timed.length > 0
        ? timed.reduce((acc, r) => acc + (r.duration_sec || 0), 0) / timed.length
        : null;
    const totalAgentSec = timed.reduce((acc, r) => acc + (r.duration_sec || 0), 0);
    const savedMinutes = Math.max(0, Math.round(total * 10 - totalAgentSec / 60));
    const savedLabel =
      savedMinutes >= 60
        ? `${(savedMinutes / 60).toFixed(1)}h`
        : `${savedMinutes}m`;
    return { total, approved, held, volume, avgSec, savedLabel };
  }, [runs]);

  const filteredRuns = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = runs.filter((r) => {
      if (statusFilter === 'APPROVED' && r.status !== 'COMPLETED') return false;
      if (statusFilter === 'REVIEW' && r.status !== 'REVIEW_REQUIRED') return false;
      if (
        statusFilter === 'BLOCKED' &&
        !['DUPLICATE_BLOCKED', 'APPROVAL_REJECTED', 'MALFORMED_BLOCKED', 'FAILED'].includes(
          r.status
        )
      ) {
        return false;
      }
      if (!q) return true;
      return (
        String(r.id).includes(q) ||
        (r.invoice_number || '').toLowerCase().includes(q) ||
        (r.vendor_name || '').toLowerCase().includes(q) ||
        (r.decision || '').toLowerCase().includes(q) ||
        (r.reason || '').toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      if (sortField === 'amount') {
        const diff = (a.amount || 0) - (b.amount || 0);
        return sortAsc ? diff : -diff;
      }
      const diff = a.id - b.id;
      return sortAsc ? diff : -diff;
    });
  }, [runs, search, statusFilter, sortField, sortAsc]);

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortAsc((v) => !v);
    } else {
      setSortField(field);
      setSortAsc(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* KPI Summary */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-[#64748B]">Total Runs</p>
          <p className="mt-1 text-2xl font-semibold text-[#172033]">{kpis.total}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-[#64748B]">Approved &amp; Posted</p>
          <p className="mt-1 text-2xl font-semibold text-[#16A34A]">{kpis.approved}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-[#64748B]">Held / Blocked</p>
          <p className="mt-1 text-2xl font-semibold text-[#475569]">{kpis.held}</p>
        </div>
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-[#64748B]">Approved Volume</p>
          <p className="mt-1 text-2xl font-semibold text-[#172033]">
            {formatCurrency(kpis.volume)}
          </p>
        </div>
        <div className="col-span-2 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:col-span-1">
          <p className="text-xs font-medium text-[#64748B]">Congrats, You Saved!</p>
          <p className="mt-1 text-2xl font-semibold text-[#16A34A]">
            ~{kpis.savedLabel}
          </p>
          <p className="mt-0.5 text-[11px] text-[#64748B]">
            {kpis.avgSec != null
              ? `Avg ${kpis.avgSec.toFixed(1)}s vs ~10m manual`
              : 'vs ~10m manual / invoice'}
          </p>
        </div>
      </div>

      {/* Filters & Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-white p-3.5 shadow-xs">
        <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by invoice #, vendor, or decision..."
            aria-label="Search run history"
            className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:border-[#111827] focus:bg-white"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['ALL', 'All'],
              ['APPROVED', 'Approved'],
              ['REVIEW', 'Review Required'],
              ['BLOCKED', 'Blocked / Failed'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setStatusFilter(id)}
              className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition ${
                statusFilter === id
                  ? 'bg-[#111827] text-white'
                  : 'bg-[#F1F5F9] text-[#64748B] hover:text-[#172033]'
              }`}
            >
              {label}
            </button>
          ))}
          <button
            type="button"
            disabled={filteredRuns.length === 0}
            onClick={() =>
              downloadCsv(
                'run_history.csv',
                filteredRuns.map((r) => ({
                  id: r.id,
                  invoice_number: r.invoice_number,
                  vendor_name: r.vendor_name,
                  amount: r.amount,
                  status: r.status,
                  decision: r.decision,
                  reason: r.reason,
                  created_at: r.created_at,
                })),
              )
            }
            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#172033] transition hover:bg-[#F8FAFC] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5 text-[#64748B]" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-[#DC2626]">
          {error}
        </div>
      )}

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#64748B]">
              <tr>
                <th className="px-4 py-3 font-semibold">Run ID</th>
                <th className="px-4 py-3 font-semibold">Invoice Number</th>
                <th className="px-4 py-3 font-semibold">Vendor</th>
                <th className="px-4 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('amount')}
                    className="inline-flex items-center gap-1 hover:text-[#172033]"
                  >
                    Amount <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 font-semibold">Decision</th>
                <th className="px-4 py-3 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleSort('date')}
                    className="inline-flex items-center gap-1 hover:text-[#172033]"
                  >
                    Execution Date <ArrowUpDown className="h-3 w-3" />
                  </button>
                </th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0]">
              {loading ? (
                Array.from({ length: 4 }).map((_, i) => (
                  <tr key={i} className="animate-pulse">
                    <td colSpan={7} className="px-4 py-4">
                      <div className="h-4 w-full rounded bg-[#F1F5F9]" />
                    </td>
                  </tr>
                ))
              ) : filteredRuns.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-12 text-center">
                    <History className="mx-auto h-7 w-7 text-[#CBD5E1]" />
                    <p className="mt-2 text-xs font-medium text-[#64748B]">
                      {runs.length === 0
                        ? 'No invoice runs recorded yet. Process an invoice in Live Run to see history.'
                        : 'No runs match the current search or filter.'}
                    </p>
                  </td>
                </tr>
              ) : (
                filteredRuns.map((r) => {
                  const { matchingLedger, ledgerStatus, isPostedRun, canPay } =
                    getRunLedgerMeta(r);
                  const isSelected = selectedRun?.id === r.id;

                  return (
                    <tr
                      key={r.id}
                      className={`transition hover:bg-[#F8FAFC] ${
                        isSelected ? 'bg-[#F1F5F9]/70' : ''
                      }`}
                    >
                      <td className="px-4 py-3 font-mono text-[11px] text-[#64748B]">#{r.id}</td>
                      <td className="px-4 py-3 font-medium text-[#172033]">
                        {r.invoice_number || '—'}
                      </td>
                      <td className="px-4 py-3 text-[#172033]">{r.vendor_name || '—'}</td>
                      <td className="px-4 py-3 font-medium text-[#172033]">
                        {formatCurrency(r.amount)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col items-start gap-1">
                          <RunStatusPill status={r.status} />
                          <span className="text-[11px] text-[#64748B]">{r.decision}</span>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[#64748B]">
                        {formatLocalTime(r.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isPostedRun && ledgerStatus === 'paid' && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#16A34A]">
                              <CheckCircle2 className="h-3 w-3" /> Paid
                            </span>
                          )}
                          {canPay && matchingLedger && (
                            <button
                              type="button"
                              onClick={() =>
                                onPayNow({
                                  ledgerId: Number(matchingLedger.id),
                                  invoiceNumber: r.invoice_number || '',
                                  vendorName: r.vendor_name || undefined,
                                  amount: Number(matchingLedger.amount ?? r.amount ?? 0),
                                  currency: String(matchingLedger.currency || 'USD'),
                                  bankName: matchingLedger.vendor_bank_name ? String(matchingLedger.vendor_bank_name) : undefined,
                                  bankAccount: matchingLedger.vendor_bank_account ? String(matchingLedger.vendor_bank_account) : undefined,
                                  ifsc: matchingLedger.vendor_ifsc ? String(matchingLedger.vendor_ifsc) : undefined,
                                  upiId: matchingLedger.vendor_upi_id ? String(matchingLedger.vendor_upi_id) : undefined,
                                })
                              }
                              className="inline-flex items-center gap-1 rounded-md bg-[#111827] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#1F2937]"
                            >
                              <CreditCard className="h-3 w-3" /> Pay Now
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSelectedRun(r)}
                            className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#172033] hover:bg-[#F1F5F9]"
                          >
                            <Eye className="h-3 w-3" /> Details
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right-Side Slide-Over Audit Drawer (expands left for Split-View PDF Preview) */}
      {selectedRun &&
        createPortal(
          (() => {
        const { matchingLedger, ledgerStatus, isPostedRun, canPay } =
          getRunLedgerMeta(selectedRun);
        const reportText =
          selectedRun.report || selectedRun.reason || 'No detailed report recorded.';
        const runFilename = extractRunFilename(selectedRun.task, invoices);
        const fileUrl = runFilename
          ? `/api/invoices/file/${encodeURIComponent(runFilename)}`
          : null;
        const isImage = runFilename ? /\.(png|jpe?g|webp)$/i.test(runFilename) : false;

        return (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="run-drawer-title"
            className="backdrop-fade-in fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
            onClick={() => setSelectedRun(null)}
          >
            <div
              className={`drawer-slide-in flex h-full w-full flex-col border-l border-[#E2E8F0] bg-white shadow-2xl transition-all duration-200 ${
                showPdf && fileUrl ? 'max-w-6xl' : 'max-w-2xl'
              }`}
              onClick={(e) => e.stopPropagation()}
            >
              {/* Sticky Drawer Header */}
              <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] px-6 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] font-semibold text-[#475569]">
                      Run #{selectedRun.id}
                    </span>
                    <RunStatusPill status={selectedRun.status} />
                  </div>
                  <h3
                    id="run-drawer-title"
                    className="mt-1.5 truncate text-base font-semibold text-[#172033]"
                  >
                    {selectedRun.invoice_number
                      ? `Invoice ${selectedRun.invoice_number}`
                      : 'Audit Report'}
                    {selectedRun.vendor_name ? ` · ${selectedRun.vendor_name}` : ''}
                  </h3>
                </div>
                <div className="flex shrink-0 items-center gap-1.5">
                  {fileUrl && (
                    <button
                      type="button"
                      onClick={() => setShowPdf((v) => !v)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition ${
                        showPdf
                          ? 'border-[#111827] bg-[#111827] text-white'
                          : 'border-[#E2E8F0] bg-white text-[#172033] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <PanelLeft className="h-3.5 w-3.5" />
                      <span>{showPdf ? 'Hide Invoice' : 'View Invoice'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(reportText);
                        setCopiedReport(true);
                        setTimeout(() => setCopiedReport(false), 1800);
                      } catch {
                        // ignore clipboard errors
                      }
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#475569] transition hover:bg-[#F8FAFC] hover:text-[#172033]"
                  >
                    {copiedReport ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#16A34A]" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRun(null)}
                    aria-label="Close audit report"
                    className="rounded-md p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#172033]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {/* Split Body: Optional Left Document Preview + Right Audit Report */}
              <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
                {showPdf && fileUrl && runFilename && (
                  <div className="flex min-h-[300px] flex-col border-b border-[#E2E8F0] bg-[#F8FAFC] lg:w-1/2 lg:border-b-0 lg:border-r">
                    <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-2.5">
                      <span className="truncate font-mono text-[11px] font-medium text-[#475569]">
                        {runFilename}
                      </span>
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#475569] hover:text-[#172033]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open</span>
                      </a>
                    </div>
                    <div className="flex-1 overflow-auto p-2">
                      {isImage ? (
                        <img
                          src={fileUrl}
                          alt={runFilename}
                          className="mx-auto max-h-full rounded border border-[#E2E8F0] object-contain"
                        />
                      ) : (
                        <iframe
                          src={fileUrl}
                          title={runFilename}
                          className="h-full min-h-[360px] w-full rounded border border-[#E2E8F0] bg-white"
                        />
                      )}
                    </div>
                  </div>
                )}

                <div
                  className={`flex min-h-0 flex-1 flex-col ${
                    showPdf && fileUrl ? 'lg:w-1/2' : 'w-full'
                  }`}
                >
                  {/* At-a-Glance Summary Strip */}
                  <div className="border-b border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3.5">
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                          Invoice #
                        </p>
                        <p className="mt-0.5 truncate text-xs font-semibold text-[#172033]">
                          {selectedRun.invoice_number || '—'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                          Vendor
                        </p>
                        <p className="mt-0.5 truncate text-xs font-semibold text-[#172033]">
                          {selectedRun.vendor_name || '—'}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                          Amount
                        </p>
                        <p className="mt-0.5 truncate text-xs font-semibold text-[#172033]">
                          {formatCurrency(selectedRun.amount)}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2">
                        <p className="text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                          Processed
                        </p>
                        <p className="mt-0.5 truncate text-xs font-medium text-[#172033]">
                          {formatLocalTime(selectedRun.created_at)}
                        </p>
                      </div>
                    </div>

                    {(selectedRun.decision || selectedRun.reason) && (
                      <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs">
                        <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                        <div className="min-w-0">
                          <span className="font-semibold text-[#172033]">
                            {selectedRun.decision || 'Decision'}:
                          </span>{' '}
                          <span className="text-[#475569]">
                            {selectedRun.reason || selectedRun.task}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Scrollable Detailed Report */}
                  <div className="flex-1 overflow-y-auto px-6 py-4">
                    <p className="mb-2.5 text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Full Audit Report
                    </p>
                    <AuditReportView markdown={reportText} />
                  </div>
                </div>
              </div>

              {/* Sticky Drawer Footer */}
              <div className="flex items-center justify-between gap-3 border-t border-[#E2E8F0] bg-[#F8FAFC] px-6 py-3">
                <p className="truncate text-[11px] text-[#64748B]">{selectedRun.task}</p>
                <div className="flex shrink-0 items-center gap-2">
                  {isPostedRun && ledgerStatus === 'paid' && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-[#16A34A]">
                      <CheckCircle2 className="h-3 w-3" /> Paid
                    </span>
                  )}
                  {canPay && matchingLedger && (
                    <button
                      type="button"
                      onClick={() => {
                        const target: PaymentTarget = {
                          ledgerId: Number(matchingLedger.id),
                          invoiceNumber: selectedRun.invoice_number || '',
                          vendorName: selectedRun.vendor_name || undefined,
                          amount: Number(matchingLedger.amount ?? selectedRun.amount ?? 0),
                          currency: String(matchingLedger.currency || 'USD'),
                          bankName: matchingLedger.vendor_bank_name ? String(matchingLedger.vendor_bank_name) : undefined,
                          bankAccount: matchingLedger.vendor_bank_account ? String(matchingLedger.vendor_bank_account) : undefined,
                          ifsc: matchingLedger.vendor_ifsc ? String(matchingLedger.vendor_ifsc) : undefined,
                          upiId: matchingLedger.vendor_upi_id ? String(matchingLedger.vendor_upi_id) : undefined,
                        };
                        setSelectedRun(null);
                        onPayNow(target);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#1F2937]"
                    >
                      <CreditCard className="h-3.5 w-3.5" /> Pay Now
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedRun(null)}
                    className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#172033] transition hover:bg-[#F1F5F9]"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })(),
          document.body,
        )}
    </div>
  );
}
