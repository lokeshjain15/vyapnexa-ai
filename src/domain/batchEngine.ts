import { diffCalendarDays, getTodayISO } from './dateUtils.js';
import { sanitizeCsvCell } from './csvUtils.js';
import type {
  InventoryMovement,
  MovementType,
  Product,
  ProductBatch,
} from './types.js';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Ensures any product (including legacy v1 records) has a normalized, non-empty
 * batch representation synchronized with top-level quantity and expiry metadata.
 */
export function ensureProductBatches(product: Product): ProductBatch[] {
  if (product.batches && product.batches.length > 0) {
    return product.batches;
  }
  return [
    {
      id: `${product.id}-b1`,
      productId: product.id,
      quantity: product.quantity,
      purchaseDate: product.createdAt,
      expiryDate: product.isPerishable ? product.expiryDate : null,
      costPrice: product.costPrice,
      sellingPrice: product.sellingPrice,
    },
  ];
}

export function isBatchExpired(
  batch: ProductBatch,
  isPerishable: boolean,
  referenceDate: string,
): boolean {
  if (!isPerishable || !batch.expiryDate) return false;
  return diffCalendarDays(batch.expiryDate, referenceDate) < 0;
}

/**
 * Recomputes top-level product quantity and earliest active unexpired expiry date
 * from its underlying batches.
 */
export function syncProductFromBatches(
  product: Product,
  batches: ProductBatch[],
  referenceDate: string = getTodayISO(),
): Product {
  const activeBatches = batches.filter((b) => !b.quarantined && b.quantity > 0);
  const totalQty = round2(activeBatches.reduce((sum, b) => sum + b.quantity, 0));

  const unexpiredExpiries = activeBatches
    .filter((b) => b.expiryDate && !isBatchExpired(b, product.isPerishable, referenceDate))
    .map((b) => b.expiryDate!)
    .sort();

  const allExpiries = activeBatches
    .filter((b) => b.expiryDate)
    .map((b) => b.expiryDate!)
    .sort();

  const nextExpiry = product.isPerishable
    ? unexpiredExpiries[0] ?? allExpiries[0] ?? product.expiryDate
    : null;

  return {
    ...product,
    quantity: totalQty,
    expiryDate: nextExpiry,
    batches,
  };
}

export interface StockOperationResult {
  product: Product;
  movements: InventoryMovement[];
  error?: string;
}

/**
 * Deducts stock using FEFO (First Expired, First Out):
 * earliest-expiring eligible unexpired batches are consumed first.
 * Expired and quarantined batches are never sold.
 */
export function applyFefoSale(
  product: Product,
  qty: number,
  date: string,
  options: {
    isClearance?: boolean;
    unitSalePrice?: number;
    reason?: string;
    referenceDate?: string;
  } = {},
): StockOperationResult {
  const referenceDate = options.referenceDate ?? date;
  if (!Number.isFinite(qty) || qty <= 0) {
    return { product, movements: [], error: 'Sale quantity must be greater than 0.' };
  }

  const batches = ensureProductBatches(product).map((b) => ({ ...b }));
  const eligible = batches
    .filter(
      (b) =>
        !b.quarantined &&
        b.quantity > 0 &&
        !isBatchExpired(b, product.isPerishable, referenceDate),
    )
    .sort((a, b) => {
      if (!a.expiryDate && !b.expiryDate) return a.purchaseDate.localeCompare(b.purchaseDate);
      if (!a.expiryDate) return 1;
      if (!b.expiryDate) return -1;
      return a.expiryDate.localeCompare(b.expiryDate);
    });

  const sellableTotal = round2(eligible.reduce((s, b) => s + b.quantity, 0));
  if (qty > sellableTotal) {
    return {
      product,
      movements: [],
      error: `Only ${sellableTotal} unexpired ${product.unit} available to sell.`,
    };
  }

  let remaining = qty;
  let totalCostOfGoods = 0;
  const movements: InventoryMovement[] = [];
  const salePrice = options.unitSalePrice ?? product.sellingPrice;
  const movementType: MovementType = options.isClearance ? 'CLEARANCE_SALE' : 'SALE';

  for (const batch of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(batch.quantity, remaining);
    batch.quantity = round2(batch.quantity - take);
    remaining = round2(remaining - take);
    totalCostOfGoods = round2(totalCostOfGoods + take * batch.costPrice);

    movements.push({
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      date,
      productId: product.id,
      productName: product.name,
      batchId: batch.id,
      movementType,
      quantityDelta: -take,
      unit: product.unit,
      reason: options.reason ?? (options.isClearance ? 'Clearance sale (FEFO)' : 'POS sale (FEFO)'),
      revenue: round2(take * salePrice),
      costImpact: round2(take * batch.costPrice),
    });
  }

  const saleRecord = {
    id: `sale-${Date.now()}`,
    date,
    quantity: qty,
    revenue: round2(qty * salePrice),
    costOfGoods: totalCostOfGoods,
    isClearance: Boolean(options.isClearance),
  };

  const synced = syncProductFromBatches(
    {
      ...product,
      lastSaleDate: !product.lastSaleDate || date > product.lastSaleDate ? date : product.lastSaleDate,
      salesHistory: [...product.salesHistory, saleRecord],
    },
    batches,
    referenceDate,
  );

  return { product: synced, movements };
}

export function addStockBatch(
  product: Product,
  qty: number,
  date: string,
  options: {
    expiryDate?: string | null;
    costPrice?: number;
    sellingPrice?: number;
    supplier?: string;
    reason?: string;
  } = {},
): StockOperationResult {
  if (!Number.isFinite(qty) || qty <= 0) {
    return { product, movements: [], error: 'Restock quantity must be greater than 0.' };
  }

  const batches = ensureProductBatches(product).map((b) => ({ ...b }));
  const batchExpiry = product.isPerishable
    ? (options.expiryDate ?? product.expiryDate ?? null)
    : null;

  const newBatch: ProductBatch = {
    id: `batch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    productId: product.id,
    quantity: round2(qty),
    purchaseDate: date,
    expiryDate: batchExpiry,
    costPrice: options.costPrice ?? product.costPrice,
    sellingPrice: options.sellingPrice ?? product.sellingPrice,
    supplier: options.supplier,
  };

  batches.push(newBatch);
  const synced = syncProductFromBatches(product, batches, date);

  const movement: InventoryMovement = {
    id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    date,
    productId: product.id,
    productName: product.name,
    batchId: newBatch.id,
    movementType: 'STOCK_RECEIVED',
    quantityDelta: round2(qty),
    unit: product.unit,
    reason: options.reason ?? (options.supplier ? `Received from ${options.supplier}` : 'Stock received'),
    costImpact: round2(qty * newBatch.costPrice),
  };

  return { product: synced, movements: [movement] };
}

export function applyDamagedOrExpiredWriteOff(
  product: Product,
  qty: number,
  date: string,
  mode: 'DAMAGED' | 'EXPIRED_WRITEOFF',
  reason?: string,
): StockOperationResult {
  if (!Number.isFinite(qty) || qty <= 0) {
    return { product, movements: [], error: 'Quantity must be greater than 0.' };
  }

  const batches = ensureProductBatches(product).map((b) => ({ ...b }));
  const targetBatches =
    mode === 'EXPIRED_WRITEOFF'
      ? batches.filter((b) => b.quantity > 0 && isBatchExpired(b, product.isPerishable, date))
      : batches.filter((b) => !b.quarantined && b.quantity > 0);

  const available = round2(targetBatches.reduce((s, b) => s + b.quantity, 0));
  if (qty > available) {
    return {
      product,
      movements: [],
      error: `Only ${available} ${product.unit} available for ${mode === 'EXPIRED_WRITEOFF' ? 'expired write-off' : 'damage write-off'}.`,
    };
  }

  let remaining = qty;
  const movements: InventoryMovement[] = [];

  for (const batch of targetBatches) {
    if (remaining <= 0) break;
    const take = Math.min(batch.quantity, remaining);
    batch.quantity = round2(batch.quantity - take);
    if (mode === 'EXPIRED_WRITEOFF') {
      batch.quarantined = true;
    }
    remaining = round2(remaining - take);

    movements.push({
      id: `mov-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toISOString(),
      date,
      productId: product.id,
      productName: product.name,
      batchId: batch.id,
      movementType: mode,
      quantityDelta: -take,
      unit: product.unit,
      reason:
        reason ||
        (mode === 'EXPIRED_WRITEOFF'
          ? 'Expired batch quarantined & written off'
          : 'Damaged stock write-off'),
      costImpact: round2(take * batch.costPrice),
    });
  }

  const synced = syncProductFromBatches(product, batches, date);
  return { product: synced, movements };
}

export function exportMovementsToCsv(movements: InventoryMovement[]): string {
  const headers = [
    'timestamp',
    'date',
    'productName',
    'batchId',
    'movementType',
    'quantityDelta',
    'unit',
    'revenue',
    'costImpact',
    'reason',
  ];
  const lines = [headers.join(',')];
  for (const m of movements) {
    const row = [
      m.timestamp,
      m.date,
      m.productName,
      m.batchId ?? '',
      m.movementType,
      m.quantityDelta,
      m.unit,
      m.revenue ?? '',
      m.costImpact ?? '',
      m.reason ?? '',
    ].map(sanitizeCsvCell);
    lines.push(row.join(','));
  }
  return lines.join('\r\n');
}
