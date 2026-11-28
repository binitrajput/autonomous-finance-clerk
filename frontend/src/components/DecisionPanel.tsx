import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Eye,
  FileSearch,
  Loader2,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ApprovalPrompt, RunCompletedPayload } from '../types';
import { formatCurrency } from '../utils/format';
import { AuditReportView, extractCleanSummary } from './AuditReportView';

interface DecisionPanelProps {
  isRunning: boolean;
  approvalPrompt: ApprovalPrompt | null;
  runResult: RunCompletedPayload | null;
  onApprove: (approved: boolean) => void;
  onViewInvoice: () => void;
  onInspectTrace: () => void;
}

export function DecisionPanel({
  isRunning,
  approvalPrompt,
  runResult,
  onApprove,
  onViewInvoice,
  onInspectTrace,
}: DecisionPanelProps) {
  const [reportOpen, setReportOpen] = useState(false);
  if (approvalPrompt) {
    return (
      <section
        role="alertdialog"
        aria-labelledby="approval-gate-title"
        className="rounded-xl border-2 border-[#D97706] bg-amber-50/70 p-4 shadow-xs sm:p-5"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-[#D97706]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="approval-gate-title" className="text-sm font-semibold text-[#172033]">
                Human Approval Required
              </h2>
              <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-[#D97706]">
                REVIEW_REQUIRED
              </span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-[#172033]">
              {approvalPrompt.question}
            </p>
            <pre className="mt-3 max-h-40 overflow-auto rounded-lg border border-amber-200 bg-white p-3 font-mono text-[11px] text-[#172033]">
              {JSON.stringify(approvalPrompt.context, null, 2)}
            </pre>
            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => onApprove(true)}
                className="rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
              >
                Approve & Post to Ledger
              </button>
              <button
                type="button"
                onClick={() => onApprove(false)}
                className="rounded-lg bg-[#DC2626] px-4 py-2 text-xs font-semibold text-white transition hover:bg-red-700"
              >
                Reject Invoice
              </button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (isRunning && !runResult) {
    return (
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-indigo-50 text-[#4F46E5]">
            <Loader2 className="h-5 w-5 animate-spin" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#172033]">Processing Decision</h2>
            <p className="text-xs text-[#64748B]">
              Agent is extracting invoice fields and verifying ERP rules...
            </p>
          </div>
        </div>
      </section>
    );
  }

  if (!runResult) {
    return (
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#F1F5F9] text-[#64748B]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#172033]">Processing Decision</h2>
            <p className="text-xs text-[#64748B]">
              Upload an invoice PDF or select a sample scenario to generate an explainable AP decision.
            </p>
          </div>
        </div>
      </section>
    );
  }

  const isApproved = runResult.success;
  const isRejected =
    runResult.status === 'DUPLICATE_BLOCKED' ||
    runResult.status === 'APPROVAL_REJECTED' ||
    runResult.status === 'MALFORMED_BLOCKED' ||
    runResult.status === 'FAILED';

  const statusConfig = isApproved
    ? {
        badge: 'bg-emerald-50 text-[#16A34A] ring-emerald-600/20',
        border: 'border-emerald-200',
        icon: CheckCircle2,
        iconColor: 'text-[#16A34A]',
        label: 'APPROVED',
        ledgerText: 'Posted to AP Ledger',
      }
    : isRejected
    ? {
        badge: 'bg-red-50 text-[#DC2626] ring-red-600/20',
        border: 'border-red-200',
        icon: XCircle,
        iconColor: 'text-[#DC2626]',
        label: runResult.status || 'REJECTED',
        ledgerText: 'Blocked · No ledger entry created',
      }
    : {
        badge: 'bg-amber-50 text-[#D97706] ring-amber-600/20',
        border: 'border-amber-200',
        icon: AlertTriangle,
        iconColor: 'text-[#D97706]',
        label: runResult.status || 'REVIEW_REQUIRED',
        ledgerText: 'Held for AP Review · No ledger entry created',
      };

  const StatusIcon = statusConfig.icon;
  const inv = runResult.invoice;
  const ledgerStep = runResult.steps?.find((s) => s.tool === 'insert_ledger_entry' && s.status === 'success');
  const ledgerId = ledgerStep?.result?.ledger_entry_id ?? ledgerStep?.result?.id;
  const dupStep = runResult.steps?.find((s) => s.tool === 'check_duplicate');
  const summaryText = extractCleanSummary(runResult.reason || runResult.final_response);

  return (
    <section className={`rounded-xl border bg-white p-4 shadow-xs sm:p-5 ${statusConfig.border}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
        <div className="flex items-center gap-2.5">
          <StatusIcon className={`h-5 w-5 ${statusConfig.iconColor}`} />
          <div>
            <h2 className="text-sm font-semibold text-[#172033]">
              Processing Decision: {runResult.decision}
            </h2>
            <p className="text-[11px] text-[#64748B]">{statusConfig.ledgerText}</p>
          </div>
        </div>
        <span
          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ${statusConfig.badge}`}
        >
          {statusConfig.label}
        </span>
      </div>

      {/* Clean Executive Summary */}
      <div className="mt-3 rounded-lg bg-[#F8FAFC] p-3 text-xs leading-relaxed text-[#172033]">
        {summaryText}
      </div>

      {/* Structured Key Facts */}
      {inv && (
        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          <div className="rounded-lg border border-[#E2E8F0] p-2.5">
            <span className="block text-[11px] text-[#64748B]">Invoice Number</span>
            <span className="mt-0.5 block truncate text-xs font-semibold text-[#172033]">
              {String(inv.invoice_number || 'Missing')}
            </span>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-2.5">
            <span className="block text-[11px] text-[#64748B]">Vendor Name</span>
            <span className="mt-0.5 block truncate text-xs font-semibold text-[#172033]">
              {String(inv.vendor_name || 'Missing')}
            </span>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-2.5">
            <span className="block text-[11px] text-[#64748B]">Total Amount</span>
            <span className="mt-0.5 block text-xs font-semibold text-[#172033]">
              {inv.total_amount != null
                ? formatCurrency(Number(inv.total_amount), String(inv.currency || 'USD'))
                : 'Missing'}
            </span>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-2.5">
            <span className="block text-[11px] text-[#64748B]">PO Reference</span>
            <span className="mt-0.5 block truncate text-xs font-semibold text-[#172033]">
              {String(inv.po_number || 'Not Provided')}
            </span>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-2.5">
            <span className="block text-[11px] text-[#64748B]">Duplicate & Ledger</span>
            <span className="mt-0.5 block truncate text-xs font-semibold text-[#172033]">
              {dupStep?.result?.is_duplicate
                ? 'Duplicate Blocked'
                : ledgerId
                ? `Unique · Ledger #${String(ledgerId)}`
                : 'Unique · Not Posted'}
            </span>
          </div>
          <div className="rounded-lg border border-[#E2E8F0] p-2.5">
            <span className="block text-[11px] text-[#64748B]">Extraction Method</span>
            <span className="mt-0.5 block truncate text-xs font-semibold text-[#6366F1]">
              {String(inv.extraction_method || 'Standard')}
            </span>
          </div>
        </div>
      )}

      {/* Contextual Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[#E2E8F0] pt-3">
        <button
          type="button"
          onClick={onViewInvoice}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#172033] transition hover:bg-[#F8FAFC]"
        >
          <Eye className="h-3.5 w-3.5 text-[#64748B]" /> View Invoice
        </button>
        <button
          type="button"
          onClick={onInspectTrace}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#172033] transition hover:bg-[#F8FAFC]"
        >
          <FileSearch className="h-3.5 w-3.5 text-[#64748B]" /> Inspect Details
        </button>
        {runResult.report && (
          <button
            type="button"
            onClick={() => setReportOpen((o) => !o)}
            className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#6366F1] transition hover:bg-[#F8FAFC]"
          >
            {reportOpen ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
            {reportOpen ? 'Hide Audit Report' : 'Full Audit Report'}
          </button>
        )}
      </div>

      {reportOpen && runResult.report && (
        <div className="mt-4 border-t border-[#E2E8F0] pt-4">
          <AuditReportView markdown={runResult.report} />
        </div>
      )}
    </section>
  );
}
