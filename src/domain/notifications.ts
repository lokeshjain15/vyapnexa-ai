import type { AppNotification, PurchaseOrder } from './saasTypes.js';
import type { SyncStatus } from '../services/storeApi.js';

export interface DeriveNotificationsInput {
  metrics: {
    expiredCount: number;
    nearExpiryCount: number;
    outOfStockCount: number;
    lowStockCount: number;
  };
  purchaseOrders: Array<Pick<PurchaseOrder, 'status'>>;
  syncStatus: SyncStatus;
  referenceDate: string;
  dismissedIds: Set<string>;
}

/**
 * Derives deterministic in-app operational notifications from current
 * inventory triage metrics, pending purchase orders, and cloud sync status.
 */
export function deriveNotifications({
  metrics,
  purchaseOrders,
  syncStatus,
  referenceDate,
  dismissedIds,
}: DeriveNotificationsInput): AppNotification[] {
  const list: AppNotification[] = [];

  if (metrics.expiredCount > 0) {
    list.push({
      id: 'notif-expired',
      type: 'critical',
      title: `${metrics.expiredCount} Expired SKU(s)`,
      message: 'Quarantine or write off expired batches immediately.',
      category: 'expiry',
      createdAt: referenceDate,
      read: dismissedIds.has('notif-expired'),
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
      read: dismissedIds.has('notif-near-expiry'),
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
      read: dismissedIds.has('notif-stock'),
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
      read: dismissedIds.has('notif-pos'),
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
      read: dismissedIds.has('notif-sync'),
    });
  }

  return list;
}
