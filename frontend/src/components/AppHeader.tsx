import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  Building2,
  ClipboardList,
  Database,
  History,
  Layers,
  LogOut,
  Play,
  Settings,
  ShieldCheck,
} from 'lucide-react';
import type { SectionKey } from './ErpExplorer';

export type TabId = 'live' | 'batch' | 'history' | 'erp';

interface AppHeaderProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  onSelectErpSection: (section: SectionKey) => void;
  runCount: number;
  userName?: string;
  workspaceName?: string;
  avatarUrl?: string | null;
  onOpenAuth: () => void;
  onOpenSettings: () => void;
  onSignOut: () => void;
}

export function AppHeader({
  activeTab,
  onTabChange,
  onSelectErpSection,
  runCount,
  userName = 'Demo User',
  workspaceName = 'Radha Madhav Enterprises',
  avatarUrl,
  onOpenAuth,
  onOpenSettings,
  onSignOut,
}: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    live: null,
    batch: null,
    history: null,
    erp: null,
  });
  const [pillStyle, setPillStyle] = useState<{ left: number; width: number }>({
    left: 4,
    width: 0,
  });

  useEffect(() => {
    const updatePill = () => {
      const btn = tabRefs.current[activeTab];
      if (btn) {
        setPillStyle({ left: btn.offsetLeft, width: btn.offsetWidth });
      }
    };
    updatePill();
    window.addEventListener('resize', updatePill);
    return () => window.removeEventListener('resize', updatePill);
  }, [activeTab, runCount]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuContainerRef.current && !menuContainerRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [menuOpen]);

  const navigateErp = (section: SectionKey) => {
    setMenuOpen(false);
    onSelectErpSection(section);
    onTabChange('erp');
  };

  const initials =
    userName
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() || '')
      .join('') || 'U';

  return (
    <header className="sticky top-0 z-30 border-b border-[#E2E8F0] bg-white text-[#172033]">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:grid sm:grid-cols-[1fr_auto_1fr] sm:items-center sm:px-6">
        {/* Left: Brand */}
        <div className="flex items-center gap-3 sm:justify-self-start">
          <img
            src="/afc-shield.png"
            alt="Autonomous Finance Clerk"
            className="h-14 w-14 object-contain"
          />
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-[#172033] sm:text-base">
              Autonomous Finance Clerk
            </h1>
            <p className="text-xs text-[#64748B]">AI-Powered Invoice Processing Agent</p>
          </div>
        </div>

        {/* Center: Navigation */}
        <nav
          ref={navRef}
          aria-label="Primary navigation"
          className="relative order-3 flex w-full items-center gap-1 rounded-lg border border-[#E2E8F0] bg-[#F1F5F9] p-1 sm:order-2 sm:w-auto sm:justify-self-center"
        >
          {pillStyle.width > 0 && (
            <div
              aria-hidden="true"
              style={{
                transform: `translateX(${pillStyle.left - 4}px)`,
                width: `${pillStyle.width}px`,
              }}
              className="pointer-events-none absolute bottom-1 top-1 left-1 rounded-md bg-[#111827] shadow-xs transition-all duration-200 ease-out"
            />
          )}

          <button
            ref={(el) => {
              tabRefs.current.live = el;
            }}
            type="button"
            onClick={() => onTabChange('live')}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-200 sm:flex-initial ${
              activeTab === 'live' ? 'text-white' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            <Play className="h-3.5 w-3.5 shrink-0" />
            <span>Live Run</span>
          </button>
          <button
            ref={(el) => {
              tabRefs.current.batch = el;
            }}
            type="button"
            onClick={() => onTabChange('batch')}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-200 sm:flex-initial ${
              activeTab === 'batch' ? 'text-white' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            <Layers className="h-3.5 w-3.5 shrink-0" />
            <span>Batch Queue</span>
          </button>
          <button
            ref={(el) => {
              tabRefs.current.history = el;
            }}
            type="button"
            onClick={() => onTabChange('history')}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-200 sm:flex-initial ${
              activeTab === 'history' ? 'text-white' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            <History className="h-3.5 w-3.5 shrink-0" />
            <span>Run History</span>
            {runCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold transition-colors duration-200 ${
                  activeTab === 'history'
                    ? 'bg-white/20 text-white'
                    : 'bg-[#E2E8F0] text-[#172033]'
                }`}
              >
                {runCount}
              </span>
            )}
          </button>
          <button
            ref={(el) => {
              tabRefs.current.erp = el;
            }}
            type="button"
            onClick={() => onTabChange('erp')}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-200 sm:flex-initial ${
              activeTab === 'erp' ? 'text-white' : 'text-[#64748B] hover:text-[#172033]'
            }`}
          >
            <Database className="h-3.5 w-3.5 shrink-0" />
            <span>ERP Explorer</span>
          </button>
        </nav>

        {/* Right: Single Profile Avatar + GitHub-style Monochrome Dropdown */}
        <div ref={menuContainerRef} className="relative order-2 flex items-center sm:order-3 sm:justify-self-end">
          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label="Open profile menu"
            title={
              userName.trim().toLowerCase() === workspaceName.trim().toLowerCase()
                ? workspaceName
                : `${workspaceName} · ${userName}`
            }
            className={`flex h-9 w-9 cursor-pointer items-center justify-center overflow-hidden rounded-full border border-[#E2E8F0] bg-[#111827] text-xs font-semibold text-white transition-all duration-150 hover:scale-105 hover:ring-4 hover:ring-slate-200/80 ${
              menuOpen ? 'scale-105 ring-4 ring-slate-200/80' : ''
            }`}
          >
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
          </button>

          <div
            aria-hidden={!menuOpen}
            className={`absolute right-0 top-11 z-40 w-64 origin-top-right rounded-[12px] border border-[#E2E8F0] bg-white py-1.5 text-[#172033] shadow-lg transition-all duration-150 ease-out ${
              menuOpen
                ? 'pointer-events-auto scale-100 translate-y-0 opacity-100'
                : 'pointer-events-none scale-95 -translate-y-1 opacity-0'
            }`}
          >
              {/* Top Profile Row */}
              <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#E2E8F0] bg-[#111827] text-[11px] font-semibold text-white">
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
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-[#172033]">
                      {workspaceName}
                    </p>
                    <p className="truncate text-[11px] text-[#64748B]">
                      {userName.trim().toLowerCase() === workspaceName.trim().toLowerCase()
                        ? 'Organization Admin'
                        : userName}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  title="Switch Workspace"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAuth();
                  }}
                  className="rounded-md p-1.5 text-[#64748B] transition-colors hover:bg-[#F1F5F9] hover:text-[#172033]"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* Section 1: Workspace & ERP Views */}
              <div className="border-b border-[#E2E8F0] px-1.5 py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onTabChange('live');
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#172033] transition-colors hover:bg-[#F1F5F9]"
                >
                  <Play className="h-4 w-4 shrink-0 text-[#64748B]" />
                  <span>Live Run</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onTabChange('history');
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs text-[#172033] transition-colors hover:bg-[#F1F5F9]"
                >
                  <span className="flex items-center gap-2.5">
                    <History className="h-4 w-4 shrink-0 text-[#64748B]" />
                    <span>Run History</span>
                  </span>
                  <span className="rounded-full bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#64748B]">
                    {runCount}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateErp('purchase_orders')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#172033] transition-colors hover:bg-[#F1F5F9]"
                >
                  <ClipboardList className="h-4 w-4 shrink-0 text-[#64748B]" />
                  <span>Purchase Orders</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateErp('ledger')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#172033] transition-colors hover:bg-[#F1F5F9]"
                >
                  <BookOpen className="h-4 w-4 shrink-0 text-[#64748B]" />
                  <span>AP Ledger</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateErp('vendors')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#172033] transition-colors hover:bg-[#F1F5F9]"
                >
                  <Building2 className="h-4 w-4 shrink-0 text-[#64748B]" />
                  <span>Approved Vendors</span>
                </button>
                <button
                  type="button"
                  onClick={() => navigateErp('approval_events')}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#172033] transition-colors hover:bg-[#F1F5F9]"
                >
                  <ShieldCheck className="h-4 w-4 shrink-0 text-[#64748B]" />
                  <span>Approval Audit Trail</span>
                </button>
              </div>

              {/* Section 2: Settings & Workspace */}
              <div className="border-b border-[#E2E8F0] px-1.5 py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSettings();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#172033] transition-colors hover:bg-[#F1F5F9]"
                >
                  <Settings className="h-4 w-4 shrink-0 text-[#64748B]" />
                  <span>Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenAuth();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#172033] transition-colors hover:bg-[#F1F5F9]"
                >
                  <ArrowLeftRight className="h-4 w-4 shrink-0 text-[#64748B]" />
                  <span>Workspace &amp; Google SSO</span>
                </button>
              </div>

              {/* Section 3: Sign Out */}
              <div className="px-1.5 pt-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    onSignOut();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs text-[#172033] transition-colors hover:bg-[#F1F5F9]"
                >
                  <LogOut className="h-4 w-4 shrink-0 text-[#64748B]" />
                  <span>Sign out</span>
                </button>
              </div>
          </div>
        </div>
      </div>
    </header>
  );
}
