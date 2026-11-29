import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Cloud,
  CloudOff,
  Eraser,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  Package,
  Receipt,
  RotateCcw,
  Settings,
  ShieldOff,
  ShoppingBag,
  Tag,
  Truck,
  UserCircle,
  Users,
  X,
} from 'lucide-react';
import type { AppNotification } from '../../domain/saasTypes';
import type { StoreSettings } from '../../domain/types';
import type { SyncStatus } from '../../services/storeApi';

export type ActiveTab =
  | 'dashboard'
  | 'inventory'
  | 'clearance'
  | 'promo'
  | 'analytics'
  | 'sales'
  | 'purchases'
  | 'suppliers'
  | 'customers'
  | 'expenses'
  | 'profile'
  | 'business';

interface AppShellProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  settings: StoreSettings;
  hasDemoItems: boolean;
  isDemoMode?: boolean;
  urgentCount: number;
  syncStatus?: SyncStatus;
  userName?: string;
  notifications?: AppNotification[];
  onDismissNotification?: (id: string) => void;
  onOpenSettings: () => void;
  onRequestResetDemo: () => void;
  onRequestStartEmpty?: () => void;
  onSignOut?: () => void;
  onExitDemoToAuth?: () => void;
  children: ReactNode;
}

const NAV_GROUPS: Array<{
  group: string;
  items: Array<{ id: ActiveTab; label: string; shortLabel: string; Icon: typeof LayoutDashboard }>;
}> = [
  {
    group: 'Overview',
    items: [{ id: 'dashboard', label: 'Smart Dashboard', shortLabel: 'Dashboard', Icon: LayoutDashboard }],
  },
  {
    group: 'Inventory',
    items: [
      { id: 'inventory', label: 'Inventory & Batches', shortLabel: 'Inventory', Icon: Package },
      { id: 'clearance', label: 'Clearance Engine', shortLabel: 'Clearance', Icon: Tag },
    ],
  },
  {
    group: 'Business',
    items: [
      { id: 'sales', label: 'Sales Orders', shortLabel: 'Sales', Icon: ShoppingBag },
      { id: 'purchases', label: 'Purchase Orders', shortLabel: 'Purchases', Icon: ClipboardList },
      { id: 'suppliers', label: 'Suppliers', shortLabel: 'Suppliers', Icon: Truck },
      { id: 'customers', label: 'Customers', shortLabel: 'Customers', Icon: Users },
      { id: 'expenses', label: 'Expenses', shortLabel: 'Expenses', Icon: Receipt },
    ],
  },
  {
    group: 'Marketing & Reports',
    items: [
      { id: 'promo', label: 'Promo Assistant', shortLabel: 'Promo AI', Icon: Megaphone },
      { id: 'analytics', label: 'Analytics', shortLabel: 'Analytics', Icon: BarChart3 },
    ],
  },
  {
    group: 'Account',
    items: [
      { id: 'profile', label: 'My Profile', shortLabel: 'Profile', Icon: UserCircle },
      { id: 'business', label: 'My Business', shortLabel: 'Business', Icon: Building2 },
    ],
  },
];

const MOBILE_BOTTOM_TABS: Array<{ id: ActiveTab; shortLabel: string; Icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', shortLabel: 'Dashboard', Icon: LayoutDashboard },
  { id: 'inventory', shortLabel: 'Inventory', Icon: Package },
  { id: 'sales', shortLabel: 'Sales', Icon: ShoppingBag },
  { id: 'promo', shortLabel: 'Promo AI', Icon: Megaphone },
  { id: 'analytics', shortLabel: 'Analytics', Icon: BarChart3 },
];

export function AppShell({
  activeTab,
  onSelectTab,
  settings,
  hasDemoItems,
  isDemoMode = false,
  urgentCount,
  syncStatus = 'local',
  userName,
  notifications = [],
  onDismissNotification,
  onOpenSettings,
  onRequestResetDemo,
  onRequestStartEmpty,
  onSignOut,
  onExitDemoToAuth,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);
  const hamburgerRef = useRef<HTMLButtonElement>(null);

  const unreadNotifications = notifications.filter((n) => !n.read);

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

  useEffect(() => {
    document.body.style.overflow = drawerOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [drawerOpen]);

  const handleSelectTab = (tab: ActiveTab) => {
    onSelectTab(tab);
    setDrawerOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#faf8f4] text-slate-900 flex flex-col">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-emerald-900 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      {/* Top Header */}
      <header className="no-print sticky top-0 z-30 border-b border-emerald-950/10 bg-[#064e3b] text-white shadow-sm">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between gap-2 px-3 py-2.5 sm:px-4">
          <div className="flex min-w-0 items-center gap-2 sm:gap-3">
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

            <div className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-700/80 ring-1 ring-emerald-300/30 sm:flex">
              <img src="/logo.svg" alt="VyapNexa AI logo" className="h-6 w-6" aria-hidden="true" />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight sm:text-base">VyapNexa AI</span>
                {(isDemoMode || hasDemoItems) && (
                  <span className="rounded-full bg-amber-300/25 px-2 py-0.5 text-[10px] font-semibold text-amber-100 ring-1 ring-amber-200/40">
                    Demo Mode
                  </span>
                )}
              </div>
              <p className="max-w-[180px] truncate text-[11px] text-emerald-100/80 sm:max-w-xs sm:text-xs">
                {settings.storeName} · {settings.locality}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {/* Sync Status Pill */}
            <span
              className={`hidden items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium sm:inline-flex ${
                syncStatus === 'synced'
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
                          : 'Local Demo'}
              </span>
            </span>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="Notifications"
                onClick={() => setNotifOpen((o) => !o)}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-300/30 bg-emerald-800/60 text-emerald-50 hover:bg-emerald-800"
              >
                <Bell className="h-4 w-4" aria-hidden="true" />
                {unreadNotifications.length > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-400 px-1 text-[10px] font-bold text-slate-900">
                    {unreadNotifications.length}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-slate-200 bg-white p-3 text-slate-900 shadow-xl z-50">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                    <span className="text-xs font-bold">Notifications</span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-xs text-slate-400 hover:text-slate-700"
                    >
                      Close
                    </button>
                  </div>
                  {unreadNotifications.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-500">All caught up!</p>
                  ) : (
                    <div className="mt-2 max-h-64 space-y-2 overflow-y-auto">
                      {unreadNotifications.map((n) => (
                        <div key={n.id} className="rounded-xl bg-slate-50 p-2.5 text-xs">
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-semibold text-slate-900">{n.title}</p>
                            {onDismissNotification && (
                              <button
                                type="button"
                                onClick={() => onDismissNotification(n.id)}
                                className="text-[10px] text-emerald-800 hover:underline"
                              >
                                Dismiss
                              </button>
                            )}
                          </div>
                          <p className="mt-0.5 text-slate-600">{n.message}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {urgentCount > 0 && (
              <button
                type="button"
                onClick={() => onSelectTab('dashboard')}
                className="hidden rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-semibold text-amber-100 ring-1 ring-amber-300/40 hover:bg-amber-500/30 sm:inline-flex"
              >
                {urgentCount} urgent
              </button>
            )}

            {isDemoMode && onExitDemoToAuth && (
              <button
                type="button"
                onClick={onExitDemoToAuth}
                className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-semibold text-emerald-950 hover:bg-emerald-50 sm:text-xs"
              >
                Sign In / Up
              </button>
            )}

            {hasDemoItems && onRequestStartEmpty && (
              <button
                type="button"
                onClick={onRequestStartEmpty}
                className="hidden items-center gap-1 rounded-lg border border-amber-300/40 bg-amber-500/20 px-2.5 py-1.5 text-[11px] font-medium text-amber-50 hover:bg-amber-500/30 lg:inline-flex"
              >
                <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Fresh</span>
              </button>
            )}

            {isDemoMode && (
              <button
                type="button"
                onClick={onRequestResetDemo}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-2.5 py-1.5 text-[11px] font-medium text-emerald-50 hover:bg-emerald-800 sm:text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden xs:inline">Reset</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open store and triage settings"
              className="inline-flex items-center gap-1 rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-2.5 py-1.5 text-[11px] font-medium text-emerald-50 hover:bg-emerald-800 sm:text-xs"
            >
              <Settings className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Settings</span>
            </button>

            {!isDemoMode && onSignOut && (
              <button
                type="button"
                onClick={onSignOut}
                title={userName ? `Signed in as ${userName}` : 'Sign Out'}
                className="hidden items-center gap-1 rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-2.5 py-1.5 text-xs font-medium text-emerald-50 hover:bg-emerald-800 md:inline-flex"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden xl:inline">Sign Out</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Body with Collapsible Desktop Sidebar + Main Content */}
      <div className="mx-auto flex w-full max-w-[1600px] flex-1">
        <aside
          className={`no-print hidden shrink-0 border-r border-slate-200 bg-white transition-all md:flex md:flex-col ${
            sidebarCollapsed ? 'w-16' : 'w-60'
          }`}
        >
          <div className="flex justify-end border-b border-slate-100 p-2">
            <button
              type="button"
              onClick={() => setSidebarCollapsed((c) => !c)}
              aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              {sidebarCollapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>

          <nav aria-label="Primary navigation" className="flex-1 space-y-4 overflow-y-auto p-2.5">
            {NAV_GROUPS.map((grp) => (
              <div key={grp.group}>
                {!sidebarCollapsed && (
                  <p className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    {grp.group}
                  </p>
                )}
                <div className="space-y-0.5">
                  {grp.items.map(({ id, label, Icon }) => {
                    const isActive = activeTab === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        aria-current={isActive ? 'page' : undefined}
                        title={sidebarCollapsed ? label : undefined}
                        onClick={() => handleSelectTab(id)}
                        className={`flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-xs font-medium transition-colors ${
                          isActive
                            ? 'bg-emerald-800 text-white shadow-xs'
                            : 'text-slate-700 hover:bg-emerald-50 hover:text-emerald-900'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {!sidebarCollapsed && <span className="truncate">{label}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        <main
          id="main-content"
          className="min-w-0 flex-1 px-3 py-4 pb-24 sm:px-5 sm:py-6 md:pb-8 lg:px-7"
        >
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Bottom navigation"
        className="no-print fixed bottom-0 left-0 right-0 z-20 border-t border-slate-200/90 bg-white/95 shadow-[0_-2px_10px_rgba(15,23,42,0.06)] backdrop-blur-md md:hidden"
        style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
      >
        <div className="flex">
          {MOBILE_BOTTOM_TABS.map(({ id, shortLabel, Icon }) => {
            const isActive = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                aria-current={isActive ? 'page' : undefined}
                onClick={() => handleSelectTab(id)}
                className={`relative flex min-h-[52px] flex-1 flex-col items-center justify-center gap-1 py-2 text-[10px] font-medium transition-colors ${
                  isActive ? 'font-semibold text-emerald-800' : 'text-slate-500 hover:text-emerald-700'
                }`}
              >
                {isActive && (
                  <span className="absolute top-0 h-0.5 w-8 rounded-full bg-emerald-800" aria-hidden="true" />
                )}
                <Icon className={`h-5 w-5 ${isActive ? 'text-emerald-800' : 'text-slate-400'}`} aria-hidden="true" />
                <span>{shortLabel}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <>
          <div
            className="no-print fixed inset-0 z-40 bg-slate-900/50 md:hidden"
            aria-hidden="true"
            onClick={() => {
              setDrawerOpen(false);
              hamburgerRef.current?.focus();
            }}
          />
          <div
            ref={drawerRef}
            id="mobile-nav-drawer"
            role="dialog"
            aria-label="Navigation menu"
            aria-modal="true"
            className="no-print fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col bg-[#064e3b] text-white shadow-2xl md:hidden"
          >
            <div className="flex items-center justify-between border-b border-emerald-700 px-4 py-4">
              <div>
                <p className="text-sm font-bold">VyapNexa AI</p>
                <p className="max-w-[160px] truncate text-[11px] text-emerald-200">{settings.storeName}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDrawerOpen(false);
                  hamburgerRef.current?.focus();
                }}
                aria-label="Close navigation menu"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg hover:bg-emerald-800"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-3 px-2 space-y-4">
              {NAV_GROUPS.map((grp) => (
                <div key={grp.group}>
                  <p className="px-3 pb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300/80">
                    {grp.group}
                  </p>
                  {grp.items.map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => handleSelectTab(id)}
                      className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium ${
                        activeTab === id ? 'bg-white/15 text-white' : 'text-emerald-100 hover:bg-emerald-800'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
