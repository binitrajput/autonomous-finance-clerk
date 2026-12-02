import { AlertTriangle } from 'lucide-react';

interface ConfirmResetModalProps {
  open: boolean;
  resetting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ConfirmResetModal({
  open,
  resetting,
  onCancel,
  onConfirm,
}: ConfirmResetModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reset-dialog-title"
      className="backdrop-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[2px]"
    >
      <div className="modal-pop-in w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#DC2626]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div>
            <h2 id="reset-dialog-title" className="text-sm font-semibold text-[#172033]">
              Reset Demo Database?
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
              This will clear all run history, approval audit events, and posted ledger entries,
              restoring the ERP database to its clean initial seed state.
            </p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={resetting}
            onClick={onCancel}
            className="rounded-lg border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-xs font-medium text-[#172033] hover:bg-[#F8FAFC]"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={resetting}
            onClick={onConfirm}
            className="rounded-lg bg-[#DC2626] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-50"
          >
            {resetting ? 'Resetting...' : 'Reset Database'}
          </button>
        </div>
      </div>
    </div>
  );
}
