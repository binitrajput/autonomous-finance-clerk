import { Download, ExternalLink, FileText } from 'lucide-react';

interface DocumentPreviewProps {
  selectedFile: string;
}

export function DocumentPreview({ selectedFile }: DocumentPreviewProps) {
  const isPdf = selectedFile.toLowerCase().endsWith('.pdf');
  const isImage = /\.(png|jpe?g|webp)$/i.test(selectedFile);
  const fileUrl = `/api/invoices/file/${encodeURIComponent(selectedFile)}`;
  const pdfUrl = `${fileUrl}#view=FitH`;

  return (
    <section
      id="document-preview-section"
      className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs"
    >
      <div className="flex items-center justify-between border-b border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3">
        <div className="flex min-w-0 items-center gap-2">
          <FileText className="h-4 w-4 shrink-0 text-[#111827]" />
          <h3 className="truncate text-xs font-semibold text-[#172033]">
            Document Preview
          </h3>
          {selectedFile && (
            <span className="truncate rounded bg-[#F1F5F9] px-2 py-0.5 font-mono text-[11px] text-[#64748B]">
              {selectedFile}
            </span>
          )}
        </div>
        {selectedFile && (
          <div className="flex shrink-0 items-center gap-1.5">
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              title="Open document in new tab"
              className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#64748B] hover:text-[#172033]"
            >
              <ExternalLink className="h-3 w-3" />
              <span className="hidden sm:inline">Open</span>
            </a>
            <a
              href={fileUrl}
              download={selectedFile}
              title="Download document"
              className="inline-flex items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#64748B] hover:text-[#172033]"
            >
              <Download className="h-3 w-3" />
              <span className="hidden sm:inline">Download</span>
            </a>
          </div>
        )}
      </div>

      {!selectedFile ? (
        <div className="flex h-64 flex-col items-center justify-center p-6 text-center">
          <FileText className="h-8 w-8 text-[#CBD5E1]" />
          <p className="mt-2 text-xs font-medium text-[#64748B]">
            No invoice selected
          </p>
        </div>
      ) : isPdf ? (
        <iframe
          key={selectedFile}
          src={pdfUrl}
          title={`Invoice PDF Preview: ${selectedFile}`}
          className="h-[78vh] min-h-[540px] w-full bg-[#F1F5F9]"
        />
      ) : isImage ? (
        <div className="flex h-[78vh] min-h-[540px] items-center justify-center overflow-auto bg-[#F1F5F9] p-4">
          <img
            key={selectedFile}
            src={fileUrl}
            alt={`Invoice Image Preview: ${selectedFile}`}
            className="max-h-full max-w-full rounded border border-[#E2E8F0] bg-white object-contain shadow-xs"
          />
        </div>
      ) : (
        <div className="flex h-48 flex-col items-center justify-center p-6 text-center text-xs text-[#64748B]">
          <FileText className="mb-2 h-7 w-7 text-[#94A3B8]" />
          JSON fixture selected ({selectedFile}). Upload or select a .pdf or image to view the rendered invoice.
        </div>
      )}
    </section>
  );
}
