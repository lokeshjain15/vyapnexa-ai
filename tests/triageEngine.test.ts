import { describe, expect, it } from 'vitest';
import { analyzeProduct } from '../src/domain/triageEngine';
import type { Product } from '../src/domain/types';

const REF_DATE = '2026-11-29';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-test',
    name: 'Test Item',
    sku: 'TST-001',
    category: 'Groceries',
    quantity: 12,
    unit: 'packs',
    costPrice: 40,
    sellingPrice: 60,
    minStockThreshold: 5,
    isPerishable: true,
    expiryDate: '2026-12-20',
    lastSaleDate: '2026-11-27',
    salesHistory: [
      { id: 's1', date: '2026-11-15', quantity: 10, revenue: 600 },
      { id: 's2', date: '2026-11-27', quantity: 10, revenue: 600 },
    ],
    batches: [],
    createdAt: '2026-11-10',
    ...overrides,
  };
}

describe('Automated Stock Triage Engine', () => {
  it('handles expiry boundary dates accurately (-1 expired, 0 & 7 near expiry, 8 healthy)', () => {
    const expired = analyzeProduct(
      makeProduct({ expiryDate: '2026-11-28' }),
      { referenceDate: REF_DATE },
    );
    expect(expired.flags).toContain('EXPIRED');
    expect(expired.canPromote).toBe(false);

    const expiresToday = analyzeProduct(
      makeProduct({ expiryDate: '2026-11-29' }),
      { referenceDate: REF_DATE },
    );
    expect(expiresToday.flags).toContain('NEAR_EXPIRY');
    expect(expiresToday.daysUntilExpiry).toBe(0);

    const day7 = analyzeProduct(
      makeProduct({ expiryDate: '2026-12-06' }),
      { referenceDate: REF_DATE },
    );
    expect(day7.flags).toContain('NEAR_EXPIRY');

    const day8 = analyzeProduct(
      makeProduct({ expiryDate: '2026-12-07' }),
      { referenceDate: REF_DATE },
    );
    expect(day8.flags).not.toContain('NEAR_EXPIRY');
    expect(day8.flags).toContain('HEALTHY');
  });

  it('supports non-perishable products without expiry dates', () => {
    const item = analyzeProduct(
      makeProduct({ isPerishable: false, expiryDate: null }),
      { referenceDate: REF_DATE },
    );
    expect(item.daysUntilExpiry).toBeNull();
    expect(item.flags).toEqual(['HEALTHY']);
  });

  it('detects out-of-stock, low-stock, and simultaneous near-expiry flags', () => {
    const oos = analyzeProduct(makeProduct({ quantity: 0 }), {
      referenceDate: REF_DATE,
    });
    expect(oos.flags).toContain('OUT_OF_STOCK');
    expect(oos.reorder.shouldReorder).toBe(true);

    const lowAndNearExpiry = analyzeProduct(
      makeProduct({ quantity: 4, minStockThreshold: 5, expiryDate: '2026-12-01' }),
      { referenceDate: REF_DATE },
    );
    expect(lowAndNearExpiry.flags).toContain('LOW_STOCK');
    expect(lowAndNearExpiry.flags).toContain('NEAR_EXPIRY');
  });

  it('detects dead stock only when sufficient history exists and never labels missing history as dead stock', () => {
    const dead = analyzeProduct(
      makeProduct({
        lastSaleDate: '2026-10-20',
        salesHistory: [{ id: 's1', date: '2026-10-20', quantity: 1, revenue: 60 }],
        createdAt: '2026-09-01',
      }),
      { referenceDate: REF_DATE },
    );
    expect(dead.flags).toContain('DEAD_STOCK');
    expect(dead.historyStatus).toBe('SUFFICIENT');

    const brandNew = analyzeProduct(
      makeProduct({
        lastSaleDate: null,
        salesHistory: [],
        createdAt: '2026-11-25',
      }),
      { referenceDate: REF_DATE },
    );
    expect(brandNew.historyStatus).toBe('INSUFFICIENT_HISTORY');
    expect(brandNew.averageDailySales).toBeNull();
    expect(brandNew.flags).not.toContain('DEAD_STOCK');
  });

  it('calculates velocity-based reorder recommendations using lead time and safety stock', () => {
    const fastMover = analyzeProduct(
      makeProduct({
        quantity: 3,
        minStockThreshold: 5,
        createdAt: '2026-11-19',
        salesHistory: [
          { id: 's1', date: '2026-11-20', quantity: 10, revenue: 600 },
          { id: 's2', date: '2026-11-25', quantity: 12, revenue: 720 },
        ],
      }),
      {
        referenceDate: REF_DATE,
        settings: {
          storeName: 'Test Store',
          locality: 'Test Area',
          contactInfo: '',
          currencySymbol: '₹',
          supplierLeadTimeDays: 3,
          safetyStockDays: 2,
          allowBelowCostOverride: false,
          enablePharmacyPromos: false,
        },
      },
    );
    expect(fastMover.averageDailySales).toBe(2); // 22 units / 11 days
    expect(fastMover.reorder.shouldReorder).toBe(true);
    expect(fastMover.reorder.basis).toBe('SALES_VELOCITY');
    expect(fastMover.reorder.reorderPoint).toBe(10); // 2*3 + ceil(2*2) = 10
    expect(fastMover.reorder.recommendedQty).toBe(7); // 10 - 3 = 7
    expect(fastMover.reorder.estimatedDaysUntilStockout).toBe(1.5);
  });
});
