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
import type { CampaignRecord, InventoryMovement, Product } from '../domain/types';
import { getFreshIdToken } from './firebaseClient';

async function authFetch<T>(url: string, init: RequestInit = {}): Promise<T> {
  let token = await getFreshIdToken();
  if (!token) {
    throw new Error('Authentication session unavailable. Please sign in again.');
  }
  const doFetch = (bearer: string) =>
    fetch(url, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init.headers ?? {}),
        Authorization: `Bearer ${bearer}`,
      },
    });

  let res = await doFetch(token);
  if (res.status === 401) {
    const refreshed = await getFreshIdToken(true).catch(() => null);
    if (refreshed && refreshed !== token) {
      token = refreshed;
      res = await doFetch(token);
    }
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `Request failed (${res.status})`);
  }
  return data as T;
}

export const saasApi = {
  getSession() {
    return authFetch<{ profile: UserProfile; stores: BusinessStore[] }>('/api/auth', {
      method: 'GET',
    });
  },
  updateProfile(payload: { displayName: string; phoneNumber: string; preferredLanguage: string }) {
    return authFetch<{ profile: UserProfile }>('/api/auth', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },
  completeOnboarding(payload: Record<string, unknown>) {
    return authFetch<{ profile: UserProfile; store: BusinessStore; storeId?: string; alreadyOnboarded?: boolean }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  exportAllData() {
    return authFetch<Record<string, unknown>>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'export' }),
    });
  },
  deleteAccountData() {
    return authFetch<{ ok: boolean }>('/api/auth', {
      method: 'POST',
      body: JSON.stringify({ action: 'delete-account', confirmText: 'DELETE MY ACCOUNT' }),
    });
  },
  getBusiness(storeId: string) {
    return authFetch<{ store: BusinessStore; auditLogs: AuditLogRecord[] }>(
      `/api/business?storeId=${encodeURIComponent(storeId)}`,
      { method: 'GET' },
    );
  },
  updateBusiness(storeId: string, payload: Record<string, unknown>) {
    return authFetch<{ store: BusinessStore; rev: number }>(
      `/api/business?storeId=${encodeURIComponent(storeId)}`,
      { method: 'PUT', body: JSON.stringify(payload) },
    );
  },
  getInventory(storeId: string) {
    return authFetch<{
      products: Product[];
      movements: InventoryMovement[];
      campaigns: CampaignRecord[];
    }>(`/api/inventory?storeId=${encodeURIComponent(storeId)}`, { method: 'GET' });
  },
  mutateInventory<T = Record<string, unknown>>(storeId: string, payload: Record<string, unknown>) {
    return authFetch<T>(`/api/inventory?storeId=${encodeURIComponent(storeId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getCommerce(storeId: string) {
    return authFetch<{
      suppliers: Supplier[];
      customers: Customer[];
      purchaseOrders: PurchaseOrder[];
      salesOrders: SalesOrder[];
      expenses: ExpenseRecord[];
    }>(`/api/commerce?storeId=${encodeURIComponent(storeId)}&resource=all`, { method: 'GET' });
  },
  mutateCommerce<T = Record<string, unknown>>(storeId: string, payload: Record<string, unknown>) {
    return authFetch<T>(`/api/commerce?storeId=${encodeURIComponent(storeId)}`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};
