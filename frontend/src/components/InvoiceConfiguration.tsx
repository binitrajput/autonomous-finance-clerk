import { useState } from 'react';
import { ChevronDown, ChevronRight, HelpCircle } from 'lucide-react';
import type { InvoiceFile } from '../types';

interface InvoiceConfigurationProps {
  invoices: InvoiceFile[];
  selectedFile: string;
  threshold: number;
  autoApprove: boolean;
  customTask: string;
  disabled: boolean;
  onSelectFile: (filename: string) => void;
  onThresholdChange: (val: number) => void;
  onAutoApproveChange: (val: boolean) => void;
  onCustomTaskChange: (val: string) => void;
}

export function InvoiceConfiguration({
  invoices,
  selectedFile,
  threshold,
  autoApprove,
  customTask,
  disabled,
  onSelectFile,
  onThresholdChange,
  onAutoApproveChange,
  onCustomTaskChange,
}: InvoiceConfigurationProps) {
  const [advancedOpen, setAdvancedOpen] = useState(false);

  return (
    <div className="space-y-3 border-t border-[#E2E8F0] pt-3.5">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label
            htmlFor="approval-threshold"
            className="mb-1 flex items-center gap-1 text-xs font-medium text-[#172033]"
          >
            <span>Approval Threshold ($)</span>
            <span
              title="Invoices above this dollar amount pause for human approval unless Auto-Approve Gate is enabled."
              className="text-[#64748B]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
            </span>
          </label>
          <input
            id="approval-threshold"
            type="number"
            min={0}
            step={100}
            value={threshold}
            disabled={disabled}
            onChange={(e) => onThresholdChange(Number(e.target.value))}
            className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#172033] transition focus:border-[#111827] disabled:opacity-50"
          />
        </div>

        <div className="flex flex-col justify-end">
          <div className="flex items-center justify-between rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5">
            <div>
              <span className="block text-xs font-medium text-[#172033]">
                Auto-Approve Gate
              </span>
              <span className="block text-[10px] text-[#64748B]">
                Bypass manual pause
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={autoApprove}
              aria-label="Toggle auto-approve gate"
              disabled={disabled}
              onClick={() => onAutoApproveChange(!autoApprove)}
              className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors disabled:opacity-50 ${
                autoApprove ? 'bg-[#111827]' : 'bg-[#CBD5E1]'
              }`}
            >
              <span
                className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition ${
                  autoApprove ? 'translate-x-4' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </div>
      </div>

      {/* Collapsible Advanced Settings */}
      <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC]">
        <button
          type="button"
          onClick={() => setAdvancedOpen((o) => !o)}
          aria-expanded={advancedOpen}
          className="flex w-full items-center justify-between px-3 py-2 text-xs font-medium text-[#64748B] hover:text-[#172033]"
        >
          <span>Advanced Settings</span>
          {advancedOpen ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
        </button>
        {advancedOpen && (
          <div className="space-y-3 border-t border-[#E2E8F0] p-3">
            <div>
              <label
                htmlFor="selected-invoice-file"
                className="mb-1 block text-xs font-medium text-[#172033]"
              >
                Selected Invoice File
              </label>
              <select
                id="selected-invoice-file"
                value={selectedFile}
                disabled={disabled}
                onChange={(e) => onSelectFile(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#172033] transition focus:border-[#111827] disabled:opacity-50"
              >
                {invoices.map((inv) => (
                  <option key={inv.filename} value={inv.filename}>
                    {inv.filename} ({(inv.size_bytes / 1024).toFixed(1)} KB)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="custom-instructions"
                className="mb-1 block text-xs font-medium text-[#172033]"
              >
                Custom Instructions
              </label>
              <input
                id="custom-instructions"
                type="text"
                value={customTask}
                disabled={disabled}
                onChange={(e) => onCustomTaskChange(e.target.value)}
                placeholder={`Process the invoice in ${selectedFile} and explain the validation decision.`}
                className="w-full rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs text-[#172033] placeholder:text-[#94A3B8] focus:border-[#111827] disabled:opacity-50"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
