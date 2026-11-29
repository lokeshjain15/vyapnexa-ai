import type { ReactNode } from 'react';
import {
  BarChart3,
  LayoutDashboard,
  Megaphone,
  Package,
  RotateCcw,
  Settings,
  Tag,
} from 'lucide-react';
import type { StoreSettings } from '../../domain/types';

export type ActiveTab = 'dashboard' | 'inventory' | 'clearance' | 'promo' | 'analytics';

interface AppShellProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  settings: StoreSettings;
  hasDemoItems: boolean;
  urgentCount: number;
  onOpenSettings: () => void;
  onRequestResetDemo: () => void;
  children: ReactNode;
}

const NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  shortLabel: string;
  Icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', label: 'Smart Dashboard', shortLabel: 'Dashboard', Icon: LayoutDashboard },
  { id: 'inventory', label: 'Inventory', shortLabel: 'Inventory', Icon: Package },
  { id: 'clearance', label: 'Clearance Engine', shortLabel: 'Clearance', Icon: Tag },
  { id: 'promo', label: 'Promo Assistant', shortLabel: 'Promo AI', Icon: Megaphone },
  { id: 'analytics', label: 'Analytics', shortLabel: 'Analytics', Icon: BarChart3 },
];

export function AppShell({
  activeTab,
  onSelectTab,
  settings,
  hasDemoItems,
  urgentCount,
  onOpenSettings,
  onRequestResetDemo,
  children,
}: AppShellProps) {
  return (
    <div className="min-h-screen bg-[#faf8f4] text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="no-print sticky top-0 z-30 border-b border-emerald-950/10 bg-[#064e3b] text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-700/80 ring-1 ring-emerald-300/30">
              <img src="/logo.svg" alt="VyapNexa AI logo" className="h-7 w-7" aria-hidden="true" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-base font-bold tracking-tight sm:text-lg">VyapNexa AI</span>
                {hasDemoItems && (
                  <span className="rounded-full bg-amber-300/20 px-2 py-0.5 text-[11px] font-semibold text-amber-100 ring-1 ring-amber-200/30">
                    Demo Dataset Active
                  </span>
                )}
              </div>
              <p className="text-xs text-emerald-100/90">
                {settings.storeName} • {settings.locality}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {urgentCount > 0 && (
              <button
                type="button"
                onClick={() => onSelectTab('dashboard')}
                className="hidden rounded-lg bg-amber-500/20 px-3 py-1.5 text-xs font-semibold text-amber-100 ring-1 ring-amber-300/40 hover:bg-amber-500/30 sm:inline-flex"
              >
                {urgentCount} urgent stock alert{urgentCount === 1 ? '' : 's'}
              </button>
            )}
            <button
              type="button"
              onClick={onRequestResetDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-3 py-1.5 text-xs font-medium text-emerald-50 hover:bg-emerald-800"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Demo</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open store and triage settings"
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-3 py-1.5 text-xs font-medium text-emerald-50 hover:bg-emerald-800"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Store Settings</span>
            </button>
          </div>
        </div>

        <nav aria-label="Primary navigation" className="border-t border-emerald-900/80 bg-[#053e2f]">
          <div className="mx-auto flex max-w-7xl gap-1 overflow-x-auto px-4 py-1.5 sm:px-6">
            {NAV_ITEMS.map(({ id, label, shortLabel, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => onSelectTab(id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-white text-emerald-950 shadow-sm'
                      : 'text-emerald-100 hover:bg-emerald-800/60 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden sm:inline">{label}</span>
                  <span className="sm:hidden" aria-hidden="true">{shortLabel}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      <main id="main-content" className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        {children}
      </main>
    </div>
  );
}
