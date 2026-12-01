import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import type { RunCompletedPayload, RunStep } from '../types';
import { TOOL_META } from '../utils/format';

interface AgentToolTraceProps {
  steps: RunStep[];
  runResult: RunCompletedPayload | null;
  expandedStep: number | null;
  onToggleStep: (stepNum: number | null) => void;
}

export function AgentToolTrace({
  steps,
  runResult,
  expandedStep,
  onToggleStep,
}: AgentToolTraceProps) {
  return (
    <section
      id="agent-tool-trace-section"
      className="rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-semibold text-[#172033]">Agent Tool Trace</h2>
          {steps.length > 0 && (
            <span className="rounded-full bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#64748B]">
              {steps.length} {steps.length === 1 ? 'step' : 'steps'}
            </span>
          )}
        </div>
        {runResult?.reasoning && (
          <span className="rounded-md bg-[#F1F5F9] px-2 py-0.5 text-[11px] font-medium text-[#64748B]">
            Engine: {runResult.reasoning.source}
          </span>
        )}
      </div>

      {steps.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#E2E8F0] bg-[#F8FAFC] py-8 text-center text-xs text-[#64748B]">
          Tool calls and JSON payloads will stream here in real time during execution.
        </div>
      ) : (
        <div className="space-y-2">
          {steps.map((s) => {
            const meta = TOOL_META[s.tool];
            const isExpanded = expandedStep === s.step;

            return (
              <div
                key={s.step}
                className="overflow-hidden rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => onToggleStep(isExpanded ? null : s.step)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition hover:bg-[#F1F5F9]"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    {s.status === 'success' ? (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 shrink-0 text-[#D97706]" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-[11px] font-semibold text-[#64748B]">
                          #{String(s.step).padStart(2, '0')}
                        </span>
                        <span className="text-xs font-semibold text-[#172033]">
                          {meta?.label || s.tool}
                        </span>
                        <span className="rounded border border-[#E2E8F0] bg-white px-1.5 py-0.5 font-mono text-[11px] text-[#64748B]">
                          {s.tool}
                        </span>
                        <span
                          className={`rounded-full px-1.5 py-0.2 font-mono text-[10px] font-semibold uppercase ${
                            s.status === 'success'
                              ? 'bg-emerald-50 text-[#16A34A]'
                              : 'bg-amber-50 text-[#D97706]'
                          }`}
                        >
                          {s.status}
                        </span>
                      </div>
                      {meta?.description && (
                        <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
                          {meta.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5 text-[11px] font-medium text-[#111827]">
                    <span>{isExpanded ? 'Hide JSON' : 'Inspect JSON'}</span>
                    {isExpanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronRight className="h-3.5 w-3.5" />
                    )}
                  </div>
                </button>

                {isExpanded && (
                  <div className="grid grid-cols-1 gap-3 border-t border-[#E2E8F0] bg-white p-3.5 sm:grid-cols-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Request Arguments
                      </span>
                      <pre className="mt-1.5 max-h-52 overflow-auto rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[11px] leading-relaxed text-[#172033]">
                        {JSON.stringify(s.arguments, null, 2)}
                      </pre>
                    </div>
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                        Tool Output
                      </span>
                      <pre className="mt-1.5 max-h-52 overflow-auto rounded-md border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-mono text-[11px] leading-relaxed text-[#172033]">
                        {JSON.stringify(s.result, null, 2)}
                      </pre>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
