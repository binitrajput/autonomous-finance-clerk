import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Info,
  Loader2,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';

interface LoginViewProps {
  onEnterDemo: () => Promise<void>;
}

export function LoginView({ onEnterDemo }: LoginViewProps) {
  const [entering, setEntering] = useState(false);
  const [googleNotice, setGoogleNotice] = useState(false);

  const handleDemoClick = async () => {
    setEntering(true);
    try {
      await onEnterDemo();
    } finally {
      setEntering(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F8FAFC] px-4 py-10 text-[#172033]">
      <div />

      <div className="mx-auto w-full max-w-md">
        {/* Brand Header */}
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#111827] text-white shadow-sm">
            <Activity className="h-6 w-6 text-white" />
          </div>
          <h1 className="mt-4 text-xl font-semibold tracking-tight text-[#172033]">
            Autonomous Finance Clerk
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            AI-Powered Invoice Processing Agent
          </p>
        </div>

        {/* Login Card */}
        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          <h2 className="text-sm font-semibold text-[#172033]">
            Sign in to your workspace
          </h2>
          <p className="mt-1 text-xs text-[#64748B]">
            Explore the live AP pipeline immediately with the pre-seeded demo workspace, or
            connect Google Workspace for business operations.
          </p>

          {/* Primary 1-Click Demo User */}
          <div className="mt-5">
            <button
              type="button"
              disabled={entering}
              onClick={handleDemoClick}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#111827] px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-[#1F2937] disabled:opacity-65"
            >
              {entering ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading Demo Workspace...
                </>
              ) : (
                <>
                  <UserCheck className="h-4 w-4 text-white" />
                  <span>Continue as Demo User</span>
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
            <p className="mt-2 text-center text-[11px] text-[#64748B]">
              Open access · Workspace:{' '}
              <strong className="font-medium text-[#172033]">Radha Madhav Enterprises</strong>
            </p>
          </div>

          {/* Divider */}
          <div className="my-5 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#E2E8F0]" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              or
            </span>
            <div className="h-px flex-1 bg-[#E2E8F0]" />
          </div>

          {/* Google SSO */}
          <button
            type="button"
            onClick={() => setGoogleNotice(true)}
            className="flex w-full items-center justify-center gap-2.5 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2.5 text-xs font-semibold text-[#172033] transition hover:bg-[#F8FAFC]"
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
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#172033]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#64748B]" />
              <span>
                Google OAuth 2.0 multi-tenant SSO is ready to be enabled via{' '}
                <code className="font-mono">GOOGLE_CLIENT_ID</code> for business accounts. Click{' '}
                <strong>Continue as Demo User</strong> above for instant access.
              </span>
            </div>
          )}
        </div>

        {/* Security / Capability Footer */}
        <div className="mt-5 flex items-center justify-center gap-2 text-[11px] text-[#64748B]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#16A34A]" />
          <span>PO Matching · Duplicate Detection · Human-in-the-Loop · Audit Trail</span>
        </div>
      </div>

      <div className="text-center text-[11px] text-[#94A3B8]">
        Autonomous Finance Clerk · Enterprise AP Automation
      </div>
    </div>
  );
}
