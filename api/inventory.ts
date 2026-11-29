import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Db } from 'mongodb';
import { z } from 'zod';
import {
  addStockBatch,
  applyDamagedOrExpiredWriteOff,
  applyFefoSale,
} from '../src/domain/batchEngine.js';
import { getTodayISO } from '../src/domain/dateUtils.js';
import type { Product } from '../src/domain/types.js';
import { isoDateSchema, productFormSchema, productSchema } from '../src/domain/validation.js';
import { authenticateSaasRequest, requireStoreOwnership } from '../server/authMiddleware.js';
import { writeAuditLog } from '../server/db.js';
import type { TokenVerifier } from '../server/firebaseAdmin.js';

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

export interface InventoryRouteDeps {
  verifyToken?: TokenVerifier;
  db?: Db;
}

export async function handleInventoryRoute(
  req: VercelRequest,
  res: VercelResponse,
  deps: InventoryRouteDeps = {},
): Promise<void> {
  const ctx = await authenticateSaasRequest(req, res, {
    requireVerifiedEmail: true,
    rateLimit: { bucket: 'inventory', limit: 120, windowMs: 60_000 },
    verifyToken: deps.verifyToken,
    db: deps.db,
  });
  if (!ctx) return;

  const { user, db } = ctx;
  const rawStoreId = Array.isArray(req.query.storeId) ? req.query.storeId[0] : req.query.storeId;
  if (!rawStoreId) {
    res.status(400).json({ error: 'storeId query parameter is required.' });
    return;
  }

  const ownership = await requireStoreOwnership(db, rawStoreId, user.uid);
  if (!ownership.ok) {
    res.status(ownership.status).json({ error: ownership.error });
    return;
  }

  const productsCol = db.collection('products');
  const movementsCol = db.collection('inventoryMovements');
  const campaignsCol = db.collection('campaigns');

  if (req.method === 'GET') {
    const [products, movements, campaigns] = await Promise.all([
      productsCol
        .find({ storeId: rawStoreId, ownerUid: user.uid, archived: { $ne: true } })
        .sort({ createdAt: -1 })
        .toArray(),
      movementsCol
        .find({ storeId: rawStoreId, ownerUid: user.uid })
        .sort({ timestamp: -1 })
        .limit(200)
        .toArray(),
      campaignsCol
        .find({ storeId: rawStoreId, ownerUid: user.uid })
        .sort({ createdAt: -1 })
        .limit(50)
        .toArray(),
    ]);

    res.status(200).json({ products, movements, campaigns });
    return;
  }

  if (req.method === 'POST') {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const action = body.action;
    const today = getTodayISO();
    const now = new Date().toISOString();

    if (action === 'create-product') {
      const parsed = productFormSchema.safeParse(body.product);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid product.' });
        return;
      }
      const v = parsed.data;
      const id = `prod-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const normalizedSku = v.sku.trim().toUpperCase();

      const existingSku = await productsCol.findOne({
        storeId: rawStoreId,
        sku: normalizedSku,
      });
      if (existingSku) {
        res.status(409).json({ error: `SKU "${normalizedSku}" already exists in this store.` });
        return;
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
        storeId: rawStoreId,
        ownerUid: user.uid,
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
        storeId: rawStoreId,
        ownerUid: user.uid,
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
        storeId: rawStoreId,
        ownerUid: user.uid,
        action: 'PRODUCT_CREATED',
        resourceType: 'product',
        resourceId: id,
        details: `Created ${v.name} (${normalizedSku})`,
      });

      res.status(201).json({ product: productDoc, movement });
      return;
    }

    if (action === 'update-product') {
      const productId = typeof body.productId === 'string' ? body.productId : '';
      const parsed = productFormSchema.safeParse(body.product);
      if (!productId || !parsed.success) {
        res.status(400).json({ error: 'Invalid product update payload.' });
        return;
      }

      const existing = (await productsCol.findOne({
        id: productId,
        storeId: rawStoreId,
        ownerUid: user.uid,
      })) as unknown as Product | null;

      if (!existing) {
        res.status(404).json({ error: 'Product not found in this store.' });
        return;
      }

      const v = parsed.data;
      const normalizedSku = v.sku.trim().toUpperCase();
      if (normalizedSku !== existing.sku.toUpperCase()) {
        const dup = await productsCol.findOne({
          storeId: rawStoreId,
          sku: normalizedSku,
          id: { $ne: productId },
        });
        if (dup) {
          res.status(409).json({ error: `SKU "${normalizedSku}" already exists in this store.` });
          return;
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
        { id: productId, storeId: rawStoreId, ownerUid: user.uid },
        {
          $set: {
            ...v,
            sku: normalizedSku,
            batches: nextBatches,
            updatedAt: now,
          },
        },
      );

      const updated = await productsCol.findOne({ id: productId, storeId: rawStoreId, ownerUid: user.uid });
      res.status(200).json({ product: updated });
      return;
    }

    if (action === 'archive-product' || action === 'delete-product') {
      const productId = typeof body.productId === 'string' ? body.productId : '';
      if (!productId) {
        res.status(400).json({ error: 'productId is required.' });
        return;
      }
      if (action === 'archive-product') {
        const upd = await productsCol.updateOne(
          { id: productId, storeId: rawStoreId, ownerUid: user.uid },
          { $set: { archived: true, updatedAt: now } },
        );
        if (upd.matchedCount === 0) {
          res.status(404).json({ error: 'Product not found.' });
          return;
        }
        res.status(200).json({ ok: true, archived: true });
        return;
      }

      const del = await productsCol.deleteOne({ id: productId, storeId: rawStoreId, ownerUid: user.uid });
      if (del.deletedCount === 0) {
        res.status(404).json({ error: 'Product not found.' });
        return;
      }
      await writeAuditLog(db, {
        storeId: rawStoreId,
        ownerUid: user.uid,
        action: 'PRODUCT_DELETED',
        resourceType: 'product',
        resourceId: productId,
        details: `Deleted product ${productId}`,
      });
      res.status(200).json({ ok: true, deleted: true });
      return;
    }

    if (action === 'stock-action') {
      const parsed = stockActionSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid stock action.' });
        return;
      }
      const p = parsed.data;
      const target = (await productsCol.findOne({
        id: p.productId,
        storeId: rawStoreId,
        ownerUid: user.uid,
      })) as unknown as (Product & { updatedAt?: string }) | null;

      if (!target) {
        res.status(404).json({ error: 'Product not found in this store.' });
        return;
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
        return;
      }

      // Atomic guard on current quantity to prevent concurrent race conditions
      const upd = await productsCol.updateOne(
        { id: target.id, storeId: rawStoreId, ownerUid: user.uid, quantity: target.quantity },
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
        return;
      }

      const tenantMovements = result.movements.map((m) => ({
        ...m,
        storeId: rawStoreId,
        ownerUid: user.uid,
      }));
      if (tenantMovements.length > 0) {
        await movementsCol.insertMany(tenantMovements as never[]);
      }

      res.status(200).json({ product: result.product, movements: tenantMovements });
      return;
    }

    if (action === 'import-csv') {
      const items = Array.isArray(body.products) ? body.products : [];
      if (items.length === 0 || items.length > 500) {
        res.status(400).json({ error: 'Provide between 1 and 500 products to import.' });
        return;
      }

      const inserted: Product[] = [];
      for (const rawItem of items) {
        const parsedItem = productSchema.safeParse(rawItem);
        if (!parsedItem.success) continue;
        const prod = parsedItem.data;
        const normalizedSku = prod.sku.trim().toUpperCase();
        const exists = await productsCol.findOne({
          $or: [
            { storeId: rawStoreId, sku: normalizedSku },
            { _id: prod.id as never },
          ],
        });
        if (exists) continue;
        const doc = {
          ...prod,
          _id: prod.id,
          sku: normalizedSku,
          storeId: rawStoreId,
          ownerUid: user.uid,
          isDemo: false,
          archived: false,
          updatedAt: now,
        };
        await productsCol.insertOne(doc as never);
        inserted.push(doc);
      }

      res.status(201).json({ importedCount: inserted.length, products: inserted });
      return;
    }

    if (action === 'save-campaign') {
      const parsedCamp = campaignSchema.safeParse(body);
      if (!parsedCamp.success) {
        res.status(400).json({ error: 'Invalid campaign record.' });
        return;
      }
      const doc = {
        ...parsedCamp.data.campaign,
        storeId: rawStoreId,
        ownerUid: user.uid,
      };
      await campaignsCol.insertOne(doc as never);
      res.status(201).json({ campaign: doc });
      return;
    }

    res.status(400).json({ error: 'Unsupported inventory action.' });
    return;
  }

  res.status(405).json({ error: 'Method not allowed. Use GET or POST.' });
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    await handleInventoryRoute(req, res);
  } catch (err) {
    console.error('[api/inventory] Unhandled error:', err instanceof Error ? err.message : 'Unknown error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to save inventory change. Please retry.' });
    }
  }
}
