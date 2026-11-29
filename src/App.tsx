import { useEffect, useMemo, useRef, useState } from 'react';
import {
  computeCategoryDistribution,
  computeDashboardMetrics,
  computeHealthBreakdown,
  computeRecordedSalesTrend,
} from './domain/analyticsEngine';
import {
  addStockBatch,
  applyDamagedOrExpiredWriteOff,
  applyFefoSale,
} from './domain/batchEngine';
import { getTodayISO } from './domain/dateUtils';
import { analyzeInventory } from './domain/triageEngine';
import type { AppStateV2, CampaignRecord, Product } from './domain/types';
import {
  createEmptyStoreState,
  createInitialDemoState,
  exportStateBackupJson,
  loadAppState,
  parseAndValidateBackupJson,
  saveAppState,
} from './data/storage';
import {
  clearCloudCredentials,
  fetchRemoteStoreState,
  loadCloudCredentials,
  saveRemoteStoreState,
  type CloudCredentials,
  type SyncStatus,
} from './services/storeApi';
import { AppShell, type ActiveTab } from './components/layout/AppShell';
import { OnboardingTour } from './components/layout/OnboardingTour';
import { SettingsModal } from './components/layout/SettingsModal';
import { DashboardView } from './components/dashboard/DashboardView';
import { InventoryView } from './components/inventory/InventoryView';
import type { ProductFormValues } from './components/inventory/ProductFormModal';
import {
  StockActionModal,
  type StockActionMode,
  type StockActionPayload,
} from './components/inventory/StockActionModal';
import { ClearanceView } from './components/clearance/ClearanceView';
import { PromoAssistantView } from './components/promo/PromoAssistantView';
import { AnalyticsView } from './components/analytics/AnalyticsView';
import { ConfirmDialog } from './components/ui/ConfirmDialog';

export function App() {
  const [appState, setAppState] = useState<AppStateV2>(() => loadAppState().state);
  const [cloudCreds, setCloudCreds] = useState<CloudCredentials | null>(() =>
    loadCloudCredentials(),
  );
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(() =>
    loadCloudCredentials() ? 'syncing' : 'local',
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('dashboard');
  const [customDiscounts, setCustomDiscounts] = useState<Record<string, number>>({});
  const [promoInitialIds, setPromoInitialIds] = useState<string[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);
  const [quickModal, setQuickModal] = useState<{
    open: boolean;
    mode: StockActionMode;
    product: Product | null;
  }>({ open: false, mode: 'restock', product: null });
  const [announcement, setAnnouncement] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const skipNextRemoteSaveRef = useRef(true);
  const remoteConfiguredRef = useRef(false);
  const remoteRevRef = useRef<number>(0);
  const hasUnsyncedLocalRef = useRef(false);

  // Hydrate from MongoDB only when authenticated cloud credentials are present.
  // Public demo visitors without credentials stay strictly in local browser storage.
  useEffect(() => {
    if (!cloudCreds) {
      remoteConfiguredRef.current = false;
      setSyncStatus('local');
      return;
    }

    let active = true;
    setSyncStatus('syncing');
    void fetchRemoteStoreState(cloudCreds).then((res) => {
      if (!active) return;
      remoteConfiguredRef.current = res.configured;
      if (!res.configured) {
        setSyncStatus('local');
        return;
      }
      if (res.unauthorized) {
        setSyncStatus('unauthorized');
        return;
      }
      if (res.error) {
        setSyncStatus('error');
        return;
      }
      remoteRevRef.current = res.rev;
      if (res.found && res.state) {
        // Never silently overwrite unsynced local edits; surface conflict instead
        if (hasUnsyncedLocalRef.current) {
          setSyncStatus('conflict');
          return;
        }
        skipNextRemoteSaveRef.current = true;
        setAppState(res.state);
        saveAppState(res.state);
        setSyncStatus('synced');
      } else {
        setSyncStatus('synced');
      }
    });
    return () => {
      active = false;
    };
  }, [cloudCreds]);

  useEffect(() => {
    saveAppState(appState);
    if (skipNextRemoteSaveRef.current) {
      skipNextRemoteSaveRef.current = false;
      return;
    }

    // Public demo isolation: never sync unauthenticated or demo-only state to MongoDB
    if (!cloudCreds || !remoteConfiguredRef.current) {
      return;
    }
    if (appState.products.some((p) => p.isDemo)) {
      return;
    }

    hasUnsyncedLocalRef.current = true;
    setSyncStatus('syncing');
    const credsSnapshot = cloudCreds;
    const expectedRev = remoteRevRef.current;

    const timer = setTimeout(() => {
      void saveRemoteStoreState(credsSnapshot, appState, expectedRev).then((res) => {
        if (!res.configured) {
          setSyncStatus('local');
          return;
        }
        if (res.unauthorized) {
          setSyncStatus('unauthorized');
          return;
        }
        if (res.conflict) {
          if (typeof res.currentRev === 'number') {
            remoteRevRef.current = res.currentRev;
          }
          setSyncStatus('conflict');
          return;
        }
        if (res.ok) {
          hasUnsyncedLocalRef.current = false;
          if (typeof res.rev === 'number') {
            remoteRevRef.current = res.rev;
          }
          setSyncStatus('synced');
        } else {
          setSyncStatus('error');
        }
      });
    }, 600);
    return () => clearTimeout(timer);
  }, [appState, cloudCreds]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  const referenceDate = getTodayISO();

  const triageMap = useMemo(
    () =>
      analyzeInventory(appState.products, {
        referenceDate,
        thresholds: appState.thresholds,
        settings: appState.settings,
      }),
    [appState.products, appState.thresholds, appState.settings, referenceDate],
  );

  const metrics = useMemo(
    () => computeDashboardMetrics(appState.products, triageMap, appState.settings),
    [appState.products, triageMap, appState.settings],
  );

  const healthBreakdown = useMemo(
    () => computeHealthBreakdown(appState.products, triageMap),
    [appState.products, triageMap],
  );

  const categoryDistribution = useMemo(
    () => computeCategoryDistribution(appState.products, triageMap),
    [appState.products, triageMap],
  );

  const salesTrend = useMemo(
    () => computeRecordedSalesTrend(appState.products, 14, referenceDate),
    [appState.products, referenceDate],
  );

  const urgentCount =
    metrics.expiredCount + metrics.nearExpiryCount + metrics.outOfStockCount;
  const hasDemoItems = appState.products.some((p) => p.isDemo);

  const announce = (msg: string) => {
    setAnnouncement(msg);
    setToast(msg);
  };

  const handleAddProduct = (values: ProductFormValues) => {
    const id = `prod-${Date.now()}`;
    const newProduct: Product = {
      id,
      ...values,
      lastSaleDate: null,
      salesHistory: [],
      batches: [
        {
          id: `${id}-b1`,
          productId: id,
          quantity: values.quantity,
          purchaseDate: referenceDate,
          expiryDate: values.isPerishable ? values.expiryDate : null,
          costPrice: values.costPrice,
          sellingPrice: values.sellingPrice,
          supplier: values.supplier,
        },
      ],
      createdAt: referenceDate,
      isDemo: false,
    };
    setAppState((prev) => ({
      ...prev,
      products: [newProduct, ...prev.products],
      movements: [
        {
          id: `mov-${Date.now()}`,
          timestamp: new Date().toISOString(),
          date: referenceDate,
          productId: id,
          productName: values.name,
          batchId: `${id}-b1`,
          movementType: 'STOCK_RECEIVED',
          quantityDelta: values.quantity,
          unit: values.unit,
          reason: 'Initial stock added',
          costImpact: Math.round(values.quantity * values.costPrice * 100) / 100,
        },
        ...prev.movements,
      ],
    }));
    announce(`Added ${values.name} to inventory.`);
  };

  const handleEditProduct = (productId: string, values: ProductFormValues) => {
    setAppState((prev) => ({
      ...prev,
      products: prev.products.map((p) =>
        p.id === productId
          ? {
              ...p,
              ...values,
              batches:
                p.batches.length <= 1
                  ? [
                      {
                        id: p.batches[0]?.id ?? `${p.id}-b1`,
                        productId: p.id,
                        quantity: values.quantity,
                        purchaseDate: p.batches[0]?.purchaseDate ?? p.createdAt,
                        expiryDate: values.isPerishable ? values.expiryDate : null,
                        costPrice: values.costPrice,
                        sellingPrice: values.sellingPrice,
                        supplier: values.supplier,
                      },
                    ]
                  : p.batches,
            }
          : p,
      ),
    }));
    announce(`Updated ${values.name}.`);
  };

  const handleDeleteProduct = (productId: string) => {
    const target = appState.products.find((p) => p.id === productId);
    setAppState((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
    if (target) {
      announce(`Deleted ${target.name} from inventory.`);
    }
  };

  const handleStockAction = (payload: StockActionPayload) => {
    const target = appState.products.find((p) => p.id === payload.productId);
    if (!target) return;

    const result =
      payload.mode === 'restock'
        ? addStockBatch(target, payload.qty, payload.date, {
            expiryDate: payload.expiryDate,
            supplier: payload.supplier,
            reason: payload.reason,
          })
        : payload.mode === 'sale'
          ? applyFefoSale(target, payload.qty, payload.date, {
              isClearance: payload.isClearance,
              reason: payload.reason,
              referenceDate,
            })
          : applyDamagedOrExpiredWriteOff(
              target,
              payload.qty,
              payload.date,
              payload.mode === 'expired_writeoff' ? 'EXPIRED_WRITEOFF' : 'DAMAGED',
              payload.reason,
            );

    if (result.error) {
      announce(result.error);
      return;
    }

    setAppState((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === target.id ? result.product : p)),
      movements: [...result.movements, ...prev.movements],
    }));

    if (payload.mode === 'restock') announce(`Received +${payload.qty} ${target.unit} of ${target.name}.`);
    else if (payload.mode === 'sale') announce(`Recorded FEFO sale of ${payload.qty} ${target.unit}.`);
    else if (payload.mode === 'expired_writeoff') announce(`Quarantined ${payload.qty} expired ${target.unit}.`);
    else announce(`Logged ${payload.qty} damaged ${target.unit}.`);
  };

  const handleImportProducts = (imported: Product[]) => {
    setAppState((prev) => ({
      ...prev,
      products: [...imported, ...prev.products],
    }));
    announce(`Imported ${imported.length} products from CSV.`);
  };

  const handleExportJsonBackup = () => {
    const json = exportStateBackupJson(appState);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vyapnexa-backup-${referenceDate}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    announce('Downloaded validated JSON store backup.');
  };

  const handleRestoreJsonBackup = (jsonText: string) => {
    const parsed = parseAndValidateBackupJson(jsonText);
    if (!parsed.valid || !parsed.state) {
      announce(parsed.error ?? 'Invalid backup file.');
      return;
    }
    setAppState(parsed.state);
    setCustomDiscounts({});
    setPromoInitialIds([]);
    announce(`Restored backup with ${parsed.state.products.length} products.`);
  };

  const handlePromoteProduct = (productId: string) => {
    setPromoInitialIds([productId]);
    setActiveTab('promo');
  };

  const handleSendMultipleToPromo = (productIds: string[]) => {
    setPromoInitialIds(productIds);
    setActiveTab('promo');
  };

  const handleSaveCampaign = (campaign: CampaignRecord) => {
    setAppState((prev) => ({
      ...prev,
      campaigns: [campaign, ...prev.campaigns],
    }));
  };

  const handleResetDemo = () => {
    setAppState(createInitialDemoState(getTodayISO()));
    setCustomDiscounts({});
    setPromoInitialIds([]);
    setResetConfirmOpen(false);
    announce('Reset store inventory to fresh demo data.');
  };

  const handleStartEmptyStore = () => {
    setAppState((prev) => createEmptyStoreState(prev.settings, prev.thresholds));
    setCustomDiscounts({});
    setPromoInitialIds([]);
    setClearConfirmOpen(false);
    announce('Cleared demo data. Your store is now empty and ready for real inventory.');
  };

  const handleResolveConflictUseCloud = async () => {
    if (!cloudCreds) return;
    setSyncStatus('syncing');
    const res = await fetchRemoteStoreState(cloudCreds);
    if (!res.configured) {
      setSyncStatus('local');
      return;
    }
    if (res.found && res.state) {
      hasUnsyncedLocalRef.current = false;
      remoteRevRef.current = res.rev;
      skipNextRemoteSaveRef.current = true;
      setAppState(res.state);
      saveAppState(res.state);
      setSyncStatus('synced');
      announce('Loaded latest cloud store version.');
    } else {
      setSyncStatus('error');
    }
  };

  const handleResolveConflictKeepLocal = async () => {
    if (!cloudCreds) return;
    setSyncStatus('syncing');
    const latest = await fetchRemoteStoreState(cloudCreds);
    if (latest.unauthorized) {
      setSyncStatus('unauthorized');
      return;
    }
    const targetRev = latest.rev;
    remoteRevRef.current = targetRev;
    const saved = await saveRemoteStoreState(cloudCreds, appState, targetRev);
    if (saved.ok) {
      hasUnsyncedLocalRef.current = false;
      if (typeof saved.rev === 'number') {
        remoteRevRef.current = saved.rev;
      }
      setSyncStatus('synced');
      announce('Saved your local changes to cloud store.');
    } else if (saved.conflict) {
      setSyncStatus('conflict');
    } else {
      setSyncStatus('error');
    }
  };

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      settings={appState.settings}
      hasDemoItems={hasDemoItems}
      urgentCount={urgentCount}
      syncStatus={syncStatus}
      onOpenSettings={() => setSettingsOpen(true)}
      onRequestResetDemo={() => setResetConfirmOpen(true)}
      onRequestStartEmpty={() => setClearConfirmOpen(true)}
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

      {syncStatus === 'conflict' && cloudCreds && (
        <div
          role="alert"
          className="no-print mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950 shadow-sm"
        >
          <div>
            <p className="font-semibold">Cloud Sync Conflict Detected</p>
            <p className="text-amber-800">
              Your local changes are preserved safely, but the cloud store was updated by another session.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => void handleResolveConflictKeepLocal()}
              className="rounded-lg bg-amber-700 px-3 py-1.5 font-semibold text-white hover:bg-amber-800"
            >
              Keep Local &amp; Sync
            </button>
            <button
              type="button"
              onClick={() => void handleResolveConflictUseCloud()}
              className="rounded-lg border border-amber-400 bg-white px-3 py-1.5 font-semibold text-amber-900 hover:bg-amber-100"
            >
              Load Cloud Version
            </button>
          </div>
        </div>
      )}

      {!appState.onboardingDismissed && activeTab === 'dashboard' && (
        <OnboardingTour
          onDismiss={() =>
            setAppState((prev) => ({ ...prev, onboardingDismissed: true }))
          }
          onNavigate={setActiveTab}
        />
      )}

      {activeTab === 'dashboard' && (
        <DashboardView
          products={appState.products}
          triageMap={triageMap}
          metrics={metrics}
          healthBreakdown={healthBreakdown}
          settings={appState.settings}
          onNavigate={setActiveTab}
          onPromoteProduct={handlePromoteProduct}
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
          products={appState.products}
          movements={appState.movements}
          triageMap={triageMap}
          settings={appState.settings}
          onAddProduct={handleAddProduct}
          onEditProduct={handleEditProduct}
          onDeleteProduct={handleDeleteProduct}
          onStockAction={handleStockAction}
          onImportProducts={handleImportProducts}
          onExportJsonBackup={handleExportJsonBackup}
          onRestoreJsonBackup={handleRestoreJsonBackup}
          onAnnounce={announce}
        />
      )}

      {activeTab === 'clearance' && (
        <ClearanceView
          products={appState.products}
          triageMap={triageMap}
          settings={appState.settings}
          customDiscounts={customDiscounts}
          onChangeDiscount={(id, pct) =>
            setCustomDiscounts((prev) => ({ ...prev, [id]: pct }))
          }
          onToggleBelowCostOverride={(allowed) =>
            setAppState((prev) => ({
              ...prev,
              settings: { ...prev.settings, allowBelowCostOverride: allowed },
            }))
          }
          onSendToPromo={handleSendMultipleToPromo}
        />
      )}

      {activeTab === 'promo' && (
        <PromoAssistantView
          products={appState.products}
          triageMap={triageMap}
          settings={appState.settings}
          customDiscounts={customDiscounts}
          initialSelectedIds={promoInitialIds}
          campaigns={appState.campaigns}
          onSaveCampaign={handleSaveCampaign}
          onAnnounce={announce}
        />
      )}

      {activeTab === 'analytics' && (
        <AnalyticsView
          products={appState.products}
          triageMap={triageMap}
          metrics={metrics}
          healthBreakdown={healthBreakdown}
          categoryDistribution={categoryDistribution}
          salesTrend={salesTrend}
          settings={appState.settings}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        settings={appState.settings}
        thresholds={appState.thresholds}
        cloudCredentials={cloudCreds}
        onClose={() => setSettingsOpen(false)}
        onSave={(settings, thresholds) => {
          setAppState((prev) => ({ ...prev, settings, thresholds }));
          announce('Saved store and triage settings.');
        }}
        onCloudConnect={(creds) => {
          setCloudCreds(creds);
          announce('Connected to cloud store.');
        }}
        onCloudDisconnect={() => {
          clearCloudCredentials();
          setCloudCreds(null);
          remoteConfiguredRef.current = false;
          remoteRevRef.current = 0;
          hasUnsyncedLocalRef.current = false;
          setSyncStatus('local');
          announce('Disconnected cloud sync. Data remains in local browser storage.');
        }}
      />

      <StockActionModal
        open={quickModal.open}
        mode={quickModal.mode}
        product={quickModal.product}
        settings={appState.settings}
        suggestedRestockQty={
          quickModal.product
            ? triageMap.get(quickModal.product.id)?.reorder.recommendedQty ?? 5
            : 5
        }
        sellableQty={
          quickModal.product
            ? triageMap.get(quickModal.product.id)?.sellableQuantity ?? 0
            : 0
        }
        expiredQty={
          quickModal.product
            ? triageMap.get(quickModal.product.id)?.expiredQuantity ?? 0
            : 0
        }
        onClose={() => setQuickModal({ open: false, mode: 'restock', product: null })}
        onConfirm={(payload) => {
          handleStockAction(payload);
          setQuickModal({ open: false, mode: 'restock', product: null });
        }}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        title="Reset Demo Inventory?"
        description="This will replace your current inventory, movement log, and campaign history with the original 20-item demo dataset. Any custom edits will be lost."
        confirmLabel="Reset Demo Data"
        onCancel={() => setResetConfirmOpen(false)}
        onConfirm={handleResetDemo}
      />

      <ConfirmDialog
        open={clearConfirmOpen}
        title="Clear Demo Data & Start Empty Store?"
        description="This removes all demo products, movements, and campaign history while keeping your store settings so you can add or import your real inventory."
        confirmLabel="Clear Demo Data"
        onCancel={() => setClearConfirmOpen(false)}
        onConfirm={handleStartEmptyStore}
      />
    </AppShell>
  );
}

export default App;
