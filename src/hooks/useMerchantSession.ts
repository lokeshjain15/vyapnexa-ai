import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { AppStateV2, CampaignRecord, Product } from '../domain/types';
import type {
  AuditLogRecord,
  BusinessStore,
  Customer,
  ExpenseRecord,
  PurchaseOrder,
  SalesOrder,
  Supplier,
  UserProfile,
} from '../domain/saasTypes';
import {
  checkGoogleRedirectResult,
  logoutFirebaseAuth,
  subscribeToAuthState,
} from '../services/firebaseClient';
import { saasApi } from '../services/saasApi';
import type { SyncStatus } from '../services/storeApi';
import type { AuthMode } from '../components/auth/AuthView';

export type AppViewMode = 'landing' | 'auth' | 'onboarding' | 'app';

/**
 * Manages Firebase authentication state, MongoDB merchant session hydration,
 * demo-mode isolation, and sign-out lifecycle.
 */
export function useMerchantSession(announce: (msg: string) => void) {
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

  const [cloudProducts, setCloudProducts] = useState<Product[]>([]);
  const [cloudMovements, setCloudMovements] = useState<AppStateV2['movements']>([]);
  const [cloudCampaigns, setCloudCampaigns] = useState<CampaignRecord[]>([]);
  const [cloudSuppliers, setCloudSuppliers] = useState<Supplier[]>([]);
  const [cloudCustomers, setCloudCustomers] = useState<Customer[]>([]);
  const [cloudPurchaseOrders, setCloudPurchaseOrders] = useState<PurchaseOrder[]>([]);
  const [cloudSalesOrders, setCloudSalesOrders] = useState<SalesOrder[]>([]);
  const [cloudExpenses, setCloudExpenses] = useState<ExpenseRecord[]>([]);

  const hydrateAuthenticatedSession = useCallback(
    async (user: User, force = false) => {
      if (!user.emailVerified) {
        setSessionLoading(false);
        setSessionError(null);
        setAuthInitialMode('verify');
        setViewMode('auth');
        return;
      }

      if (!force && hydratingUidRef.current === user.uid) {
        return;
      }
      hydratingUidRef.current = user.uid;
      setSessionLoading(true);
      setSessionError(null);
      setSyncStatus('syncing');

      try {
        if (force) {
          await user.getIdToken(true).catch(() => {
            /* ignore token refresh failures */
          });
        }

        const session = await saasApi.getSession();
        setUserProfile(session.profile);

        if (!session.profile.onboardingCompleted || session.stores.length === 0) {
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
        const msg =
          err instanceof Error ? err.message : 'Failed to load your merchant store from MongoDB.';
        setSessionError(msg);
        announce(msg);
      } finally {
        hydratingUidRef.current = null;
        setSessionLoading(false);
      }
    },
    [announce],
  );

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

  const handleLogout = useCallback(async () => {
    await logoutFirebaseAuth();
    setFirebaseUser(null);
    setUserProfile(null);
    setActiveStore(null);
    setIsDemoMode(false);
    setViewMode('landing');
    announce('Signed out safely.');
  }, [announce]);

  return {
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
    handleLogout,
  };
}
