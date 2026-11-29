import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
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
import type {
  AppNotification,
  AuditLogRecord,
  BusinessStore,
  Customer,
  ExpenseCategory,
  ExpenseRecord,
  PaymentMethod,
  PurchaseOrder,
  SalesOrder,
  Supplier,
  UserProfile,
} from './domain/saasTypes';
import {
  createEmptyStoreState,
  createInitialDemoState,
  exportStateBackupJson,
  loadAppState,
  parseAndValidateBackupJson,
  saveAppState,
} from './data/storage';
import { createDemoCommerceData } from './data/demoCommerceData';
import {
  checkGoogleRedirectResult,
  logoutFirebaseAuth,
  subscribeToAuthState,
} from './services/firebaseClient';
import { saasApi } from './services/saasApi';
import type { SyncStatus } from './services/storeApi';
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
import { LandingPage } from './components/public/LandingPage';
import { AuthView, type AuthMode } from './components/auth/AuthView';
import { OnboardingWizard } from './components/auth/OnboardingWizard';
import { ProfileView } from './components/account/ProfileView';
import { BusinessView } from './components/account/BusinessView';
import { SuppliersView } from './components/commerce/SuppliersView';
import { CustomersView } from './components/commerce/CustomersView';
import { PurchaseOrdersView } from './components/commerce/PurchaseOrdersView';
import { SalesOrdersView } from './components/commerce/SalesOrdersView';
import { ExpensesView } from './components/commerce/ExpensesView';

type AppViewMode = 'landing' | 'auth' | 'onboarding' | 'app';

export function App() {
  const referenceDate = getTodayISO();

  // Auth & SaaS session state
  const [authInitialized, setAuthInitialized] = useState(false);
  const [sessionLoading, setSessionLoading] = useState(false);
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [viewMode, setViewMode] = useState<AppViewMode>('landing');
  const [authInitialMode, setAuthInitialMode] = useState<AuthMode>('signin');
  const [isDemoMode, setIsDemoMode] = useState(false);
  const hydratingUidRef = useRef<string | null>(null);

  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [activeStore, setActiveStore] = useState<BusinessStore | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [syncStatus, setSyncStatus] = useState<SyncStatus>('local');

  // Demo state (strictly isolated in browser localStorage)
  const [demoState, setDemoState] = useState<AppStateV2>(() => loadAppState().state);
  const [demoCommerce, setDemoCommerce] = useState(() => createDemoCommerceData(referenceDate));

  // Authenticated SaaS state (authoritative from MongoDB)
  const [cloudProducts, setCloudProducts] = useState<Product[]>([]);
  const [cloudMovements, setCloudMovements] = useState<AppStateV2['movements']>([]);
  const [cloudCampaigns, setCloudCampaigns] = useState<CampaignRecord[]>([]);
  const [cloudSuppliers, setCloudSuppliers] = useState<Supplier[]>([]);
  const [cloudCustomers, setCloudCustomers] = useState<Customer[]>([]);
  const [cloudPurchaseOrders, setCloudPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [cloudSalesOrders, setCloudSalesOrders] = useState<SalesOrder[]>([]);
  const [cloudExpenses, setCloudExpenses] = useState<ExpenseRecord[]>([]);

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
  const [announcement, setAnnouncement] = useState('');
  const [toast, setToast] = useState<string | null>(null);

  const announce = useCallback((msg: string) => {
    setAnnouncement(msg);
    setToast(msg);
  }, []);

  // Hydrate authenticated merchant session from MongoDB.
  // force=true bypasses the duplicate-call guard and refreshes the Firebase ID token.
  const hydrateAuthenticatedSession = useCallback(async (user: User, force = false) => {
    if (!user.emailVerified) {
      setSessionLoading(false);
      setSessionError(null);
      setAuthInitialMode('verify');
      setViewMode('auth');
      return;
    }

    // Prevent concurrent duplicate hydrations for the same uid
    if (!force && hydratingUidRef.current === user.uid) {
      return;
    }
    hydratingUidRef.current = user.uid;
    setSessionLoading(true);
    setSessionError(null);
    setSyncStatus('syncing');

    try {
      // After onboarding (force=true), invalidate the cached token so the server
      // receives a fresh token that reflects the latest Firebase Auth state.
      if (force) {
        await user.getIdToken(true).catch(() => {/* ignore token refresh failures */});
      }

      const session = await saasApi.getSession();
      setUserProfile(session.profile);

      if (!session.profile.onboardingCompleted || session.stores.length === 0) {
        // Profile exists but no store yet — show onboarding wizard
        setViewMode('onboarding');
        setSyncStatus('local');
        return;
      }

      const store =
        session.stores.find((s) => s.storeId === session.profile.activeStoreId) ??
        session.stores[0]!;
      setActiveStore(store);

      const [biz, inv, comm] = await Promise.all([
        saasApi.getBusiness(store.storeId),
        saasApi.getInventory(store.storeId),
        saasApi.getCommerce(store.storeId),
      ]);

      setActiveStore(biz.store);
      setAuditLogs(biz.auditLogs);
      setCloudProducts(inv.products);
      setCloudMovements(inv.movements);
      setCloudCampaigns(inv.campaigns);
      setCloudSuppliers(comm.suppliers);
      setCloudCustomers(comm.customers);
      setCloudPurchaseOrders(comm.purchaseOrders);
      setCloudSalesOrders(comm.salesOrders);
      setCloudExpenses(comm.expenses);
      setIsDemoMode(false);
      setSyncStatus('synced');
      setViewMode('app');
    } catch (err) {
      setSyncStatus('error');
      const msg = err instanceof Error ? err.message : 'Failed to load your merchant store from MongoDB.';
      setSessionError(msg);
      announce(msg);
    } finally {
      hydratingUidRef.current = null;
      setSessionLoading(false);
    }
  }, [announce]);

  // Listen to Firebase Auth state
  useEffect(() => {
    void checkGoogleRedirectResult();
    const unsub = subscribeToAuthState((user) => {
      setFirebaseUser(user);
      setAuthInitialized(true);
      if (user) {
        void hydrateAuthenticatedSession(user);
      } else {
        setUserProfile(null);
        setActiveStore(null);
        setCloudProducts([]);
        setCloudMovements([]);
        setCloudCampaigns([]);
        setCloudSuppliers([]);
        setCloudCustomers([]);
        setCloudPurchaseOrders([]);
        setCloudSalesOrders([]);
        setCloudExpenses([]);
      }
    });
    return unsub;
  }, [hydrateAuthenticatedSession]);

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

  // Derived real in-app notifications
  const notifications: AppNotification[] = useMemo(() => {
    const list: AppNotification[] = [];
    if (metrics.expiredCount > 0) {
      list.push({
        id: 'notif-expired',
        type: 'critical',
        title: `${metrics.expiredCount} Expired SKU(s)`,
        message: 'Quarantine or write off expired batches immediately.',
        category: 'expiry',
        createdAt: referenceDate,
        read: dismissedNotifs.has('notif-expired'),
      });
    }
    if (metrics.nearExpiryCount > 0) {
      list.push({
        id: 'notif-near-expiry',
        type: 'warning',
        title: `${metrics.nearExpiryCount} Near-Expiry SKU(s)`,
        message: 'Launch clearance promos to recover capital before expiry.',
        category: 'expiry',
        createdAt: referenceDate,
        read: dismissedNotifs.has('notif-near-expiry'),
      });
    }
    if (metrics.outOfStockCount > 0 || metrics.lowStockCount > 0) {
      list.push({
        id: 'notif-stock',
        type: 'warning',
        title: `${metrics.outOfStockCount + metrics.lowStockCount} Low / Out-of-Stock SKU(s)`,
        message: 'Review reorder recommendations or create a Purchase Order.',
        category: 'stock',
        createdAt: referenceDate,
        read: dismissedNotifs.has('notif-stock'),
      });
    }
    const pendingPos = purchaseOrders.filter(
      (p) => p.status === 'Ordered' || p.status === 'Partially Received',
    ).length;
    if (pendingPos > 0) {
      list.push({
        id: 'notif-pos',
        type: 'info',
        title: `${pendingPos} Pending Purchase Order(s)`,
        message: 'Record deliveries when supplier shipments arrive.',
        category: 'orders',
        createdAt: referenceDate,
        read: dismissedNotifs.has('notif-pos'),
      });
    }
    if (syncStatus === 'error' || syncStatus === 'conflict') {
      list.push({
        id: 'notif-sync',
        type: 'critical',
        title: syncStatus === 'conflict' ? 'Sync Conflict' : 'Cloud Sync Error',
        message: 'Check your connection or refresh your business settings.',
        category: 'sync',
        createdAt: referenceDate,
        read: dismissedNotifs.has('notif-sync'),
      });
    }
    return list;
  }, [metrics, purchaseOrders, syncStatus, referenceDate, dismissedNotifs]);

  const urgentCount = metrics.expiredCount + metrics.nearExpiryCount + metrics.outOfStockCount;
  const hasDemoItems = isDemoMode && demoState.products.some((p) => p.isDemo);

  const handleLogout = async () => {
    await logoutFirebaseAuth();
    setFirebaseUser(null);
    setUserProfile(null);
    setActiveStore(null);
    setIsDemoMode(false);
    setViewMode('landing');
    setActiveTab('dashboard');
    announce('Signed out safely.');
  };

  // ── Product & Inventory Handlers ────────────────────────────────
  const handleAddProduct = async (values: ProductFormValues) => {
    if (isDemoMode) {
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
      setDemoState((prev) => ({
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
      announce(`Added ${values.name} to demo inventory.`);
      return;
    }

    if (!activeStore) {
      announce('No active merchant store selected.');
      return;
    }
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateInventory<{ product: Product; movement: AppStateV2['movements'][number] }>(
        activeStore.storeId,
        { action: 'create-product', product: values },
      );
      setCloudProducts((prev) => [res.product, ...prev]);
      setCloudMovements((prev) => [res.movement, ...prev]);
      setSyncStatus('synced');
      announce(`Added ${values.name} to cloud inventory.`);
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : `Failed to add ${values.name}.`);
    }
  };

  const handleEditProduct = async (productId: string, values: ProductFormValues) => {
    if (isDemoMode) {
      setDemoState((prev) => ({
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
      return;
    }
    if (!activeStore) {
      announce('No active merchant store selected.');
      return;
    }
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateInventory<{ product: Product }>(activeStore.storeId, {
        action: 'update-product',
        productId,
        product: values,
      });
      setCloudProducts((prev) => prev.map((p) => (p.id === productId ? res.product : p)));
      setSyncStatus('synced');
      announce(`Updated ${values.name}.`);
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : `Failed to update ${values.name}.`);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    const target = products.find((p) => p.id === productId);
    if (isDemoMode) {
      setDemoState((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
      }));
      if (target) announce(`Deleted ${target.name} from inventory.`);
      return;
    }
    if (!activeStore) {
      announce('No active merchant store selected.');
      return;
    }
    setSyncStatus('syncing');
    try {
      await saasApi.mutateInventory(activeStore.storeId, {
        action: 'delete-product',
        productId,
      });
      setCloudProducts((prev) => prev.filter((p) => p.id !== productId));
      setSyncStatus('synced');
      if (target) announce(`Deleted ${target.name} from cloud inventory.`);
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to delete product.');
    }
  };

  const handleStockAction = async (payload: StockActionPayload) => {
    if (isDemoMode) {
      const target = demoState.products.find((p) => p.id === payload.productId);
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
      setDemoState((prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === target.id ? result.product : p)),
        movements: [...result.movements, ...prev.movements],
      }));
      announce('Stock updated.');
      return;
    }

    if (!activeStore) {
      announce('No active merchant store selected.');
      return;
    }
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateInventory<{
        product: Product;
        movements: AppStateV2['movements'];
      }>(activeStore.storeId, { action: 'stock-action', ...payload });
      setCloudProducts((prev) => prev.map((p) => (p.id === payload.productId ? res.product : p)));
      setCloudMovements((prev) => [...res.movements, ...prev]);
      setSyncStatus('synced');
      announce('Stock mutation saved to MongoDB.');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to save stock update.');
    }
  };

  const handleImportProducts = async (imported: Product[]) => {
    if (isDemoMode) {
      setDemoState((prev) => ({ ...prev, products: [...imported, ...prev.products] }));
      announce(`Imported ${imported.length} products.`);
      return;
    }
    if (!activeStore) {
      announce('No active merchant store selected.');
      return;
    }
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateInventory<{ importedCount: number; products: Product[] }>(
        activeStore.storeId,
        { action: 'import-csv', products: imported },
      );
      setCloudProducts((prev) => [...res.products, ...prev]);
      setSyncStatus('synced');
      announce(`Imported ${res.importedCount} products to MongoDB.`);
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to import products.');
    }
  };

  const handleSaveCampaign = async (campaign: CampaignRecord) => {
    if (isDemoMode) {
      setDemoState((prev) => ({ ...prev, campaigns: [campaign, ...prev.campaigns] }));
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      await saasApi.mutateInventory(activeStore.storeId, { action: 'save-campaign', campaign });
      setCloudCampaigns((prev) => [campaign, ...prev]);
      setSyncStatus('synced');
      announce('Saved promotional campaign to MongoDB.');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to save promotional campaign.');
    }
  };

  // ── Commerce Handlers (Demo + MongoDB) ──────────────────────────
  const handleUpsertSupplier = async (
    data: Omit<Supplier, 'id' | 'storeId' | 'ownerUid' | 'archived' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (isDemoMode) {
      const now = new Date().toISOString();
      if (existingId) {
        setDemoCommerce((prev) => ({
          ...prev,
          suppliers: prev.suppliers.map((s) => (s.id === existingId ? { ...s, ...data, updatedAt: now } : s)),
        }));
      } else {
        const sup: Supplier = {
          id: `demo-sup-${Date.now()}`,
          storeId: 'demo',
          ownerUid: 'demo',
          ...data,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        setDemoCommerce((prev) => ({ ...prev, suppliers: [sup, ...prev.suppliers] }));
      }
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateCommerce<{ supplier: Supplier }>(activeStore.storeId, {
        action: 'upsert-supplier',
        id: existingId,
        supplier: data,
      });
      setCloudSuppliers((prev) =>
        existingId
          ? prev.map((s) => (s.id === existingId ? res.supplier : s))
          : [res.supplier, ...prev],
      );
      setSyncStatus('synced');
      announce(existingId ? 'Supplier updated.' : 'Supplier added.');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to save supplier.');
    }
  };

  const handleArchiveSupplier = async (id: string) => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        suppliers: prev.suppliers.map((s) => (s.id === id ? { ...s, archived: true } : s)),
      }));
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      await saasApi.mutateCommerce(activeStore.storeId, { action: 'archive-supplier', id });
      setCloudSuppliers((prev) => prev.filter((s) => s.id !== id));
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to archive supplier.');
    }
  };

  const handleUpsertCustomer = async (
    data: Omit<Customer, 'id' | 'storeId' | 'ownerUid' | 'archived' | 'createdAt' | 'updatedAt'>,
    existingId?: string,
  ) => {
    if (isDemoMode) {
      const now = new Date().toISOString();
      if (existingId) {
        setDemoCommerce((prev) => ({
          ...prev,
          customers: prev.customers.map((c) => (c.id === existingId ? { ...c, ...data, updatedAt: now } : c)),
        }));
      } else {
        const cust: Customer = {
          id: `demo-cust-${Date.now()}`,
          storeId: 'demo',
          ownerUid: 'demo',
          ...data,
          archived: false,
          createdAt: now,
          updatedAt: now,
        };
        setDemoCommerce((prev) => ({ ...prev, customers: [cust, ...prev.customers] }));
      }
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateCommerce<{ customer: Customer }>(activeStore.storeId, {
        action: 'upsert-customer',
        id: existingId,
        customer: data,
      });
      setCloudCustomers((prev) =>
        existingId
          ? prev.map((c) => (c.id === existingId ? res.customer : c))
          : [res.customer, ...prev],
      );
      setSyncStatus('synced');
      announce(existingId ? 'Customer updated.' : 'Customer added.');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to save customer.');
    }
  };

  const handleArchiveCustomer = async (id: string) => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        customers: prev.customers.map((c) => (c.id === id ? { ...c, archived: true } : c)),
      }));
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      await saasApi.mutateCommerce(activeStore.storeId, { action: 'archive-customer', id });
      setCloudCustomers((prev) => prev.filter((c) => c.id !== id));
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to archive customer.');
    }
  };

  const handleCreatePo = async (payload: {
    supplierId: string;
    expectedDeliveryDate: string;
    discountAmount: number;
    taxAmount: number;
    paidAmount: number;
    notes: string;
    status: 'Draft' | 'Ordered';
    items: Array<{ productId: string; orderedQty: number; unitCost: number; expiryDate: string | null }>;
  }) => {
    if (isDemoMode) {
      const sup = demoCommerce.suppliers.find((s) => s.id === payload.supplierId);
      const now = new Date().toISOString();
      const poItems = payload.items.map((i) => {
        const p = demoState.products.find((pr) => pr.id === i.productId)!;
        return { ...i, productName: p.name, sku: p.sku, receivedQty: 0 };
      });
      const total = poItems.reduce((a, i) => a + i.orderedQty * i.unitCost, 0);
      const po: PurchaseOrder = {
        id: `demo-po-${Date.now()}`,
        poNumber: `PO-DEMO-${Date.now().toString().slice(-4)}`,
        storeId: 'demo',
        ownerUid: 'demo',
        supplierId: payload.supplierId,
        supplierName: sup?.name ?? 'Supplier',
        status: payload.status,
        items: poItems,
        subtotal: total,
        taxAmount: 0,
        discountAmount: 0,
        totalAmount: total,
        paidAmount: payload.paidAmount,
        outstandingAmount: Math.max(0, total - payload.paidAmount),
        expectedDeliveryDate: payload.expectedDeliveryDate,
        notes: payload.notes,
        receiptKeys: [],
        createdAt: now,
        updatedAt: now,
      };
      setDemoCommerce((prev) => ({ ...prev, purchaseOrders: [po, ...prev.purchaseOrders] }));
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateCommerce<{ purchaseOrder: PurchaseOrder }>(activeStore.storeId, {
        action: 'create-po',
        po: payload,
      });
      setCloudPurchaseOrders((prev) => [res.purchaseOrder, ...prev]);
      setSyncStatus('synced');
      announce(`Created ${res.purchaseOrder.poNumber}.`);
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to create purchase order.');
    }
  };

  const handleReceivePo = async (payload: {
    poId: string;
    idempotencyKey: string;
    receipts: Array<{ productId: string; receivedQty: number; expiryDate: string | null }>;
  }) => {
    if (isDemoMode) {
      const po = demoCommerce.purchaseOrders.find((p) => p.id === payload.poId);
      if (!po) return;
      for (const rec of payload.receipts) {
        const prod = demoState.products.find((p) => p.id === rec.productId);
        if (!prod) continue;
        const res = addStockBatch(prod, rec.receivedQty, referenceDate, {
          expiryDate: rec.expiryDate,
          supplier: po.supplierName,
          reason: `PO Receipt ${po.poNumber}`,
        });
        if (!res.error) {
          setDemoState((prev) => ({
            ...prev,
            products: prev.products.map((p) => (p.id === prod.id ? res.product : p)),
            movements: [...res.movements, ...prev.movements],
          }));
        }
      }
      setDemoCommerce((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) =>
          p.id === po.id
            ? {
                ...p,
                status: 'Received',
                items: p.items.map((it) => {
                  const rec = payload.receipts.find((r) => r.productId === it.productId);
                  return rec ? { ...it, receivedQty: it.receivedQty + rec.receivedQty } : it;
                }),
              }
            : p,
        ),
      }));
      announce('Received stock into inventory.');
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      await saasApi.mutateCommerce(activeStore.storeId, { action: 'receive-po', ...payload });
      const [inv, comm] = await Promise.all([
        saasApi.getInventory(activeStore.storeId),
        saasApi.getCommerce(activeStore.storeId),
      ]);
      setCloudProducts(inv.products);
      setCloudMovements(inv.movements);
      setCloudPurchaseOrders(comm.purchaseOrders);
      setSyncStatus('synced');
      announce('Stock received and batches updated.');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to receive purchase order.');
    }
  };

  const handleUpdatePoStatus = async (poId: string, status: 'Ordered' | 'Cancelled') => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        purchaseOrders: prev.purchaseOrders.map((p) => (p.id === poId ? { ...p, status } : p)),
      }));
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateCommerce<{ purchaseOrder: PurchaseOrder }>(activeStore.storeId, {
        action: 'update-po-status',
        poId,
        status,
      });
      setCloudPurchaseOrders((prev) => prev.map((p) => (p.id === poId ? res.purchaseOrder : p)));
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to update purchase order status.');
    }
  };

  const handleCreateSo = async (payload: {
    customerId: string | null;
    customerName: string;
    paymentMethod: PaymentMethod;
    discountAmount: number;
    taxAmount: number;
    paidAmount: number;
    notes: string;
    completeImmediately: boolean;
    idempotencyKey: string;
    items: Array<{ productId: string; quantity: number; discountPct: number }>;
  }) => {
    if (isDemoMode) {
      const now = new Date().toISOString();
      let subtotal = 0;
      let totalCost = 0;
      const soItems = payload.items.map((i) => {
        const p = demoState.products.find((pr) => pr.id === i.productId)!;
        const unit = p.sellingPrice * (1 - i.discountPct / 100);
        const lineTotal = Math.round(unit * i.quantity * 100) / 100;
        subtotal += lineTotal;
        totalCost += p.costPrice * i.quantity;
        const fefo = applyFefoSale(p, i.quantity, referenceDate, { referenceDate });
        if (fefo.error) throw new Error(`${p.name}: ${fefo.error}`);
        setDemoState((prev) => ({
          ...prev,
          products: prev.products.map((pr) => (pr.id === p.id ? fefo.product : pr)),
          movements: [...fefo.movements, ...prev.movements],
        }));
        return {
          productId: p.id,
          productName: p.name,
          sku: p.sku,
          quantity: i.quantity,
          unitPrice: p.sellingPrice,
          discountPct: i.discountPct,
          costPrice: p.costPrice,
          lineTotal,
        };
      });
      const totalAmount = Math.max(0, subtotal - payload.discountAmount);
      const so: SalesOrder = {
        id: `demo-so-${Date.now()}`,
        invoiceNumber: `INV-DEMO-${Date.now().toString().slice(-4)}`,
        storeId: 'demo',
        ownerUid: 'demo',
        customerId: payload.customerId,
        customerName: payload.customerName,
        status: 'Completed',
        paymentMethod: payload.paymentMethod,
        items: soItems,
        subtotal,
        discountAmount: payload.discountAmount,
        taxAmount: 0,
        totalAmount,
        totalCost,
        grossProfit: Math.round((totalAmount - totalCost) * 100) / 100,
        paidAmount: payload.paidAmount,
        outstandingAmount: Math.max(0, totalAmount - payload.paidAmount),
        notes: payload.notes,
        completionIdempotencyKey: payload.idempotencyKey,
        createdAt: now,
        updatedAt: now,
      };
      setDemoCommerce((prev) => ({ ...prev, salesOrders: [so, ...prev.salesOrders] }));
      announce(`Completed ${so.invoiceNumber}.`);
      return;
    }

    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateCommerce<{ salesOrder: SalesOrder }>(activeStore.storeId, {
        action: 'create-so',
        so: payload,
      });
      const inv = await saasApi.getInventory(activeStore.storeId);
      setCloudProducts(inv.products);
      setCloudMovements(inv.movements);
      setCloudSalesOrders((prev) => [res.salesOrder, ...prev]);
      setSyncStatus('synced');
      announce(`Completed ${res.salesOrder.invoiceNumber}.`);
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to create sales order.');
    }
  };

  const handleRefundSo = async (soId: string) => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        salesOrders: prev.salesOrders.map((o) => (o.id === soId ? { ...o, status: 'Refunded' } : o)),
      }));
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      await saasApi.mutateCommerce(activeStore.storeId, { action: 'refund-so', soId });
      const [inv, comm] = await Promise.all([
        saasApi.getInventory(activeStore.storeId),
        saasApi.getCommerce(activeStore.storeId),
      ]);
      setCloudProducts(inv.products);
      setCloudMovements(inv.movements);
      setCloudSalesOrders(comm.salesOrders);
      setSyncStatus('synced');
      announce('Order refunded and inventory restored.');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to process refund.');
    }
  };

  const handleUpsertExpense = async (
    data: { category: ExpenseCategory; amount: number; date: string; description: string },
    existingId?: string,
  ) => {
    if (isDemoMode) {
      const now = new Date().toISOString();
      const exp: ExpenseRecord = {
        id: existingId ?? `demo-exp-${Date.now()}`,
        storeId: 'demo',
        ownerUid: 'demo',
        ...data,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      setDemoCommerce((prev) => ({ ...prev, expenses: [exp, ...prev.expenses] }));
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      const res = await saasApi.mutateCommerce<{ expense: ExpenseRecord }>(activeStore.storeId, {
        action: 'upsert-expense',
        id: existingId,
        expense: data,
      });
      setCloudExpenses((prev) =>
        existingId
          ? prev.map((e) => (e.id === existingId ? res.expense : e))
          : [res.expense, ...prev],
      );
      setSyncStatus('synced');
      announce(existingId ? 'Expense updated.' : 'Expense recorded.');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to save expense.');
    }
  };

  const handleArchiveExpense = async (id: string) => {
    if (isDemoMode) {
      setDemoCommerce((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== id),
      }));
      return;
    }
    if (!activeStore) return;
    setSyncStatus('syncing');
    try {
      await saasApi.mutateCommerce(activeStore.storeId, { action: 'archive-expense', id });
      setCloudExpenses((prev) => prev.filter((e) => e.id !== id));
      setSyncStatus('synced');
    } catch (err) {
      setSyncStatus('error');
      announce(err instanceof Error ? err.message : 'Failed to archive expense.');
    }
  };

  // ── Route Views ──────────────────────────────────────────────────
  if (!authInitialized || (firebaseUser && sessionLoading)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f4] text-sm font-medium text-emerald-900">
        Loading VyapNexa AI...
      </div>
    );
  }

  if (firebaseUser && sessionError && viewMode !== 'app') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#faf8f4] px-4">
        <div className="max-w-md rounded-2xl border border-rose-200 bg-white p-6 text-center shadow-sm space-y-4">
          <h1 className="text-lg font-bold text-slate-900">Unable to Load Merchant Store</h1>
          <p className="text-xs text-rose-700">{sessionError}</p>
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
      </div>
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
        onExploreDemo={() => {
          setIsDemoMode(true);
          setSyncStatus('local');
          setActiveTab('dashboard');
          setViewMode('app');
        }}
      />
    );
  }

  if (viewMode === 'auth') {
    return (
      <AuthView
        initialMode={authInitialMode}
        userEmail={firebaseUser?.email ?? ''}
        onBackToLanding={() => setViewMode('landing')}
        onExploreDemo={() => {
          setIsDemoMode(true);
          setSyncStatus('local');
          setActiveTab('dashboard');
          setViewMode('app');
        }}
        onAuthenticated={() => {
          // firebaseUser state may not be updated yet when this callback fires.
          // Use firebaseUser if available; the auth-state listener will also fire
          // and will trigger hydrateAuthenticatedSession independently.
          if (firebaseUser) void hydrateAuthenticatedSession(firebaseUser, true);
          // If firebaseUser is null in state (race), the auth-state listener will
          // fire shortly and call hydrateAuthenticatedSession on its own.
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
          // Apply the confirmed profile immediately so we don't re-enter onboarding
          // even if the subsequent full hydration fails transiently.
          if (confirmedProfile) {
            setUserProfile(confirmedProfile);
          }
          // Now force-refresh the full session from MongoDB (gets store data).
          // force=true ensures the Firebase ID token is refreshed and the ref guard is bypassed.
          if (firebaseUser) void hydrateAuthenticatedSession(firebaseUser, true);
          else {
            // firebaseUser is null in state (race) — navigate to loading; auth listener will fire
            setViewMode('landing');
          }
          // Log the confirmed storeId for diagnostics (not shown in UI)
          if (confirmedStoreId) console.debug('[VyapNexa] Onboarding confirmed storeId:', confirmedStoreId);
        }}
        onExploreDemo={() => {
          setIsDemoMode(true);
          setSyncStatus('local');
          setActiveTab('dashboard');
          setViewMode('app');
        }}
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
          onAddProduct={(v) => void handleAddProduct(v)}
          onEditProduct={(id, v) => void handleEditProduct(id, v)}
          onDeleteProduct={(id) => void handleDeleteProduct(id)}
          onStockAction={(p) => void handleStockAction(p)}
          onImportProducts={(imp) => void handleImportProducts(imp)}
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
              void handleImportProducts(parsed.state.products);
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
          onCreateSo={handleCreateSo}
          onRefundSo={handleRefundSo}
        />
      )}

      {activeTab === 'purchases' && (
        <PurchaseOrdersView
          purchaseOrders={purchaseOrders}
          suppliers={suppliers}
          products={products}
          settings={settings}
          onCreatePo={handleCreatePo}
          onReceivePo={handleReceivePo}
          onUpdatePoStatus={handleUpdatePoStatus}
        />
      )}

      {activeTab === 'suppliers' && (
        <SuppliersView
          suppliers={suppliers}
          purchaseOrders={purchaseOrders}
          currencySymbol={settings.currencySymbol}
          onUpsertSupplier={handleUpsertSupplier}
          onArchiveSupplier={handleArchiveSupplier}
        />
      )}

      {activeTab === 'customers' && (
        <CustomersView
          customers={customers}
          salesOrders={salesOrders}
          currencySymbol={settings.currencySymbol}
          onUpsertCustomer={handleUpsertCustomer}
          onArchiveCustomer={handleArchiveCustomer}
        />
      )}

      {activeTab === 'expenses' && (
        <ExpensesView
          expenses={expenses}
          recordedGrossProfit={recordedGrossProfit}
          currencySymbol={settings.currencySymbol}
          onUpsertExpense={handleUpsertExpense}
          onArchiveExpense={handleArchiveExpense}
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
          onSaveCampaign={(c) => void handleSaveCampaign(c)}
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
            setDemoState((prev) => ({ ...prev, settings: nextSettings, thresholds: nextThresholds }));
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
          void handleStockAction(payload);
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
