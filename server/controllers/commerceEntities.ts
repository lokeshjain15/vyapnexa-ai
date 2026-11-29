import type { VercelResponse } from '@vercel/node';
import type { Db } from 'mongodb';
import {
  customerInputSchema,
  expenseInputSchema,
  supplierInputSchema,
} from '../../src/domain/saasTypes.js';
import { parseSchema } from '../authMiddleware.js';

export interface CommerceContext {
  db: Db;
  storeId: string;
  ownerUid: string;
  now: string;
}

/**
 * Handles supplier, customer, and expense upsert/archive operations for a merchant store.
 */
export async function handleCommerceEntityAction(
  res: VercelResponse,
  ctx: CommerceContext,
  action: string,
  body: Record<string, unknown>,
): Promise<boolean> {
  const { db, storeId, ownerUid, now } = ctx;
  const suppliersCol = db.collection('suppliers');
  const customersCol = db.collection('customers');
  const expensesCol = db.collection('expenses');

  if (action === 'upsert-supplier') {
    const supplierData = parseSchema(res, supplierInputSchema, body.supplier, 'Invalid supplier.');
    if (!supplierData) return true;
    const existingId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : null;
    if (existingId) {
      const upd = await suppliersCol.updateOne(
        { id: existingId, storeId, ownerUid },
        { $set: { ...supplierData, updatedAt: now } },
      );
      if (upd.matchedCount === 0) {
        res.status(404).json({ error: 'Supplier not found.' });
        return true;
      }
      const doc = await suppliersCol.findOne({ id: existingId, storeId });
      res.status(200).json({ supplier: doc });
      return true;
    }
    const id = `sup-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const doc = {
      _id: id,
      id,
      storeId,
      ownerUid,
      ...supplierData,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    await suppliersCol.insertOne(doc as never);
    res.status(201).json({ supplier: doc });
    return true;
  }

  if (action === 'archive-supplier') {
    const id = typeof body.id === 'string' ? body.id : '';
    if (!id) {
      res.status(400).json({ error: 'Supplier id is required.' });
      return true;
    }
    await suppliersCol.updateOne(
      { id, storeId, ownerUid },
      { $set: { archived: true, updatedAt: now } },
    );
    res.status(200).json({ ok: true });
    return true;
  }

  if (action === 'upsert-customer') {
    const customerData = parseSchema(res, customerInputSchema, body.customer, 'Invalid customer.');
    if (!customerData) return true;
    const existingId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : null;
    if (existingId) {
      const upd = await customersCol.updateOne(
        { id: existingId, storeId, ownerUid },
        { $set: { ...customerData, updatedAt: now } },
      );
      if (upd.matchedCount === 0) {
        res.status(404).json({ error: 'Customer not found.' });
        return true;
      }
      const doc = await customersCol.findOne({ id: existingId, storeId });
      res.status(200).json({ customer: doc });
      return true;
    }
    const id = `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const doc = {
      _id: id,
      id,
      storeId,
      ownerUid,
      ...customerData,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    await customersCol.insertOne(doc as never);
    res.status(201).json({ customer: doc });
    return true;
  }

  if (action === 'archive-customer') {
    const id = typeof body.id === 'string' ? body.id : '';
    await customersCol.updateOne(
      { id, storeId, ownerUid },
      { $set: { archived: true, updatedAt: now } },
    );
    res.status(200).json({ ok: true });
    return true;
  }

  if (action === 'upsert-expense') {
    const expenseData = parseSchema(res, expenseInputSchema, body.expense, 'Invalid expense.');
    if (!expenseData) return true;
    const existingId = typeof body.id === 'string' && body.id.trim() ? body.id.trim() : null;
    if (existingId) {
      const upd = await expensesCol.updateOne(
        { id: existingId, storeId, ownerUid },
        { $set: { ...expenseData, updatedAt: now } },
      );
      if (upd.matchedCount === 0) {
        res.status(404).json({ error: 'Expense not found.' });
        return true;
      }
      const doc = await expensesCol.findOne({ id: existingId, storeId });
      res.status(200).json({ expense: doc });
      return true;
    }
    const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const doc = {
      _id: id,
      id,
      storeId,
      ownerUid,
      ...expenseData,
      archived: false,
      createdAt: now,
      updatedAt: now,
    };
    await expensesCol.insertOne(doc as never);
    res.status(201).json({ expense: doc });
    return true;
  }

  if (action === 'archive-expense') {
    const id = typeof body.id === 'string' ? body.id : '';
    await expensesCol.updateOne(
      { id, storeId, ownerUid },
      { $set: { archived: true, updatedAt: now } },
    );
    res.status(200).json({ ok: true });
    return true;
  }

  return false;
}
