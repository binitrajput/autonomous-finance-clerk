import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Loader2,
  XCircle,
} from 'lucide-react';
import type { ApprovalPrompt, RunCompletedPayload, RunStep } from '../types';
import { formatCurrency } from '../utils/format';

export type StageState = 'pending' | 'processing' | 'completed' | 'failed' | 'review_required';

interface StageDef {
  id: string;
  label: string;
  tools: string[];
}

const STAGES: StageDef[] = [
  {
    id: 'ingest',
    label: 'Extract Invoice',
    tools: ['search_invoices', 'read_invoice'],
  },
  {
    id: 'validate',
    label: 'Verify Vendor & PO',
    tools: ['check_duplicate', 'query_database'],
  },
  {
    id: 'approval',
    label: 'Approval Check',
    tools: ['request_user_approval'],
  },
  {
    id: 'ledger',
    label: 'Post to Ledger',
    tools: ['insert_ledger_entry', 'verify_ledger_entry'],
  },
];

interface ExecutionPipelineProps {
  steps: RunStep[];
  isRunning: boolean;
  approvalPrompt: ApprovalPrompt | null;
  runResult: RunCompletedPayload | null;
  wideLayout?: boolean;
}

function getStageFact(stageId: string, steps: RunStep[], runResult: RunCompletedPayload | null): string | null {
  if (stageId === 'ingest') {
    const read = steps.find((s) => s.tool === 'read_invoice');
    if (!read) return null;
    if (!read.result?.success) return 'Needs review / malformed';
    const invNo = read.result?.invoice_number;
    const amt = read.result?.total_amount;
    const cur = String(read.result?.currency || 'USD');
    if (invNo && amt != null) return `${String(invNo)} · ${formatCurrency(Number(amt), cur)}`;
    return invNo ? String(invNo) : null;
  }
  if (stageId === 'validate') {
    const dup = steps.find((s) => s.tool === 'check_duplicate');
    if (dup?.result?.is_duplicate) return 'Duplicate detected';
    const qdb = [...steps].reverse().find((s) => s.tool === 'query_database' && s.status === 'success');
    if (dup?.status === 'success' && qdb) return 'Unique · ERP matched';
    if (dup?.status === 'success') return 'No duplicate found';
    return null;
  }
  if (stageId === 'approval') {
    const app = steps.find((s) => s.tool === 'request_user_approval');
    if (app) return app.result?.approved ? 'Approved' : 'Declined';
    if (runResult?.success) return 'Auto-approved';
    return null;
  }
  if (stageId === 'ledger') {
    const ver = steps.find((s) => s.tool === 'verify_ledger_entry' && s.status === 'success');
    const ins = steps.find((s) => s.tool === 'insert_ledger_entry');
    if (ver) {
      const lid = ins?.result?.ledger_entry_id ?? ins?.result?.id;
      return lid ? `Ledger #${String(lid)} verified` : 'Entry verified';
    }
    if (ins && ins.status === 'error') return 'Held · Not posted';
    return null;
  }
  return null;
}

function deriveStageStates(
  steps: RunStep[],
  isRunning: boolean,
  approvalPrompt: ApprovalPrompt | null,
  runResult: RunCompletedPayload | null
): StageState[] {
  let activeStageFound = false;

  return STAGES.map((stage, idx) => {
    const matched = steps.filter((s) => stage.tools.includes(s.tool));

    if (stage.id === 'approval' && approvalPrompt) {
      activeStageFound = true;
      return 'review_required';
    }

    if (matched.length > 0) {
      const hasError = matched.some((m) => m.status === 'error');
      if (hasError) {
        if (runResult?.status === 'REVIEW_REQUIRED') return 'review_required';
        return 'failed';
      }
      if (
        stage.id === 'ingest' &&
        matched.some((m) => m.tool === 'read_invoice' && m.result?.needs_review)
      ) {
        return 'review_required';
      }
      const laterStageHasSteps = STAGES.slice(idx + 1).some((later) =>
        steps.some((s) => later.tools.includes(s.tool))
      );
      if (isRunning && !laterStageHasSteps) {
        activeStageFound = true;
        return 'processing';
      }
      return 'completed';
    }

    if (isRunning && !activeStageFound) {
      const prevStageCompleted =
        idx === 0 ||
        STAGES[idx - 1].tools.some((t) => steps.some((s) => s.tool === t));
      if (prevStageCompleted) {
        activeStageFound = true;
        return 'processing';
      }
    }

    if (runResult?.success && stage.id === 'approval') {
      return 'completed';
    }

    if (runResult && !runResult.success && idx > 0) {
      const prevHadIssue =
        runResult.status === 'REVIEW_REQUIRED' ||
        runResult.status === 'DUPLICATE_BLOCKED' ||
        runResult.status === 'APPROVAL_REJECTED' ||
        runResult.status === 'MALFORMED_BLOCKED';
      if (prevHadIssue && steps.some((s) => STAGES[idx - 1]?.tools.includes(s.tool))) {
        return runResult.status === 'REVIEW_REQUIRED' ? 'review_required' : 'pending';
      }
    }

    return 'pending';
  });
}

const STATE_STYLES: Record<
  StageState,
  { card: string; badge: string; label: string; iconColor: string }
> = {
  pending: {
    card: 'border-[#E2E8F0] bg-[#F8FAFC]',
    badge: 'bg-[#F1F5F9] text-[#64748B]',
    label: 'Pending',
    iconColor: 'text-[#94A3B8]',
  },
  processing: {
    card: 'border-[#CBD5E1] bg-white',
    badge: 'bg-[#F1F5F9] text-[#111827]',
    label: 'Processing',
    iconColor: 'text-[#111827]',
  },
  completed: {
    card: 'border-[#E2E8F0] bg-white',
    badge: 'bg-emerald-50 text-[#16A34A]',
    label: 'Completed',
    iconColor: 'text-[#16A34A]',
  },
  failed: {
    card: 'border-[#E2E8F0] bg-white',
    badge: 'bg-red-50 text-[#DC2626]',
    label: 'Failed',
    iconColor: 'text-[#DC2626]',
  },
  review_required: {
    card: 'border-[#E2E8F0] bg-white',
    badge: 'bg-slate-100 text-[#475569]',
    label: 'Requires Review',
    iconColor: 'text-[#64748B]',
  },
};

export function ExecutionPipeline({
  steps,
  isRunning,
  approvalPrompt,
  runResult,
  wideLayout = false,
}: ExecutionPipelineProps) {
  const states = deriveStageStates(steps, isRunning, approvalPrompt, runResult);
  const [elapsedSec, setElapsedSec] = useState<number | null>(null);
  const activeMsRef = useRef<number>(0);
  const lastTickRef = useRef<number | null>(null);
  const isPausedForApproval = Boolean(isRunning && approvalPrompt);

  useEffect(() => {
    if (isRunning) {
      activeMsRef.current = 0;
      lastTickRef.current = Date.now();
      setElapsedSec(0);
    } else {
      if (lastTickRef.current !== null) {
        activeMsRef.current += Date.now() - lastTickRef.current;
        lastTickRef.current = null;
      }
      if (activeMsRef.current > 0) {
        setElapsedSec(Math.max(1, Math.round(activeMsRef.current / 1000)));
      }
    }
  }, [isRunning]);

  useEffect(() => {
    if (!isRunning) return;
    if (isPausedForApproval) {
      if (lastTickRef.current !== null) {
        activeMsRef.current += Date.now() - lastTickRef.current;
        lastTickRef.current = null;
      }
      setElapsedSec(Math.floor(activeMsRef.current / 1000));
      return;
    }
    lastTickRef.current = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      if (lastTickRef.current !== null) {
        activeMsRef.current += now - lastTickRef.current;
        lastTickRef.current = now;
      }
      setElapsedSec(Math.floor(activeMsRef.current / 1000));
    }, 500);
    return () => {
      window.clearInterval(id);
    };
  }, [isRunning, isPausedForApproval]);

  const activeTool = isRunning && steps.length > 0 ? steps[steps.length - 1].tool : null;

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[#172033]">Execution Pipeline</h2>
          {isRunning && activeTool && (
            <span className="rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] text-[#64748B]">
              {activeTool}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 text-xs text-[#64748B]">
          {elapsedSec !== null && (isRunning || runResult) && (
            <span className="font-mono text-[11px] text-[#172033]">
              {elapsedSec}s
            </span>
          )}
          <span>
            {isPausedForApproval
              ? 'Paused for approval'
              : isRunning
              ? 'Executing stages...'
              : runResult
              ? `Finished (${runResult.steps.length} steps)`
              : 'Ready to run'}
          </span>
        </div>
      </div>

      {/* Connected horizontal stepper: wider spacing & longer arrows when left panel is collapsed */}
      <div className={`grid grid-cols-1 gap-4 sm:grid-cols-4 ${wideLayout ? 'sm:gap-20' : 'sm:gap-10'}`}>
        {STAGES.map((stage, idx) => {
          const st = states[idx];
          const style = STATE_STYLES[st];
          const fact = getStageFact(stage.id, steps, runResult);

          return (
            <div key={stage.id} className="relative flex flex-col">
              {/* Desktop horizontal connector: single clean SVG arrow */}
              {idx < STAGES.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute top-1/2 z-0 hidden -translate-y-1/2 items-center justify-center sm:flex ${
                    wideLayout ? '-right-20 w-20' : '-right-10 w-10'
                  }`}
                >
                  <svg
                    viewBox={wideLayout ? '0 0 80 12' : '0 0 40 12'}
                    className={`h-3 w-full ${
                      st === 'completed' ? 'text-[#94A3B8]' : 'text-[#CBD5E1]'
                    }`}
                    fill="none"
                  >
                    <line
                      x1="0"
                      y1="6"
                      x2={wideLayout ? '76' : '36'}
                      y2="6"
                      stroke="currentColor"
                      strokeWidth="1.5"
                    />
                    <path
                      d={wideLayout ? 'M72 2L77 6L72 10' : 'M32 2L37 6L32 10'}
                      stroke="currentColor"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>
              )}

              <div
                className={`relative z-10 flex h-full flex-col justify-between gap-2.5 rounded-lg border transition ${
                  wideLayout ? 'min-h-[104px] p-4' : 'min-h-[88px] p-3.5'
                } ${style.card}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p
                    className={`text-xs font-semibold leading-snug ${
                      st === 'pending' ? 'text-[#475569]' : 'text-[#172033]'
                    }`}
                  >
                    {stage.label}
                  </p>
                  {st === 'completed' && (
                    <CheckCircle2 className={`h-4 w-4 shrink-0 ${style.iconColor}`} />
                  )}
                  {st === 'processing' && (
                    <Loader2 className={`h-4 w-4 shrink-0 animate-spin ${style.iconColor}`} />
                  )}
                  {st === 'failed' && (
                    <XCircle className={`h-4 w-4 shrink-0 ${style.iconColor}`} />
                  )}
                  {st === 'review_required' && (
                    <AlertTriangle className={`h-4 w-4 shrink-0 ${style.iconColor}`} />
                  )}
                  {st === 'pending' && (
                    <Circle className={`h-4 w-4 shrink-0 ${style.iconColor}`} />
                  )}
                </div>

                {(fact || st !== 'pending') && (
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    {fact ? (
                      <p className="truncate text-[11px] leading-snug text-[#64748B]">{fact}</p>
                    ) : (
                      <span />
                    )}
                    {st !== 'pending' && (
                      <span
                        className={`inline-block shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                      >
                        {style.label}
                      </span>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
