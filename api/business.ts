import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Db } from 'mongodb';
import { z } from 'zod';
import { updateBusinessSchema } from '../src/domain/saasTypes.js';
import { authenticateSaasRequest, requireStoreOwnership } from '../server/authMiddleware.js';
import { writeAuditLog } from '../server/db.js';
import type { TokenVerifier } from '../server/firebaseAdmin.js';

const putBusinessPayloadSchema = updateBusinessSchema.extend({
  expectedRev: z.number().int().min(0),
});

export interface BusinessRouteDeps {
  verifyToken?: TokenVerifier;
  db?: Db;
}

export async function handleBusinessRoute(
  req: VercelRequest,
  res: VercelResponse,
  deps: BusinessRouteDeps = {},
): Promise<void> {
  const ctx = await authenticateSaasRequest(req, res, {
    requireVerifiedEmail: true,
    rateLimit: { bucket: 'business', limit: 60, windowMs: 60_000 },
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

  if (req.method === 'GET') {
    const auditLogs = await db
      .collection('auditLogs')
      .find({ storeId: rawStoreId, ownerUid: user.uid })
      .sort({ timestamp: -1 })
      .limit(50)
      .toArray();

    res.status(200).json({
      store: { ...ownership.store, _id: undefined, tokenHash: undefined },
      auditLogs,
    });
    return;
  }

  if (req.method === 'PUT') {
    const parsed = putBusinessPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid business settings.' });
      return;
    }

    const { expectedRev, ...fields } = parsed.data;
    const currentRev = typeof ownership.store.rev === 'number' ? ownership.store.rev : 0;
    if (currentRev !== expectedRev) {
      res.status(409).json({
        error: 'Conflict: store settings were updated elsewhere. Refresh to sync.',
        currentRev,
      });
      return;
    }

    const now = new Date().toISOString();
    const nextRev = currentRev + 1;
    const updateRes = await db.collection('stores').updateOne(
      { _id: rawStoreId as never, ownerUid: user.uid, rev: currentRev },
      {
        $set: {
          ...fields,
          rev: nextRev,
          updatedAt: now,
        },
      },
    );

    if (updateRes.modifiedCount === 0) {
      res.status(409).json({ error: 'Concurrent modification detected. Please retry.' });
      return;
    }

    await writeAuditLog(db, {
      storeId: rawStoreId,
      ownerUid: user.uid,
      action: 'BUSINESS_UPDATED',
      resourceType: 'store',
      resourceId: rawStoreId,
      details: `Updated business profile & settings for ${fields.shopName}`,
    });

    const updated = await db.collection('stores').findOne({ _id: rawStoreId as never });
    res.status(200).json({
      store: updated ? { ...updated, _id: undefined, tokenHash: undefined } : null,
      rev: nextRev,
    });
    return;
  }

  res.status(405).json({ error: 'Method not allowed. Use GET or PUT.' });
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  try {
    await handleBusinessRoute(req, res);
  } catch (err) {
    console.error('[api/business] Unhandled error:', err instanceof Error ? err.message : 'Unknown error');
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to save business settings. Please retry.' });
    }
  }
}
