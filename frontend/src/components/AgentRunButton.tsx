import { AlertCircle, CheckCircle2, Loader2, Play } from 'lucide-react';
import type { RunCompletedPayload } from '../types';

interface AgentRunButtonProps {
  isRunning: boolean;
  runResult: RunCompletedPayload | null;
  disabled?: boolean;
  onClick: () => void;
}

export function AgentRunButton({
  isRunning,
  runResult,
  disabled,
  onClick,
}: AgentRunButtonProps) {
  let label = 'Run Autonomous Agent';
  let Icon = Play;

  if (isRunning) {
    label = 'Agent Processing...';
    Icon = Loader2;
  } else if (runResult) {
    if (runResult.success) {
      label = 'Processing Completed';
      Icon = CheckCircle2;
    } else if (runResult.status === 'FAILED') {
      label = 'Execution Failed';
      Icon = AlertCircle;
    }
  }

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isRunning || disabled}
      className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white shadow-[0_1px_2px_rgba(15,23,42,0.06)] transition hover:bg-[#1F2937] disabled:cursor-not-allowed disabled:opacity-65"
    >
      <Icon className={`h-4 w-4 ${isRunning ? 'animate-spin' : ''}`} />
      <span>{label}</span>
    </button>
  );
}
