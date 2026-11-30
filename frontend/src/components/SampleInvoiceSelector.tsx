import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, FileSpreadsheet } from 'lucide-react';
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
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const activeSample = SAMPLE_INVOICES.find((s) => s.file === selectedFile);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-medium text-[#64748B]">Sample Test Scenarios</span>
      </div>

      <button
        type="button"
        disabled={disabled}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center justify-between gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-left transition hover:border-[#CBD5E1] hover:bg-white disabled:opacity-50"
      >
        <div className="flex min-w-0 items-center gap-2">
          <FileSpreadsheet className="h-4 w-4 shrink-0 text-[#64748B]" />
          {activeSample ? (
            <div className="flex min-w-0 items-center gap-2 text-xs">
              <span className="font-semibold text-[#172033]">
                {activeSample.scenario}
              </span>
              <span className="truncate text-[#64748B]">
                · {activeSample.description}
              </span>
            </div>
          ) : (
            <span className="truncate text-xs text-[#64748B]">
              Choose a sample invoice scenario...
            </span>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {activeSample && (
            <span className="text-xs font-semibold text-[#111827]">
              {activeSample.amount}
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-[#64748B] transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        </div>
      </button>

      {open && (
        <div className="absolute left-0 right-0 z-30 mt-1.5 rounded-xl border border-[#E2E8F0] bg-white p-1.5 shadow-lg">
          <div className="space-y-0.5">
            {SAMPLE_INVOICES.map((sample) => {
              const isSelected = selectedFile === sample.file;
              return (
                <button
                  key={sample.file}
                  type="button"
                  onClick={() => {
                    onSelect(sample.file);
                    setOpen(false);
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition ${
                    isSelected
                      ? 'bg-[#F1F5F9] text-[#172033]'
                      : 'text-[#172033] hover:bg-[#F8FAFC]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <Check
                      className={`h-3.5 w-3.5 shrink-0 ${
                        isSelected ? 'text-[#111827] opacity-100' : 'opacity-0'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-[#172033]">
                        {sample.scenario}
                      </p>
                      <p className="truncate text-[11px] text-[#64748B]">
                        {sample.description}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-semibold text-[#111827]">
                    {sample.amount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
