import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  ExternalLink,
  Eye,
  FileText,
  Layers,
  Loader2,
  Play,
  Search,
  ShieldAlert,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type { InvoiceFile, TokenUsage } from '../types';

export interface BatchItem {
  item_id: string;
  filename: string;
  status: string;
  decision: string;
  reason?: string | null;
  invoice_number?: string | null;
  vendor_name?: string | null;
  amount?: number | null;
  currency?: string | null;
  po_number?: string | null;
  ledger_entry_id?: number | null;
  token_usage?: TokenUsage | null;
  duration_sec?: number | null;
  started_at_ts?: number | null;
}

export interface BatchRecord {
  batch_id: string;
  created_at: string;
  completed: boolean;
  elapsed_seconds?: number | null;
  counts: {
    total: number;
    queued: number;
    processing: number;
    waiting_for_approval: number;
    completed: number;
    blocked_or_failed: number;
  };
  token_usage?: TokenUsage;
  items: BatchItem[];
}

interface BatchQueuePanelProps {
  invoices: InvoiceFile[];
  threshold: number;
  autoApprove: boolean;
  modelName?: string;
  agentMode?: 'hybrid' | 'react';
  showTokenUsage: boolean;
  onRefreshData: () => Promise<void> | void;
  onShowToast: (type: 'success' | 'error', message: string) => void;
}

function statusBadge(status: string) {
  switch (status) {
    case 'COMPLETED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-[#16A34A] ring-1 ring-emerald-200">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </span>
      );
    case 'WAITING_FOR_APPROVAL':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#475569] ring-1 ring-slate-200">
          <ShieldAlert className="h-3 w-3 text-[#64748B]" />
          Waiting Approval
        </span>
      );
    case 'PROCESSING':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#172033] ring-1 ring-slate-200">
          <Loader2 className="h-3 w-3 animate-spin" />
          Processing
        </span>
      );
    case 'QUEUED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-[#64748B] ring-1 ring-slate-200">
          <Clock className="h-3 w-3" />
          Queued
        </span>
      );
    case 'REVIEW_REQUIRED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#475569] ring-1 ring-slate-200">
          <AlertTriangle className="h-3 w-3 text-[#64748B]" />
          Review Required
        </span>
      );
    case 'DUPLICATE_BLOCKED':
    case 'MALFORMED_BLOCKED':
    case 'APPROVAL_REJECTED':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#475569] ring-1 ring-slate-200">
          <AlertTriangle className="h-3 w-3 text-[#64748B]" />
          {status
            .toLowerCase()
            .replace(/_/g, ' ')
            .replace(/\b\w/g, (c) => c.toUpperCase())}
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-[#475569] ring-1 ring-slate-200">
          <XCircle className="h-3 w-3 text-[#64748B]" />
          {status}
        </span>
      );
  }
}

let cachedBatches: BatchRecord[] = [];

export function BatchQueuePanel({
  invoices,
  threshold,
  autoApprove,
  modelName,
  agentMode = 'hybrid',
  showTokenUsage,
  onRefreshData,
  onShowToast,
}: BatchQueuePanelProps) {
  const [selectedFiles, setSelectedFiles] = useState<string[]>([]);
  const [invoiceSearch, setInvoiceSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'ALL' | 'PDF' | 'JSON'>('ALL');

  const filteredInvoices = useMemo(() => {
    const q = invoiceSearch.trim().toLowerCase();
    return invoices.filter((inv) => {
      const ext = inv.type.toUpperCase();
      if (typeFilter === 'PDF' && ext !== 'PDF') return false;
      if (typeFilter === 'JSON' && ext !== 'JSON') return false;
      if (q && !inv.filename.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [invoices, invoiceSearch, typeFilter]);
  const [batches, setBatches] = useState<BatchRecord[]>(() => cachedBatches);
  useEffect(() => {
    cachedBatches = batches;
  }, [batches]);
  const [starting, setStarting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [showBatchTokens, setShowBatchTokens] = useState(false);
  const [previewFile, setPreviewFile] = useState<string | null>(null);
  const [expandedBatches, setExpandedBatches] = useState<Record<string, boolean>>({});
  const [nowSec, setNowSec] = useState<number>(() => Date.now() / 1000);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const batchCardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const hasActiveProcessing = batches.some(
    (b) => b.counts.queued > 0 || b.counts.processing > 0
  );

  useEffect(() => {
    if (!hasActiveProcessing) return;
    setNowSec(Date.now() / 1000);
    const id = window.setInterval(() => {
      setNowSec(Date.now() / 1000);
    }, 500);
    return () => window.clearInterval(id);
  }, [hasActiveProcessing]);

  useEffect(() => {
    if (!previewFile) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewFile(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [previewFile]);

  const fetchBatches = useCallback(async () => {
    try {
      const res = await fetch('/api/batches');
      if (!res.ok) return;
      const data = await res.json();
      setBatches(data.batches || []);
    } catch {
      // Ignore transient poll errors
    }
  }, []);

  useEffect(() => {
    fetchBatches();
  }, [fetchBatches]);

  const hasActiveBatch = batches.some((b) => !b.completed);

  useEffect(() => {
    if (!hasActiveBatch) return;
    const id = window.setInterval(() => {
      fetchBatches();
    }, 1200);
    return () => {
      window.clearInterval(id);
      onRefreshData();
    };
  }, [hasActiveBatch, fetchBatches, onRefreshData]);

  const toggleFile = (filename: string) => {
    setSelectedFiles((prev) =>
      prev.includes(filename) ? prev.filter((f) => f !== filename) : [...prev, filename],
    );
  };

  const handleBatchUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const form = new FormData();
      Array.from(files).forEach((f) => form.append('files', f));
      const res = await fetch('/api/invoices/upload-batch', {
        method: 'POST',
        body: form,
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowToast('error', data.detail || 'Batch upload failed.');
        return;
      }
      const uploadedNames: string[] = data.filenames || [];
      setSelectedFiles((prev) => Array.from(new Set([...prev, ...uploadedNames])));
      await onRefreshData();
      onShowToast('success', `Uploaded ${uploadedNames.length} invoice(s) and added to selection.`);
    } catch {
      onShowToast('error', 'Failed to upload batch files.');
    } finally {
      setUploading(false);
    }
  };

  const handleStartBatch = async () => {
    if (selectedFiles.length === 0) return;
    setStarting(true);
    try {
      const res = await fetch('/api/batch/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filenames: selectedFiles,
          model_name: modelName || undefined,
          agent_mode: agentMode,
          approval_threshold: threshold,
          auto_approve: autoApprove,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowToast('error', data.detail || 'Could not start batch queue.');
        return;
      }
      setBatches((prev) => [data, ...prev]);
      onShowToast('success', `Queued ${selectedFiles.length} invoice(s) in non-blocking mode.`);
    } catch {
      onShowToast('error', 'Could not start batch queue.');
    } finally {
      setStarting(false);
    }
  };

  const handleDecideItem = async (batchId: string, itemId: string, approved: boolean) => {
    setDecidingId(itemId);
    try {
      const res = await fetch(`/api/batch/${batchId}/items/${itemId}/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approved }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowToast('error', data.detail || 'Could not update approval.');
        return;
      }
      setBatches((prev) => prev.map((b) => (b.batch_id === batchId ? data : b)));
      void onRefreshData();
      onShowToast(
        approved ? 'success' : 'error',
        approved ? 'Invoice approved and posted to ledger.' : 'Invoice approval declined.',
      );
    } catch {
      onShowToast('error', 'Approval request failed.');
    } finally {
      setDecidingId(null);
    }
  };

  const handleApproveAll = async (batchId: string) => {
    setDecidingId(`all_${batchId}`);
    try {
      const res = await fetch(`/api/batch/${batchId}/approve-all`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        onShowToast('error', data.detail || 'Bulk approval failed.');
        return;
      }
      setBatches((prev) => prev.map((b) => (b.batch_id === batchId ? data : b)));
      void onRefreshData();
      onShowToast('success', 'All parked approvals processed.');
    } catch {
      onShowToast('error', 'Bulk approval failed.');
    } finally {
      setDecidingId(null);
    }
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Top: Queue Builder */}
      <div className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-[#111827]" />
              <h2 className="text-sm font-semibold text-[#172033]">
                Non-Blocking Batch Queue (Park &amp; Resume)
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#64748B]">
              Invoices &le; ${threshold.toLocaleString()} auto-complete immediately. Invoices &gt; $
              {threshold.toLocaleString()} park in <strong>Waiting Approval</strong> while the rest
              of the queue keeps running.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".pdf,.png,.jpg,.jpeg,.webp,.json"
              className="hidden"
              onChange={(e) => {
                handleBatchUpload(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#172033] transition hover:bg-[#F8FAFC] disabled:opacity-50"
            >
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>Upload Multiple PDFs</span>
            </button>
            <button
              type="button"
              onClick={() => setSelectedFiles(invoices.map((i) => i.filename))}
              className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#172033]"
            >
              Select All ({invoices.length})
            </button>
            <button
              type="button"
              onClick={() => setSelectedFiles([])}
              className="rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:bg-[#F8FAFC] hover:text-[#172033]"
            >
              Clear
            </button>
            <button
              type="button"
              disabled={selectedFiles.length === 0 || starting}
              onClick={handleStartBatch}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#1F2937] disabled:cursor-not-allowed disabled:bg-[#E2E8F0] disabled:text-[#94A3B8]"
            >
              {starting ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Play className="h-3.5 w-3.5" />
              )}
              <span>Queue Selected ({selectedFiles.length})</span>
            </button>
          </div>
        </div>

        {invoices.length === 0 ? (
          <div className="mt-4 flex flex-col items-center justify-center rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-4 py-8 text-center">
            <FileText className="h-6 w-6 text-[#94A3B8]" />
            <p className="mt-2 text-xs font-semibold text-[#172033]">
              No invoices uploaded to this organization yet
            </p>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Click <strong>Upload Multiple PDFs</strong> above to add invoices to your private batch queue.
            </p>
          </div>
        ) : (
          <div className="mt-4 space-y-2.5">
            {/* Search & Type Filter Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="relative min-w-[200px] flex-1 max-w-xs">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#94A3B8]" />
                <input
                  type="text"
                  value={invoiceSearch}
                  onChange={(e) => setInvoiceSearch(e.target.value)}
                  placeholder="Filter invoices by filename..."
                  className="w-full rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] py-1.5 pl-8 pr-3 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:border-[#111827] focus:bg-white focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1.5">
                {(['ALL', 'PDF', 'JSON'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setTypeFilter(t)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                      typeFilter === t
                        ? 'bg-[#111827] text-white'
                        : 'border border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#172033]'
                    }`}
                  >
                    {t === 'ALL' ? `All (${invoices.length})` : t}
                  </button>
                ))}
              </div>
            </div>

            {/* Compact Scrollable Invoice List */}
            <div className="max-h-[260px] divide-y divide-[#F1F5F9] overflow-y-auto rounded-lg border border-[#E2E8F0] bg-white">
              {filteredInvoices.length === 0 ? (
                <div className="px-4 py-6 text-center text-xs text-[#64748B]">
                  No invoices match &ldquo;{invoiceSearch}&rdquo;.
                </div>
              ) : (
                filteredInvoices.map((inv) => {
                  const checked = selectedFiles.includes(inv.filename);
                  const ext = inv.type.toUpperCase();
                  return (
                    <label
                      key={inv.filename}
                      className={`flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2 text-xs transition ${
                        checked ? 'bg-[#F8FAFC]' : 'hover:bg-[#F8FAFC]/70'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleFile(inv.filename)}
                          className="h-3.5 w-3.5 shrink-0 rounded border-[#CBD5E1] accent-[#111827]"
                        />
                        <span className="inline-flex w-11 shrink-0 justify-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-[#475569] ring-1 ring-slate-200">
                          {ext}
                        </span>
                        <span className="truncate font-medium text-[#172033]">{inv.filename}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="font-mono text-[11px] text-[#64748B]">
                          {(inv.size_bytes / 1024).toFixed(1)} KB
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            setPreviewFile(inv.filename);
                          }}
                          title={`Preview ${inv.filename}`}
                          className="rounded p-1 text-[#64748B] transition hover:bg-slate-200/70 hover:text-[#172033]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </label>
                  );
                })
              )}
            </div>
          </div>
        )}
      </div>

      {/* Active & Past Batches */}
      {batches.length > 0 && (
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#64748B]">
            Batch Runs ({batches.length})
          </h3>
          <button
            type="button"
            onClick={() => setShowBatchTokens((v) => !v)}
            aria-pressed={showBatchTokens}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-medium transition ${
              showBatchTokens
                ? 'border-[#111827] bg-[#111827] text-white'
                : 'border-[#E2E8F0] bg-white text-[#64748B] hover:text-[#172033]'
            }`}
          >
            <span>{showBatchTokens ? 'Hide Tokens' : 'Show Tokens'}</span>
          </button>
        </div>
      )}

      {batches.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#E2E8F0] bg-white p-8 text-center text-xs text-[#64748B]">
          No batch runs yet. Select multiple invoices above and click <strong>Queue Selected</strong>.
        </div>
      ) : (
        batches.map((batch, idx) => {
          const isExpanded =
            expandedBatches[batch.batch_id] !== undefined
              ? expandedBatches[batch.batch_id]
              : idx === 0;
          const toggleBatch = () => {
            const nextOpen = !isExpanded;
            setExpandedBatches((prev) => ({ ...prev, [batch.batch_id]: nextOpen }));
            if (nextOpen) {
              window.setTimeout(() => {
                const el = batchCardRefs.current[batch.batch_id];
                if (!el) return;
                const rect = el.getBoundingClientRect();
                const bottomPad = 24;
                if (rect.bottom > window.innerHeight - bottomPad) {
                  const overflow = rect.bottom - (window.innerHeight - bottomPad);
                  const maxScroll = Math.max(0, rect.top - 84);
                  const delta = Math.min(overflow, maxScroll);
                  if (delta > 0) {
                    window.scrollBy({ top: delta, behavior: 'smooth' });
                  }
                }
              }, 220);
            }
          };

          return (
          <div
            key={batch.batch_id}
            ref={(el) => {
              batchCardRefs.current[batch.batch_id] = el;
            }}
            className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs"
          >
            <div
              role="button"
              tabIndex={0}
              aria-expanded={isExpanded}
              onClick={toggleBatch}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  toggleBatch();
                }
              }}
              className="flex cursor-pointer flex-wrap items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5">
                <span
                  className={`mt-0.5 text-[#64748B] transition-transform duration-200 ${
                    isExpanded ? 'rotate-90' : ''
                  }`}
                >
                  <ChevronRight className="h-4 w-4" />
                </span>
                <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#172033]">
                    Batch #{batch.batch_id}
                  </span>
                  <span className="text-[11px] text-[#64748B]">{batch.created_at}</span>
                  {batch.counts.queued > 0 || batch.counts.processing > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-[#172033]">
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      Running
                    </span>
                  ) : batch.counts.waiting_for_approval > 0 ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-[#475569]">
                      Awaiting Approval
                    </span>
                  ) : null}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-2 text-[11px] text-[#64748B]">
                  <span>Total: {batch.counts.total}</span>
                  <span>· Completed: {batch.counts.completed}</span>
                  <span>· Waiting Approval: {batch.counts.waiting_for_approval}</span>
                  <span>· Blocked/Held: {batch.counts.blocked_or_failed}</span>
                  {batch.elapsed_seconds != null &&
                    batch.counts.queued === 0 &&
                    batch.counts.processing === 0 && (
                      <span className="font-medium text-[#172033]">
                        · {batch.elapsed_seconds}s (vs ~{batch.counts.total * 10}m manual)
                      </span>
                    )}
                  {(showBatchTokens || showTokenUsage) && showBatchTokens && batch.token_usage && (
                    <span className="font-mono text-[#475569]">
                      · Tokens: {batch.token_usage.total_tokens.toLocaleString()} (
                      {batch.token_usage.prompt_tokens.toLocaleString()} in /{' '}
                      {batch.token_usage.completion_tokens.toLocaleString()} out ·{' '}
                      {batch.token_usage.llm_calls} calls)
                    </span>
                  )}
                </div>
              </div>
              </div>

              {batch.counts.waiting_for_approval > 0 && (
                <button
                  type="button"
                  disabled={decidingId === `all_${batch.batch_id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleApproveAll(batch.batch_id);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#111827] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#1F2937] disabled:opacity-50"
                >
                  {decidingId === `all_${batch.batch_id}` && (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  )}
                  <span>Approve All Pending ({batch.counts.waiting_for_approval})</span>
                </button>
              )}
            </div>

            <div
              className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
              }`}
            >
              <div className="overflow-hidden">
                <div className="mt-3 divide-y divide-[#F1F5F9] border-t border-[#F1F5F9] pt-1">
              {batch.items.map((item) => (
                <div
                  key={item.item_id}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-xs"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-[#172033]">{item.filename}</span>
                      {statusBadge(item.status)}
                      {item.invoice_number && (
                        <span className="text-[11px] text-[#64748B]">
                          {item.invoice_number}
                          {item.vendor_name ? ` · ${item.vendor_name}` : ''}
                          {item.amount != null ? ` · $${item.amount.toLocaleString()}` : ''}
                        </span>
                      )}
                      {item.status === 'PROCESSING' && item.started_at_ts ? (
                        <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] font-medium text-[#172033]">
                          {Math.max(0, Math.round(nowSec - item.started_at_ts))}s
                        </span>
                      ) : item.duration_sec != null &&
                        item.status !== 'QUEUED' &&
                        item.status !== 'PROCESSING' ? (
                        <span className="font-mono text-[11px] text-[#64748B]">
                          · {item.duration_sec}s
                        </span>
                      ) : null}
                      {showBatchTokens && item.token_usage && item.status !== 'QUEUED' && item.status !== 'PROCESSING' && (
                        <span className="rounded bg-[#F1F5F9] px-1.5 py-0.5 font-mono text-[10px] text-[#475569]">
                          {item.token_usage.total_tokens.toLocaleString()} tok · {item.token_usage.llm_calls} call(s)
                        </span>
                      )}
                    </div>
                    {item.reason && item.status !== 'COMPLETED' && (
                      <p className="mt-1 text-[11px] text-[#64748B]">{item.reason}</p>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPreviewFile(item.filename)}
                      title={`Preview ${item.filename}`}
                      className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#172033]"
                    >
                      <Eye className="h-3 w-3" />
                      <span>Preview</span>
                    </button>
                    {item.status === 'WAITING_FOR_APPROVAL' && (
                      <>
                        <button
                          type="button"
                          disabled={decidingId === item.item_id}
                          onClick={() => handleDecideItem(batch.batch_id, item.item_id, true)}
                          className="rounded-md bg-[#111827] px-2.5 py-1 text-[11px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-50"
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          disabled={decidingId === item.item_id}
                          onClick={() => handleDecideItem(batch.batch_id, item.item_id, false)}
                          className="rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:bg-[#F8FAFC] hover:text-[#172033] disabled:opacity-50"
                        >
                          Reject
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
                </div>
              </div>
            </div>
          </div>
          );
        })
      )}

      {/* Slide-Over Document Preview Drawer */}
      {previewFile &&
        createPortal(
          (() => {
            const fileUrl = `/api/invoices/file/${encodeURIComponent(previewFile)}`;
            const isImage = /\.(png|jpe?g|webp)$/i.test(previewFile);
            const isPdf = previewFile.toLowerCase().endsWith('.pdf');
            const iframeSrc = isPdf ? `${fileUrl}#page=1&view=FitH` : fileUrl;
            return (
              <div
                role="dialog"
                aria-modal="true"
                aria-label={`Preview ${previewFile}`}
                className="backdrop-fade-in fixed inset-0 z-50 flex justify-end bg-slate-900/40 backdrop-blur-[1px]"
                onClick={() => setPreviewFile(null)}
              >
                <div
                  className="drawer-slide-in flex h-full w-full max-w-2xl flex-col border-l border-[#E2E8F0] bg-white shadow-2xl"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between gap-3 border-b border-[#E2E8F0] px-5 py-3.5">
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
                        Invoice Preview
                      </p>
                      <p className="truncate font-mono text-xs font-semibold text-[#172033]">
                        {previewFile}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <a
                        href={fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] hover:text-[#172033]"
                      >
                        <ExternalLink className="h-3 w-3" />
                        <span>Open</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => setPreviewFile(null)}
                        aria-label="Close invoice preview"
                        className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033]"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                  <div
                    className={`min-h-0 flex-1 bg-[#F8FAFC] p-3 ${
                      isImage ? 'overflow-auto' : 'overflow-hidden'
                    }`}
                  >
                    {isImage ? (
                      <img
                        src={fileUrl}
                        alt={previewFile}
                        className="mx-auto max-h-full rounded border border-[#E2E8F0] object-contain"
                      />
                    ) : (
                      <iframe
                        key={iframeSrc}
                        src={iframeSrc}
                        title={previewFile}
                        className="h-full w-full rounded border border-[#E2E8F0] bg-white"
                      />
                    )}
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
