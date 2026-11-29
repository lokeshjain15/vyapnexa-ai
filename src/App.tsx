import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  computeCategoryDistribution,
  computeDashboardMetrics,
  computeHealthBreakdown,
  computeRecordedSalesTrend,
} from './domain/analyticsEngine';
import { getTodayISO } from './domain/dateUtils';
import { deriveNotifications } from './domain/notifications';
import { analyzeInventory } from './domain/triageEngine';
import type { AppStateV2, Product } from './domain/types';
import type { AppNotification, UserProfile } from './domain/saasTypes';
import {
  createEmptyStoreState,
  createInitialDemoState,
  exportStateBackupJson,
  loadAppState,
  parseAndValidateBackupJson,
  saveAppState,
} from './data/storage';
import { createDemoCommerceData } from './data/demoCommerceData';
import { useCloudMutation } from './hooks/useCloudMutation';
import { useMerchantSession } from './hooks/useMerchantSession';
import { useInventoryActions } from './hooks/useInventoryActions';
import { useCommerceActions } from './hooks/useCommerceActions';
import { AppShell, type ActiveTab } from './components/layout/AppShell';
import { OnboardingTour } from './components/layout/OnboardingTour';
import { SettingsModal } from './components/layout/SettingsModal';
import { DashboardView } from './components/dashboard/DashboardView';
import { InventoryView } from './components/inventory/InventoryView';
import {
  StockActionModal,
  type StockActionMode,
} from './components/inventory/StockActionModal';
import { ClearanceView } from './components/clearance/ClearanceView';
import { PromoAssistantView } from './components/promo/PromoAssistantView';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { ConfirmDialog } from './components/ui/ConfirmDialog';
import { LandingPage } from './components/public/LandingPage';
import { AuthView } from './components/auth/AuthView';
import { OnboardingWizard } from './components/auth/OnboardingWizard';
import { ProfileView } from './components/account/ProfileView';
import { BusinessView } from './components/account/BusinessView';
import { SuppliersView } from './components/commerce/SuppliersView';
import { CustomersView } from './components/commerce/CustomersView';
import { PurchaseOrdersView } from './components/commerce/PurchaseOrdersView';
import { SalesOrdersView } from './components/commerce/SalesOrdersView';
import { ExpensesView } from './components/commerce/ExpensesView';

export function App() {
  const referenceDate = getTodayISO();

  const [announcement, setAnnouncement] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const announce = useCallback((msg: string) => {
    setAnnouncement(msg);
    setToast(msg);
  }, []);

  const session = useMerchantSession(announce);
  const {
    authInitialized,
    sessionLoading,
    sessionError,
    firebaseUser,
    viewMode,
    setViewMode,
    authInitialMode,
    setAuthInitialMode,
    isDemoMode,
    setIsDemoMode,
    userProfile,
    setUserProfile,
    activeStore,
    setActiveStore,
    auditLogs,
    syncStatus,
    setSyncStatus,
    cloudProducts,
    setCloudProducts,
    cloudMovements,
    setCloudMovements,
    cloudCampaigns,
    setCloudCampaigns,
    cloudSuppliers,
    setCloudSuppliers,
    cloudCustomers,
    setCloudCustomers,
    cloudPurchaseOrders,
    setCloudPurchaseOrders,
    cloudSalesOrders,
    setCloudSalesOrders,
    cloudExpenses,
    setCloudExpenses,
    hydrateAuthenticatedSession,
    handleLogout: sessionLogout,
  } = session;

  // Demo state (strictly isolated in browser localStorage)
  const [demoState, setDemoState] = useState<AppStateV2>(() => loadAppState().state);
  const [demoCommerce, setDemoCommerce] = useState(() => createDemoCommerceData(referenceDate));

  // Shared UI state
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [customDiscounts, setCustomDiscounts] = useState<Record<string, number>>({});
  const [promoInitialIds, setPromoInitialIds] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [dismissedNotifs, setDismissedNotifs] = useState<Set<string>>(new Set());
  const [quickModal, setQuickModal] = useState<{
    open: boolean;
    mode: StockActionMode;
    product: Product | null;
  }>({ open: false, mode: 'restock', product: null });

  const cloudMutate = useCloudMutation(activeStore, setSyncStatus, announce);

  // Persist demo state strictly to localStorage only when in Demo Mode
  useEffect(() => {
    if (isDemoMode) {
      saveAppState(demoState);
    }
  }, [demoState, isDemoMode]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  // Unified view data depending on Demo Mode vs Authenticated Cloud Mode
  const products = isDemoMode ? demoState.products : cloudProducts;
  const movements = isDemoMode ? demoState.movements : cloudMovements;
  const campaigns = isDemoMode ? demoState.campaigns : cloudCampaigns;
  const settings = isDemoMode
    ? demoState.settings
    : (activeStore?.settings ?? demoState.settings);
  const thresholds = isDemoMode
    ? demoState.thresholds
    : (activeStore?.thresholds ?? demoState.thresholds);
  const suppliers = isDemoMode ? demoCommerce.suppliers : cloudSuppliers;
  const customers = isDemoMode ? demoCommerce.customers : cloudCustomers;
  const purchaseOrders = isDemoMode ? demoCommerce.purchaseOrders : cloudPurchaseOrders;
  const salesOrders = isDemoMode ? demoCommerce.salesOrders : cloudSalesOrders;
  const expenses = isDemoMode ? demoCommerce.expenses : cloudExpenses;

  const triageMap = useMemo(
    () =>
      analyzeInventory(products, {
        referenceDate,
        thresholds,
        settings,
      }),
    [products, thresholds, settings, referenceDate],
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(products, triageMap, settings),
    [products, triageMap, settings],
  );

  const healthBreakdown = useMemo(
    () => computeHealthBreakdown(products, triageMap),
    [products, triageMap],
  );

  const categoryDistribution = useMemo(
    () => computeCategoryDistribution(products, triageMap),
    [products, triageMap],
  );

  const salesTrend = useMemo(
    () => computeRecordedSalesTrend(products, 14, referenceDate),
    [products, referenceDate],
  );

  const recordedGrossProfit = useMemo(() => {
    const orderProfit = salesOrders
      .filter((o) => o.status === 'Completed')
      .reduce((acc, o) => acc + o.grossProfit, 0);
    return orderProfit > 0 ? orderProfit : metrics.realizedGrossProfit;
  }, [salesOrders, metrics.realizedGrossProfit]);

  const notifications: AppNotification[] = useMemo(
    () =>
      deriveNotifications({
        metrics,
        purchaseOrders,
        syncStatus,
        referenceDate,
        dismissedIds: dismissedNotifs,
      }),
    [metrics, purchaseOrders, syncStatus, referenceDate, dismissedNotifs],
  );

  const urgentCount = metrics.expiredCount + metrics.nearExpiryCount + metrics.outOfStockCount;
  const hasDemoItems = isDemoMode && demoState.products.some((p) => p.isDemo);

  const handleLogout = useCallback(async () => {
    await sessionLogout();
    setActiveTab('dashboard');
  }, [sessionLogout]);

  const enterDemoMode = useCallback(() => {
    setIsDemoMode(true);
    setSyncStatus('local');
    setActiveTab('dashboard');
    setViewMode('app');
  }, [setIsDemoMode, setSyncStatus, setViewMode]);

  const inventoryActions = useInventoryActions({
    isDemoMode,
    referenceDate,
    activeStore,
    demoState,
    setDemoState,
    products,
    setCloudProducts,
    setCloudMovements,
    setCloudCampaigns,
    cloudMutate,
    announce,
  });

  const commerceActions = useCommerceActions({
    isDemoMode,
    referenceDate,
    activeStore,
    demoState,
    setDemoState,
    demoCommerce,
    setDemoCommerce,
    setCloudProducts,
    setCloudMovements,
    setCloudSuppliers,
    setCloudCustomers,
    setCloudPurchaseOrders,
    setCloudSalesOrders,
    setCloudExpenses,
    cloudMutate,
    announce,
  });

  // ── Route Views ──────────────────────────────────────────────────
  if (!authInitialized || (firebaseUser && sessionLoading)) {
    return (
      <main
        className="flex min-h-screen items-center justify-center bg-[#faf8f4] text-sm font-medium text-emerald-900"
        role="status"
        aria-live="polite"
      >
        Loading VyapNexa AI...
      </main>
    );
  }

  if (firebaseUser && sessionError && viewMode !== 'app') {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#faf8f4] px-4">
        <div className="max-w-md space-y-4 rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm">
          <h1 className="text-lg font-bold text-slate-900">Unable to Load Merchant Store</h1>
          <p className="text-xs text-rose-700" role="alert">
            {sessionError}
          </p>
          <div className="flex justify-center gap-2">
            <button
              type="button"
              onClick={() => void hydrateAuthenticatedSession(firebaseUser, true)}
              className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
            >
              Retry Connection
            </button>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Sign Out
            </button>
          </div>
        </div>
      </main>
    );
  }

  if (viewMode === 'landing') {
    return (
      <LandingPage
        onSignIn={() => {
          setAuthInitialMode('signin');
          setViewMode('auth');
        }}
        onSignUp={() => {
          setAuthInitialMode('signup');
          setViewMode('auth');
        }}
        onExploreDemo={enterDemoMode}
      />
    );
  }

  if (viewMode === 'auth') {
    return (
      <AuthView
        initialMode={authInitialMode}
        userEmail={firebaseUser?.email ?? ''}
        onBackToLanding={() => setViewMode('landing')}
        onExploreDemo={enterDemoMode}
        onAuthenticated={() => {
          if (firebaseUser) void hydrateAuthenticatedSession(firebaseUser, true);
        }}
        onLogout={() => void handleLogout()}
      />
    );
  }

  if (viewMode === 'onboarding' && userProfile) {
    return (
      <OnboardingWizard
        profile={userProfile}
        onCompleted={(confirmedProfile, confirmedStoreId) => {
          if (confirmedProfile) {
            setUserProfile(confirmedProfile);
          }
          if (firebaseUser) void hydrateAuthenticatedSession(firebaseUser, true);
          else setViewMode('landing');
          if (confirmedStoreId) {
            console.debug('[VyapNexa] Onboarding confirmed storeId:', confirmedStoreId);
          }
        }}
        onExploreDemo={enterDemoMode}
      />
    );
  }

  const demoProfileFallback: UserProfile = userProfile ?? {
    uid: 'demo',
    email: 'demo@vyapnexa.local',
    emailVerified: true,
    displayName: 'Demo Store Owner',
    phoneNumber: '',
    photoURL: '',
    preferredLanguage: 'English',
    authProvider: 'unknown',
    onboardingCompleted: true,
    activeStoreId: 'demo',
    createdAt: referenceDate,
    updatedAt: referenceDate,
  };

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      settings={settings}
      hasDemoItems={hasDemoItems}
      isDemoMode={isDemoMode}
      urgentCount={urgentCount}
      syncStatus={isDemoMode ? 'local' : syncStatus}
      userName={userProfile?.displayName}
      notifications={notifications}
      onDismissNotification={(id) =>
        setDismissedNotifs((prev) => new Set([...prev, id]))
      }
      onOpenSettings={() =>
        isDemoMode ? setSettingsOpen(true) : setActiveTab('business')
      }
      onRequestResetDemo={() => setResetConfirmOpen(true)}
      onRequestStartEmpty={() => setClearConfirmOpen(true)}
      onSignOut={!isDemoMode ? () => void handleLogout() : undefined}
      onExitDemoToAuth={
        isDemoMode
          ? () => {
              setIsDemoMode(false);
              setAuthInitialMode('signin');
              setViewMode('auth');
            }
          : undefined
      }
    >
      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {toast && (
        <div
          className="no-print fixed bottom-20 right-3 z-40 max-w-[calc(100vw-1.5rem)] rounded-xl border border-emerald-800/20 bg-emerald-950 px-4 py-2.5 text-xs font-medium text-white shadow-lg sm:bottom-4 sm:right-4 sm:max-w-sm md:bottom-4"
          role="alert"
          aria-live="assertive"
        >
          {toast}
        </div>
      )}

      {isDemoMode && !demoState.onboardingDismissed && activeTab === 'dashboard' && (
        <OnboardingTour
          onDismiss={() =>
            setDemoState((prev) => ({ ...prev, onboardingDismissed: true }))
          }
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === 'dashboard' && (
        <DashboardView
          products={products}
          triageMap={triageMap}
          metrics={metrics}
          healthBreakdown={healthBreakdown}
          settings={settings}
          onNavigate={setActiveTab}
          onPromoteProduct={(id) => {
            setPromoInitialIds([id]);
            setActiveTab('promo');
          }}
          onRestockProduct={(product) =>
            setQuickModal({ open: true, mode: 'restock', product })
          }
          onQuarantineProduct={(product) =>
            setQuickModal({ open: true, mode: 'expired_writeoff', product })
          }
        />
      )}

      {activeTab === 'inventory' && (
        <InventoryView
          products={products}
          movements={movements}
          triageMap={triageMap}
          settings={settings}
          onAddProduct={(v) => void inventoryActions.handleAddProduct(v)}
          onEditProduct={(id, v) => void inventoryActions.handleEditProduct(id, v)}
          onDeleteProduct={(id) => void inventoryActions.handleDeleteProduct(id)}
          onStockAction={(p) => void inventoryActions.handleStockAction(p)}
          onImportProducts={(imp) => void inventoryActions.handleImportProducts(imp)}
          onExportJsonBackup={() => {
            const stateToExport: AppStateV2 = isDemoMode
              ? demoState
              : {
                  schemaVersion: 2,
                  products,
                  movements,
                  settings,
                  thresholds,
                  campaigns,
                  onboardingDismissed: true,
                };
            const json = exportStateBackupJson(stateToExport);
            const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `vyapnexa-backup-${referenceDate}.json`;
            link.click();
            URL.revokeObjectURL(url);
            announce('Downloaded validated JSON store backup.');
          }}
          onRestoreJsonBackup={(jsonText) => {
            const parsed = parseAndValidateBackupJson(jsonText);
            if (!parsed.valid || !parsed.state) {
              announce(parsed.error ?? 'Invalid backup file.');
              return;
            }
            if (isDemoMode) {
              setDemoState(parsed.state);
              announce(`Restored backup with ${parsed.state.products.length} products.`);
            } else {
              void inventoryActions.handleImportProducts(parsed.state.products);
            }
          }}
          onAnnounce={announce}
        />
      )}

      {activeTab === 'clearance' && (
        <ClearanceView
          products={products}
          triageMap={triageMap}
          settings={settings}
          customDiscounts={customDiscounts}
          onChangeDiscount={(id, pct) =>
            setCustomDiscounts((prev) => ({ ...prev, [id]: pct }))
          }
          onToggleBelowCostOverride={(allowed) => {
            if (isDemoMode) {
              setDemoState((prev) => ({
                ...prev,
                settings: { ...prev.settings, allowBelowCostOverride: allowed },
              }));
            }
          }}
          onSendToPromo={(ids) => {
            setPromoInitialIds(ids);
            setActiveTab('promo');
          }}
        />
      )}

      {activeTab === 'sales' && (
        <SalesOrdersView
          salesOrders={salesOrders}
          customers={customers}
          products={products}
          settings={settings}
          gstin={activeStore?.gstin}
          onCreateSo={commerceActions.handleCreateSo}
          onRefundSo={commerceActions.handleRefundSo}
        />
      )}

      {activeTab === 'purchases' && (
        <PurchaseOrdersView
          purchaseOrders={purchaseOrders}
          suppliers={suppliers}
          products={products}
          settings={settings}
          onCreatePo={commerceActions.handleCreatePo}
          onReceivePo={commerceActions.handleReceivePo}
          onUpdatePoStatus={commerceActions.handleUpdatePoStatus}
        />
      )}

      {activeTab === 'suppliers' && (
        <SuppliersView
          suppliers={suppliers}
          purchaseOrders={purchaseOrders}
          currencySymbol={settings.currencySymbol}
          onUpsertSupplier={commerceActions.handleUpsertSupplier}
          onArchiveSupplier={commerceActions.handleArchiveSupplier}
        />
      )}

      {activeTab === 'customers' && (
        <CustomersView
          customers={customers}
          salesOrders={salesOrders}
          currencySymbol={settings.currencySymbol}
          onUpsertCustomer={commerceActions.handleUpsertCustomer}
          onArchiveCustomer={commerceActions.handleArchiveCustomer}
        />
      )}

      {activeTab === 'expenses' && (
        <ExpensesView
          expenses={expenses}
          recordedGrossProfit={recordedGrossProfit}
          currencySymbol={settings.currencySymbol}
          onUpsertExpense={commerceActions.handleUpsertExpense}
          onArchiveExpense={commerceActions.handleArchiveExpense}
        />
      )}

      {activeTab === 'promo' && (
        <PromoAssistantView
          products={products}
          triageMap={triageMap}
          settings={settings}
          customDiscounts={customDiscounts}
          initialSelectedIds={promoInitialIds}
          campaigns={campaigns}
          onSaveCampaign={(c) => void inventoryActions.handleSaveCampaign(c)}
          onAnnounce={announce}
        />
      )}

      {activeTab === 'analytics' && (
        <AnalyticsView
          products={products}
          triageMap={triageMap}
          metrics={metrics}
          healthBreakdown={healthBreakdown}
          categoryDistribution={categoryDistribution}
          salesTrend={salesTrend}
          settings={settings}
        />
      )}

      {activeTab === 'profile' && (
        <ProfileView
          profile={demoProfileFallback}
          isDemoMode={isDemoMode}
          onProfileUpdated={(p) => setUserProfile(p)}
          onLogout={() => void handleLogout()}
          onAnnounce={announce}
        />
      )}

      {activeTab === 'business' && activeStore && (
        <BusinessView
          store={activeStore}
          auditLogs={auditLogs}
          isDemoMode={isDemoMode}
          onStoreUpdated={(s) => setActiveStore(s)}
          onAnnounce={announce}
        />
      )}

      {activeTab === 'business' && !activeStore && (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
          Sign in to manage your cloud Business Profile, GSTIN, invoice prefix, and audit logs.
        </div>
      )}

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        thresholds={thresholds}
        cloudCredentials={null}
        onClose={() => setSettingsOpen(false)}
        onSave={(nextSettings, nextThresholds) => {
          if (isDemoMode) {
            setDemoState((prev) => ({
              ...prev,
              settings: nextSettings,
              thresholds: nextThresholds,
            }));
            announce('Saved demo triage settings.');
          }
        }}
        onCloudConnect={() => {}}
        onCloudDisconnect={() => {}}
      />

      <StockActionModal
        open={quickModal.open}
        mode={quickModal.mode}
        product={quickModal.product}
        settings={settings}
        suggestedRestockQty={
          quickModal.product ? triageMap.get(quickModal.product.id)?.reorder.recommendedQty ?? 5 : 5
        }
        sellableQty={
          quickModal.product ? triageMap.get(quickModal.product.id)?.sellableQuantity ?? 0 : 0
        }
        expiredQty={
          quickModal.product ? triageMap.get(quickModal.product.id)?.expiredQuantity ?? 0 : 0
        }
        onClose={() => setQuickModal({ open: false, mode: 'restock', product: null })}
        onConfirm={(payload) => {
          void inventoryActions.handleStockAction(payload);
          setQuickModal({ open: false, mode: 'restock', product: null });
        }}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset Demo Inventory?"
        description="This will replace your demo inventory and sample orders with the original 20-item demo dataset."
        confirmLabel="Reset Demo Data"
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={() => {
          setDemoState(createInitialDemoState(getTodayISO()));
          setDemoCommerce(createDemoCommerceData(getTodayISO()));
          setResetConfirmOpen(false);
          announce('Reset demo store to fresh sample data.');
        }}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title="Clear Demo Data & Start Empty Store?"
        description="This removes all demo products so you can test starting from an empty catalog."
        confirmLabel="Clear Demo Data"
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={() => {
          setDemoState((prev) => createEmptyStoreState(prev.settings, prev.thresholds));
          setClearConfirmOpen(false);
          announce('Cleared demo data.');
        }}
      />
    </AppShell>
  );
}

export default App;
