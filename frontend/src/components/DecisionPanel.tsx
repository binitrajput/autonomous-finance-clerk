import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Eye,
  FileSearch,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ApprovalPrompt, RunCompletedPayload, RunStep } from '../types';
import { formatCurrency } from '../utils/format';
import { AuditReportView, extractCleanSummary } from './AuditReportView';
import type { PaymentTarget } from './PaymentModal';

interface DecisionPanelProps {
  isRunning: boolean;
  steps: RunStep[];
  approvalPrompt: ApprovalPrompt | null;
  runResult: RunCompletedPayload | null;
  paidRefs: Record<number, string>;
  showTokenUsage?: boolean;
  onApprove: (approved: boolean) => void;
  onPayNow: (target: PaymentTarget) => void;
  onViewInvoice: () => void;
  onInspectTrace: () => void;
}

const STREAMING_STATUS_TEXT: Record<string, string> = {
  search_invoices: 'Locating invoice document in intake directory',
  read_invoice: 'Extracting invoice fields, line items, and PO reference',
  check_duplicate: 'Checking accounting ledger for duplicate invoices',
  query_database: 'Verifying vendor status and purchase order balance',
  request_user_approval: 'Evaluating policy threshold and approval requirements',
  insert_ledger_entry: 'Recording validated payable entry in the AP ledger',
  verify_ledger_entry: 'Independently verifying posted ledger entry',
};

export function DecisionPanel({
  isRunning,
  steps,
  approvalPrompt,
  runResult,
  paidRefs,
  showTokenUsage = true,
  onApprove,
  onPayNow,
  onViewInvoice,
  onInspectTrace,
}: DecisionPanelProps) {
  const [reportOpen, setReportOpen] = useState(false);
  const [rawContextOpen, setRawContextOpen] = useState(false);

  if (approvalPrompt) {
    const ctx = approvalPrompt.context || {};
    const ctxInvoice = ctx.invoice_number ?? ctx.invoice;
    const ctxVendor = ctx.vendor_name ?? ctx.vendor;
    const ctxAmount = ctx.amount ?? ctx.total_amount;
    const ctxPo = ctx.po_number ?? ctx.po;
    const ctxReason = ctx.reason ?? ctx.policy_reason;

    return (
      <section
        role="alertdialog"
        aria-labelledby="approval-gate-title"
        className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="flex items-center gap-3 border-b border-[#E2E8F0] pb-3.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-50 text-[#D97706]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-2">
            <h2 id="approval-gate-title" className="text-sm font-semibold text-[#172033]">
              Human Approval Required
            </h2>
            <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#D97706] ring-1 ring-amber-600/20">
              Action Required
            </span>
          </div>
        </div>

        {/* Structured Approval Context Grid */}
        <div className="mt-3.5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          {ctxInvoice !== undefined && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                Invoice #
              </span>
              <span className="mt-0.5 block truncate text-xs font-semibold text-[#172033]">
                {String(ctxInvoice)}
              </span>
            </div>
          )}
          {ctxVendor !== undefined && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                Vendor
              </span>
              <span className="mt-0.5 block truncate text-xs font-semibold text-[#172033]">
                {String(ctxVendor)}
              </span>
            </div>
          )}
          {ctxAmount !== undefined && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                Amount
              </span>
              <span className="mt-0.5 block text-xs font-bold text-[#172033]">
                {formatCurrency(Number(ctxAmount), String(ctx.currency || 'USD'))}
              </span>
            </div>
          )}
          {ctxPo !== undefined && (
            <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5">
              <span className="block text-[10px] font-medium uppercase tracking-wider text-[#64748B]">
                PO Reference
              </span>
              <span className="mt-0.5 block truncate text-xs font-semibold text-[#172033]">
                {String(ctxPo)}
              </span>
            </div>
          )}
        </div>

        {ctxReason !== undefined && (
          <p className="mt-2.5 rounded-lg bg-amber-50/60 px-3 py-2 text-xs text-[#172033]">
            <strong className="font-semibold">Policy Trigger:</strong> {String(ctxReason)}
          </p>
        )}

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3.5">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onApprove(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#16A34A] px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-3.5 w-3.5" /> Approve &amp; Post
            </button>
            <button
              type="button"
              onClick={() => onApprove(false)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-semibold text-[#DC2626] transition hover:border-red-200 hover:bg-red-50"
            >
              <XCircle className="h-3.5 w-3.5" /> Reject
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRawContextOpen((o) => !o)}
            className="text-[11px] font-medium text-[#64748B] hover:text-[#172033]"
          >
            {rawContextOpen ? 'Hide raw JSON' : 'View raw JSON'}
          </button>
        </div>

        {rawContextOpen && (
          <pre className="mt-3 max-h-36 overflow-auto rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[11px] text-[#172033]">
            {JSON.stringify(approvalPrompt.context, null, 2)}
          </pre>
        )}
      </section>
    );
  }

  if (isRunning && !runResult) {
    const lastTool = steps.length > 0 ? steps[steps.length - 1].tool : null;
    const statusLine =
      (lastTool && STREAMING_STATUS_TEXT[lastTool]) ||
      'Initializing autonomous agent and reading invoice';

    return (
      <section className="rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#172033]">Processing Decision</h2>
          <span className="rounded-full bg-[#F1F5F9] px-2.5 py-0.5 text-[11px] font-medium text-[#64748B]">
            Evaluating
          </span>
        </div>
        <p className="mt-3 text-sm font-medium text-[#475569] transition-opacity duration-300">
          <span>{statusLine}</span>
          <span className="ml-1 inline-flex items-center gap-0.5 font-bold text-[#111827]" aria-hidden="true">
            <span className="floating-dot" style={{ animationDelay: '0ms' }}>.</span>
            <span className="floating-dot" style={{ animationDelay: '180ms' }}>.</span>
            <span className="floating-dot" style={{ animationDelay: '360ms' }}>.</span>
          </span>
        </p>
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
        badge: 'bg-slate-100 text-[#475569] ring-slate-300',
        border: 'border-[#E2E8F0]',
        icon: AlertTriangle,
        iconColor: 'text-[#64748B]',
        label: runResult.status || 'REVIEW_REQUIRED',
        ledgerText: 'Held for AP Review · No ledger entry created',
      };

  const StatusIcon = statusConfig.icon;
  const inv = runResult.invoice;
  const ledgerStep = runResult.steps?.find((s) => s.tool === 'insert_ledger_entry' && s.status === 'success');
  const rawLedgerId = ledgerStep?.result?.ledger_entry_id ?? ledgerStep?.result?.id;
  const ledgerId = rawLedgerId !== undefined && rawLedgerId !== null ? Number(rawLedgerId) : null;
  const paidRef = ledgerId ? paidRefs[ledgerId] : undefined;
  const dupStep = runResult.steps?.find((s) => s.tool === 'check_duplicate');
  const summaryText = extractCleanSummary(runResult.reason || runResult.final_response);

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5">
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

      {showTokenUsage && runResult.token_usage && (
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#FAFAFA] px-3 py-1.5 text-[11px] text-[#64748B]">
          <span className="font-medium text-[#172033]">
            Token Usage: {runResult.token_usage.total_tokens.toLocaleString()} total
          </span>
          <span className="font-mono">
            {runResult.token_usage.prompt_tokens.toLocaleString()} in /{' '}
            {runResult.token_usage.completion_tokens.toLocaleString()} out ·{' '}
            {runResult.token_usage.llm_calls} LLM call(s)
          </span>
        </div>
      )}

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
            <span className="mt-0.5 block truncate text-xs font-semibold text-[#111827]">
              {String(inv.extraction_method || 'Standard')}
            </span>
          </div>
        </div>
      )}

      {/* Contextual Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E8F0] pt-3">
        <div className="flex flex-wrap items-center gap-2">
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
              className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#111827] transition hover:bg-[#F8FAFC]"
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

        {isApproved && ledgerId && (
          paidRef ? (
            <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#16A34A] ring-1 ring-emerald-600/20">
              <CheckCircle2 className="h-3.5 w-3.5" /> Paid · {paidRef}
            </span>
          ) : (
            <button
              type="button"
              onClick={() =>
                onPayNow({
                  ledgerId,
                  invoiceNumber: String(inv?.invoice_number || `Ledger #${ledgerId}`),
                  vendorName: inv?.vendor_name ? String(inv.vendor_name) : undefined,
                  amount: Number(inv?.total_amount || 0),
                  currency: inv?.currency ? String(inv.currency) : 'USD',
                })
              }
              className="inline-flex items-center gap-1.5 rounded-md bg-[#111827] px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition hover:bg-[#1F2937]"
            >
              <CreditCard className="h-3.5 w-3.5" /> Pay Now
            </button>
          )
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
