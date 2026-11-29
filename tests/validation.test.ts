import { describe, expect, it } from 'vitest';
import { hasDuplicateSku, productFormSchema } from '../src/domain/validation';
import type { Product } from '../src/domain/types';

describe('Product Validation', () => {
  const baseValid = {
    name: 'Fresh Milk 500ml',
    sku: 'DRY-MLK-500',
    category: 'Dairy & Bakery' as const,
    quantity: 12,
    unit: 'packs' as const,
    costPrice: 35,
    sellingPrice: 45,
    minStockThreshold: 5,
    isPerishable: true,
    expiryDate: '2026-12-05',
  };

  it('accepts a valid perishable product', () => {
    const res = productFormSchema.safeParse(baseValid);
    expect(res.success).toBe(true);
  });

  it('accepts a non-perishable product without expiryDate', () => {
    const res = productFormSchema.safeParse({
      ...baseValid,
      isPerishable: false,
      expiryDate: null,
    });
    expect(res.success).toBe(true);
  });

  it('rejects perishable product with missing expiryDate', () => {
    const res = productFormSchema.safeParse({
      ...baseValid,
      isPerishable: true,
      expiryDate: null,
    });
    expect(res.success).toBe(false);
  });

  it('rejects negative stock and invalid prices', () => {
    const negQty = productFormSchema.safeParse({ ...baseValid, quantity: -1 });
    expect(negQty.success).toBe(false);

    const zeroCost = productFormSchema.safeParse({ ...baseValid, costPrice: 0 });
    expect(zeroCost.success).toBe(false);

    const priceBelowCost = productFormSchema.safeParse({
      ...baseValid,
      costPrice: 50,
      sellingPrice: 40,
    });
    expect(priceBelowCost.success).toBe(false);
  });

  it('detects duplicate SKUs case-insensitively while allowing self-edit', () => {
    const existing: Product[] = [
      {
        ...baseValid,
        id: 'p1',
        lastSaleDate: null,
        salesHistory: [],
        batches: [],
        createdAt: '2026-11-01',
      },
    ];
    expect(hasDuplicateSku(existing, 'dry-mlk-500')).toBe(true);
    expect(hasDuplicateSku(existing, 'dry-mlk-500', 'p1')).toBe(false);
    expect(hasDuplicateSku(existing, 'NEW-SKU-1')).toBe(false);
  });
});
