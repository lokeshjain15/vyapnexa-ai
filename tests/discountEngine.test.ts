import { describe, expect, it } from 'vitest';
import { buildClearanceRecommendation } from '../src/domain/discountEngine';
import { analyzeProduct } from '../src/domain/triageEngine';
import type { Product } from '../src/domain/types';
import { DEFAULT_SETTINGS } from '../src/domain/validation';

const REF_DATE = '2026-11-29';

function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'p-disc',
    name: 'Greek Yogurt',
    sku: 'DRY-YGT-1',
    category: 'Dairy & Bakery',
    quantity: 10,
    unit: 'boxes',
    costPrice: 80,
    sellingPrice: 100,
    minStockThreshold: 3,
    isPerishable: true,
    expiryDate: '2026-12-01', // 2 days left -> suggested 40%, safe max 20%
    lastSaleDate: '2026-11-27',
    salesHistory: [
      { id: 's1', date: '2026-11-20', quantity: 2, revenue: 200 },
      { id: 's2', date: '2026-11-27', quantity: 2, revenue: 200 },
    ],
    batches: [],
    createdAt: '2026-10-01',
    ...overrides,
  };
}

describe('Smart Clearance & Discount Engine', () => {
  it('blocks promotions for zero-stock and expired products', () => {
    const zeroStock = makeProduct({ quantity: 0 });
    const zTriage = analyzeProduct(zeroStock, { referenceDate: REF_DATE });
    const zRec = buildClearanceRecommendation(zeroStock, zTriage, { referenceDate: REF_DATE });
    expect(zRec.promoEligible).toBe(false);
    expect(zRec.blockedReason).toMatch(/zero-stock/i);

    const expiredProduct = makeProduct({ expiryDate: '2026-11-28' });
    const triage = analyzeProduct(expiredProduct, { referenceDate: REF_DATE });
    const rec = buildClearanceRecommendation(expiredProduct, triage, {
      referenceDate: REF_DATE,
    });
    expect(rec.promoEligible).toBe(false);
    expect(rec.appliedDiscountPct).toBe(0);
    expect(rec.blockedReason).toMatch(/expired/i);
  });

  it('prevents below-cost discounts by default and calculates recovery + avoided write-off', () => {
    const product = makeProduct(); // cost 80, selling 100 -> max safe discount = 20%
    const triage = analyzeProduct(product, { referenceDate: REF_DATE });

    const safeRec = buildClearanceRecommendation(product, triage, {
      referenceDate: REF_DATE,
    });
    expect(safeRec.promoEligible).toBe(true);
    expect(safeRec.suggestedDiscountPct).toBe(40);
    expect(safeRec.maxSafeDiscountPct).toBe(20);
    expect(safeRec.appliedDiscountPct).toBe(20);
    expect(safeRec.discountedPrice).toBe(80);
    expect(safeRec.estimatedGrossMargin).toBe(0);
    expect(safeRec.estimatedAvoidedWriteOff).toBe(800);
    expect(safeRec.belowCostWarning).toBe(true);
    expect(safeRec.belowMinMarginWarning).toBe(true);

    const overrideRec = buildClearanceRecommendation(product, triage, {
      referenceDate: REF_DATE,
      allowBelowCost: true,
      customDiscountPct: 35,
    });
    expect(overrideRec.appliedDiscountPct).toBe(35);
    expect(overrideRec.discountedPrice).toBe(65);
    expect(overrideRec.estimatedRevenue).toBe(650);
    expect(overrideRec.estimatedGrossMargin).toBe(-150);
    expect(overrideRec.isBelowCost).toBe(true);
    expect(overrideRec.belowCostWarning).toBe(true);
  });

  it('blocks Pharmacy & OTC by default and permanently blocks prescription medicines', () => {
    const otc = makeProduct({
      name: 'Paracetamol 500mg',
      category: 'Pharmacy & OTC',
      expiryDate: '2026-12-02',
    });
    const triage = analyzeProduct(otc, { referenceDate: REF_DATE });
    const rec = buildClearanceRecommendation(otc, triage, {
      referenceDate: REF_DATE,
      settings: DEFAULT_SETTINGS,
    });
    expect(rec.promoEligible).toBe(false);
    expect(rec.blockedReason).toMatch(/medicine/i);

    const rx = makeProduct({
      name: 'Amoxicillin Capsules',
      category: 'Pharmacy & OTC',
      isPrescription: true,
      expiryDate: '2026-12-02',
    });
    const rxTriage = analyzeProduct(rx, {
      referenceDate: REF_DATE,
      settings: { ...DEFAULT_SETTINGS, enablePharmacyPromos: true },
    });
    const rxRec = buildClearanceRecommendation(rx, rxTriage, {
      referenceDate: REF_DATE,
      settings: { ...DEFAULT_SETTINGS, enablePharmacyPromos: true },
    });
    expect(rxRec.promoEligible).toBe(false);
    expect(rxRec.blockedReason).toMatch(/prescription/i);
  });

  it('caps offer validity date so it never exceeds product expiry', () => {
    const product = makeProduct({ expiryDate: '2026-12-01' });
    const triage = analyzeProduct(product, { referenceDate: REF_DATE });
    const rec = buildClearanceRecommendation(product, triage, {
      referenceDate: REF_DATE,
    });
    expect(rec.maxValidUntil).toBe('2026-12-01');
  });
});
