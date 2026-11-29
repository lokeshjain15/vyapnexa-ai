import { isRestrictedMedicineName } from '../shared/promoSchema.js';
import { ensureProductBatches, isBatchExpired } from './batchEngine.js';
import { addCalendarDays, getTodayISO, minISODate } from './dateUtils.js';
import { DEFAULT_SETTINGS } from './validation.js';
import type {
  ClearanceRecommendation,
  Product,
  StoreSettings,
  TriageResult,
} from './types.js';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

/**
 * Returns the suggested clearance discount percentage for a product based on
 * its triage flags (NEAR_EXPIRY, DEAD_STOCK, EXCESS_STOCK).
 * Returns 0 when there is no sellable stock or no applicable flag.
 */
export function getSuggestedDiscountPct(triage: TriageResult): number {
  if (triage.sellableQuantity <= 0) return 0;

  let pct = 0;
  if (triage.flags.includes('NEAR_EXPIRY')) {
    if (triage.daysUntilExpiry !== null && triage.daysUntilExpiry <= 2) {
      pct = Math.max(pct, 40);
    } else {
      pct = Math.max(pct, 25);
    }
  }
  if (triage.flags.includes('DEAD_STOCK')) {
    pct = Math.max(pct, 20);
  }
  if (triage.flags.includes('EXCESS_STOCK')) {
    pct = Math.max(pct, 15);
  }
  return pct;
}

/**
 * Calculates the maximum safe discount percentage that keeps the selling price
 * above cost price (or above a minimum margin floor when minMarginPct > 0).
 * Returns 0 when selling price is at or below cost.
 */
export function calculateMaxSafeDiscountPct(
  sellingPrice: number,
  costPrice: number,
  minMarginPct: number = 0,
): number {
  if (sellingPrice <= 0 || sellingPrice <= costPrice) return 0;
  const minAllowedPrice =
    minMarginPct > 0 && minMarginPct < 100
      ? costPrice / (1 - minMarginPct / 100)
      : costPrice;
  if (minAllowedPrice >= sellingPrice) return 0;
  return Math.max(0, Math.floor(((sellingPrice - minAllowedPrice) / sellingPrice) * 100));
}

export interface ClearanceOverrideOptions {
  customDiscountPct?: number;
  customClearanceQty?: number;
  allowBelowCost?: boolean;
  referenceDate?: string;
  settings?: StoreSettings;
}

/**
 * Generates deterministic clearance discount, revenue, profit, and avoided write-off estimates
 * while enforcing zero-stock blocks, expired-product blocks, pharmacy safety, and margin guards.
 */
export function buildClearanceRecommendation(
  product: Product,
  triage: TriageResult,
  options: ClearanceOverrideOptions = {},
): ClearanceRecommendation {
  const referenceDate = options.referenceDate ?? getTodayISO();
  const settings = options.settings ?? DEFAULT_SETTINGS;
  const allowBelowCost = options.allowBelowCost ?? settings.allowBelowCostOverride;

  const isPrescriptionBlocked = Boolean(product.isPrescription);
  const isPharmacyBlocked =
    (product.category === 'Pharmacy & OTC' || isRestrictedMedicineName(product.name)) &&
    !settings.enablePharmacyPromos;

  let blockedReason: string | null = null;
  if (triage.sellableQuantity <= 0 && triage.expiredQuantity > 0) {
    blockedReason = 'Expired stock must be quarantined/disposed and never promoted for sale.';
  } else if (triage.sellableQuantity <= 0) {
    blockedReason = 'Zero-stock products cannot be promoted for clearance.';
  } else if (isPrescriptionBlocked) {
    blockedReason = 'Prescription medicines are permanently blocked from promotional offers.';
  } else if (isPharmacyBlocked) {
    blockedReason =
      'Medicine and OTC promotions are disabled by default for safety. Use FEFO rotation or supplier return.';
  }

  const promoEligible = blockedReason === null;
  const suggestedDiscountPct = promoEligible ? getSuggestedDiscountPct(triage) : 0;
  const maxSafeDiscountPct = calculateMaxSafeDiscountPct(product.sellingPrice, product.costPrice, 0);
  const maxMarginSafeDiscountPct = calculateMaxSafeDiscountPct(
    product.sellingPrice,
    product.costPrice,
    settings.minProfitMarginPct,
  );

  const requestedDiscount =
    options.customDiscountPct !== undefined
      ? Math.min(90, Math.max(0, Math.round(options.customDiscountPct)))
      : suggestedDiscountPct;

  const appliedDiscountPct = !promoEligible
    ? 0
    : allowBelowCost
      ? requestedDiscount
      : Math.min(requestedDiscount, maxSafeDiscountPct);

  const discountedPrice = round2(product.sellingPrice * (1 - appliedDiscountPct / 100));
  const isBelowCost = promoEligible && discountedPrice < product.costPrice;
  const belowCostWarning =
    promoEligible && (isBelowCost || (!allowBelowCost && requestedDiscount > maxSafeDiscountPct));

  const targetClearanceQty =
    options.customClearanceQty !== undefined
      ? Math.min(triage.sellableQuantity, Math.max(0, options.customClearanceQty))
      : triage.nearExpiryQuantity > 0
        ? triage.nearExpiryQuantity
        : triage.sellableQuantity;

  const estimatedRevenue = round2(discountedPrice * targetClearanceQty);
  const estimatedCost = round2(product.costPrice * targetClearanceQty);
  const estimatedGrossMargin = round2(estimatedRevenue - estimatedCost);
  const estimatedMarginPct =
    estimatedRevenue > 0 ? round1((estimatedGrossMargin / estimatedRevenue) * 100) : 0;
  const belowMinMarginWarning =
    promoEligible && estimatedMarginPct < settings.minProfitMarginPct;

  const estimatedRecoveryValue = estimatedRevenue;
  const estimatedAvoidedWriteOff =
    triage.flags.includes('NEAR_EXPIRY') || triage.flags.includes('DEAD_STOCK')
      ? estimatedCost
      : 0;

  // Cap validity at earliest eligible unexpired batch expiry
  const unexpiredExpiries = ensureProductBatches(product)
    .filter(
      (b) =>
        !b.quarantined &&
        b.quantity > 0 &&
        b.expiryDate &&
        !isBatchExpired(b, product.isPerishable, referenceDate),
    )
    .map((b) => b.expiryDate!)
    .sort();

  const earliestEligibleExpiry = unexpiredExpiries[0] ?? null;
  const defaultValidUntil = addCalendarDays(referenceDate, 5);
  const maxValidUntil = earliestEligibleExpiry
    ? minISODate(defaultValidUntil, earliestEligibleExpiry)
    : defaultValidUntil;

  return {
    product,
    triage,
    promoEligible,
    blockedReason,
    suggestedDiscountPct,
    appliedDiscountPct,
    maxSafeDiscountPct,
    maxMarginSafeDiscountPct,
    discountedPrice,
    targetClearanceQty,
    estimatedRevenue,
    estimatedCost,
    estimatedGrossMargin,
    estimatedMarginPct,
    estimatedRecoveryValue,
    estimatedAvoidedWriteOff,
    belowCostWarning,
    belowMinMarginWarning,
    isBelowCost,
    maxValidUntil: maxValidUntil < referenceDate ? referenceDate : maxValidUntil,
  };
}
