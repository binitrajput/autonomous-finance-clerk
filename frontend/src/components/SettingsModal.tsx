import type { CSSProperties } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Cpu, Eye, EyeOff, RefreshCw, ShieldCheck, SlidersHorizontal, Upload, X } from 'lucide-react';
import type { HealthInfo } from '../types';

interface SettingsModalProps {
  open: boolean;
  health: HealthInfo | null;
  threshold: number;
  isRunning: boolean;
  resetting: boolean;
  showTokenUsage: boolean;
  selectedModel: string;
  agentMode: 'hybrid' | 'react';
  avatarUrl?: string | null;
  userName?: string;
  isDemo?: boolean;
  onChangeModel: (model: string) => void;
  onChangeAgentMode: (mode: 'hybrid' | 'react') => void;
  onToggleTokenUsage: () => void;
  onUpdateAvatar: (avatarUrl: string | null) => Promise<void>;
  onRazorpayUpdated?: (configured: boolean) => void;
  onClose: () => void;
  onRequestReset: () => void;
}

export function SettingsModal({
  open,
  health,
  threshold,
  isRunning,
  resetting,
  showTokenUsage,
  selectedModel,
  agentMode,
  avatarUrl,
  userName = 'User',
  isDemo = false,
  onChangeModel,
  onChangeAgentMode,
  onToggleTokenUsage,
  onUpdateAvatar,
  onRazorpayUpdated,
  onClose,
  onRequestReset,
}: SettingsModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [savingAvatar, setSavingAvatar] = useState(false);
  const [rzpKeyId, setRzpKeyId] = useState('');
  const [rzpKeySecret, setRzpKeySecret] = useState('');
  const [showRzpSecret, setShowRzpSecret] = useState(false);
  const [rzpConfigured, setRzpConfigured] = useState(false);
  const [rzpUsingDefault, setRzpUsingDefault] = useState(false);
  const [savingRzp, setSavingRzp] = useState(false);
  const [rzpStatusMsg, setRzpStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setRzpStatusMsg(null);
    setRzpKeySecret('');
    fetch('/api/org/razorpay')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!data) return;
        setRzpKeyId(data.key_id || '');
        setRzpConfigured(Boolean(data.configured));
        setRzpUsingDefault(Boolean(data.using_demo_default));
      })
      .catch(() => null);
  }, [open]);

  if (!open) return null;

  const initials =
    userName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'U';

  const handleAvatarFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = async () => {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/webp', 0.88);
        setSavingAvatar(true);
        try {
          await onUpdateAvatar(dataUrl);
        } finally {
          setSavingAvatar(false);
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="backdrop-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        className="modal-pop-in max-h-[88vh] w-full max-w-md overflow-y-auto rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#111827] text-white">
              <SlidersHorizontal className="h-4 w-4" />
            </div>
            <div>
              <h2 id="settings-modal-title" className="text-sm font-semibold text-[#172033]">
                System Settings
              </h2>
              <p className="text-[11px] text-[#64748B]">
                AI engine configuration and demo database controls
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3 text-xs">
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[#64748B]">
                <Cpu className="h-3.5 w-3.5" /> AI Model (Plug &amp; Play)
              </span>
              <select
                value={selectedModel}
                onChange={(e) => onChangeModel(e.target.value)}
                className="max-w-[205px] rounded-md border border-[#E2E8F0] bg-white px-2 py-1 font-mono text-[11px] text-[#172033] focus:border-[#111827] focus:outline-none"
              >
                <option value="">
                  Server Default ({health?.has_api_key ? health.model_name : 'Deterministic'})
                </option>
                <option value="groq/openai/gpt-oss-20b">groq/openai/gpt-oss-20b</option>
                <option value="groq/llama-3.3-70b-versatile">groq/llama-3.3-70b-versatile</option>
                <option value="gemini/gemini-3.8-flash">gemini/gemini-3.8-flash</option>
                <option value="Deterministic Engine">Deterministic Engine (Offline)</option>
              </select>
            </div>
            <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-[#E2E8F0] pt-2.5">
              <span className="text-[#64748B]">Agent Pipeline Mode</span>
              <select
                value={agentMode}
                onChange={(e) => onChangeAgentMode(e.target.value as 'hybrid' | 'react')}
                className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1 text-[11px] font-medium text-[#172033] focus:border-[#111827] focus:outline-none"
              >
                <option value="hybrid">Hybrid (1-Call LLM + Deterministic)</option>
                <option value="react">ReAct (Multi-Step LLM Loop)</option>
              </select>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-[#E2E8F0] pt-2.5">
              <span className="text-[#64748B]">Approval Threshold</span>
              <span className="font-semibold text-[#172033]">
                ${threshold.toLocaleString()}
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-[#E2E8F0] pt-2.5">
              <div>
                <span className="block font-medium text-[#172033]">Show Live Token Usage</span>
                <span className="text-[11px] text-[#64748B]">
                  Display per-run &amp; batch LLM token metrics
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={showTokenUsage}
                onClick={onToggleTokenUsage}
                className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                  showTokenUsage ? 'bg-[#111827]' : 'bg-[#CBD5E1]'
                }`}
              >
                <span
                  className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                    showTokenUsage ? 'translate-x-4.5' : 'translate-x-1'
                  }`}
                />
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] p-3.5">
            <p className="font-semibold text-[#172033]">Profile / Organization Logo</p>
            <p className="mt-0.5 text-[11px] text-[#64748B]">
              Customize your workspace avatar (Google users inherit their Google photo by default).
            </p>
            <div className="mt-2.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-full border border-[#E2E8F0] bg-[#111827] text-xs font-semibold text-white">
                  {avatarUrl ? (
                    <img
                      src={avatarUrl}
                      alt={userName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span>{initials}</span>
                  )}
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleAvatarFile(f);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#172033] hover:bg-[#F8FAFC] disabled:opacity-50"
                >
                  <Upload className="h-3 w-3" />
                  <span>{savingAvatar ? 'Saving...' : 'Upload Logo'}</span>
                </button>
              </div>
              {avatarUrl && (
                <button
                  type="button"
                  disabled={savingAvatar}
                  onClick={async () => {
                    setSavingAvatar(true);
                    try {
                      await onUpdateAvatar(null);
                    } finally {
                      setSavingAvatar(false);
                    }
                  }}
                  className="text-[11px] font-medium text-[#64748B] hover:text-[#172033]"
                >
                  Reset Default
                </button>
              )}
            </div>
          </div>

          <div className="rounded-lg border border-[#E2E8F0] p-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
                <p className="font-semibold text-[#172033]">Razorpay Account</p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                  rzpConfigured
                    ? 'bg-emerald-50 text-[#16A34A]'
                    : 'bg-slate-100 text-[#64748B]'
                }`}
              >
                {rzpUsingDefault ? 'Demo Default' : rzpConfigured ? 'Connected' : 'Not Connected'}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Connect your organization&apos;s Razorpay Key ID &amp; Secret for vendor payouts.
            </p>
            <div className="mt-2.5 space-y-2.5">
              <div>
                <label
                  htmlFor="razorpay-key-id"
                  className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[#64748B]"
                >
                  Razorpay Key ID
                </label>
                <input
                  id="razorpay-key-id"
                  name="razorpay_key_id"
                  type="text"
                  autoComplete="off"
                  data-lpignore="true"
                  value={rzpKeyId}
                  onChange={(e) => setRzpKeyId(e.target.value)}
                  placeholder="e.g. rzp_test_... or rzp_live_..."
                  className="w-full rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#172033] focus:border-[#111827] focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="razorpay-key-secret"
                  className="mb-1 block text-[10px] font-medium uppercase tracking-wider text-[#64748B]"
                >
                  Razorpay Key Secret
                </label>
                <div className="relative">
                  <input
                    id="razorpay-key-secret"
                    name="razorpay_key_secret"
                    type="text"
                    autoComplete="off"
                    data-lpignore="true"
                    data-1p-ignore="true"
                    spellCheck={false}
                    style={!showRzpSecret ? ({ WebkitTextSecurity: 'disc' } as CSSProperties) : undefined}
                    value={rzpKeySecret}
                    onChange={(e) => setRzpKeySecret(e.target.value)}
                    placeholder={
                      rzpConfigured && !rzpUsingDefault
                        ? 'Key Secret saved (leave blank to keep)'
                        : 'Enter your Razorpay Key Secret'
                    }
                    className="w-full rounded-lg border border-[#CBD5E1] bg-white py-1.5 pl-2.5 pr-8 font-mono text-xs text-[#172033] focus:border-[#111827] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowRzpSecret((v) => !v)}
                    aria-label={showRzpSecret ? 'Hide Razorpay Key Secret' : 'Show Razorpay Key Secret'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#64748B] hover:text-[#172033]"
                  >
                    {showRzpSecret ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
              </div>
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={savingRzp || !rzpKeyId.trim()}
                    onClick={async () => {
                      setSavingRzp(true);
                      setRzpStatusMsg(null);
                      try {
                        const res = await fetch('/api/org/razorpay', {
                          method: 'POST',
                          headers: { 'Content-Type': 'application/json' },
                          body: JSON.stringify({
                            key_id: rzpKeyId.trim(),
                            key_secret: rzpKeySecret.trim(),
                          }),
                        });
                        const data = await res.json().catch(() => ({}));
                        if (!res.ok) {
                          setRzpStatusMsg(data.detail || 'Could not save Razorpay keys.');
                          return;
                        }
                        setRzpConfigured(Boolean(data.configured));
                        setRzpUsingDefault(false);
                        setRzpKeySecret('');
                        setRzpStatusMsg('Razorpay keys saved.');
                        onRazorpayUpdated?.(Boolean(data.configured));
                      } finally {
                        setSavingRzp(false);
                      }
                    }}
                    className="rounded-lg bg-[#111827] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1F2937] disabled:opacity-50"
                  >
                    {savingRzp ? 'Saving...' : 'Save Keys'}
                  </button>
                  {rzpConfigured && !rzpUsingDefault && (
                    <button
                      type="button"
                      disabled={savingRzp}
                      onClick={async () => {
                        setSavingRzp(true);
                        setRzpStatusMsg(null);
                        try {
                          const res = await fetch('/api/org/razorpay', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ key_id: '', key_secret: '' }),
                          });
                          const data = await res.json().catch(() => ({}));
                          if (res.ok) {
                            setRzpKeyId('');
                            setRzpKeySecret('');
                            setRzpConfigured(Boolean(data.configured));
                            setRzpUsingDefault(Boolean(isDemo && data.configured));
                            setRzpStatusMsg('Razorpay keys removed.');
                            onRazorpayUpdated?.(Boolean(data.configured));
                          }
                        } finally {
                          setSavingRzp(false);
                        }
                      }}
                      className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 text-[11px] font-medium text-[#64748B] hover:text-[#DC2626]"
                    >
                      Disconnect
                    </button>
                  )}
                </div>
                {rzpStatusMsg && (
                  <span className="text-[11px] text-[#64748B]">{rzpStatusMsg}</span>
                )}
              </div>
            </div>
          </div>

          {isDemo && (
            <div className="rounded-lg border border-[#E2E8F0] p-3.5">
              <p className="font-semibold text-[#172033]">Demo Database</p>
              <p className="mt-1 text-[11px] text-[#64748B]">
                Restore all vendors, purchase orders, ledger entries, and run history back to the
                initial seed state.
              </p>
              <button
                type="button"
                disabled={resetting || isRunning}
                onClick={() => {
                  onClose();
                  onRequestReset();
                }}
                className="group mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#E2E8F0] bg-white px-3 py-1.5 text-xs font-medium text-[#172033] transition hover:border-red-200 hover:bg-red-50 hover:text-[#DC2626] disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 text-[#64748B] transition-colors group-hover:text-[#DC2626] ${
                    resetting ? 'animate-spin' : ''
                  }`}
                />
                <span>Reset Demo Database</span>
              </button>
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#111827] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
