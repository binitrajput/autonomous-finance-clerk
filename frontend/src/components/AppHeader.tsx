import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Database,
  History,
  Play,
  RefreshCw,
  Settings,
} from 'lucide-react';
import type { HealthInfo } from '../types';

export type TabId = 'live' | 'history' | 'erp';

interface AppHeaderProps {
  activeTab: TabId;
  onTabChange: (tab: TabId) => void;
  runCount: number;
  health: HealthInfo | null;
  isRunning: boolean;
  resetting: boolean;
  onRequestReset: () => void;
}

export function AppHeader({
  activeTab,
  onTabChange,
  runCount,
  health,
  isRunning,
  resetting,
  onRequestReset,
}: AppHeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const navRef = useRef<HTMLElement | null>(null);
  const tabRefs = useRef<Record<TabId, HTMLButtonElement | null>>({
    live: null,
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

  return (
    <header className="sticky top-0 z-30 border-b border-slate-800 bg-[#111827] text-white">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Left: Brand */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#6366F1] text-white shadow-xs">
            <Activity className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-sm font-semibold tracking-tight text-white sm:text-base">
              Autonomous Finance Clerk
            </h1>
            <p className="text-xs text-slate-400">AI Accounts Payable Automation</p>
          </div>
        </div>

        {/* Center: Navigation */}
        <nav
          ref={navRef}
          aria-label="Primary navigation"
          className="relative order-3 flex w-full items-center gap-1 rounded-lg border border-slate-800 bg-slate-900/90 p-1 sm:order-2 sm:w-auto"
        >
          {/* Smooth sliding active pill */}
          {pillStyle.width > 0 && (
            <div
              aria-hidden="true"
              style={{
                transform: `translateX(${pillStyle.left - 4}px)`,
                width: `${pillStyle.width}px`,
              }}
              className="pointer-events-none absolute bottom-1 top-1 left-1 rounded-md bg-[#6366F1] shadow-xs transition-all duration-200 ease-out"
            />
          )}

          <button
            ref={(el) => {
              tabRefs.current.live = el;
            }}
            type="button"
            onClick={() => onTabChange('live')}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-200 sm:flex-initial ${
              activeTab === 'live'
                ? 'text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Play className="h-3.5 w-3.5" />
            <span>Live Run</span>
          </button>
          <button
            ref={(el) => {
              tabRefs.current.history = el;
            }}
            type="button"
            onClick={() => onTabChange('history')}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-200 sm:flex-initial ${
              activeTab === 'history'
                ? 'text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Run History</span>
            <span
              className={`rounded-full px-1.5 py-0.2 text-[10px] font-semibold transition-colors duration-200 ${
                activeTab === 'history'
                  ? 'bg-white/20 text-white'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {runCount}
            </span>
          </button>
          <button
            ref={(el) => {
              tabRefs.current.erp = el;
            }}
            type="button"
            onClick={() => onTabChange('erp')}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors duration-200 sm:flex-initial ${
              activeTab === 'erp'
                ? 'text-white'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>ERP Explorer</span>
          </button>
        </nav>

        {/* Right: Model Indicator, System Status, Secondary Actions */}
        <div className="relative order-2 flex items-center gap-2 sm:order-3">
          <div
            title={
              health?.has_api_key
                ? `Active LLM: ${health.model_name}`
                : 'Running deterministic fallback engine'
            }
            className="hidden items-center gap-2 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs text-slate-200 md:flex"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                health?.status === 'ok' ? 'bg-[#16A34A]' : 'bg-[#D97706]'
              }`}
            />
            <span className="max-w-[180px] truncate font-medium">
              {health?.has_api_key ? health.model_name : 'Deterministic Engine'}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setMenuOpen((o) => !o)}
            aria-expanded={menuOpen}
            aria-label="System settings and demo controls"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:bg-slate-800 hover:text-white"
          >
            <Settings className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Controls</span>
          </button>

          {menuOpen && (
            <div className="absolute right-0 top-11 z-40 w-60 rounded-lg border border-[#E2E8F0] bg-white p-2 shadow-lg">
              <div className="border-b border-[#E2E8F0] px-2.5 py-2 text-[11px] text-[#64748B]">
                <div className="flex items-center justify-between">
                  <span>System Status</span>
                  <span className="font-medium text-[#16A34A]">
                    {health?.status === 'ok' ? 'Online' : 'Checking...'}
                  </span>
                </div>
                <div className="mt-1 truncate text-[#172033]">
                  Model: {health?.has_api_key ? health.model_name : 'Deterministic'}
                </div>
              </div>
              <button
                type="button"
                disabled={resetting || isRunning}
                onClick={() => {
                  setMenuOpen(false);
                  onRequestReset();
                }}
                className="mt-1.5 flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-xs font-medium text-[#DC2626] transition hover:bg-red-50 disabled:opacity-50"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} />
                Reset Demo Database
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
