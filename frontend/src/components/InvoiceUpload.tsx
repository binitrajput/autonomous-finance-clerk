import { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  Trash2,
  Upload,
} from 'lucide-react';

export interface UploadedFileState {
  filename: string;
  size_bytes: number;
  version: number;
}

interface InvoiceUploadProps {
  uploadedFile: UploadedFileState | null;
  uploading: boolean;
  uploadError: string | null;
  disabled: boolean;
  onUpload: (file: File) => void;
  onRemove: () => void;
}

export function InvoiceUpload({
  uploadedFile,
  uploading,
  uploadError,
  disabled,
  onUpload,
  onRemove,
}: InvoiceUploadProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFiles = (files: FileList | null) => {
    const file = files?.[0];
    if (!file || disabled || uploading) return;
    onUpload(file);
  };

  return (
    <div>
      <input
        ref={inputRef}
        type="file"
        accept=".pdf,.json"
        className="hidden"
        onChange={(e) => {
          handleFiles(e.target.files);
          e.target.value = '';
        }}
      />

      {uploadedFile ? (
        <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5 transition">
          <div className="flex items-start gap-3">
            {uploadedFile.filename.toLowerCase().endsWith('.pdf') ? (
              <img
                src={`/api/invoices/thumbnail/${encodeURIComponent(uploadedFile.filename)}?v=${uploadedFile.version}`}
                alt={`${uploadedFile.filename} first page preview`}
                className="h-20 w-14 shrink-0 rounded border border-[#E2E8F0] bg-white object-cover shadow-xs"
              />
            ) : (
              <div className="flex h-20 w-14 shrink-0 items-center justify-center rounded border border-[#E2E8F0] bg-white text-[#64748B]">
                <FileText className="h-6 w-6" />
              </div>
            )}

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-[#16A34A] ring-1 ring-emerald-600/20">
                  <CheckCircle2 className="h-3 w-3" /> Uploaded
                </span>
                <span className="text-xs text-[#64748B]">
                  {(uploadedFile.size_bytes / 1024).toFixed(1)} KB
                </span>
              </div>
              <p className="mt-1.5 truncate text-sm font-medium text-[#172033]">
                {uploadedFile.filename}
              </p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={disabled || uploading}
                  onClick={() => inputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#172033] transition hover:bg-[#F1F5F9] disabled:opacity-50"
                >
                  <RefreshCw className="h-3 w-3" /> Replace
                </button>
                <button
                  type="button"
                  disabled={disabled || uploading}
                  onClick={onRemove}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-2.5 py-1 text-xs font-medium text-[#64748B] transition hover:border-red-200 hover:bg-red-50 hover:text-[#DC2626] disabled:opacity-50"
                >
                  <Trash2 className="h-3 w-3" /> Remove
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            handleFiles(e.dataTransfer.files);
          }}
          onClick={() => !disabled && !uploading && inputRef.current?.click()}
          className={`cursor-pointer rounded-lg border-2 border-dashed px-4 py-6 text-center transition ${
            isDragging
              ? 'border-[#4F46E5] bg-indigo-50/50'
              : 'border-[#E2E8F0] bg-[#F8FAFC] hover:border-[#CBD5E1] hover:bg-[#F1F5F9]/70'
          } ${disabled ? 'pointer-events-none opacity-60' : ''}`}
        >
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] bg-white text-[#4F46E5] shadow-xs">
            {uploading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <Upload className="h-5 w-5" />
            )}
          </div>
          <p className="mt-3 text-sm font-semibold text-[#172033]">
            {uploading ? 'Uploading invoice...' : 'Upload your invoice PDF'}
          </p>
          <p className="mt-1 text-xs text-[#64748B]">
            Drag and drop your PDF here, or browse files
          </p>
          <div className="mt-3.5">
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#172033] shadow-xs">
              Browse PDF
            </span>
          </div>
          <p className="mt-3 text-[11px] text-[#64748B]">
            Accepted formats: .pdf, .json · Supports digital & scanned invoices
          </p>
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="mt-2.5 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#DC2626]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{uploadError}</span>
        </div>
      )}
    </div>
  );
}
