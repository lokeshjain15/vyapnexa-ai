import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Db } from 'mongodb';
import { authenticateSaasRequest, getQueryParam, requireStoreOwnership } from '../server/authMiddleware.js';
import { handleInventoryAction } from '../server/controllers/inventoryActions.js';
import type { TokenVerifier } from '../server/firebaseAdmin.js';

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
    const [products, movements, campaigns] = await Promise.all([
      db.collection('products')
        .find({ storeId: rawStoreId, ownerUid: user.uid, archived: { $ne: true } })
        .sort({ createdAt: -1 })
        .toArray(),
      db.collection('inventoryMovements')
        .find({ storeId: rawStoreId, ownerUid: user.uid })
        .sort({ timestamp: -1 })
        .limit(200)
        .toArray(),
      db.collection('campaigns')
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
    const action = typeof body.action === 'string' ? body.action : '';
    if (await handleInventoryAction(res, { db, storeId: rawStoreId, ownerUid: user.uid }, action, body)) {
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
