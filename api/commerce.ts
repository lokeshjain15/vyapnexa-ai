import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Db } from 'mongodb';
import { addStockBatch, applyFefoSale } from '../src/domain/batchEngine.js';
import { getTodayISO } from '../src/domain/dateUtils.js';
import {
  customerInputSchema,
  expenseInputSchema,
  purchaseOrderInputSchema,
  receivePoSchema,
  salesOrderInputSchema,
  supplierInputSchema,
  type PurchaseOrder,
  type SalesOrder,
  type SalesOrderItem,
} from '../src/domain/saasTypes.js';
import type { Product } from '../src/domain/types.js';
import { authenticateSaasRequest, requireStoreOwnership } from '../server/authMiddleware.js';
import { writeAuditLog } from '../server/db.js';
import type { TokenVerifier } from '../server/firebaseAdmin.js';

export interface CommerceRouteDeps {
  verifyToken?: TokenVerifier;
  db?: Db;
}

export async function handleCommerceRoute(
  req: VercelRequest,
  res: VercelResponse,
  deps: CommerceRouteDeps = {},
): Promise<void> {
  const ctx = await authenticateSaasRequest(req, res, {
    requireVerifiedEmail: true,
    rateLimit: { bucket: 'commerce', limit: 120, windowMs: 60_000 },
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

  const suppliersCol = db.collection('suppliers');
  const customersCol = db.collection('customers');
  const posCol = db.collection('purchaseOrders');
  const sosCol = db.collection('salesOrders');
  const expensesCol = db.collection('expenses');
  const productsCol = db.collection('products');
  const movementsCol = db.collection('inventoryMovements');

  if (req.method === 'GET') {
    const resource = typeof req.query.resource === 'string' ? req.query.resource : 'all';
    const filter = { storeId: rawStoreId, ownerUid: user.uid };

    if (resource === 'suppliers') {
      const suppliers = await suppliersCol.find({ ...filter, archived: { $ne: true } }).sort({ createdAt: -1 }).toArray();
      res.status(200).json({ suppliers });
      return;
    }
    if (resource === 'customers') {
      const customers = await customersCol.find({ ...filter, archived: { $ne: true } }).sort({ createdAt: -1 }).toArray();
      res.status(200).json({ customers });
      return;
    }
    if (resource === 'purchaseOrders') {
      const purchaseOrders = await posCol.find(filter).sort({ createdAt: -1 }).limit(150).toArray();
      res.status(200).json({ purchaseOrders });
      return;
    }
    if (resource === 'salesOrders') {
      const salesOrders = await sosCol.find(filter).sort({ createdAt: -1 }).limit(150).toArray();
      res.status(200).json({ salesOrders });
      return;
    }
    if (resource === 'expenses') {
      const expenses = await expensesCol.find({ ...filter, archived: { $ne: true } }).sort({ date: -1 }).limit(200).toArray();
      res.status(200).json({ expenses });
      return;
    }

    const [suppliers, customers, purchaseOrders, salesOrders, expenses] = await Promise.all([
      suppliersCol.find({ ...filter, archived: { $ne: true } }).sort({ createdAt: -1 }).toArray(),
      customersCol.find({ ...filter, archived: { $ne: true } }).sort({ createdAt: -1 }).toArray(),
      posCol.find(filter).sort({ createdAt: -1 }).limit(150).toArray(),
      sosCol.find(filter).sort({ createdAt: -1 }).limit(150).toArray(),
      expensesCol.find({ ...filter, archived: { $ne: true } }).sort({ date: -1 }).limit(200).toArray(),
    ]);
    res.status(200).json({ suppliers, customers, purchaseOrders, salesOrders, expenses });
    return;
  }

  if (req.method === 'POST') {
    const body = (req.body ?? {}) as Record<string, unknown>;
    const action = body.action;
    const now = new Date().toISOString();
    const today = getTodayISO();

    // ── Suppliers ────────────────────────────────────────────────
    if (action === 'upsert-supplier') {
      const parsed = supplierInputSchema.safeParse(body.supplier);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid supplier.' });
        return;
      }
      const existingId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : null;
      if (existingId) {
        const upd = await suppliersCol.updateOne(
          { id: existingId, storeId: rawStoreId, ownerUid: user.uid },
          { $set: { ...parsed.data, updatedAt: now } },
        );
        if (upd.matchedCount === 0) {
          res.status(404).json({ error: 'Supplier not found.' });
          return;
        }
        const doc = await suppliersCol.findOne({ id: existingId, storeId: rawStoreId });
        res.status(200).json({ supplier: doc });
        return;
      }
      const id = `sup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const doc = {
        _id: id,
        id,
        storeId: rawStoreId,
        ownerUid: user.uid,
        ...parsed.data,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      await suppliersCol.insertOne(doc as never);
      res.status(201).json({ supplier: doc });
      return;
    }

    if (action === 'archive-supplier') {
      const id = typeof body.id === 'string' ? body.id : '';
      if (!id) {
        res.status(400).json({ error: 'Supplier id is required.' });
        return;
      }
      await suppliersCol.updateOne(
        { id, storeId: rawStoreId, ownerUid: user.uid },
        { $set: { archived: true, updatedAt: now } },
      );
      res.status(200).json({ ok: true });
      return;
    }

    // ── Customers ────────────────────────────────────────────────
    if (action === 'upsert-customer') {
      const parsed = customerInputSchema.safeParse(body.customer);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid customer.' });
        return;
      }
      const existingId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : null;
      if (existingId) {
        const upd = await customersCol.updateOne(
          { id: existingId, storeId: rawStoreId, ownerUid: user.uid },
          { $set: { ...parsed.data, updatedAt: now } },
        );
        if (upd.matchedCount === 0) {
          res.status(404).json({ error: 'Customer not found.' });
          return;
        }
        const doc = await customersCol.findOne({ id: existingId, storeId: rawStoreId });
        res.status(200).json({ customer: doc });
        return;
      }
      const id = `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const doc = {
        _id: id,
        id,
        storeId: rawStoreId,
        ownerUid: user.uid,
        ...parsed.data,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      await customersCol.insertOne(doc as never);
      res.status(201).json({ customer: doc });
      return;
    }

    if (action === 'archive-customer') {
      const id = typeof body.id === 'string' ? body.id : '';
      await customersCol.updateOne(
        { id, storeId: rawStoreId, ownerUid: user.uid },
        { $set: { archived: true, updatedAt: now } },
      );
      res.status(200).json({ ok: true });
      return;
    }

    // ── Purchase Orders ──────────────────────────────────────────
    if (action === 'create-po') {
      const parsed = purchaseOrderInputSchema.safeParse(body.po);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid purchase order.' });
        return;
      }
      const v = parsed.data;
      const supplier = (await suppliersCol.findOne({
        id: v.supplierId,
        storeId: rawStoreId,
        ownerUid: user.uid,
      })) as unknown as { name?: string } | null;

      if (!supplier) {
        res.status(404).json({ error: 'Selected supplier not found in this store.' });
        return;
      }

      const resolvedItems: PurchaseOrder['items'] = [];
      let subtotal = 0;
      for (const item of v.items) {
        const prod = (await productsCol.findOne({
          id: item.productId,
          storeId: rawStoreId,
          ownerUid: user.uid,
        })) as unknown as Product | null;
        if (!prod) {
          res.status(404).json({ error: `Product ${item.productId} not found.` });
          return;
        }
        subtotal += item.orderedQty * item.unitCost;
        resolvedItems.push({
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          orderedQty: item.orderedQty,
          receivedQty: 0,
          unitCost: item.unitCost,
          expiryDate: item.expiryDate ?? null,
        });
      }

      subtotal = Math.round(subtotal * 100) / 100;
      const totalAmount = Math.max(0, Math.round((subtotal - v.discountAmount + v.taxAmount) * 100) / 100);
      const paidAmount = Math.min(totalAmount, v.paidAmount);
      const outstandingAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);

      const id = `po-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const poNumber = `PO-${Date.now().toString().slice(-6)}`;

      const poDoc: PurchaseOrder & { _id: string } = {
        _id: id,
        id,
        poNumber,
        storeId: rawStoreId,
        ownerUid: user.uid,
        supplierId: v.supplierId,
        supplierName: supplier.name ?? 'Supplier',
        status: v.status,
        items: resolvedItems,
        subtotal,
        taxAmount: v.taxAmount,
        discountAmount: v.discountAmount,
        totalAmount,
        paidAmount,
        outstandingAmount,
        expectedDeliveryDate: v.expectedDeliveryDate,
        notes: v.notes,
        receiptKeys: [],
        createdAt: now,
        updatedAt: now,
      };

      await posCol.insertOne(poDoc as never);
      await writeAuditLog(db, {
        storeId: rawStoreId,
        ownerUid: user.uid,
        action: 'PO_CREATED',
        resourceType: 'purchaseOrder',
        resourceId: id,
        details: `Created ${poNumber} (${v.status})`,
      });
      res.status(201).json({ purchaseOrder: poDoc });
      return;
    }

    if (action === 'receive-po') {
      const parsed = receivePoSchema.safeParse(body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid receipt payload.' });
        return;
      }
      const { poId, idempotencyKey, receipts } = parsed.data;
      const po = (await posCol.findOne({
        id: poId,
        storeId: rawStoreId,
        ownerUid: user.uid,
      })) as unknown as PurchaseOrder | null;

      if (!po) {
        res.status(404).json({ error: 'Purchase order not found.' });
        return;
      }
      if (po.status === 'Cancelled' || po.status === 'Received') {
        res.status(400).json({ error: `Cannot receive stock for a ${po.status} purchase order.` });
        return;
      }
      if (po.receiptKeys.includes(idempotencyKey)) {
        res.status(409).json({ error: 'Duplicate receipt prevented (already processed).' });
        return;
      }

      const updatedItems = [...po.items];
      const createdMovements = [];
      for (const rec of receipts) {
        const idx = updatedItems.findIndex((i) => i.productId === rec.productId);
        if (idx === -1) {
          res.status(400).json({ error: `Product ${rec.productId} is not in this purchase order.` });
          return;
        }
        const item = updatedItems[idx]!;
        const remaining = item.orderedQty - item.receivedQty;
        if (rec.receivedQty > remaining) {
          res.status(400).json({
            error: `Cannot receive ${rec.receivedQty} of ${item.productName}; only ${remaining} remaining.`,
          });
          return;
        }

        const prod = (await productsCol.findOne({
          id: item.productId,
          storeId: rawStoreId,
          ownerUid: user.uid,
        })) as unknown as Product | null;
        if (!prod) {
          res.status(404).json({ error: `Product ${item.productName} no longer exists.` });
          return;
        }

        const batchResult = addStockBatch(prod, rec.receivedQty, today, {
          expiryDate: rec.expiryDate ?? item.expiryDate ?? prod.expiryDate,
          supplier: po.supplierName,
          reason: `PO Receipt ${po.poNumber}`,
          costPrice: item.unitCost,
        });
        if (batchResult.error) {
          res.status(400).json({ error: batchResult.error });
          return;
        }

        await productsCol.updateOne(
          { id: prod.id, storeId: rawStoreId, ownerUid: user.uid },
          {
            $set: {
              quantity: batchResult.product.quantity,
              batches: batchResult.product.batches,
              updatedAt: now,
            },
          },
        );

        for (const m of batchResult.movements) {
          createdMovements.push({ ...m, storeId: rawStoreId, ownerUid: user.uid });
        }

        updatedItems[idx] = {
          ...item,
          receivedQty: item.receivedQty + rec.receivedQty,
        };
      }

      if (createdMovements.length > 0) {
        await movementsCol.insertMany(createdMovements as never[]);
      }

      const allReceived = updatedItems.every((i) => i.receivedQty >= i.orderedQty);
      const nextStatus: PurchaseOrder['status'] = allReceived ? 'Received' : 'Partially Received';

      await posCol.updateOne(
        { id: poId, storeId: rawStoreId, ownerUid: user.uid },
        {
          $set: {
            items: updatedItems,
            status: nextStatus,
            updatedAt: now,
          },
          $push: { receiptKeys: idempotencyKey as never },
        },
      );

      const updatedPo = await posCol.findOne({ id: poId, storeId: rawStoreId });
      res.status(200).json({ purchaseOrder: updatedPo, movements: createdMovements });
      return;
    }

    if (action === 'update-po-status') {
      const poId = typeof body.poId === 'string' ? body.poId : '';
      const nextStatus = body.status === 'Cancelled' || body.status === 'Ordered' ? body.status : null;
      if (!poId || !nextStatus) {
        res.status(400).json({ error: 'Invalid poId or status.' });
        return;
      }
      const po = (await posCol.findOne({ id: poId, storeId: rawStoreId, ownerUid: user.uid })) as unknown as PurchaseOrder | null;
      if (!po) {
        res.status(404).json({ error: 'Purchase order not found.' });
        return;
      }
      if (nextStatus === 'Cancelled' && (po.status === 'Received' || po.status === 'Partially Received')) {
        res.status(400).json({ error: 'Cannot cancel a purchase order that has already received stock.' });
        return;
      }
      await posCol.updateOne(
        { id: poId, storeId: rawStoreId, ownerUid: user.uid },
        { $set: { status: nextStatus, updatedAt: now } },
      );
      const updated = await posCol.findOne({ id: poId, storeId: rawStoreId });
      res.status(200).json({ purchaseOrder: updated });
      return;
    }

    // ── Sales Orders ─────────────────────────────────────────────
    if (action === 'create-so') {
      const parsed = salesOrderInputSchema.safeParse(body.so);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid sales order.' });
        return;
      }
      const v = parsed.data;
      if (v.completeImmediately && v.idempotencyKey) {
        const dup = await sosCol.findOne({
          storeId: rawStoreId,
          completionIdempotencyKey: v.idempotencyKey,
        });
        if (dup) {
          res.status(409).json({ error: 'Duplicate sale completion prevented.' });
          return;
        }
      }

      const resolvedItems: SalesOrderItem[] = [];
      let subtotal = 0;
      let totalCost = 0;
      const productUpdates: Array<{
        productId: string;
        prevQty: number;
        updatedProduct: Product;
        movements: unknown[];
      }> = [];

      for (const item of v.items) {
        const prod = (await productsCol.findOne({
          id: item.productId,
          storeId: rawStoreId,
          ownerUid: user.uid,
        })) as unknown as Product | null;
        if (!prod) {
          res.status(404).json({ error: `Product ${item.productId} not found.` });
          return;
        }

        const effectiveUnitPrice =
          Math.round(prod.sellingPrice * (1 - item.discountPct / 100) * 100) / 100;
        const lineTotal = Math.round(effectiveUnitPrice * item.quantity * 100) / 100;
        subtotal += lineTotal;

        if (v.completeImmediately) {
          const fefo = applyFefoSale(prod, item.quantity, today, {
            isClearance: item.discountPct > 0,
            reason: `Sales Order`,
            referenceDate: today,
          });
          if (fefo.error) {
            res.status(400).json({ error: `${prod.name}: ${fefo.error}` });
            return;
          }
          const cogs = fefo.movements.reduce((acc, m) => acc + Math.abs(m.costImpact ?? 0), 0);
          totalCost += cogs;
          productUpdates.push({
            productId: prod.id,
            prevQty: prod.quantity,
            updatedProduct: fefo.product,
            movements: fefo.movements.map((m) => ({ ...m, storeId: rawStoreId, ownerUid: user.uid })),
          });
        } else {
          totalCost += prod.costPrice * item.quantity;
        }

        resolvedItems.push({
          productId: prod.id,
          productName: prod.name,
          sku: prod.sku,
          quantity: item.quantity,
          unitPrice: prod.sellingPrice,
          discountPct: item.discountPct,
          costPrice: prod.costPrice,
          lineTotal,
        });
      }

      // Apply atomic product deductions
      const allMovements: unknown[] = [];
      for (const pu of productUpdates) {
        const upd = await productsCol.updateOne(
          { id: pu.productId, storeId: rawStoreId, ownerUid: user.uid, quantity: pu.prevQty },
          {
            $set: {
              quantity: pu.updatedProduct.quantity,
              batches: pu.updatedProduct.batches,
              salesHistory: pu.updatedProduct.salesHistory,
              lastSaleDate: pu.updatedProduct.lastSaleDate,
              updatedAt: now,
            },
          },
        );
        if (upd.modifiedCount === 0) {
          res.status(409).json({ error: 'Concurrent stock change detected. Please retry order.' });
          return;
        }
        allMovements.push(...pu.movements);
      }

      if (allMovements.length > 0) {
        await movementsCol.insertMany(allMovements as never[]);
      }

      subtotal = Math.round(subtotal * 100) / 100;
      totalCost = Math.round(totalCost * 100) / 100;
      const totalAmount = Math.max(0, Math.round((subtotal - v.discountAmount + v.taxAmount) * 100) / 100);
      const grossProfit = Math.round((totalAmount - v.taxAmount - totalCost) * 100) / 100;
      const paidAmount = Math.min(totalAmount, v.paidAmount);
      const outstandingAmount = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);

      const prefix = typeof ownership.store.invoicePrefix === 'string' ? ownership.store.invoicePrefix : 'INV';
      const id = `so-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const invoiceNumber = `${prefix}-${Date.now().toString().slice(-6)}`;

      const soDoc: SalesOrder & { _id: string } = {
        _id: id,
        id,
        invoiceNumber,
        storeId: rawStoreId,
        ownerUid: user.uid,
        customerId: v.customerId,
        customerName: v.customerName,
        status: v.completeImmediately ? 'Completed' : 'Confirmed',
        paymentMethod: v.paymentMethod,
        items: resolvedItems,
        subtotal,
        discountAmount: v.discountAmount,
        taxAmount: v.taxAmount,
        totalAmount,
        totalCost,
        grossProfit,
        paidAmount,
        outstandingAmount,
        notes: v.notes,
        completionIdempotencyKey: v.completeImmediately ? (v.idempotencyKey ?? id) : null,
        createdAt: now,
        updatedAt: now,
      };

      await sosCol.insertOne(soDoc as never);
      await writeAuditLog(db, {
        storeId: rawStoreId,
        ownerUid: user.uid,
        action: 'SALES_ORDER_CREATED',
        resourceType: 'salesOrder',
        resourceId: id,
        details: `${invoiceNumber} (${soDoc.status}) total ${totalAmount}`,
      });

      res.status(201).json({ salesOrder: soDoc, movements: allMovements });
      return;
    }

    if (action === 'refund-so') {
      const soId = typeof body.soId === 'string' ? body.soId : '';
      const so = (await sosCol.findOne({ id: soId, storeId: rawStoreId, ownerUid: user.uid })) as unknown as SalesOrder | null;
      if (!so) {
        res.status(404).json({ error: 'Sales order not found.' });
        return;
      }
      if (so.status !== 'Completed') {
        res.status(400).json({ error: 'Only completed orders can be refunded.' });
        return;
      }

      // Restore stock as return batches for auditability
      for (const item of so.items) {
        const prod = (await productsCol.findOne({ id: item.productId, storeId: rawStoreId, ownerUid: user.uid })) as unknown as Product | null;
        if (!prod) continue;
        const restored = addStockBatch(prod, item.quantity, today, {
          expiryDate: prod.expiryDate,
          reason: `Refund ${so.invoiceNumber}`,
          costPrice: item.costPrice,
        });
        if (!restored.error) {
          await productsCol.updateOne(
            { id: prod.id, storeId: rawStoreId, ownerUid: user.uid },
            {
              $set: {
                quantity: restored.product.quantity,
                batches: restored.product.batches,
                updatedAt: now,
              },
            },
          );
          if (restored.movements.length > 0) {
            await movementsCol.insertMany(
              restored.movements.map((m) => ({ ...m, storeId: rawStoreId, ownerUid: user.uid })) as never[],
            );
          }
        }
      }

      await sosCol.updateOne(
        { id: soId, storeId: rawStoreId, ownerUid: user.uid },
        { $set: { status: 'Refunded', updatedAt: now } },
      );
      await writeAuditLog(db, {
        storeId: rawStoreId,
        ownerUid: user.uid,
        action: 'SALES_ORDER_REFUNDED',
        resourceType: 'salesOrder',
        resourceId: soId,
        details: `Refunded ${so.invoiceNumber} and restored inventory`,
      });
      const updated = await sosCol.findOne({ id: soId, storeId: rawStoreId });
      res.status(200).json({ salesOrder: updated });
      return;
    }

    // ── Expenses ─────────────────────────────────────────────────
    if (action === 'upsert-expense') {
      const parsed = expenseInputSchema.safeParse(body.expense);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid expense.' });
        return;
      }
      const existingId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : null;
      if (existingId) {
        const upd = await expensesCol.updateOne(
          { id: existingId, storeId: rawStoreId, ownerUid: user.uid },
          { $set: { ...parsed.data, updatedAt: now } },
        );
        if (upd.matchedCount === 0) {
          res.status(404).json({ error: 'Expense not found.' });
          return;
        }
        const doc = await expensesCol.findOne({ id: existingId, storeId: rawStoreId });
        res.status(200).json({ expense: doc });
        return;
      }
      const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const doc = {
        _id: id,
        id,
        storeId: rawStoreId,
        ownerUid: user.uid,
        ...parsed.data,
        archived: false,
        createdAt: now,
        updatedAt: now,
      };
      await expensesCol.insertOne(doc as never);
      res.status(201).json({ expense: doc });
      return;
    }

    if (action === 'archive-expense') {
      const id = typeof body.id === 'string' ? body.id : '';
      await expensesCol.updateOne(
        { id, storeId: rawStoreId, ownerUid: user.uid },
        { $set: { archived: true, updatedAt: now } },
      );
      res.status(200).json({ ok: true });
      return;
    }

    res.status(400).json({ error: 'Unsupported commerce action.' });
    return;
  }

  res.status(405).json({ error: 'Method not allowed.' });
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    await handleCommerceRoute(req, res);
  } catch (err) {
    console.error('[api/commerce] Unhandled error:', err instanceof Error ? err.message : 'Unknown error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to save commerce record. Please retry.' });
    }
  }
}
