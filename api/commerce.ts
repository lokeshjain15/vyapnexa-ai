import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Db } from 'mongodb';
import { authenticateSaasRequest, getQueryParam, requireStoreOwnership } from '../server/authMiddleware.js';
import { handleCommerceEntityAction } from '../server/controllers/commerceEntities.js';
import { handleCommerceOrderAction } from '../server/controllers/commerceOrders.js';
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
  const rawStoreId = getQueryParam(req, 'storeId');
  if (!rawStoreId) {
    res.status(400).json({ error: 'storeId query parameter is required.' });
    return;
  }

  const ownership = await requireStoreOwnership(db, rawStoreId, user.uid);
  if (!ownership.ok) {
    res.status(ownership.status).json({ error: ownership.error });
    return;
  }

  if (req.method === 'GET') {
    const resource = typeof req.query.resource === 'string' ? req.query.resource : 'all';
    const filter = { storeId: rawStoreId, ownerUid: user.uid };
    const suppliersCol = db.collection('suppliers');
    const customersCol = db.collection('customers');
    const posCol = db.collection('purchaseOrders');
    const sosCol = db.collection('salesOrders');
    const expensesCol = db.collection('expenses');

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
    const action = typeof body.action === 'string' ? body.action : '';
    const now = new Date().toISOString();
    const baseCtx = { db, storeId: rawStoreId, ownerUid: user.uid, now };

    if (await handleCommerceEntityAction(res, baseCtx, action, body)) return;

    const invoicePrefix =
      typeof ownership.store.invoicePrefix === 'string' ? ownership.store.invoicePrefix : 'INV';
    if (await handleCommerceOrderAction(res, { ...baseCtx, invoicePrefix }, action, body)) return;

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
