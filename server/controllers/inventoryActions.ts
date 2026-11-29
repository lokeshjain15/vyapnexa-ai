import type { VercelResponse } from '@vercel/node';
import type { Db } from 'mongodb';
import { z } from 'zod';
import {
  addStockBatch,
  applyDamagedOrExpiredWriteOff,
  applyFefoSale,
} from '../../src/domain/batchEngine.js';
import { getTodayISO } from '../../src/domain/dateUtils.js';
import type { Product } from '../../src/domain/types.js';
import { isoDateSchema, productFormSchema, productSchema } from '../../src/domain/validation.js';
import { parseSchema } from '../authMiddleware.js';
import { writeAuditLog } from '../db.js';

const stockActionSchema = z.object({
  action: z.literal('stock-action'),
  productId: z.string().min(1),
  mode: z.enum(['restock', 'sale', 'damaged', 'expired_writeoff']),
  qty: z.number().finite().positive().max(100000),
  date: isoDateSchema,
  expiryDate: isoDateSchema.nullable().optional(),
  supplier: z.string().trim().max(80).optional(),
  reason: z.string().trim().max(120).optional(),
  isClearance: z.boolean().optional(),
});

const campaignSchema = z.object({
  action: z.literal('save-campaign'),
  campaign: z.object({
    id: z.string().min(1),
    createdAt: z.string().min(1),
    storeName: z.string().min(1),
    locality: z.string().min(1),
    language: z.enum(['English', 'Hindi', 'Hinglish', 'Marathi', 'Gujarati']),
    tone: z.string().min(1),
    offerValidUntil: z.string().min(1),
    source: z.enum(['gemini', 'template-fallback']),
    productNames: z.array(z.string()),
    headline: z.string(),
    whatsappMessage: z.string(),
    whatsappStatus: z.string(),
    posterTitle: z.string(),
    posterBody: z.string(),
    callToAction: z.string(),
  }),
});

export interface InventoryActionContext {
  db: Db;
  storeId: string;
  ownerUid: string;
}

/**
 * Dispatches inventory POST mutations (product CRUD, FEFO stock actions, CSV import,
 * and campaign persistence) for an authorized merchant store.
 */
export async function handleInventoryAction(
  res: VercelResponse,
  ctx: InventoryActionContext,
  action: string,
  body: Record<string, unknown>,
): Promise<boolean> {
  const { db, storeId, ownerUid } = ctx;
  const productsCol = db.collection('products');
  const movementsCol = db.collection('inventoryMovements');
  const campaignsCol = db.collection('campaigns');
  const today = getTodayISO();
  const now = new Date().toISOString();

  if (action === 'create-product') {
    const v = parseSchema(res, productFormSchema, body.product, 'Invalid product.');
    if (!v) return true;
    const id = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const normalizedSku = v.sku.trim().toUpperCase();

    const existingSku = await productsCol.findOne({ storeId, sku: normalizedSku });
    if (existingSku) {
      res.status(409).json({ error: `SKU "${normalizedSku}" already exists in this store.` });
      return true;
    }

    const productDoc: Product & {
      _id: string;
      storeId: string;
      ownerUid: string;
      archived: boolean;
      updatedAt: string;
    } = {
      _id: id,
      id,
      storeId,
      ownerUid,
      ...v,
      sku: normalizedSku,
      lastSaleDate: null,
      salesHistory: [],
      batches: [
        {
          id: `${id}-b1`,
          productId: id,
          quantity: v.quantity,
          purchaseDate: today,
          expiryDate: v.isPerishable ? v.expiryDate : null,
          costPrice: v.costPrice,
          sellingPrice: v.sellingPrice,
          supplier: v.supplier,
        },
      ],
      createdAt: today,
      updatedAt: now,
      isDemo: false,
      archived: false,
    };

    await productsCol.insertOne(productDoc as never);
    const movement = {
      id: `mov-${Date.now()}`,
      storeId,
      ownerUid,
      timestamp: now,
      date: today,
      productId: id,
      productName: v.name,
      batchId: `${id}-b1`,
      movementType: 'STOCK_RECEIVED',
      quantityDelta: v.quantity,
      unit: v.unit,
      reason: 'Initial stock added',
      costImpact: Math.round(v.quantity * v.costPrice * 100) / 100,
    };
    await movementsCol.insertOne(movement as never);
    await writeAuditLog(db, {
      storeId,
      ownerUid,
      action: 'PRODUCT_CREATED',
      resourceType: 'product',
      resourceId: id,
      details: `Created ${v.name} (${normalizedSku})`,
    });

    res.status(201).json({ product: productDoc, movement });
    return true;
  }

  if (action === 'update-product') {
    const productId = typeof body.productId === 'string' ? body.productId : '';
    const v = parseSchema(res, productFormSchema, body.product, 'Invalid product update payload.');
    if (!productId || !v) {
      if (!productId && !res.headersSent) {
        res.status(400).json({ error: 'Invalid product update payload.' });
      }
      return true;
    }

    const existing = (await productsCol.findOne({
      id: productId,
      storeId,
      ownerUid,
    })) as unknown as Product | null;

    if (!existing) {
      res.status(404).json({ error: 'Product not found in this store.' });
      return true;
    }

    const normalizedSku = v.sku.trim().toUpperCase();
    if (normalizedSku !== existing.sku.toUpperCase()) {
      const dup = await productsCol.findOne({
        storeId,
        sku: normalizedSku,
        id: { $ne: productId },
      });
      if (dup) {
        res.status(409).json({ error: `SKU "${normalizedSku}" already exists in this store.` });
        return true;
      }
    }

    const nextBatches =
      existing.batches.length <= 1
        ? [
            {
              id: existing.batches[0]?.id ?? `${existing.id}-b1`,
              productId: existing.id,
              quantity: v.quantity,
              purchaseDate: existing.batches[0]?.purchaseDate ?? existing.createdAt,
              expiryDate: v.isPerishable ? v.expiryDate : null,
              costPrice: v.costPrice,
              sellingPrice: v.sellingPrice,
              supplier: v.supplier,
            },
          ]
        : existing.batches;

    await productsCol.updateOne(
      { id: productId, storeId, ownerUid },
      {
        $set: {
          ...v,
          sku: normalizedSku,
          batches: nextBatches,
          updatedAt: now,
        },
      },
    );

    const updated = await productsCol.findOne({ id: productId, storeId, ownerUid });
    res.status(200).json({ product: updated });
    return true;
  }

  if (action === 'archive-product' || action === 'delete-product') {
    const productId = typeof body.productId === 'string' ? body.productId : '';
    if (!productId) {
      res.status(400).json({ error: 'productId is required.' });
      return true;
    }
    if (action === 'archive-product') {
      const upd = await productsCol.updateOne(
        { id: productId, storeId, ownerUid },
        { $set: { archived: true, updatedAt: now } },
      );
      if (upd.matchedCount === 0) {
        res.status(404).json({ error: 'Product not found.' });
        return true;
      }
      res.status(200).json({ ok: true, archived: true });
      return true;
    }

    const del = await productsCol.deleteOne({ id: productId, storeId, ownerUid });
    if (del.deletedCount === 0) {
      res.status(404).json({ error: 'Product not found.' });
      return true;
    }
    await writeAuditLog(db, {
      storeId,
      ownerUid,
      action: 'PRODUCT_DELETED',
      resourceType: 'product',
      resourceId: productId,
      details: `Deleted product ${productId}`,
    });
    res.status(200).json({ ok: true, deleted: true });
    return true;
  }

  if (action === 'stock-action') {
    const p = parseSchema(res, stockActionSchema, body, 'Invalid stock action.');
    if (!p) return true;
    const target = (await productsCol.findOne({
      id: p.productId,
      storeId,
      ownerUid,
    })) as unknown as (Product & { updatedAt?: string }) | null;

    if (!target) {
      res.status(404).json({ error: 'Product not found in this store.' });
      return true;
    }

    const result =
      p.mode === 'restock'
        ? addStockBatch(target, p.qty, p.date, {
            expiryDate: p.expiryDate,
            supplier: p.supplier,
            reason: p.reason,
          })
        : p.mode === 'sale'
          ? applyFefoSale(target, p.qty, p.date, {
              isClearance: p.isClearance,
              reason: p.reason,
              referenceDate: today,
            })
          : applyDamagedOrExpiredWriteOff(
              target,
              p.qty,
              p.date,
              p.mode === 'expired_writeoff' ? 'EXPIRED_WRITEOFF' : 'DAMAGED',
              p.reason,
            );

    if (result.error) {
      res.status(400).json({ error: result.error });
      return true;
    }

    const upd = await productsCol.updateOne(
      { id: target.id, storeId, ownerUid, quantity: target.quantity },
      {
        $set: {
          quantity: result.product.quantity,
          batches: result.product.batches,
          salesHistory: result.product.salesHistory,
          lastSaleDate: result.product.lastSaleDate,
          updatedAt: now,
        },
      },
    );

    if (upd.modifiedCount === 0) {
      res.status(409).json({ error: 'Concurrent stock update detected. Please retry.' });
      return true;
    }

    const tenantMovements = result.movements.map((m) => ({
      ...m,
      storeId,
      ownerUid,
    }));
    if (tenantMovements.length > 0) {
      await movementsCol.insertMany(tenantMovements as never[]);
    }

    res.status(200).json({ product: result.product, movements: tenantMovements });
    return true;
  }

  if (action === 'import-csv') {
    const items = Array.isArray(body.products) ? body.products : [];
    if (items.length === 0 || items.length > 500) {
      res.status(400).json({ error: 'Provide between 1 and 500 products to import.' });
      return true;
    }

    const inserted: Product[] = [];
    for (const rawItem of items) {
      const parsedItem = productSchema.safeParse(rawItem);
      if (!parsedItem.success) continue;
      const prod = parsedItem.data;
      const normalizedSku = prod.sku.trim().toUpperCase();
      const exists = await productsCol.findOne({
        $or: [
          { storeId, sku: normalizedSku },
          { _id: prod.id as never },
        ],
      });
      if (exists) continue;
      const doc = {
        ...prod,
        _id: prod.id,
        sku: normalizedSku,
        storeId,
        ownerUid,
        isDemo: false,
        archived: false,
        updatedAt: now,
      };
      await productsCol.insertOne(doc as never);
      inserted.push(doc);
    }

    res.status(201).json({ importedCount: inserted.length, products: inserted });
    return true;
  }

  if (action === 'save-campaign') {
    const parsedCamp = parseSchema(res, campaignSchema, body, 'Invalid campaign record.');
    if (!parsedCamp) return true;
    const doc = {
      ...parsedCamp.campaign,
      storeId,
      ownerUid,
    };
    await campaignsCol.insertOne(doc as never);
    res.status(201).json({ campaign: doc });
    return true;
  }

  return false;
}
