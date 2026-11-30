import { useState } from 'react';
import { Building2, CheckCircle2, Info, UserCheck, X } from 'lucide-react';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSignOut: () => void;
}

export function AuthModal({ open, onClose, onSignOut }: AuthModalProps) {
  const [googleNotice, setGoogleNotice] = useState(false);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
    >
      <div className="w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#111827] text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 id="auth-modal-title" className="text-sm font-semibold text-[#172033]">
                Workspace &amp; Authentication
              </h2>
              <p className="text-[11px] text-[#64748B]">
                Demo sandbox or enterprise Google SSO
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close workspace dialog"
            className="rounded-md p-1 text-[#64748B] hover:bg-[#F1F5F9] hover:text-[#172033]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {/* Active Demo User */}
          <div className="rounded-lg border border-[#111827] bg-[#F8FAFC] p-3.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#111827]" />
                <span className="text-xs font-semibold text-[#172033]">
                  Demo User (Open Access)
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-[#16A34A]">
                <CheckCircle2 className="h-3 w-3" /> Active
              </span>
            </div>
            <p className="mt-1.5 text-[11px] text-[#64748B]">
              Workspace: <strong className="text-[#172033]">Radha Madhav Enterprises</strong> ·
              Pre-seeded with live vendor POs and sample PDFs for instant evaluation.
            </p>
            <div className="mt-3 flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-lg bg-[#111827] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1F2937]"
              >
                Continue as Demo User
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignOut();
                }}
                className="rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-medium text-[#DC2626] hover:bg-red-50"
              >
                Sign Out
              </button>
            </div>
          </div>

          {/* Google SSO (Future Multi-Tenant) */}
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            <p className="text-xs font-semibold text-[#172033]">
              Business Multi-Tenant SSO
            </p>
            <p className="mt-1 text-[11px] text-[#64748B]">
              Connect your company Google Workspace account to isolate vendors, POs, and ledger
              entries by organization.
            </p>
            <button
              type="button"
              onClick={() => setGoogleNotice(true)}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#172033] transition hover:bg-[#F1F5F9]"
            >
              <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                />
              </svg>
              Sign in with Google
            </button>

            {googleNotice && (
              <div className="mt-2.5 flex items-start gap-2 rounded-md border border-[#E2E8F0] bg-white p-2 text-[11px] text-[#172033]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" />
                <span>
                  Google OAuth 2.0 is scoped for multi-tenant production rollout (configured via{' '}
                  <code className="font-mono">GOOGLE_CLIENT_ID</code>). Using Demo User workspace
                  for live evaluation.
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
