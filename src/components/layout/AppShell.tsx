import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Cloud,
  CloudOff,
  Eraser,
  LayoutDashboard,
  Megaphone,
  Menu,
  Package,
  RotateCcw,
  Settings,
  ShieldOff,
  Tag,
  X,
} from 'lucide-react';
import type { StoreSettings } from '../../domain/types';
import type { SyncStatus } from '../../services/storeApi';

export type ActiveTab = 'dashboard' | 'inventory' | 'clearance' | 'promo' | 'analytics';

interface AppShellProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  settings: StoreSettings;
  hasDemoItems: boolean;
  urgentCount: number;
  syncStatus?: SyncStatus;
  onOpenSettings: () => void;
  onRequestResetDemo: () => void;
  onRequestStartEmpty?: () => void;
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
  syncStatus = 'local',
  onOpenSettings,
  onRequestResetDemo,
  onRequestStartEmpty,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);

  // Close drawer on Escape and trap Tab focus inside drawer
  useEffect(() => {
    if (!drawerOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        hamburgerRef.current?.focus();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ),
        );
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [drawerOpen]);

  // Prevent body scroll when drawer open
  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [drawerOpen]);

  // Focus first nav item when drawer opens
  useEffect(() => {
    if (drawerOpen) {
      const first = drawerRef.current?.querySelector<HTMLElement>('[role="menuitem"]');
      first?.focus();
    }
  }, [drawerOpen]);

  const handleSelectTab = (tab: ActiveTab) => {
    onSelectTab(tab);
    setDrawerOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#faf8f4] text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* ── Top Header ── */}
      <header className="no-print sticky top-0 z-30 border-b border-emerald-950/10 bg-[#064e3b] text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-2.5 sm:px-4 sm:py-3">

          {/* Logo + store name */}
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
            {/* Mobile hamburger */}
            <button
              ref={hamburgerRef}
              type="button"
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-emerald-300/30 bg-emerald-800/60 text-emerald-50 hover:bg-emerald-800 md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            {/* Logo box */}
            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700/80 ring-1 ring-emerald-300/30 sm:flex">
              <img src="/logo.svg" alt="VyapNexa AI logo" className="h-6 w-6" aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight sm:text-base">VyapNexa AI</span>
                {hasDemoItems && (
                  <span className="hidden rounded-full bg-amber-300/20 px-2 py-0.5 text-[10px] font-semibold text-amber-100 ring-1 ring-amber-200/30 sm:inline">
                    Demo
                  </span>
                )}
              </div>
              <p className="max-w-[180px] truncate text-[11px] text-emerald-100/80 sm:max-w-xs sm:text-xs">
                {settings.storeName} · {settings.locality}
              </p>
            </div>
          </div>

          {/* Right actions */}
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <span
              className={`hidden items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium sm:inline-flex ${syncStatus === 'synced'
                  ? 'bg-emerald-700/60 text-emerald-100'
                  : syncStatus === 'syncing'
                    ? 'bg-sky-600/40 text-sky-100'
                    : syncStatus === 'error'
                      ? 'bg-rose-600/50 text-rose-100'
                      : syncStatus === 'conflict'
                        ? 'bg-amber-500/50 text-amber-50'
                        : syncStatus === 'unauthorized'
                          ? 'bg-rose-700/60 text-rose-100'
                          : 'bg-emerald-900/60 text-emerald-200/80'
                }`}
              title={
                syncStatus === 'synced'
                  ? 'Synced with cloud store'
                  : syncStatus === 'syncing'
                    ? 'Syncing with cloud store...'
                    : syncStatus === 'error'
                      ? 'Cloud store unreachable'
                      : syncStatus === 'conflict'
                        ? 'Sync conflict — resolve in Settings'
                        : syncStatus === 'unauthorized'
                          ? 'Cloud credentials invalid — update in Settings'
                          : 'Using local browser storage'
              }
            >
              {syncStatus === 'synced' || syncStatus === 'syncing' ? (
                <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              ) : syncStatus === 'conflict' ? (
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              ) : syncStatus === 'unauthorized' ? (
                <ShieldOff className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <CloudOff className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span className="hidden lg:inline">
                {syncStatus === 'synced'
                  ? 'Cloud Synced'
                  : syncStatus === 'syncing'
                    ? 'Syncing...'
                    : syncStatus === 'error'
                      ? 'Cloud Offline'
                      : syncStatus === 'conflict'
                        ? 'Conflict'
                        : syncStatus === 'unauthorized'
                          ? 'Auth Error'
                          : 'Local Mode'}
              </span>
            </span>
            {urgentCount > 0 && (
              <button
                type="button"
                onClick={() => onSelectTab('dashboard')}
                className="hidden rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-amber-100 ring-1 ring-amber-300/40 hover:bg-amber-500/30 sm:inline-flex"
              >
                {urgentCount} urgent
              </button>
            )}
            {hasDemoItems && onRequestStartEmpty && (
              <button
                type="button"
                onClick={onRequestStartEmpty}
                title="Clear demo items and start with an empty real store"
                className="hidden items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-medium text-amber-50 hover:bg-amber-500/30 sm:inline-flex sm:px-3 sm:text-xs"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Fresh</span>
              </button>
            )}
            <button
              type="button"
              onClick={onRequestResetDemo}
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-2.5 py-1.5 text-[11px] font-medium text-emerald-50 hover:bg-emerald-800 sm:px-3 sm:text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden xs:inline">Reset</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open store and triage settings"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-2.5 py-1.5 text-[11px] font-medium text-emerald-50 hover:bg-emerald-800 sm:px-3 sm:text-xs"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </button>
          </div>
        </div>

        {/* ── Desktop Horizontal Tab Nav ── */}
        <nav aria-label="Primary navigation" className="hidden border-t border-emerald-900/80 bg-[#053e2f] md:block">
          <div className="mx-auto flex max-w-7xl gap-0.5 px-4 py-1">
            {NAV_ITEMS.map(({ id, label, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => handleSelectTab(id)}
                  className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${isActive
                    ? 'bg-white text-emerald-950 shadow-sm'
                    : 'text-emerald-100 hover:bg-emerald-800/60 hover:text-white'
                    }`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </nav>
      </header>

      {/* ── Mobile Bottom Nav ── */}
      <nav
        aria-label="Bottom navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200/90 bg-white/95 shadow-[0_-2px_10px_rgba(15,23,42,0.06)] backdrop-blur-md md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex">
          {NAV_ITEMS.map(({ id, shortLabel, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSelectTab(id)}
                className={`relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium transition-colors ${isActive ? 'font-semibold text-emerald-800' : 'text-slate-500 hover:text-emerald-700'
                  }`}
              >
                {isActive && (
                  <span
                    className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-800"
                    aria-hidden="true"
                  />
                )}
                <Icon
                  className={`h-5 w-5 ${isActive ? 'text-emerald-800' : 'text-slate-400'}`}
                  aria-hidden="true"
                />
                <span>{shortLabel}</span>
                {isActive && (
                  <span className="sr-only">(current page)</span>
                )}
              </button>
            );
          })}
        </div>
      </nav>

      {/* ── Mobile Slide-in Drawer ── */}
      {drawerOpen && (
        <>
          {/* Backdrop */}
          <div
            className="no-print fixed inset-0 z-40 bg-slate-900/50 md:hidden"
            aria-hidden="true"
            onClick={() => {
              setDrawerOpen(false);
              hamburgerRef.current?.focus();
            }}
          />

          {/* Drawer panel */}
          <div
            ref={drawerRef}
            id="mobile-nav-drawer"
            role="dialog"
            aria-label="Navigation menu"
            aria-modal="true"
            className="no-print fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-[#064e3b] text-white shadow-2xl md:hidden"
          >
            {/* Drawer header */}
            <div className="flex items-center justify-between border-b border-emerald-700 px-4 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700/80">
                  <img src="/logo.svg" alt="" className="h-6 w-6" aria-hidden="true" />
                </div>
                <div>
                  <p className="text-sm font-bold">VyapNexa AI</p>
                  <p className="max-w-[140px] truncate text-[11px] text-emerald-200">
                    {settings.storeName}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setDrawerOpen(false); hamburgerRef.current?.focus(); }}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-emerald-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            {/* Nav items */}
            <ul className="flex-1 overflow-y-auto py-3" role="menu">
              {NAV_ITEMS.map(({ id, label, Icon }) => {
                const isActive = activeTab === id;
                return (
                  <li key={id} role="none">
                    <button
                      role="menuitem"
                      type="button"
                      aria-current={isActive ? 'page' : undefined}
                      onClick={() => handleSelectTab(id)}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left text-sm font-medium transition-colors ${isActive
                        ? 'bg-white/15 text-white'
                        : 'text-emerald-100 hover:bg-emerald-800 hover:text-white'
                        }`}
                    >
                      <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                      {label}
                      {isActive && (
                        <span className="ml-auto h-1.5 w-1.5 rounded-full bg-emerald-300" aria-hidden="true" />
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* Drawer footer */}
            <div className="border-t border-emerald-700 p-4 space-y-2">
              {hasDemoItems && (
                <div className="rounded-lg bg-amber-400/15 px-3 py-2 text-xs font-medium text-amber-100">
                  Demo Dataset Active
                </div>
              )}
              <button
                type="button"
                onClick={() => { onOpenSettings(); setDrawerOpen(false); }}
                className="flex w-full items-center gap-2 rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-3 py-2 text-sm font-medium hover:bg-emerald-800"
              >
                <Settings className="h-4 w-4" aria-hidden="true" />
                Store Settings
              </button>
              {hasDemoItems && onRequestStartEmpty && (
                <button
                  type="button"
                  onClick={() => { onRequestStartEmpty(); setDrawerOpen(false); }}
                  className="flex w-full items-center gap-2 rounded-lg border border-amber-300/40 bg-amber-500/20 px-3 py-2 text-sm font-medium text-amber-50 hover:bg-amber-500/30"
                >
                  <Eraser className="h-4 w-4" aria-hidden="true" />
                  Clear Demo &amp; Start Fresh
                </button>
              )}
              <button
                type="button"
                onClick={() => { onRequestResetDemo(); setDrawerOpen(false); }}
                className="flex w-full items-center gap-2 rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-3 py-2 text-sm font-medium hover:bg-emerald-800"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Reset Demo Data
              </button>
            </div>
          </div>
        </>
      )}

      {/* ── Main Content ── */}
      <main
        id="main-content"
        className="mx-auto max-w-7xl px-3 py-4 pb-24 sm:px-4 sm:py-6 md:pb-6 lg:px-6"
      >
        {children}
      </main>
    </div>
  );
}
