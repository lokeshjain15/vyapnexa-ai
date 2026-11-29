import { isRestrictedMedicineName } from '../shared/promoSchema.js';
import { ensureProductBatches, isBatchExpired } from './batchEngine.js';
import { diffCalendarDays, getTodayISO } from './dateUtils.js';
import { DEFAULT_SETTINGS, DEFAULT_THRESHOLDS } from './validation.js';
import type {
  HistoryStatus,
  PriorityLevel,
  Product,
  ReorderRecommendation,
  RiskFlag,
  StoreSettings,
  TriageResult,
  TriageThresholds,
} from './types.js';

const MIN_SALES_HISTORY_FOR_VELOCITY = 2;
const MIN_OBSERVATION_DAYS = 7;
const URGENT_EXPIRY_DAYS = 2;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Computes average daily sales from recorded sales history over the observed tracking window.
 * Returns null if history is insufficient so demand forecasts are never fabricated.
 */
export function calculateSalesVelocity(
  product: Product,
  referenceDate: string,
  thresholds: TriageThresholds,
): {
  historyStatus: HistoryStatus;
  averageDailySales: number | null;
  daysSinceLastSale: number | null;
} {
  const daysTracked = Math.max(0, diffCalendarDays(referenceDate, product.createdAt));

  let effectiveLastSale = product.lastSaleDate;
  for (const sale of product.salesHistory) {
    if (!effectiveLastSale || sale.date > effectiveLastSale) {
      effectiveLastSale = sale.date;
    }
  }

  const daysSinceLastSale = effectiveLastSale
    ? Math.max(0, diffCalendarDays(referenceDate, effectiveLastSale))
    : null;

  const hasSufficientHistory =
    daysTracked >= thresholds.minHistoryDaysForDeadStock ||
    product.salesHistory.length >= MIN_SALES_HISTORY_FOR_VELOCITY;

  if (!hasSufficientHistory) {
    return {
      historyStatus: 'INSUFFICIENT_HISTORY',
      averageDailySales: null,
      daysSinceLastSale,
    };
  }

  if (product.salesHistory.length === 0) {
    return {
      historyStatus: 'SUFFICIENT',
      averageDailySales: 0,
      daysSinceLastSale,
    };
  }

  let earliestDate = product.createdAt;
  let totalUnitsSold = 0;
  for (const sale of product.salesHistory) {
    if (sale.date <= referenceDate) {
      totalUnitsSold += sale.quantity;
      if (sale.date < earliestDate) {
        earliestDate = sale.date;
      }
    }
  }

  const observationDays = Math.max(
    MIN_OBSERVATION_DAYS,
    diffCalendarDays(referenceDate, earliestDate) + 1,
  );
  const averageDailySales = round2(totalUnitsSold / observationDays);

  return {
    historyStatus: 'SUFFICIENT',
    averageDailySales,
    daysSinceLastSale,
  };
}

/**
 * Computes deterministic reorder recommendations using:
 * Reorder Point = Average Daily Sales * Lead Time + Safety Stock
 */
export function calculateReorderRecommendation(
  product: Product,
  sellableQuantity: number,
  averageDailySales: number | null,
  flags: RiskFlag[],
  settings: StoreSettings,
): ReorderRecommendation {
  const isExpiredOnly = flags.includes('EXPIRED') && sellableQuantity === 0;
  const isDeadOrExcess = flags.includes('DEAD_STOCK') || flags.includes('EXCESS_STOCK');
  const needsRestock = flags.includes('OUT_OF_STOCK') || flags.includes('LOW_STOCK');

  if (isExpiredOnly) {
    return {
      shouldReorder: false,
      recommendedQty: 0,
      reorderPoint: product.minStockThreshold,
      estimatedDaysUntilStockout: 0,
      basis: 'NONE',
      explanation: 'Quarantine and clear expired stock before placing a fresh purchase order.',
    };
  }

  if (isDeadOrExcess) {
    const daysLeft =
      averageDailySales !== null && averageDailySales > 0
        ? round1(sellableQuantity / averageDailySales)
        : null;
    return {
      shouldReorder: false,
      recommendedQty: 0,
      reorderPoint: product.minStockThreshold,
      estimatedDaysUntilStockout: daysLeft,
      basis: 'NONE',
      explanation: 'Hold reorders while clearing existing slow-moving or excess stock.',
    };
  }

  if (averageDailySales !== null && averageDailySales > 0) {
    const safetyStockUnits = Math.ceil(averageDailySales * settings.safetyStockDays);
    const reorderPoint = Math.max(
      product.minStockThreshold,
      Math.ceil(averageDailySales * settings.supplierLeadTimeDays + safetyStockUnits),
    );
    const estimatedDaysUntilStockout = round1(sellableQuantity / averageDailySales);
    const gap = Math.max(0, reorderPoint - sellableQuantity);

    if (gap > 0 || needsRestock) {
      const recommendedQty = Math.max(gap, 1);
      return {
        shouldReorder: true,
        recommendedQty,
        reorderPoint,
        estimatedDaysUntilStockout,
        basis: 'SALES_VELOCITY',
        explanation: `Selling ~${averageDailySales} ${product.unit}/day (~${estimatedDaysUntilStockout}d left). Reorder point = ${reorderPoint} ${product.unit} (${settings.supplierLeadTimeDays}d lead + ${safetyStockUnits} safety).`,
      };
    }

    return {
      shouldReorder: false,
      recommendedQty: 0,
      reorderPoint,
      estimatedDaysUntilStockout,
      basis: 'SALES_VELOCITY',
      explanation: `Healthy buffer (~${estimatedDaysUntilStockout}d stock left; reorder point ${reorderPoint} ${product.unit}).`,
    };
  }

  if (needsRestock) {
    const reorderPoint = Math.max(product.minStockThreshold, 1);
    const target = Math.max(product.minStockThreshold * 2, 1);
    const gap = Math.max(1, target - sellableQuantity);
    return {
      shouldReorder: true,
      recommendedQty: gap,
      reorderPoint,
      estimatedDaysUntilStockout: null,
      basis: 'THRESHOLD_ESTIMATE',
      explanation: `Insufficient sales history for demand forecast; threshold buffer suggests +${gap} ${product.unit}.`,
    };
  }

  return {
    shouldReorder: false,
    recommendedQty: 0,
    reorderPoint: product.minStockThreshold,
    estimatedDaysUntilStockout: null,
    basis: 'NONE',
    explanation: 'No reorder needed right now.',
  };
}

/**
 * Deterministic, batch-aware multi-flag stock triage analysis for a single product.
 */
export function analyzeProduct(
  product: Product,
  options: {
    referenceDate?: string;
    thresholds?: TriageThresholds;
    settings?: StoreSettings;
  } = {},
): TriageResult {
  const referenceDate = options.referenceDate ?? getTodayISO();
  const thresholds = options.thresholds ?? DEFAULT_THRESHOLDS;
  const settings = options.settings ?? DEFAULT_SETTINGS;

  const batches = ensureProductBatches(product).filter((b) => !b.quarantined && b.quantity > 0);
  const flags: RiskFlag[] = [];
  const reasons: string[] = [];

  let expiredQuantity = 0;
  let expiredStockValue = 0;
  let nearExpiryQuantity = 0;
  let nearExpiryStockValue = 0;
  let sellableQuantity = 0;
  let earliestSellableExpiryDays: number | null = null;
  let earliestAnyExpiryDays: number | null = null;

  for (const batch of batches) {
    const batchDays =
      product.isPerishable && batch.expiryDate
        ? diffCalendarDays(batch.expiryDate, referenceDate)
        : null;

    if (batchDays !== null) {
      if (earliestAnyExpiryDays === null || batchDays < earliestAnyExpiryDays) {
        earliestAnyExpiryDays = batchDays;
      }
    }

    if (isBatchExpired(batch, product.isPerishable, referenceDate)) {
      expiredQuantity = round2(expiredQuantity + batch.quantity);
      expiredStockValue = round2(expiredStockValue + batch.quantity * batch.costPrice);
    } else {
      sellableQuantity = round2(sellableQuantity + batch.quantity);
      if (batchDays !== null) {
        if (earliestSellableExpiryDays === null || batchDays < earliestSellableExpiryDays) {
          earliestSellableExpiryDays = batchDays;
        }
        if (batchDays <= thresholds.nearExpiryDays) {
          nearExpiryQuantity = round2(nearExpiryQuantity + batch.quantity);
          nearExpiryStockValue = round2(nearExpiryStockValue + batch.quantity * batch.costPrice);
        }
      }
    }
  }

  // Fallback for 0-qty products that still carry a top-level expiryDate
  if (batches.length === 0 && product.isPerishable && product.expiryDate) {
    const d = diffCalendarDays(product.expiryDate, referenceDate);
    earliestAnyExpiryDays = d;
    if (d < 0) {
      flags.push('EXPIRED');
      reasons.push(`Batch expired ${Math.abs(d)} day(s) ago (${product.expiryDate}).`);
    }
  }

  const daysUntilExpiry = earliestSellableExpiryDays ?? earliestAnyExpiryDays;

  const { historyStatus, averageDailySales, daysSinceLastSale } = calculateSalesVelocity(
    product,
    referenceDate,
    thresholds,
  );

  // 1. Expiry checks (separating expired vs near-expiry)
  if (expiredQuantity > 0) {
    flags.push('EXPIRED');
    reasons.push(
      `${expiredQuantity} ${product.unit} expired and must be quarantined/disposed. Never sell or promote.`,
    );
  }
  if (nearExpiryQuantity > 0 && earliestSellableExpiryDays !== null) {
    flags.push('NEAR_EXPIRY');
    reasons.push(
      earliestSellableExpiryDays === 0
        ? `${nearExpiryQuantity} ${product.unit} expire(s) today.`
        : `${nearExpiryQuantity} ${product.unit} expire(s) in ${earliestSellableExpiryDays} day(s).`,
    );
  }

  // 2. Stock level checks based on sellable (unexpired) quantity
  if (sellableQuantity === 0) {
    flags.push('OUT_OF_STOCK');
    reasons.push(
      expiredQuantity > 0
        ? '0 sellable units remaining (existing units are expired).'
        : 'Current sellable quantity is 0.',
    );
  } else if (sellableQuantity <= product.minStockThreshold) {
    flags.push('LOW_STOCK');
    reasons.push(
      `Sellable quantity (${sellableQuantity} ${product.unit}) is at or below minimum threshold (${product.minStockThreshold}).`,
    );
  }

  // 3. Dead stock & excess stock checks (only when sufficient history exists)
  const daysOfStockCover =
    averageDailySales !== null && averageDailySales > 0
      ? round2(sellableQuantity / averageDailySales)
      : null;

  let deadStockValue = 0;
  let excessStockValue = 0;

  if (sellableQuantity > 0 && historyStatus === 'SUFFICIENT') {
    const noRecentSale =
      daysSinceLastSale !== null
        ? daysSinceLastSale >= thresholds.deadStockDays
        : diffCalendarDays(referenceDate, product.createdAt) >= thresholds.deadStockDays;

    if (noRecentSale) {
      flags.push('DEAD_STOCK');
      deadStockValue = round2(sellableQuantity * product.costPrice);
      reasons.push(
        daysSinceLastSale !== null
          ? `No recorded sales in ${daysSinceLastSale} days (threshold: ${thresholds.deadStockDays} days).`
          : `No sales recorded over ${diffCalendarDays(referenceDate, product.createdAt)} tracked days.`,
      );
    } else if (
      daysOfStockCover !== null &&
      daysOfStockCover > thresholds.excessStockDaysCover
    ) {
      flags.push('EXCESS_STOCK');
      excessStockValue = round2(sellableQuantity * product.costPrice);
      reasons.push(
        `Current stock covers ~${Math.round(daysOfStockCover)} days at ${averageDailySales} ${product.unit}/day (excess > ${thresholds.excessStockDaysCover}d).`,
      );
    }
  } else if (sellableQuantity > 0 && historyStatus === 'INSUFFICIENT_HISTORY') {
    reasons.push('Insufficient sales history to classify slow-moving demand.');
  }

  if (flags.length === 0) {
    flags.push('HEALTHY');
    reasons.push('Stock level, shelf life, and movement are within healthy thresholds.');
  }

  // Priority scoring
  let priorityScore = 10;
  let primaryFlag: RiskFlag = flags[0] ?? 'HEALTHY';

  if (flags.includes('EXPIRED')) {
    priorityScore = expiredQuantity > 0 ? 100 : 85;
    primaryFlag = 'EXPIRED';
  } else if (
    flags.includes('NEAR_EXPIRY') &&
    earliestSellableExpiryDays !== null &&
    earliestSellableExpiryDays <= URGENT_EXPIRY_DAYS
  ) {
    priorityScore = 92;
    primaryFlag = 'NEAR_EXPIRY';
  } else if (flags.includes('OUT_OF_STOCK')) {
    priorityScore = averageDailySales && averageDailySales >= 1 ? 86 : 80;
    primaryFlag = 'OUT_OF_STOCK';
  } else if (flags.includes('NEAR_EXPIRY')) {
    priorityScore = 76;
    primaryFlag = 'NEAR_EXPIRY';
  } else if (flags.includes('LOW_STOCK')) {
    priorityScore = 66;
    primaryFlag = 'LOW_STOCK';
  } else if (flags.includes('DEAD_STOCK')) {
    priorityScore = 56;
    primaryFlag = 'DEAD_STOCK';
  } else if (flags.includes('EXCESS_STOCK')) {
    priorityScore = 46;
    primaryFlag = 'EXCESS_STOCK';
  }

  const priorityLevel: PriorityLevel =
    priorityScore >= 88
      ? 'CRITICAL'
      : priorityScore >= 70
        ? 'HIGH'
        : priorityScore >= 45
          ? 'MEDIUM'
          : 'LOW';

  const reorder = calculateReorderRecommendation(
    product,
    sellableQuantity,
    averageDailySales,
    flags,
    settings,
  );

  const isPharmacyRestricted =
    Boolean(product.isPrescription) ||
    ((product.category === 'Pharmacy & OTC' || isRestrictedMedicineName(product.name)) &&
      !settings.enablePharmacyPromos);

  let recommendedAction = 'Monitor stock levels normally.';
  if (flags.includes('EXPIRED')) {
    recommendedAction =
      expiredQuantity > 0
        ? `Quarantine & write off ${expiredQuantity} expired ${product.unit} immediately.`
        : 'Confirm expired batch is cleared before restocking fresh inventory.';
  } else if (flags.includes('NEAR_EXPIRY')) {
    recommendedAction = isPharmacyRestricted
      ? 'Prioritize FEFO shelf rotation or vendor return before expiry (medicine promos disabled).'
      : 'Run an immediate clearance discount & local WhatsApp alert before expiry.';
  } else if (flags.includes('OUT_OF_STOCK')) {
    recommendedAction = `Restock ${reorder.recommendedQty} ${product.unit} immediately to prevent lost sales.`;
  } else if (flags.includes('LOW_STOCK')) {
    recommendedAction = `Place reorder for ${reorder.recommendedQty} ${product.unit} before stockout.`;
  } else if (flags.includes('DEAD_STOCK')) {
    recommendedAction = isPharmacyRestricted
      ? 'Review slow-moving pharmacy stock with supplier for return or exchange.'
      : 'Launch a targeted clearance offer or bundle promo to free up capital.';
  } else if (flags.includes('EXCESS_STOCK')) {
    recommendedAction = 'Promote multi-pack or neighborhood offer to bring stock cover within target.';
  }

  const stockCostValue = round2(
    batches.reduce((sum, b) => sum + b.quantity * b.costPrice, 0),
  );

  // Total unique at-risk value for this product without double-counting batches
  const atRiskTotal =
    flags.includes('EXPIRED') ||
      flags.includes('NEAR_EXPIRY') ||
      flags.includes('DEAD_STOCK') ||
      flags.includes('EXCESS_STOCK')
      ? Math.min(
        stockCostValue,
        round2(expiredStockValue + nearExpiryStockValue + deadStockValue + excessStockValue) ||
        stockCostValue,
      )
      : 0;

  const canPromote =
    sellableQuantity > 0 &&
    !product.isPrescription &&
    !(
      (product.category === 'Pharmacy & OTC' || isRestrictedMedicineName(product.name)) &&
      !settings.enablePharmacyPromos
    );

  return {
    productId: product.id,
    flags,
    primaryFlag,
    priorityLevel,
    priorityScore,
    daysUntilExpiry,
    daysSinceLastSale,
    historyStatus,
    averageDailySales,
    daysOfStockCover,
    sellableQuantity,
    expiredQuantity,
    nearExpiryQuantity,
    stockCostValue,
    expiredStockValue,
    nearExpiryStockValue,
    deadStockValue,
    valueAtRisk: atRiskTotal,
    reasons,
    recommendedAction,
    reorder,
    canPromote,
  };
}

/**
 * Runs `analyzeProduct` across an entire product catalog and returns a
 * `Map<productId, TriageResult>` for O(1) dashboard and clearance lookups.
 */
export function analyzeInventory(
  products: Product[],
  options: {
    referenceDate?: string;
    thresholds?: TriageThresholds;
    settings?: StoreSettings;
  } = {},
): Map<string, TriageResult> {
  const map = new Map<string, TriageResult>();
  for (const product of products) {
    map.set(product.id, analyzeProduct(product, options));
  }
  return map;
}
