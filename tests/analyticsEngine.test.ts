import { describe, expect, it } from 'vitest';
import {
  computeCategoryDistribution,
  computeDashboardMetrics,
  computeHealthBreakdown,
  computeRecordedSalesTrend,
} from '../src/domain/analyticsEngine';
import { analyzeInventory } from '../src/domain/triageEngine';
import type { Product, StoreSettings } from '../src/domain/types';
import { DEFAULT_SETTINGS, DEFAULT_THRESHOLDS } from '../src/domain/validation';

const settings: StoreSettings = { ...DEFAULT_SETTINGS, minProfitMarginPct: 12 };

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: 'p1',
    sku: 'SKU-1',
    name: 'Amul Milk 500ml',
    category: 'Dairy',
    unit: 'packs',
    quantity: 10,
    costPrice: 25,
    sellingPrice: 30,
    minStockThreshold: 5,
    reorderLeadTimeDays: 2,
    isPerishable: true,
    expiryDate: '2026-12-10',
    supplier: 'Amul',
    lastSaleDate: '2026-11-28',
    salesHistory: [
      { date: '2026-11-27', quantity: 4, revenue: 120, costOfGoods: 100 },
      { date: '2026-11-28', quantity: 2, revenue: 50, costOfGoods: 50, isClearance: true },
    ],
    batches: [
      {
        id: 'b1',
        productId: 'p1',
        quantity: 10,
        purchaseDate: '2026-11-20',
        expiryDate: '2026-12-10',
        costPrice: 25,
        sellingPrice: 30,
        supplier: 'Amul',
      },
    ],
    createdAt: '2026-11-20',
    ...overrides,
  };
}

describe('analyticsEngine', () => {
  it('computes dashboard metrics, realized gross profit, and clearance revenue', () => {
    const products: Product[] = [
      makeProduct({ id: 'p1', quantity: 10, costPrice: 25, sellingPrice: 30 }),
      makeProduct({
        id: 'p2',
        sku: 'SKU-2',
        name: 'Expired Curd',
        quantity: 5,
        costPrice: 20,
        sellingPrice: 28,
        expiryDate: '2026-11-20',
        salesHistory: [],
        batches: [
          {
            id: 'b2',
            productId: 'p2',
            quantity: 5,
            purchaseDate: '2026-11-10',
            expiryDate: '2026-11-20',
            costPrice: 20,
            sellingPrice: 28,
            supplier: 'Amul',
          },
        ],
      }),
    ];

    const triageMap = analyzeInventory(products, {
      referenceDate: '2026-11-29',
      thresholds: DEFAULT_THRESHOLDS,
      settings,
    });

    const metrics = computeDashboardMetrics(products, triageMap, settings);
    expect(metrics.totalProducts).toBe(2);
    expect(metrics.totalUnits).toBe(15);
    expect(metrics.totalCostValue).toBe(350);
    expect(metrics.totalRetailValue).toBe(440);
    expect(metrics.expiredCount).toBe(1);
    expect(metrics.expiredStockValue).toBe(100);
    expect(metrics.actualRecordedSalesRevenue).toBe(170);
    expect(metrics.actualClearanceRevenue).toBe(50);
    expect(metrics.realizedGrossProfit).toBe(20);
  });

  it('aggregates category distribution and health breakdown accurately', () => {
    const products = [
      makeProduct({ id: 'p1', category: 'Dairy', quantity: 10 }),
      makeProduct({ id: 'p2', sku: 'SKU-2', category: 'Beverages', quantity: 0, isPerishable: false, expiryDate: null, batches: [] }),
    ];
    const triageMap = analyzeInventory(products, {
      referenceDate: '2026-11-29',
      thresholds: DEFAULT_THRESHOLDS,
      settings,
    });

    const categories = computeCategoryDistribution(products, triageMap);
    expect(categories).toHaveLength(2);
    expect(categories.find((c) => c.category === 'Dairy')?.totalUnits).toBe(10);

    const breakdown = computeHealthBreakdown(products, triageMap);
    expect(breakdown.find((b) => b.flag === 'OUT_OF_STOCK')?.count).toBe(1);
  });

  it('computes recorded sales trend sorted by date', () => {
    const products = [makeProduct({ id: 'p1' })];
    const trend = computeRecordedSalesTrend(products, 7, '2026-11-29');
    expect(trend).toHaveLength(2);
    const nov27 = trend.find((d) => d.date === '2026-11-27');
    expect(nov27?.unitsSold).toBe(4);
    expect(nov27?.revenue).toBe(120);
  });
});
