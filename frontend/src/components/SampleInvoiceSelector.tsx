import { SAMPLE_INVOICES } from '../utils/format';

interface SampleInvoiceSelectorProps {
  selectedFile: string;
  disabled: boolean;
  onSelect: (filename: string) => void;
}

export function SampleInvoiceSelector({
  selectedFile,
  disabled,
  onSelect,
}: SampleInvoiceSelectorProps) {
  return (
    <div>
      <div className="mb-2 flex items-center justify-between">
        <span className="text-xs font-medium text-[#64748B]">Sample Test Scenarios</span>
        <span className="text-[11px] text-[#64748B]">Click to select</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {SAMPLE_INVOICES.map((sample) => {
          const isSelected = selectedFile === sample.file;
          return (
            <button
              key={sample.file}
              type="button"
              disabled={disabled}
              onClick={() => onSelect(sample.file)}
              className={`group rounded-lg border p-2.5 text-left transition disabled:opacity-50 ${
                isSelected
                  ? 'border-[#6366F1] bg-indigo-50/40 ring-1 ring-[#6366F1]'
                  : 'border-[#E2E8F0] bg-white hover:border-[#CBD5E1] hover:bg-[#F8FAFC]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#172033]">
                  {sample.scenario}
                </span>
                <span className="text-xs font-semibold text-[#6366F1]">
                  {sample.amount}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] font-medium text-[#172033]/80">
                {sample.vendor}
              </p>
              <p className="mt-0.5 truncate text-[11px] text-[#64748B]">
                {sample.description}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
