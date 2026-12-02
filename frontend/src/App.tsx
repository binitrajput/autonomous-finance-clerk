import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, PanelLeftClose, PanelLeftOpen, X, XCircle } from 'lucide-react';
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
import { ErpExplorer, type SectionKey } from './components/ErpExplorer';
import { ConfirmResetModal } from './components/ConfirmResetModal';
import { AuthModal } from './components/AuthModal';
import { PaymentModal, type PaymentSuccessInfo, type PaymentTarget } from './components/PaymentModal';
import { LoginView, type AuthUserInfo } from './components/LoginView';
import { SettingsModal } from './components/SettingsModal';
import { CommandBar } from './components/CommandBar';
import { BatchQueuePanel } from './components/BatchQueuePanel';

interface ToastState {
  type: 'success' | 'error';
  message: string;
}

export function App() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('afc_demo_auth') === '1';
    } catch {
      return false;
    }
  });
  const [activeTab, setActiveTab] = useState<TabId>('live');
  const [tabDirection, setTabDirection] = useState<'left' | 'right'>('right');
  const TAB_ORDER: TabId[] = ['live', 'batch', 'history', 'erp'];
  const handleTabChange = (nextTab: TabId) => {
    if (nextTab === activeTab) return;
    const prevIdx = TAB_ORDER.indexOf(activeTab);
    const nextIdx = TAB_ORDER.indexOf(nextTab);
    setTabDirection(nextIdx >= prevIdx ? 'right' : 'left');
    setActiveTab(nextTab);
  };
  const [leftPanelOpen, setLeftPanelOpen] = useState<boolean>(true);
  const [leftWidthPct, setLeftWidthPct] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('afc_left_width'));
      return Number.isFinite(saved) && saved >= 24 && saved <= 58 ? saved : 34;
    } catch {
      return 34;
    }
  });
  const [isResizing, setIsResizing] = useState<boolean>(false);
  const splitContainerRef = useRef<HTMLDivElement | null>(null);
  const [erpSection, setErpSection] = useState<SectionKey>('purchase_orders');
  const [health, setHealth] = useState<HealthInfo | null>(null);
  const [invoices, setInvoices] = useState<InvoiceFile[]>([]);
  const [selectedFile, setSelectedFile] = useState<string>('zamp_ZMP-2026-1094.pdf');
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

  // Reset, Auth, Settings, Payment & Toast state
  const [resetModalOpen, setResetModalOpen] = useState<boolean>(false);
  const [resetting, setResetting] = useState<boolean>(false);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [orgSetupPrompt, setOrgSetupPrompt] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<AuthUserInfo | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState<boolean>(false);
  const [selectedModel, setSelectedModel] = useState<string>(() => {
    try {
      return window.localStorage.getItem('afc_model') || '';
    } catch {
      return '';
    }
  });
  const [agentMode, setAgentMode] = useState<'hybrid' | 'react'>(() => {
    try {
      return window.localStorage.getItem('afc_agent_mode') === 'react' ? 'react' : 'hybrid';
    } catch {
      return 'hybrid';
    }
  });
  const [showTokenUsage, setShowTokenUsage] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('afc_show_tokens') !== '0';
    } catch {
      return true;
    }
  });
  const toggleTokenUsage = useCallback(() => {
    setShowTokenUsage((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('afc_show_tokens', next ? '1' : '0');
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  }, []);
  const [paymentTarget, setPaymentTarget] = useState<PaymentTarget | null>(null);
  const [paymentSuccess, setPaymentSuccess] = useState<PaymentSuccessInfo | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [paying, setPaying] = useState<boolean>(false);
  const [paidRefs, setPaidRefs] = useState<Record<number, string>>({});
  const [toast, setToast] = useState<ToastState | null>(null);

  const eventSourceRef = useRef<EventSource | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const sseQueueRef = useRef<Array<() => void>>([]);
  const sseDrainTimerRef = useRef<number | null>(null);

  const enqueueSseUiUpdate = useCallback((fn: () => void) => {
    sseQueueRef.current.push(fn);
    if (sseDrainTimerRef.current !== null) return;

    const drainNext = () => {
      const next = sseQueueRef.current.shift();
      if (!next) {
        sseDrainTimerRef.current = null;
        return;
      }
      next();
      if (sseQueueRef.current.length > 0) {
        sseDrainTimerRef.current = window.setTimeout(drainNext, 500);
      } else {
        sseDrainTimerRef.current = null;
      }
    };

    // Show first event immediately, pace subsequent steps by 500ms for readability
    drainNext();
  }, []);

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
        const loadedInvoices: InvoiceFile[] = invData.invoices || [];
        setInvoices(loadedInvoices);
        setSelectedFile((prev) =>
          loadedInvoices.some((inv) => inv.filename === prev)
            ? prev
            : loadedInvoices[0]?.filename || ''
        );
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
    if (isAuthenticated) {
      fetchData();
    }
    return () => {
      eventSourceRef.current?.close();
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (sseDrainTimerRef.current) window.clearTimeout(sseDrainTimerRef.current);
    };
  }, [isAuthenticated, fetchData]);

  useEffect(() => {
    if (isAuthenticated && (activeTab === 'history' || activeTab === 'erp')) {
      fetchData();
    }
  }, [isAuthenticated, activeTab, fetchData]);

  useEffect(() => {
    fetch('/api/auth/me')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.authenticated) {
          setAuthUser({
            name: data.name || 'User',
            email: data.email,
            org_name: data.org_name || 'Organization',
            mode: data.mode || 'jwt',
            avatar_url: data.avatar_url ?? null,
          });
          setIsAuthenticated(true);
        }
      })
      .catch(() => null);
  }, []);

  const handleEnterDemo = async () => {
    const res = await fetch('/api/auth/demo', { method: 'POST' }).catch(() => null);
    const data = res && res.ok ? await res.json().catch(() => null) : null;
    setAuthUser({
      name: data?.name || 'Demo User',
      email: data?.email || 'demo@radhamadhav.com',
      org_name: data?.org_name || 'Radha Madhav Enterprises',
      mode: 'demo',
      avatar_url: data?.avatar_url ?? '/profile-avatar.png',
    });
    try {
      window.sessionStorage.setItem('afc_demo_auth', '1');
    } catch {
      // ignore storage errors
    }
    setIsAuthenticated(true);
  };

  const handleAuthSuccess = (info: AuthUserInfo) => {
    setAuthUser(info);
    try {
      window.sessionStorage.setItem('afc_demo_auth', '1');
    } catch {
      // ignore storage errors
    }
    setIsAuthenticated(true);
    if (info.is_new_user && info.mode === 'google') {
      setOrgSetupPrompt(true);
      setAuthModalOpen(true);
    }
  };

  const handleRenameOrg = async (newName: string) => {
    const res = await fetch('/api/auth/organization', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ organization_name: newName }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.detail || 'Could not update organization name.');
    }
    const updatedName = data.org_name || newName;
    setAuthUser((prev) => (prev ? { ...prev, org_name: updatedName } : prev));
    setOrgSetupPrompt(false);
    showToast('success', `Organization renamed to '${updatedName}'.`);
  };

  const handleSignOut = async () => {
    await fetch('/api/auth/logout', { method: 'POST' }).catch(() => null);
    try {
      window.sessionStorage.removeItem('afc_demo_auth');
    } catch {
      // ignore storage errors
    }
    setIsAuthenticated(false);
  };

  const handleFileUpload = async (file: File) => {
    setUploadError(null);
    const lower = file.name.toLowerCase();
    if (!/\.(pdf|json|png|jpe?g|webp)$/.test(lower)) {
      setUploadError('Invalid file type. Please upload a .pdf, .png, .jpg, .webp, or .json invoice.');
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

  const startRun = async (overrideFilename?: string, overrideTask?: string) => {
    const targetFile = overrideFilename || selectedFile;
    if (!targetFile && !overrideTask) return;

    const taskText =
      overrideTask?.trim() ||
      customTask.trim() ||
      `Process the invoice in ${targetFile} and explain the validation decision.`;

    const priorContext =
      overrideTask && runResult
        ? `Previous query: "${runResult.final_response?.slice(0, 280) || runResult.reason || ''}"` +
          (runResult.invoice?.file_path ? ` | File: ${String(runResult.invoice.file_path)}` : '')
        : undefined;

    eventSourceRef.current?.close();
    sseQueueRef.current = [];
    if (sseDrainTimerRef.current) {
      window.clearTimeout(sseDrainTimerRef.current);
      sseDrainTimerRef.current = null;
    }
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
          context: priorContext,
          model_name: selectedModel || undefined,
          agent_mode: agentMode,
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
        enqueueSseUiUpdate(() => {
          setSteps((prev) => [...prev, step]);
        });
      });

      es.addEventListener('approval_required', (ev) => {
        const payload = JSON.parse(ev.data);
        enqueueSseUiUpdate(() => {
          setApprovalPrompt(payload);
        });
      });

      es.addEventListener('approval_resolved', () => {
        enqueueSseUiUpdate(() => {
          setApprovalPrompt(null);
          fetchData();
        });
      });

      es.addEventListener('run_completed', (ev) => {
        const payload: RunCompletedPayload = JSON.parse(ev.data);
        es.close();
        enqueueSseUiUpdate(() => {
          setRunResult(payload);
          setIsRunning(false);
          fetchData();
          if (payload.success) {
            showToast('success', `Invoice processed: ${payload.decision}`);
          }
        });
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
      setPaidRefs({});
      setResetModalOpen(false);
      await fetchData();
      showToast('success', 'Demo database reset to clean seed state.');
    } catch {
      showToast('error', 'Failed to reset demo database.');
    } finally {
      setResetting(false);
    }
  };

  const handleOpenPayment = (target: PaymentTarget) => {
    setPaymentError(null);
    setPaymentSuccess(null);
    const ledgerRow = erpState?.ledger?.find((l) => Number(l.id) === target.ledgerId);
    const vendorNameNorm = (target.vendorName || String(ledgerRow?.vendor_name || '')).trim().toLowerCase();
    const vendorRow = erpState?.vendors?.find(
      (v) =>
        (ledgerRow?.vendor_id && Number(v.id) === Number(ledgerRow.vendor_id)) ||
        (vendorNameNorm && String(v.name || '').trim().toLowerCase() === vendorNameNorm)
    );
    setPaymentTarget({
      ...target,
      vendorName: target.vendorName || (vendorRow?.name ? String(vendorRow.name) : undefined),
      bankName: target.bankName || (vendorRow?.bank_name ? String(vendorRow.bank_name) : undefined),
      bankAccount: target.bankAccount || (vendorRow?.bank_account ? String(vendorRow.bank_account) : undefined),
      ifsc: target.ifsc || (vendorRow?.ifsc_or_routing ? String(vendorRow.ifsc_or_routing) : undefined),
      upiId: target.upiId || (vendorRow?.upi_id ? String(vendorRow.upi_id) : undefined),
    });
  };

  const handleConfirmPayment = async (opts?: { paymentRef?: string; method?: 'upi' | 'bank' }) => {
    if (!paymentTarget) return;
    setPaying(true);
    setPaymentError(null);
    try {
      const res = await fetch(`/api/ledger/${paymentTarget.ledgerId}/pay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          payment_ref: opts?.paymentRef || null,
          method: opts?.method || 'bank',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.detail || `Payment failed (HTTP ${res.status})`);
      }
      setPaidRefs((prev) => ({
        ...prev,
        [paymentTarget.ledgerId]: data.payment_reference,
      }));
      setPaymentSuccess({
        paymentReference: data.payment_reference,
        invoiceNumber: data.invoice_number,
        vendorName: paymentTarget.vendorName,
        amount: Number(data.amount ?? paymentTarget.amount),
        currency: data.currency || paymentTarget.currency || 'USD',
      });
      setPaymentTarget(null);
      await fetchData();
      showToast(
        'success',
        `Payment completed for ${data.invoice_number} · Ref: ${data.payment_reference}`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to process simulated payment.';
      setPaymentError(msg);
      showToast('error', msg);
    } finally {
      setPaying(false);
    }
  };

  const handlePayRazorpay = async () => {
    if (!paymentTarget) return;
    setPaying(true);
    setPaymentError(null);
    try {
      const orderRes = await fetch(`/api/ledger/${paymentTarget.ledgerId}/razorpay/order`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currency: paymentTarget.currency || 'INR' }),
      });
      const order = await orderRes.json().catch(() => ({}));
      if (!orderRes.ok) {
        setPaymentError(order.detail || 'Could not initialize Razorpay order.');
        setPaying(false);
        return;
      }

      const loadRazorpay = (): Promise<void> =>
        new Promise((resolve, reject) => {
          const w = window as unknown as { Razorpay?: unknown };
          if (w.Razorpay) {
            resolve();
            return;
          }
          const script = document.createElement('script');
          script.src = 'https://checkout.razorpay.com/v1/checkout.js';
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () => reject(new Error('Failed to load Razorpay Checkout'));
          document.head.appendChild(script);
        });

      await loadRazorpay();
      type RazorpayCtor = new (opts: Record<string, unknown>) => { open: () => void };
      const Razorpay = (window as unknown as { Razorpay: RazorpayCtor }).Razorpay;
      const rzp = new Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: authUser?.org_name || 'Autonomous Finance Clerk',
        description: `Invoice ${paymentTarget.invoiceNumber}`,
        order_id: order.order_id,
        prefill: {
          name: authUser?.name || '',
          email: authUser?.email || '',
        },
        modal: {
          ondismiss: () => setPaying(false),
        },
        handler: async (resp: {
          razorpay_order_id: string;
          razorpay_payment_id: string;
          razorpay_signature: string;
        }) => {
          try {
            const verifyRes = await fetch(`/api/ledger/${paymentTarget.ledgerId}/razorpay/verify`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(resp),
            });
            const vData = await verifyRes.json().catch(() => ({}));
            if (!verifyRes.ok) {
              setPaymentError(vData.detail || 'Razorpay signature verification failed.');
              return;
            }
            const paidRef = vData.payment_reference || resp.razorpay_payment_id;
            setPaidRefs((prev) => ({
              ...prev,
              [paymentTarget.ledgerId]: paidRef,
            }));
            setPaymentSuccess({
              paymentReference: paidRef,
              invoiceNumber: paymentTarget.invoiceNumber,
              vendorName: paymentTarget.vendorName,
              amount: paymentTarget.amount,
              currency: paymentTarget.currency || order.currency,
            });
            await fetchData();
            showToast('success', `Razorpay verified (${vData.payment_reference}). Ledger marked Paid.`);
          } catch {
            setPaymentError('Failed to verify Razorpay payment.');
          } finally {
            setPaying(false);
          }
        },
      });
      rzp.open();
    } catch (err) {
      setPaymentError(err instanceof Error ? err.message : 'Razorpay initialization failed.');
      setPaying(false);
    }
  };

  const handleStartResize = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setIsResizing(true);
    const onMove = (ev: MouseEvent) => {
      const container = splitContainerRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      if (rect.width <= 0) return;
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(72, Math.max(24, Math.round(pct * 10) / 10));
      setLeftWidthPct(clamped);
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setLeftWidthPct((current) => {
        try {
          window.localStorage.setItem('afc_left_width', String(current));
        } catch {
          // ignore
        }
        return current;
      });
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  }, []);

  if (!isAuthenticated) {
    return <LoginView onEnterDemo={handleEnterDemo} onAuthSuccess={handleAuthSuccess} />;
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#172033]">
      <AppHeader
        activeTab={activeTab}
        onTabChange={handleTabChange}
        onSelectErpSection={setErpSection}
        runCount={runs.length}
        userName={authUser?.name}
        workspaceName={authUser?.org_name}
        avatarUrl={authUser?.avatar_url}
        onOpenAuth={() => setAuthModalOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
        onSignOut={handleSignOut}
      />

      <main className="mx-auto min-h-[calc(100vh-84px)] max-w-[1440px] px-4 py-6 sm:px-6">
        <div
          key={activeTab}
          className={tabDirection === 'right' ? 'tab-enter-right' : 'tab-enter-left'}
        >
          {activeTab === 'live' && (
          <div
            ref={splitContainerRef}
            className={`flex flex-col gap-6 lg:flex-row lg:items-stretch lg:gap-0 ${
              isResizing ? 'select-none [&_iframe]:pointer-events-none' : ''
            }`}
          >
            {/* Left Column: Invoice Intake, Configuration & Document Preview */}
            {leftPanelOpen ? (
              <>
                <div
                  style={{ ['--left-w' as string]: `${leftWidthPct}%` }}
                  className="w-full space-y-6 lg:w-[var(--left-w)] lg:shrink-0 lg:pr-3"
                >
                <section className="space-y-4 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs sm:p-5">
                  <div className="flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-[#172033]">Invoice Intake</h2>
                    <button
                      type="button"
                      onClick={() => setLeftPanelOpen(false)}
                      title="Collapse intake panel"
                      aria-label="Collapse intake panel"
                      className="rounded-md p-1.5 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#172033]"
                    >
                      <PanelLeftClose className="h-4 w-4" />
                    </button>
                  </div>

                  <InvoiceUpload
                    uploadedFile={uploadedFile}
                    uploading={uploading}
                    uploadError={uploadError}
                    disabled={isRunning}
                    onUpload={handleFileUpload}
                    onRemove={handleRemoveUpload}
                  />

                  {authUser?.mode === 'demo' && (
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
                  )}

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

                {/* LeetCode-style draggable vertical splitter */}
                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize left panel"
                  title="Drag to resize (double-click to reset)"
                  onMouseDown={handleStartResize}
                  onDoubleClick={() => {
                    setLeftWidthPct(34);
                    try {
                      window.localStorage.setItem('afc_left_width', '34');
                    } catch {
                      // ignore
                    }
                  }}
                  className="group relative hidden w-4 shrink-0 cursor-col-resize items-stretch justify-center lg:flex"
                >
                  <div
                    className={`w-[2px] rounded-full transition-colors ${
                      isResizing
                        ? 'bg-[#111827]'
                        : 'bg-[#E2E8F0] group-hover:bg-[#111827]'
                    }`}
                  />
                  <div
                    className={`absolute top-1/2 -translate-y-1/2 rounded-full border px-0.5 py-2 transition-opacity ${
                      isResizing
                        ? 'border-[#111827] bg-[#111827] opacity-100'
                        : 'border-[#CBD5E1] bg-white opacity-0 shadow-xs group-hover:opacity-100'
                    }`}
                  >
                    <div
                      className={`h-3 w-0.5 rounded-full ${
                        isResizing ? 'bg-white' : 'bg-[#64748B]'
                      }`}
                    />
                  </div>
                </div>
              </>
            ) : (
              <div className="flex shrink-0 flex-row items-center justify-between rounded-xl border border-[#E2E8F0] bg-white p-2 shadow-xs lg:mr-4 lg:w-12 lg:flex-col lg:py-3">
                <button
                  type="button"
                  onClick={() => setLeftPanelOpen(true)}
                  title="Expand intake & preview panel"
                  aria-label="Expand intake & preview panel"
                  className="rounded-lg p-2 text-[#64748B] transition hover:bg-[#F1F5F9] hover:text-[#172033]"
                >
                  <PanelLeftOpen className="h-4 w-4" />
                </button>
                <span className="text-[11px] font-medium text-[#64748B] lg:hidden">
                  {selectedFile}
                </span>
              </div>
            )}

            {/* Right Column: Command Bar, Execution Pipeline, Decision Results & Agent Activity */}
            <div className="min-w-0 flex-1 space-y-6 lg:pl-2">
              <CommandBar
                isRunning={isRunning}
                uploading={uploading}
                onSubmitQuery={(q) => startRun(undefined, q)}
                onAttachFile={handleFileUpload}
              />

              <ExecutionPipeline
                steps={steps}
                isRunning={isRunning}
                approvalPrompt={approvalPrompt}
                runResult={runResult}
                wideLayout={!leftPanelOpen}
              />

              <DecisionPanel
                isRunning={isRunning}
                steps={steps}
                approvalPrompt={approvalPrompt}
                runResult={runResult}
                paidRefs={paidRefs}
                showTokenUsage={showTokenUsage}
                onApprove={handleApproval}
                onPayNow={handleOpenPayment}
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

        {activeTab === 'batch' && (
          <BatchQueuePanel
            invoices={invoices}
            threshold={threshold}
            autoApprove={autoApprove}
            modelName={selectedModel || health?.model_name}
            agentMode={agentMode}
            showTokenUsage={showTokenUsage}
            onRefreshData={fetchData}
            onShowToast={showToast}
          />
        )}

        {activeTab === 'history' && (
          <RunHistory
            runs={runs}
            ledgerEntries={erpState?.ledger || []}
            invoices={invoices}
            loading={dataLoading}
            error={dataError}
            onPayNow={handleOpenPayment}
          />
        )}

        {activeTab === 'erp' && (
          <ErpExplorer
            erpState={erpState}
            loading={dataLoading}
            activeSection={erpSection}
            onSectionChange={setErpSection}
            onPayNow={handleOpenPayment}
            onRefreshData={fetchData}
            onShowToast={showToast}
          />
        )}
        </div>
      </main>

      <SettingsModal
        open={settingsModalOpen}
        health={health}
        threshold={threshold}
        isRunning={isRunning}
        resetting={resetting}
        showTokenUsage={showTokenUsage}
        selectedModel={selectedModel}
        agentMode={agentMode}
        avatarUrl={authUser?.avatar_url}
        userName={authUser?.name}
        onUpdateAvatar={async (newUrl) => {
          const res = await fetch('/api/auth/avatar', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ avatar_url: newUrl }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            showToast('error', data.detail || 'Could not update profile logo.');
            return;
          }
          setAuthUser((prev) =>
            prev ? { ...prev, avatar_url: data.avatar_url ?? null } : prev,
          );
          showToast('success', newUrl ? 'Profile logo updated.' : 'Reset to default logo.');
        }}
        onChangeModel={(m) => {
          setSelectedModel(m);
          try {
            window.localStorage.setItem('afc_model', m);
          } catch {
            // ignore
          }
        }}
        onChangeAgentMode={(mode) => {
          setAgentMode(mode);
          try {
            window.localStorage.setItem('afc_agent_mode', mode);
          } catch {
            // ignore
          }
        }}
        onToggleTokenUsage={toggleTokenUsage}
        onRazorpayUpdated={(configured) =>
          setHealth((prev) => (prev ? { ...prev, razorpay_configured: configured } : prev))
        }
        onClose={() => setSettingsModalOpen(false)}
        isDemo={authUser?.mode === 'demo'}
        onRequestReset={() => setResetModalOpen(true)}
      />

      <ConfirmResetModal
        open={resetModalOpen}
        resetting={resetting}
        onCancel={() => setResetModalOpen(false)}
        onConfirm={handleConfirmReset}
      />

      <AuthModal
        open={authModalOpen}
        authUser={authUser}
        setupMode={orgSetupPrompt}
        onClose={() => {
          setAuthModalOpen(false);
          setOrgSetupPrompt(false);
        }}
        onRenameOrg={handleRenameOrg}
        onSwitchToDemo={async () => {
          await handleEnterDemo();
          await fetchData();
          showToast('success', 'Switched to Demo Workspace (Radha Madhav Enterprises).');
        }}
        onSignOut={handleSignOut}
      />

      <PaymentModal
        target={paymentTarget}
        paying={paying}
        paymentSuccess={paymentSuccess}
        paymentError={paymentError}
        razorpayEnabled={Boolean(health?.razorpay_configured)}
        onCancel={() => {
          setPaymentTarget(null);
          setPaymentSuccess(null);
          setPaymentError(null);
        }}
        onConfirm={handleConfirmPayment}
        onPayRazorpay={handlePayRazorpay}
      />

      {toast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex max-w-sm items-center justify-between gap-3 rounded-lg border border-[#E2E8F0] bg-white px-4 py-3 text-xs font-medium text-[#172033] shadow-lg"
        >
          <div className="flex items-center gap-2.5">
            {toast.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[#16A34A]" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 text-[#DC2626]" />
            )}
            <span>{toast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-[#64748B] hover:text-[#172033]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default App;
