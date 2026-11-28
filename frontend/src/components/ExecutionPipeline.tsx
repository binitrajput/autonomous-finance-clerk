import {
  AlertTriangle,
  CheckCircle2,
  Circle,
  Loader2,
  XCircle,
} from 'lucide-react';
import type { ApprovalPrompt, RunCompletedPayload, RunStep } from '../types';

export type StageState = 'pending' | 'processing' | 'completed' | 'failed' | 'review_required';

interface StageDef {
  id: string;
  number: number;
  label: string;
  description: string;
  tools: string[];
}

const STAGES: StageDef[] = [
  {
    id: 'ingest',
    number: 1,
    label: 'Ingest & Extract',
    description: 'Parse PDF fields & validate',
    tools: ['search_invoices', 'read_invoice'],
  },
  {
    id: 'validate',
    number: 2,
    label: 'Vendor & Duplicate Check',
    description: 'Verify vendor, PO & duplicates',
    tools: ['check_duplicate', 'query_database'],
  },
  {
    id: 'approval',
    number: 3,
    label: 'Policy & Approval Gate',
    description: 'Threshold & human sign-off',
    tools: ['request_user_approval'],
  },
  {
    id: 'ledger',
    number: 4,
    label: 'Post & Verify Ledger',
    description: 'Commit & audit ERP entry',
    tools: ['insert_ledger_entry', 'verify_ledger_entry'],
  },
];

interface ExecutionPipelineProps {
  steps: RunStep[];
  isRunning: boolean;
  approvalPrompt: ApprovalPrompt | null;
  runResult: RunCompletedPayload | null;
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
      // Special case: read_invoice returned needs_review
      if (
        stage.id === 'ingest' &&
        matched.some((m) => m.tool === 'read_invoice' && m.result?.needs_review)
      ) {
        return 'review_required';
      }
      // If run is still active and this is the latest stage touched, show processing until next stage starts
      const laterStageHasSteps = STAGES.slice(idx + 1).some((later) =>
        steps.some((s) => later.tools.includes(s.tool))
      );
      if (isRunning && !laterStageHasSteps) {
        activeStageFound = true;
        return 'processing';
      }
      return 'completed';
    }

    // No steps in this stage yet
    if (isRunning && !activeStageFound) {
      const prevStageCompleted =
        idx === 0 ||
        STAGES[idx - 1].tools.some((t) => steps.some((s) => s.tool === t));
      if (prevStageCompleted) {
        activeStageFound = true;
        return 'processing';
      }
    }

    // If run finished without reaching this stage (e.g., auto-approved under threshold)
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
    card: 'border-indigo-300 bg-indigo-50/40',
    badge: 'bg-indigo-100 text-[#6366F1]',
    label: 'Processing',
    iconColor: 'text-[#6366F1]',
  },
  completed: {
    card: 'border-emerald-200 bg-emerald-50/40',
    badge: 'bg-emerald-100 text-[#16A34A]',
    label: 'Completed',
    iconColor: 'text-[#16A34A]',
  },
  failed: {
    card: 'border-red-200 bg-red-50/50',
    badge: 'bg-red-100 text-[#DC2626]',
    label: 'Failed',
    iconColor: 'text-[#DC2626]',
  },
  review_required: {
    card: 'border-amber-300 bg-amber-50/60',
    badge: 'bg-amber-100 text-[#D97706]',
    label: 'Requires Review',
    iconColor: 'text-[#D97706]',
  },
};

export function ExecutionPipeline({
  steps,
  isRunning,
  approvalPrompt,
  runResult,
}: ExecutionPipelineProps) {
  const states = deriveStageStates(steps, isRunning, approvalPrompt, runResult);

  return (
    <section className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-[#172033]">Execution Pipeline</h2>
        <span className="text-xs text-[#64748B]">
          {isRunning
            ? 'Executing stages...'
            : runResult
            ? `Finished (${runResult.steps.length} steps)`
            : 'Ready to run'}
        </span>
      </div>

      {/* Connected horizontal stepper on desktop, vertical on mobile */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:gap-2">
        {STAGES.map((stage, idx) => {
          const st = states[idx];
          const style = STATE_STYLES[st];

          return (
            <div key={stage.id} className="relative flex flex-col">
              {/* Desktop horizontal connector */}
              {idx < STAGES.length - 1 && (
                <div
                  aria-hidden="true"
                  className={`hidden sm:block absolute left-[calc(100%-4px)] top-6 z-0 h-0.5 w-3 ${
                    st === 'completed' ? 'bg-emerald-300' : 'bg-[#E2E8F0]'
                  }`}
                />
              )}

              <div
                className={`relative z-10 flex h-full flex-col justify-between rounded-lg border p-3 transition ${style.card}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[11px] font-semibold text-[#64748B]">
                    Step {stage.number}
                  </span>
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

                <div className="mt-2">
                  <p className="text-xs font-semibold text-[#172033]">{stage.label}</p>
                  <p className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                    {stage.description}
                  </p>
                </div>

                <div className="mt-2.5">
                  <span
                    className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-semibold ${style.badge}`}
                  >
                    {style.label}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
