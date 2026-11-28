import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, X, XCircle } from 'lucide-react';
import type {
  ApprovalPrompt,
  ErpState,
  HealthInfo,
  InvoiceFile,
  ProcessRunRecord,
  RunCompletedPayload,
  RunStep,
} from './types';
import { AppHeader, type TabId } from './components/AppHeader';
import { InvoiceUpload, type UploadedFileState } from './components/InvoiceUpload';
import { SampleInvoiceSelector } from './components/SampleInvoiceSelector';
import { InvoiceConfiguration } from './components/InvoiceConfiguration';
import { AgentRunButton } from './components/AgentRunButton';
import { DocumentPreview } from './components/DocumentPreview';
import { ExecutionPipeline } from './components/ExecutionPipeline';
import { DecisionPanel } from './components/DecisionPanel';
import { AgentToolTrace } from './components/AgentToolTrace';
import { RunHistory } from './components/RunHistory';
import { ErpExplorer } from './components/ErpExplorer';
import { ConfirmResetModal } from './components/ConfirmResetModal';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

export function App() {
  const [activeTab, setActiveTab] = useState<TabId>('live');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [invoices, setInvoices] = useState<InvoiceFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('tcs_INV-2026-4410.pdf');
  const [customTask, setCustomTask] = useState<string>('');
  const [threshold, setThreshold] = useState<number>(1000);
  const [autoApprove, setAutoApprove] = useState<boolean>(false);

  // Upload state
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadedFile, setUploadedFile] = useState<UploadedFileState | null>(null);

  // Live run state
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [activeRunId, setActiveRunId] = useState<string | null>(null);
  const [steps, setSteps] = useState<RunStep[]>([]);
  const [approvalPrompt, setApprovalPrompt] = useState<ApprovalPrompt | null>(null);
  const [runResult, setRunResult] = useState<RunCompletedPayload | null>(null);
  const [expandedStep, setExpandedStep] = useState<number | null>(null);

  // Dashboard & ERP state
  const [runs, setRuns] = useState<ProcessRunRecord[]>([]);
  const [erpState, setErpState] = useState<ErpState | null>(null);
  const [dataLoading, setDataLoading] = useState<boolean>(true);
  const [dataError, setDataError] = useState<string | null>(null);

  // Reset & Toast state
  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [resetting, setResetting] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((type: ToastState['type'], message: string) => {
    setToast({ type, message });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchData = useCallback(async () => {
    try {
      setDataError(null);
      const [hRes, invRes, runsRes, erpRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/invoices'),
        fetch('/api/runs'),
        fetch('/api/erp/state'),
      ]);
      if (hRes.ok) {
        const hData: HealthInfo = await hRes.json();
        setHealth(hData);
        setThreshold(hData.approval_threshold);
      }
      if (invRes.ok) {
        const invData = await invRes.json();
        setInvoices(invData.invoices || []);
      }
      if (runsRes.ok) {
        const rData = await runsRes.json();
        setRuns(rData.runs || []);
      }
      if (erpRes.ok) {
        setErpState(await erpRes.json());
      }
    } catch {
      setDataError('Could not connect to the backend API.');
    } finally {
      setDataLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
    return () => {
      eventSourceRef.current?.close();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, [fetchData]);

  useEffect(() => {
    if (activeTab === 'history' || activeTab === 'erp') {
      fetchData();
    }
  }, [activeTab, fetchData]);

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.json')) {
      setUploadError('Invalid file type. Please upload a .pdf or .json invoice.');
      return;
    }

    setUploading(true);
    const form = new FormData();
    form.append('file', file);

    try {
      const res = await fetch('/api/invoices/upload', { method: 'POST', body: form });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        const msg = err.detail || 'Upload failed.';
        setUploadError(msg);
        showToast('error', msg);
        return;
      }
      const data = await res.json();
      setSelectedFile(data.filename);
      setUploadedFile({
        filename: data.filename,
        size_bytes: data.size_bytes,
        version: Date.now(),
      });
      setRunResult(null);
      setSteps([]);
      showToast('success', `Uploaded ${data.filename}`);
      await fetchData();
    } catch {
      const msg = 'Could not reach backend to upload file.';
      setUploadError(msg);
      showToast('error', msg);
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveUpload = () => {
    setUploadedFile(null);
    setUploadError(null);
    setSelectedFile('tcs_INV-2026-4410.pdf');
  };

  const startRun = async (overrideFilename?: string) => {
    const targetFile = overrideFilename || selectedFile;
    if (!targetFile) return;

    const taskText =
      customTask.trim() ||
      `Process the invoice in ${targetFile} and explain the validation decision.`;

    eventSourceRef.current?.close();
    setIsRunning(true);
    setSteps([]);
    setRunResult(null);
    setApprovalPrompt(null);
    setExpandedStep(null);

    if (overrideFilename) {
      setSelectedFile(overrideFilename);
      setUploadedFile(null);
    }

    try {
      const res = await fetch('/api/runs/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          task: taskText,
          filename: targetFile,
          approval_threshold: threshold,
          auto_approve: autoApprove,
        }),
      });
      if (!res.ok) {
        throw new Error('Failed to start run');
      }
      const { run_id } = await res.json();
      setActiveRunId(run_id);

      const es = new EventSource(`/api/runs/${run_id}/stream`);
      eventSourceRef.current = es;

      es.addEventListener('step', (ev) => {
        const step: RunStep = JSON.parse(ev.data);
        setSteps((prev) => [...prev, step]);
      });

      es.addEventListener('approval_required', (ev) => {
        setApprovalPrompt(JSON.parse(ev.data));
      });

      es.addEventListener('approval_resolved', () => {
        setApprovalPrompt(null);
        fetchData();
      });

      es.addEventListener('run_completed', (ev) => {
        const payload: RunCompletedPayload = JSON.parse(ev.data);
        setRunResult(payload);
        setIsRunning(false);
        es.close();
        fetchData();
        if (payload.success) {
          showToast('success', `Invoice processed: ${payload.decision}`);
        }
      });

      es.onerror = () => {
        setIsRunning(false);
        es.close();
        showToast('error', 'Lost connection to live run stream.');
      };
    } catch {
      setIsRunning(false);
      showToast('error', 'Failed to start autonomous agent run.');
    }
  };

  const handleApproval = async (approved: boolean) => {
    if (!activeRunId) return;
    await fetch(`/api/runs/${activeRunId}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved }),
    });
    setApprovalPrompt(null);
  };

  const handleConfirmReset = async () => {
    setResetting(true);
    try {
      const res = await fetch('/api/erp/reset', { method: 'POST' });
      if (!res.ok) throw new Error('Reset failed');
      setRunResult(null);
      setSteps([]);
      setApprovalPrompt(null);
      setResetModalOpen(false);
      await fetchData();
      showToast('success', 'Demo database reset to clean seed state.');
    } catch {
      showToast('error', 'Failed to reset demo database.');
    } finally {
      setResetting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#172033]">
      <AppHeader
        activeTab={activeTab}
        onTabChange={setActiveTab}
        runCount={runs.length}
        health={health}
        isRunning={isRunning}
        resetting={resetting}
        onRequestReset={() => setResetModalOpen(true)}
      />

      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6">
        {toast && (
          <div
            role="status"
            className={`mb-5 flex items-center justify-between gap-3 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-xs ${
              toast.type === 'success'
                ? 'border-emerald-200 bg-emerald-50 text-[#16A34A]'
                : 'border-red-200 bg-red-50 text-[#DC2626]'
            }`}
          >
            <div className="flex items-center gap-2">
              {toast.type === 'success' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              ) : (
                <XCircle className="h-4 w-4 shrink-0" />
              )}
              <span>{toast.message}</span>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="Dismiss notification"
              className="opacity-75 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {activeTab === 'live' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Column: Invoice Intake, Configuration & Document Preview */}
            <div className="space-y-6 lg:col-span-5">
              <section className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-[#172033]">Invoice Intake</h2>
                  <span className="text-[11px] text-[#64748B]">PDF / JSON</span>
                </div>

                <InvoiceUpload
                  uploadedFile={uploadedFile}
                  uploading={uploading}
                  uploadError={uploadError}
                  disabled={isRunning}
                  onUpload={handleFileUpload}
                  onRemove={handleRemoveUpload}
                />

                <SampleInvoiceSelector
                  selectedFile={selectedFile}
                  disabled={isRunning}
                  onSelect={(file) => {
                    setSelectedFile(file);
                    setUploadedFile(null);
                    setRunResult(null);
                    setSteps([]);
                    setApprovalPrompt(null);
                  }}
                />

                <InvoiceConfiguration
                  invoices={invoices}
                  selectedFile={selectedFile}
                  threshold={threshold}
                  autoApprove={autoApprove}
                  customTask={customTask}
                  disabled={isRunning}
                  onSelectFile={(f) => {
                    setSelectedFile(f);
                    setUploadedFile(null);
                  }}
                  onThresholdChange={setThreshold}
                  onAutoApproveChange={setAutoApprove}
                  onCustomTaskChange={setCustomTask}
                />

                <AgentRunButton
                  isRunning={isRunning}
                  runResult={runResult}
                  disabled={!selectedFile}
                  onClick={() => startRun()}
                />
              </section>

              <DocumentPreview selectedFile={selectedFile} />
            </div>

            {/* Right Column: Execution Pipeline, Decision Results & Agent Activity */}
            <div className="space-y-6 lg:col-span-7">
              <ExecutionPipeline
                steps={steps}
                isRunning={isRunning}
                approvalPrompt={approvalPrompt}
                runResult={runResult}
              />

              <DecisionPanel
                isRunning={isRunning}
                approvalPrompt={approvalPrompt}
                runResult={runResult}
                onApprove={handleApproval}
                onViewInvoice={() => {
                  document
                    .getElementById('document-preview-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                onInspectTrace={() => {
                  if (steps.length > 0) setExpandedStep(steps[0].step);
                  document
                    .getElementById('agent-tool-trace-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              />

              <AgentToolTrace
                steps={steps}
                runResult={runResult}
                expandedStep={expandedStep}
                onToggleStep={setExpandedStep}
              />
            </div>
          </div>
        )}

        {activeTab === 'history' && (
          <RunHistory runs={runs} loading={dataLoading} error={dataError} />
        )}

        {activeTab === 'erp' && (
          <ErpExplorer erpState={erpState} loading={dataLoading} />
        )}
      </main>

      <ConfirmResetModal
        open={resetModalOpen}
        resetting={resetting}
        onCancel={() => setResetModalOpen(false)}
        onConfirm={handleConfirmReset}
      />
    </div>
  );
}

export default App;
