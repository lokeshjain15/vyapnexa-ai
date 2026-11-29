import { describe, expect, it } from 'vitest';
import {
  addStockBatch,
  applyDamagedOrExpiredWriteOff,
  applyFefoSale,
  exportMovementsToCsv,
} from '../src/domain/batchEngine';
import type { Product } from '../src/domain/types';

function makeMultiBatchProduct(): Product {
  return {
    id: 'p-fefo',
    name: 'A2 Fresh Milk',
    sku: 'DRY-MLK-1',
    category: 'Dairy & Bakery',
    quantity: 14,
    unit: 'packs',
    costPrice: 36,
    sellingPrice: 45,
    minStockThreshold: 5,
    isPerishable: true,
    expiryDate: '2026-11-30',
    lastSaleDate: '2026-11-28',
    salesHistory: [],
    batches: [
      {
        id: 'b-exp',
        productId: 'p-fefo',
        quantity: 2,
        purchaseDate: '2026-11-20',
        expiryDate: '2026-11-27', // Expired
        costPrice: 36,
        sellingPrice: 45,
      },
      {
        id: 'b-soon',
        productId: 'p-fefo',
        quantity: 4,
        purchaseDate: '2026-11-26',
        expiryDate: '2026-11-30', // Earliest unexpired
        costPrice: 36,
        sellingPrice: 45,
      },
      {
        id: 'b-later',
        productId: 'p-fefo',
        quantity: 8,
        purchaseDate: '2026-11-28',
        expiryDate: '2026-12-03', // Later unexpired
        costPrice: 36,
        sellingPrice: 45,
      },
    ],
    createdAt: '2026-11-20',
  };
}

describe('Batch Engine & FEFO Inventory Intelligence', () => {
  it('deducts earliest-expiring unexpired batch first (FEFO) and skips expired batches', () => {
    const product = makeMultiBatchProduct();
    const res = applyFefoSale(product, 6, '2026-11-29', { isClearance: true });

    expect(res.error).toBeUndefined();
    expect(res.movements).toHaveLength(2);
    expect(res.movements[0]?.batchId).toBe('b-soon');
    expect(res.movements[0]?.quantityDelta).toBe(-4);
    expect(res.movements[0]?.movementType).toBe('CLEARANCE_SALE');
    expect(res.movements[1]?.batchId).toBe('b-later');
    expect(res.movements[1]?.quantityDelta).toBe(-2);

    // Expired batch must remain untouched by sale
    const expBatch = res.product.batches.find((b) => b.id === 'b-exp');
    expect(expBatch?.quantity).toBe(2);
  });

  it('prevents negative stock and blocks selling expired units', () => {
    const product = makeMultiBatchProduct(); // 12 sellable, 2 expired
    const overSell = applyFefoSale(product, 13, '2026-11-29');
    expect(overSell.error).toMatch(/12 unexpired/i);
    expect(overSell.movements).toHaveLength(0);
  });

  it('adds new stock batches and quarantines expired stock', () => {
    const product = makeMultiBatchProduct();
    const restocked = addStockBatch(product, 5, '2026-11-29', {
      expiryDate: '2026-12-05',
      supplier: 'Local Dairy',
    });
    expect(restocked.product.batches).toHaveLength(4);
    expect(restocked.product.quantity).toBe(19);
    expect(restocked.movements[0]?.movementType).toBe('STOCK_RECEIVED');

    const writeOff = applyDamagedOrExpiredWriteOff(
      restocked.product,
      2,
      '2026-11-29',
      'EXPIRED_WRITEOFF',
    );
    expect(writeOff.error).toBeUndefined();
    expect(writeOff.movements[0]?.movementType).toBe('EXPIRED_WRITEOFF');
    expect(writeOff.product.quantity).toBe(17);

    const csv = exportMovementsToCsv(writeOff.movements);
    expect(csv).toContain('EXPIRED_WRITEOFF');
  });
});
