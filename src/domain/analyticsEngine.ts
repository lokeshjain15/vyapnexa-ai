import { diffCalendarDays, getTodayISO } from './dateUtils.js';
import { buildClearanceRecommendation } from './discountEngine.js';
import type { Product, RiskFlag, StoreSettings, TriageResult } from './types.js';

export interface DashboardMetrics {
  totalProducts: number;
  totalUnits: number;
  totalCostValue: number;
  totalRetailValue: number;
  uniqueAtRiskCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  nearExpiryCount: number;
  expiredCount: number;
  slowMovingCount: number;
  excessStockCount: number;
  healthyCount: number;
  nearExpiryStockValue: number;
  expiredStockValue: number;
  deadStockValue: number;
  valueAtRisk: number;
  potentialClearanceRecovery: number;
  actualRecordedSalesRevenue: number;
  actualClearanceRevenue: number;
  realizedGrossProfit: number;
}

export interface CategoryDistribution {
  category: string;
  productCount: number;
  totalUnits: number;
  costValue: number;
  valueAtRisk: number;
}

export interface DailySalesPoint {
  date: string;
  unitsSold: number;
  revenue: number;
}

export interface HealthBreakdownItem {
  flag: RiskFlag;
  label: string;
  count: number;
  percentage: number;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function computeDashboardMetrics(
  products: Product[],
  triageMap: Map<string, TriageResult>,
  settings?: StoreSettings,
): DashboardMetrics {
  let totalUnits = 0;
  let totalCostValue = 0;
  let totalRetailValue = 0;
  let uniqueAtRiskCount = 0;
  let lowStockCount = 0;
  let outOfStockCount = 0;
  let nearExpiryCount = 0;
  let expiredCount = 0;
  let slowMovingCount = 0;
  let excessStockCount = 0;
  let healthyCount = 0;
  let nearExpiryStockValue = 0;
  let expiredStockValue = 0;
  let deadStockValue = 0;
  let valueAtRisk = 0;
  let potentialClearanceRecovery = 0;
  let actualRecordedSalesRevenue = 0;
  let actualClearanceRevenue = 0;
  let realizedGrossProfit = 0;

  for (const product of products) {
    totalUnits += product.quantity;
    totalCostValue += product.quantity * product.costPrice;
    totalRetailValue += product.quantity * product.sellingPrice;

    for (const sale of product.salesHistory) {
      actualRecordedSalesRevenue += sale.revenue;
      if (sale.isClearance) {
        actualClearanceRevenue += sale.revenue;
      }
      const cogs = sale.costOfGoods ?? sale.quantity * product.costPrice;
      realizedGrossProfit += sale.revenue - cogs;
    }

    const triage = triageMap.get(product.id);
    if (!triage) continue;

    if (triage.primaryFlag !== 'HEALTHY') {
      uniqueAtRiskCount += 1;
    }
    if (triage.flags.includes('LOW_STOCK')) lowStockCount += 1;
    if (triage.flags.includes('OUT_OF_STOCK')) outOfStockCount += 1;
    if (triage.flags.includes('NEAR_EXPIRY')) nearExpiryCount += 1;
    if (triage.flags.includes('EXPIRED')) expiredCount += 1;
    if (triage.flags.includes('DEAD_STOCK')) slowMovingCount += 1;
    if (triage.flags.includes('EXCESS_STOCK')) excessStockCount += 1;
    if (triage.flags.includes('HEALTHY')) healthyCount += 1;

    nearExpiryStockValue += triage.nearExpiryStockValue;
    expiredStockValue += triage.expiredStockValue;
    deadStockValue += triage.deadStockValue;
    valueAtRisk += triage.valueAtRisk;

    if (
      triage.canPromote &&
      (triage.flags.includes('NEAR_EXPIRY') ||
        triage.flags.includes('DEAD_STOCK') ||
        triage.flags.includes('EXCESS_STOCK'))
    ) {
      const rec = buildClearanceRecommendation(product, triage, { settings });
      if (rec.promoEligible) {
        potentialClearanceRecovery += rec.estimatedRecoveryValue;
      }
    }
  }

  return {
    totalProducts: products.length,
    totalUnits: round2(totalUnits),
    totalCostValue: round2(totalCostValue),
    totalRetailValue: round2(totalRetailValue),
    uniqueAtRiskCount,
    lowStockCount,
    outOfStockCount,
    nearExpiryCount,
    expiredCount,
    slowMovingCount,
    excessStockCount,
    healthyCount,
    nearExpiryStockValue: round2(nearExpiryStockValue),
    expiredStockValue: round2(expiredStockValue),
    deadStockValue: round2(deadStockValue),
    valueAtRisk: round2(valueAtRisk),
    potentialClearanceRecovery: round2(potentialClearanceRecovery),
    actualRecordedSalesRevenue: round2(actualRecordedSalesRevenue),
    actualClearanceRevenue: round2(actualClearanceRevenue),
    realizedGrossProfit: round2(realizedGrossProfit),
  };
}

export function computeHealthBreakdown(
  products: Product[],
  triageMap: Map<string, TriageResult>,
): HealthBreakdownItem[] {
  const total = products.length || 1;
  const counts: Record<RiskFlag, number> = {
    EXPIRED: 0,
    NEAR_EXPIRY: 0,
    OUT_OF_STOCK: 0,
    LOW_STOCK: 0,
    DEAD_STOCK: 0,
    EXCESS_STOCK: 0,
    HEALTHY: 0,
  };

  for (const product of products) {
    const t = triageMap.get(product.id);
    if (!t) continue;
    counts[t.primaryFlag] += 1;
  }

  const labels: Record<RiskFlag, string> = {
    EXPIRED: 'Expired',
    NEAR_EXPIRY: 'Near Expiry',
    OUT_OF_STOCK: 'Out of Stock',
    LOW_STOCK: 'Low Stock',
    DEAD_STOCK: 'Slow / Dead Stock',
    EXCESS_STOCK: 'Excess Stock',
    HEALTHY: 'Healthy',
  };

  return (Object.keys(counts) as RiskFlag[]).map((flag) => ({
    flag,
    label: labels[flag],
    count: counts[flag],
    percentage: products.length > 0 ? Math.round((counts[flag] / total) * 100) : 0,
  }));
}

export function computeCategoryDistribution(
  products: Product[],
  triageMap: Map<string, TriageResult>,
): CategoryDistribution[] {
  const map = new Map<string, CategoryDistribution>();
  for (const p of products) {
    const t = triageMap.get(p.id);
    const existing = map.get(p.category) ?? {
      category: p.category,
      productCount: 0,
      totalUnits: 0,
      costValue: 0,
      valueAtRisk: 0,
    };
    existing.productCount += 1;
    existing.totalUnits = round2(existing.totalUnits + p.quantity);
    existing.costValue = round2(existing.costValue + p.quantity * p.costPrice);
    existing.valueAtRisk = round2(existing.valueAtRisk + (t?.valueAtRisk ?? 0));
    map.set(p.category, existing);
  }
  return Array.from(map.values()).sort((a, b) => b.costValue - a.costValue);
}

/**
 * Aggregates ONLY actual recorded sales history over the past N days.
 * Never fabricates missing days as fake sales; days with no recorded sales stay 0.
 */
export function computeRecordedSalesTrend(
  products: Product[],
  days: number = 14,
  referenceDate: string = getTodayISO(),
): DailySalesPoint[] {
  const byDate = new Map<string, { unitsSold: number; revenue: number }>();

  for (const product of products) {
    for (const sale of product.salesHistory) {
      const age = diffCalendarDays(referenceDate, sale.date);
      if (age >= 0 && age < days) {
        const entry = byDate.get(sale.date) ?? { unitsSold: 0, revenue: 0 };
        entry.unitsSold = round2(entry.unitsSold + sale.quantity);
        entry.revenue = round2(entry.revenue + sale.revenue);
        byDate.set(sale.date, entry);
      }
    }
  }

  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => ({
      date,
      unitsSold: stats.unitsSold,
      revenue: stats.revenue,
    }));
}
