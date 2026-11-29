import { describe, expect, it } from 'vitest';
import { deriveNotifications } from '../src/domain/notifications';

const baseMetrics = {
  expiredCount: 0,
  nearExpiryCount: 0,
  outOfStockCount: 0,
  lowStockCount: 0,
};

describe('deriveNotifications', () => {
  it('returns an empty list when store is healthy and synced', () => {
    const result = deriveNotifications({
      metrics: baseMetrics,
      purchaseOrders: [{ status: 'Received' }, { status: 'Draft' }],
      syncStatus: 'synced',
      referenceDate: '2026-04-01',
      dismissedIds: new Set(),
    });
    expect(result).toEqual([]);
  });

  it('derives critical, warning, and info notifications with read tracking', () => {
    const result = deriveNotifications({
      metrics: {
        expiredCount: 2,
        nearExpiryCount: 3,
        outOfStockCount: 1,
        lowStockCount: 4,
      },
      purchaseOrders: [
        { status: 'Ordered' },
        { status: 'Partially Received' },
        { status: 'Received' },
      ],
      syncStatus: 'error',
      referenceDate: '2026-04-01',
      dismissedIds: new Set(['notif-expired']),
    });

    expect(result.map((n) => n.id)).toEqual([
      'notif-expired',
      'notif-near-expiry',
      'notif-stock',
      'notif-pos',
      'notif-sync',
    ]);
    expect(result[0]?.read).toBe(true);
    expect(result[0]?.type).toBe('critical');
    expect(result[2]?.title).toBe('5 Low / Out-of-Stock SKU(s)');
    expect(result[3]?.title).toBe('2 Pending Purchase Order(s)');
    expect(result[4]?.title).toBe('Cloud Sync Error');
  });

  it('labels sync conflict distinctly from generic sync error', () => {
    const result = deriveNotifications({
      metrics: baseMetrics,
      purchaseOrders: [],
      syncStatus: 'conflict',
      referenceDate: '2026-04-01',
      dismissedIds: new Set(),
    });
    expect(result).toHaveLength(1);
    expect(result[0]?.title).toBe('Sync Conflict');
  });
});
