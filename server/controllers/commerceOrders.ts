import type { VercelResponse } from '@vercel/node';
import { addStockBatch, applyFefoSale } from '../../src/domain/batchEngine.js';
import { getTodayISO } from '../../src/domain/dateUtils.js';
import {
  purchaseOrderInputSchema,
  receivePoSchema,
  salesOrderInputSchema,
  type PurchaseOrder,
  type SalesOrder,
  type SalesOrderItem,
} from '../../src/domain/saasTypes.js';
import type { Product } from '../../src/domain/types.js';
import { parseSchema } from '../authMiddleware.js';
import { writeAuditLog } from '../db.js';
import type { CommerceContext } from './commerceEntities.js';

export interface OrderContext extends CommerceContext {
  invoicePrefix: string;
}

/**
 * Handles Purchase Order (create, idempotent receive, status update) and
 * Sales Order (idempotent FEFO completion, refund) operations.
 */
export async function handleCommerceOrderAction(
  res: VercelResponse,
  ctx: OrderContext,
  action: string,
  body: Record<string, unknown>,
): Promise<boolean> {
  const { db, storeId, ownerUid, now, invoicePrefix } = ctx;
  const today = getTodayISO();
  const suppliersCol = db.collection('suppliers');
  const posCol = db.collection('purchaseOrders');
  const sosCol = db.collection('salesOrders');
  const productsCol = db.collection('products');
  const movementsCol = db.collection('inventoryMovements');

  if (action === 'create-po') {
    const v = parseSchema(res, purchaseOrderInputSchema, body.po, 'Invalid purchase order.');
    if (!v) return true;
    const supplier = (await suppliersCol.findOne({
      id: v.supplierId,
      storeId,
      ownerUid,
    })) as unknown as { name?: string } | null;

    if (!supplier) {
      res.status(404).json({ error: 'Selected supplier not found in this store.' });
      return true;
    }

    const resolvedItems: PurchaseOrder['items'] = [];
    let subtotal = 0;
    for (const item of v.items) {
      const prod = (await productsCol.findOne({
        id: item.productId,
        storeId,
        ownerUid,
      })) as unknown as Product | null;
      if (!prod) {
        res.status(404).json({ error: `Product ${item.productId} not found.` });
        return true;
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
      storeId,
      ownerUid,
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
      storeId,
      ownerUid,
      action: 'PO_CREATED',
      resourceType: 'purchaseOrder',
      resourceId: id,
      details: `Created ${poNumber} (${v.status})`,
    });
    res.status(201).json({ purchaseOrder: poDoc });
    return true;
  }

  if (action === 'receive-po') {
    const receiptPayload = parseSchema(res, receivePoSchema, body, 'Invalid receipt payload.');
    if (!receiptPayload) return true;
    const { poId, idempotencyKey, receipts } = receiptPayload;
    const po = (await posCol.findOne({ id: poId, storeId, ownerUid })) as unknown as PurchaseOrder | null;

    if (!po) {
      res.status(404).json({ error: 'Purchase order not found.' });
      return true;
    }
    if (po.status === 'Cancelled' || po.status === 'Received') {
      res.status(400).json({ error: `Cannot receive stock for a ${po.status} purchase order.` });
      return true;
    }
    if (po.receiptKeys.includes(idempotencyKey)) {
      res.status(409).json({ error: 'Duplicate receipt prevented (already processed).' });
      return true;
    }

    const updatedItems = [...po.items];
    const createdMovements = [];
    for (const rec of receipts) {
      const idx = updatedItems.findIndex((i) => i.productId === rec.productId);
      if (idx === -1) {
        res.status(400).json({ error: `Product ${rec.productId} is not in this purchase order.` });
        return true;
      }
      const item = updatedItems[idx]!;
      const remaining = item.orderedQty - item.receivedQty;
      if (rec.receivedQty > remaining) {
        res.status(400).json({
          error: `Cannot receive ${rec.receivedQty} of ${item.productName}; only ${remaining} remaining.`,
        });
        return true;
      }

      const prod = (await productsCol.findOne({
        id: item.productId,
        storeId,
        ownerUid,
      })) as unknown as Product | null;
      if (!prod) {
        res.status(404).json({ error: `Product ${item.productName} no longer exists.` });
        return true;
      }

      const batchResult = addStockBatch(prod, rec.receivedQty, today, {
        expiryDate: rec.expiryDate ?? item.expiryDate ?? prod.expiryDate,
        supplier: po.supplierName,
        reason: `PO Receipt ${po.poNumber}`,
        costPrice: item.unitCost,
      });
      if (batchResult.error) {
        res.status(400).json({ error: batchResult.error });
        return true;
      }

      await productsCol.updateOne(
        { id: prod.id, storeId, ownerUid },
        {
          $set: {
            quantity: batchResult.product.quantity,
            batches: batchResult.product.batches,
            updatedAt: now,
          },
        },
      );

      for (const m of batchResult.movements) {
        createdMovements.push({ ...m, storeId, ownerUid });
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
      { id: poId, storeId, ownerUid },
      {
        $set: { items: updatedItems, status: nextStatus, updatedAt: now },
        $push: { receiptKeys: idempotencyKey as never },
      },
    );

    const updatedPo = await posCol.findOne({ id: poId, storeId });
    res.status(200).json({ purchaseOrder: updatedPo, movements: createdMovements });
    return true;
  }

  if (action === 'update-po-status') {
    const poId = typeof body.poId === 'string' ? body.poId : '';
    const nextStatus = body.status === 'Cancelled' || body.status === 'Ordered' ? body.status : null;
    if (!poId || !nextStatus) {
      res.status(400).json({ error: 'Invalid poId or status.' });
      return true;
    }
    const po = (await posCol.findOne({ id: poId, storeId, ownerUid })) as unknown as PurchaseOrder | null;
    if (!po) {
      res.status(404).json({ error: 'Purchase order not found.' });
      return true;
    }
    if (nextStatus === 'Cancelled' && (po.status === 'Received' || po.status === 'Partially Received')) {
      res.status(400).json({ error: 'Cannot cancel a purchase order that has already received stock.' });
      return true;
    }
    await posCol.updateOne(
      { id: poId, storeId, ownerUid },
      { $set: { status: nextStatus, updatedAt: now } },
    );
    const updated = await posCol.findOne({ id: poId, storeId });
    res.status(200).json({ purchaseOrder: updated });
    return true;
  }

  if (action === 'create-so') {
    const v = parseSchema(res, salesOrderInputSchema, body.so, 'Invalid sales order.');
    if (!v) return true;
    if (v.completeImmediately && v.idempotencyKey) {
      const dup = await sosCol.findOne({
        storeId,
        completionIdempotencyKey: v.idempotencyKey,
      });
      if (dup) {
        res.status(409).json({ error: 'Duplicate sale completion prevented.' });
        return true;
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
        storeId,
        ownerUid,
      })) as unknown as Product | null;
      if (!prod) {
        res.status(404).json({ error: `Product ${item.productId} not found.` });
        return true;
      }

      const effectiveUnitPrice =
        Math.round(prod.sellingPrice * (1 - item.discountPct / 100) * 100) / 100;
      const lineTotal = Math.round(effectiveUnitPrice * item.quantity * 100) / 100;
      subtotal += lineTotal;

      if (v.completeImmediately) {
        const fefo = applyFefoSale(prod, item.quantity, today, {
          isClearance: item.discountPct > 0,
          reason: 'Sales Order',
          referenceDate: today,
        });
        if (fefo.error) {
          res.status(400).json({ error: `${prod.name}: ${fefo.error}` });
          return true;
        }
        const cogs = fefo.movements.reduce((acc, m) => acc + Math.abs(m.costImpact ?? 0), 0);
        totalCost += cogs;
        productUpdates.push({
          productId: prod.id,
          prevQty: prod.quantity,
          updatedProduct: fefo.product,
          movements: fefo.movements.map((m) => ({ ...m, storeId, ownerUid })),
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

    const allMovements: unknown[] = [];
    for (const pu of productUpdates) {
      const upd = await productsCol.updateOne(
        { id: pu.productId, storeId, ownerUid, quantity: pu.prevQty },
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
        return true;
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

    const id = `so-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const invoiceNumber = `${invoicePrefix}-${Date.now().toString().slice(-6)}`;

    const soDoc: SalesOrder & { _id: string } = {
      _id: id,
      id,
      invoiceNumber,
      storeId,
      ownerUid,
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
      storeId,
      ownerUid,
      action: 'SALES_ORDER_CREATED',
      resourceType: 'salesOrder',
      resourceId: id,
      details: `${invoiceNumber} (${soDoc.status}) total ${totalAmount}`,
    });

    res.status(201).json({ salesOrder: soDoc, movements: allMovements });
    return true;
  }

  if (action === 'refund-so') {
    const soId = typeof body.soId === 'string' ? body.soId : '';
    const so = (await sosCol.findOne({ id: soId, storeId, ownerUid })) as unknown as SalesOrder | null;
    if (!so) {
      res.status(404).json({ error: 'Sales order not found.' });
      return true;
    }
    if (so.status !== 'Completed') {
      res.status(400).json({ error: 'Only completed orders can be refunded.' });
      return true;
    }

    for (const item of so.items) {
      const prod = (await productsCol.findOne({
        id: item.productId,
        storeId,
        ownerUid,
      })) as unknown as Product | null;
      if (!prod) continue;
      const restored = addStockBatch(prod, item.quantity, today, {
        expiryDate: prod.expiryDate,
        reason: `Refund ${so.invoiceNumber}`,
        costPrice: item.costPrice,
      });
      if (!restored.error) {
        await productsCol.updateOne(
          { id: prod.id, storeId, ownerUid },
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
            restored.movements.map((m) => ({ ...m, storeId, ownerUid })) as never[],
          );
        }
      }
    }

    await sosCol.updateOne(
      { id: soId, storeId, ownerUid },
      { $set: { status: 'Refunded', updatedAt: now } },
    );
    await writeAuditLog(db, {
      storeId,
      ownerUid,
      action: 'SALES_ORDER_REFUNDED',
      resourceType: 'salesOrder',
      resourceId: soId,
      details: `Refunded ${so.invoiceNumber} and restored inventory`,
    });
    const updated = await sosCol.findOne({ id: soId, storeId });
    res.status(200).json({ salesOrder: updated });
    return true;
  }

  return false;
}
