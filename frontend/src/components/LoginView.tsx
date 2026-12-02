import { useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Info,
  Loader2,
  Lock,
  Mail,
  User,
  UserCheck,
} from 'lucide-react';

export interface AuthUserInfo {
  name: string;
  email?: string | null;
  org_name: string;
  mode: string;
  avatar_url?: string | null;
  is_new_user?: boolean;
}

interface LoginViewProps {
  onEnterDemo: () => Promise<void>;
  onAuthSuccess: (info: AuthUserInfo) => void;
}

export function LoginView({ onEnterDemo, onAuthSuccess }: LoginViewProps) {
  const [entering, setEntering] = useState(false);
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [name, setName] = useState('');
  const [orgName, setOrgName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [googleNotice, setGoogleNotice] = useState(false);
  const [googleClientId, setGoogleClientId] = useState<string | null>(null);
  const googleBtnRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.google_client_id) {
          setGoogleClientId(String(data.google_client_id));
        }
      })
      .catch(() => null);
  }, []);

  useEffect(() => {
    if (!googleClientId || !googleBtnRef.current) return;
    const win = window as Window & {
      google?: {
        accounts?: {
          id?: {
            initialize: (cfg: {
              client_id: string;
              callback: (resp: { credential?: string }) => void;
            }) => void;
            renderButton: (el: HTMLElement, opts: Record<string, unknown>) => void;
          };
        };
      };
    };

    const initGoogle = () => {
      const gsi = win.google?.accounts?.id;
      if (!gsi || !googleBtnRef.current) return;
      gsi.initialize({
        client_id: googleClientId,
        callback: async (resp) => {
          if (!resp.credential) return;
          setError(null);
          setSubmitting(true);
          try {
            const res = await fetch('/api/auth/google', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ id_token: resp.credential }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
              setError(data.detail || 'Google Sign-In failed.');
              return;
            }
            onAuthSuccess({
              name: data.name || data.user || 'User',
              email: data.email,
              org_name: data.org_name || data.workspace || 'Organization',
              mode: 'google',
              avatar_url: data.avatar_url ?? null,
              is_new_user: Boolean(data.is_new_user),
            });
          } catch {
            setError('Could not complete Google Sign-In.');
          } finally {
            setSubmitting(false);
          }
        },
      });
      let lastWidth = 0;
      const renderGoogleButton = () => {
        if (!googleBtnRef.current) return;
        const measured = Math.round(googleBtnRef.current.getBoundingClientRect().width);
        const btnWidth = Math.min(400, Math.max(240, measured || 400));
        if (btnWidth === lastWidth) return;
        lastWidth = btnWidth;
        googleBtnRef.current.innerHTML = '';
        gsi.renderButton(googleBtnRef.current, {
          theme: 'outline',
          size: 'large',
          width: btnWidth,
        });
      };

      renderGoogleButton();

      const observer = new ResizeObserver(() => {
        renderGoogleButton();
      });
      observer.observe(googleBtnRef.current);
      return () => observer.disconnect();
    };

    let cleanupObserver: (() => void) | undefined;

    if (win.google?.accounts?.id) {
      cleanupObserver = initGoogle();
      return () => cleanupObserver?.();
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      cleanupObserver = initGoogle();
    };
    document.head.appendChild(script);
    return () => cleanupObserver?.();
  }, [googleClientId, onAuthSuccess]);

  const handleDemoClick = async () => {
    setEntering(true);
    setError(null);
    try {
      await onEnterDemo();
    } finally {
      setEntering(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const endpoint = mode === 'signup' ? '/api/auth/signup' : '/api/auth/login';
      const payload =
        mode === 'signup'
          ? { name, email, password, organization_name: orgName }
          : { email, password };
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.detail || 'Authentication failed.');
        return;
      }
      onAuthSuccess({
        name: data.name || data.user || 'User',
        email: data.email,
        org_name: data.org_name || data.workspace || 'Organization',
        mode: data.mode || 'jwt',
        avatar_url: data.avatar_url ?? null,
      });
    } catch {
      setError('Could not reach authentication server.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F8FAFC] px-4 py-8 text-[#172033]">
      <div />

      <div className="mx-auto w-full max-w-[450px]">
        <div className="mb-5 flex flex-col items-center text-center">
          <img
            src="/afc-shield.png"
            alt="Autonomous Finance Clerk"
            className="h-20 w-20 object-contain"
          />
          <h1 className="mt-3 text-xl font-semibold tracking-tight text-[#172033]">
            Autonomous Finance Clerk
          </h1>
          <p className="mt-1 text-xs text-[#64748B]">
            Multi-Tenant AI Invoice &amp; Accounts Payable Platform
          </p>
        </div>

        <div className="rounded-xl border border-[#E2E8F0] bg-white p-6 shadow-xs">
          {/* 1-Click Demo Workspace */}
          <button
            type="button"
            disabled={entering || submitting}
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
                <span>Try 1-Click Demo Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
          <p className="mt-1.5 text-center text-[11px] text-[#64748B]">
            Pre-seeded ERP ·{' '}
            <strong className="font-medium text-[#172033]">Radha Madhav Enterprises</strong>
          </p>

          <div className="my-4 flex items-center gap-3">
            <div className="h-px flex-1 bg-[#E2E8F0]" />
            <span className="text-[11px] font-medium uppercase tracking-wider text-[#64748B]">
              or use organization account
            </span>
            <div className="h-px flex-1 bg-[#E2E8F0]" />
          </div>

          {/* Mode Toggle */}
          <div className="mb-4 grid grid-cols-2 rounded-lg bg-[#F1F5F9] p-1 text-xs font-medium">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-md py-1.5 transition ${
                mode === 'login' ? 'bg-white text-[#172033] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setError(null);
              }}
              className={`rounded-md py-1.5 transition ${
                mode === 'signup' ? 'bg-white text-[#172033] shadow-xs' : 'text-[#64748B]'
              }`}
            >
              Create Organization
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3">
            {mode === 'signup' && (
              <>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                    Your Name
                  </label>
                  <div className="relative">
                    <User className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
                    <input
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Binit Rajput"
                      className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-8 pr-3 text-xs text-[#172033] focus:border-[#111827] focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                    Organization Workspace Name
                  </label>
                  <div className="relative">
                    <Building2 className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
                    <input
                      type="text"
                      required
                      value={orgName}
                      onChange={(e) => setOrgName(e.target.value)}
                      placeholder="Acme FinOps Pvt. Ltd."
                      className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-8 pr-3 text-xs text-[#172033] focus:border-[#111827] focus:outline-none"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#64748B]">Email</label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="finance@company.com"
                  className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-8 pr-3 text-xs text-[#172033] focus:border-[#111827] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-medium text-[#64748B]">
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-2.5 h-3.5 w-3.5 text-[#94A3B8]" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full rounded-lg border border-[#E2E8F0] py-2 pl-8 pr-8 text-xs text-[#172033] focus:border-[#111827] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-[#64748B] hover:text-[#172033]"
                >
                  {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="text-[11px] font-medium text-[#DC2626]">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting || entering}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#111827] bg-white px-4 py-2 text-xs font-semibold text-[#111827] transition hover:bg-[#F8FAFC] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{mode === 'signup' ? 'Create Private Organization' : 'Sign In with JWT'}</span>
            </button>
          </form>

          {googleClientId ? (
            <div ref={googleBtnRef} className="mt-3 w-full" />
          ) : (
            <button
              type="button"
              onClick={() => setGoogleNotice((prev) => !prev)}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-[#E2E8F0] bg-white px-4 py-2 text-xs font-medium text-[#64748B] transition hover:bg-[#F8FAFC] hover:text-[#172033]"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" aria-hidden="true">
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
              <span>Continue with Google</span>
            </button>
          )}

          {googleNotice && (
            <div className="mt-2.5 flex items-start gap-2 rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-2.5 text-[11px] text-[#64748B]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>
                Google Sign-In is ready on <code>/api/auth/google</code> when{' '}
                <code>GOOGLE_CLIENT_ID</code> is set in <code>.env</code>.
              </span>
            </div>
          )}

        </div>
      </div>

      <div />
    </div>
  );
}
