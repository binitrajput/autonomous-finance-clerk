import { useEffect, useState } from 'react';
import { Building2, Check, Loader2, LogOut, Mail, Pencil, UserCheck, X } from 'lucide-react';
import type { AuthUserInfo } from './LoginView';

interface AuthModalProps {
  open: boolean;
  authUser: AuthUserInfo | null;
  setupMode?: boolean;
  onClose: () => void;
  onSwitchToDemo: () => Promise<void>;
  onRenameOrg: (newName: string) => Promise<void>;
  onSignOut: () => void;
}

export function AuthModal({
  open,
  authUser,
  setupMode = false,
  onClose,
  onSwitchToDemo,
  onRenameOrg,
  onSignOut,
}: AuthModalProps) {
  const [editingOrg, setEditingOrg] = useState(false);
  const [orgInput, setOrgInput] = useState('');
  const [savingOrg, setSavingOrg] = useState(false);
  const [orgError, setOrgError] = useState<string | null>(null);

  const orgName = authUser?.org_name || 'Radha Madhav Enterprises';
  const email = authUser?.email;
  const mode = authUser?.mode || 'demo';

  useEffect(() => {
    if (open) {
      setEditingOrg(setupMode && mode !== 'demo');
      setOrgInput(setupMode ? '' : orgName);
      setOrgError(null);
    }
  }, [open, orgName, setupMode, mode]);

  if (!open) return null;

  const handleSaveOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = orgInput.trim();
    if (!trimmed) {
      setOrgError('Organization name cannot be empty.');
      return;
    }
    if (trimmed === orgName) {
      setEditingOrg(false);
      return;
    }
    setSavingOrg(true);
    setOrgError(null);
    try {
      await onRenameOrg(trimmed);
      setEditingOrg(false);
    } catch (err) {
      setOrgError(err instanceof Error ? err.message : 'Failed to rename organization.');
    } finally {
      setSavingOrg(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      className="backdrop-fade-in fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[2px]"
    >
      <div className="modal-pop-in w-full max-w-md rounded-xl border border-[#E2E8F0] bg-white p-5 shadow-xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#111827] text-white">
              <Building2 className="h-4 w-4" />
            </div>
            <div>
              <h2 id="auth-modal-title" className="text-sm font-semibold text-[#172033]">
                {setupMode ? 'Name Your Organization' : 'Workspace & Authentication'}
              </h2>
              <p className="text-[11px] text-[#64748B]">
                {setupMode
                  ? 'Set your company or workspace name (you can rename it anytime)'
                  : 'Active organization session and workspace switcher'}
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
          {/* Active Session Card */}
          <div className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
            {editingOrg ? (
              <form onSubmit={handleSaveOrg} className="space-y-2">
                <label className="block text-[11px] font-medium text-[#64748B]">
                  Organization Name
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    autoFocus
                    maxLength={100}
                    value={orgInput}
                    onChange={(e) => setOrgInput(e.target.value)}
                    placeholder="e.g. Acme Global Corp"
                    className="min-w-0 flex-1 rounded-md border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs text-[#172033] focus:border-[#111827] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={savingOrg}
                    aria-label="Save organization name"
                    className="inline-flex items-center gap-1 rounded-md bg-[#111827] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1F2937] disabled:opacity-60"
                  >
                    {savingOrg ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Check className="h-3 w-3" />
                    )}
                    <span>Save</span>
                  </button>
                  <button
                    type="button"
                    disabled={savingOrg}
                    onClick={() => {
                      setEditingOrg(false);
                      setOrgInput(orgName);
                      setOrgError(null);
                    }}
                    className="rounded-md border border-[#E2E8F0] bg-white px-2 py-1.5 text-[11px] font-medium text-[#64748B] hover:text-[#172033]"
                  >
                    Cancel
                  </button>
                </div>
                {orgError && <p className="text-[11px] text-[#DC2626]">{orgError}</p>}
              </form>
            ) : (
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-[#172033]">{orgName}</p>
                {mode !== 'demo' && (
                  <button
                    type="button"
                    onClick={() => {
                      setOrgInput(orgName);
                      setOrgError(null);
                      setEditingOrg(true);
                    }}
                    className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#475569] transition hover:bg-[#F1F5F9] hover:text-[#172033]"
                  >
                    <Pencil className="h-2.5 w-2.5" />
                    <span>Rename</span>
                  </button>
                )}
              </div>
            )}
            {email && <p className="mt-0.5 truncate text-[11px] text-[#64748B]">{email}</p>}

            <div className="mt-2.5 inline-flex items-center gap-1.5 rounded-md bg-white px-2.5 py-1 text-[11px] font-medium text-[#475569] ring-1 ring-[#E2E8F0]">
              {mode === 'google' ? (
                <svg className="h-3.5 w-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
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
              ) : mode === 'jwt' ? (
                <Mail className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
              ) : (
                <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#64748B]" />
              )}
              <span>
                {mode === 'google'
                  ? 'Signed in with Google'
                  : mode === 'jwt'
                  ? 'Signed in with Email'
                  : 'Demo Sandbox'}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 pt-1">
            {mode !== 'demo' && (
              <button
                type="button"
                onClick={async () => {
                  await onSwitchToDemo();
                  onClose();
                }}
                className="flex-1 rounded-lg border border-[#E2E8F0] bg-white px-3 py-2 text-xs font-semibold text-[#172033] transition hover:bg-[#F8FAFC]"
              >
                Switch to Demo Workspace
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignOut();
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#111827] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#1F2937]"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Switch Account / Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
