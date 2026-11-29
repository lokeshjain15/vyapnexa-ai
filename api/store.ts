import type { VercelRequest, VercelResponse } from '@vercel/node';
import crypto from 'node:crypto';
import { MongoClient, type Db } from 'mongodb';
import { z } from 'zod';
import { applyConfiguredMongoDns } from '../server/db.js';
import { appStateV2Schema } from '../src/data/storage.js';
import { createEmptyStoreState } from '../src/data/storage.js';
import type { AppStateV2 } from '../src/domain/types.js';

// ── Constants ──────────────────────────────────────────────────────
const MAX_BODY_BYTES = 2 * 1024 * 1024;
const DEFAULT_DB_NAME = 'vyapnexa';
const STORES_COLLECTION = 'stores';
const RATE_LIMITS_COLLECTION = 'rate_limits';

/** Rate-limit presets (requests per window). */
export const RATE_LIMITS = {
  'store-create': { limit: 5, windowMs: 3_600_000 },
  'store-read': { limit: 60, windowMs: 60_000 },
  'store-write': { limit: 30, windowMs: 60_000 },
  'promo-generate': { limit: 20, windowMs: 60_000 },
} as const;

// ── Schemas ────────────────────────────────────────────────────────
export const storeIdSchema = z
  .string()
  .trim()
  .regex(
    /^[a-zA-Z0-9_-]{2,48}$/,
    'Store ID must be 2–48 alphanumeric, hyphen, or underscore characters.',
  );

const accessTokenSchema = z
  .string()
  .regex(/^[a-fA-F0-9]{32,64}$/, 'Access token must be 32–64 hex characters.');

const putStoreBodySchema = z.object({
  storeId: storeIdSchema,
  state: appStateV2Schema,
  expectedRev: z.number().int().min(0),
});

// ── Types ──────────────────────────────────────────────────────────
interface StoreDocument {
  _id: string;
  tokenHash: string;
  state: AppStateV2;
  rev: number;
  updatedAt: string;
  createdAt: string;
}

interface RateLimitDocument {
  _id: string;
  count: number;
  windowStart: number;
  expiresAt: Date;
}

// ── Crypto Helpers ─────────────────────────────────────────────────

/** Generates a 128-bit cryptographically random access token (32 hex chars). */
export function generateAccessToken(): string {
  return crypto.randomBytes(16).toString('hex');
}

/** Generates a unique store ID (store- prefix + 16 random hex chars). */
export function generateStoreId(): string {
  return `store-${crypto.randomBytes(8).toString('hex')}`;
}

/** Returns the SHA-256 hex digest of an access token. */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Constant-time comparison of a candidate token against a stored SHA-256 hash. */
export function verifyTokenHash(
  candidateToken: string,
  storedHash: string,
): boolean {
  try {
    const candidateHash = hashToken(candidateToken);
    const a = Buffer.from(candidateHash, 'hex');
    const b = Buffer.from(storedHash, 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(new Uint8Array(a), new Uint8Array(b));
  } catch {
    return false;
  }
}

// ── MongoDB Connection Cache ───────────────────────────────────────
interface MongoCache {
  uri: string;
  clientPromise: Promise<MongoClient>;
}

declare global {
  var __vyapnexaMongoCache: MongoCache | undefined;
}

async function getMongoClient(mongoUri: string): Promise<MongoClient> {
  applyConfiguredMongoDns();
  if (
    globalThis.__vyapnexaMongoCache &&
    globalThis.__vyapnexaMongoCache.uri === mongoUri
  ) {
    return globalThis.__vyapnexaMongoCache.clientPromise;
  }

  const client = new MongoClient(mongoUri, {
    serverSelectionTimeoutMS: 5_000,
    connectTimeoutMS: 5_000,
  });

  const clientPromise = client.connect().catch((err) => {
    if (globalThis.__vyapnexaMongoCache?.clientPromise === clientPromise) {
      globalThis.__vyapnexaMongoCache = undefined;
    }
    throw err;
  });

  globalThis.__vyapnexaMongoCache = { uri: mongoUri, clientPromise };
  return clientPromise;
}

// ── Rate Limiting (MongoDB-backed, Vercel-compatible) ──────────────

/**
 * Atomically increments a sliding-window rate-limit counter stored in MongoDB.
 * Windows auto-reset when they expire. Uses a TTL-indexed `expiresAt` field.
 */
export async function checkRateLimit(
  db: Db,
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; retryAfterSec?: number }> {
  const now = Date.now();
  const cutoff = now - windowMs;

  const collection = db.collection<RateLimitDocument>(RATE_LIMITS_COLLECTION);

  const doc = await collection.findOneAndUpdate(
    { _id: key },
    [
      {
        $set: {
          count: {
            $cond: {
              if: {
                $or: [
                  { $eq: [{ $type: '$windowStart' }, 'missing'] },
                  { $lt: ['$windowStart', cutoff] },
                ],
              },
              then: 1,
              else: { $add: ['$count', 1] },
            },
          },
          windowStart: {
            $cond: {
              if: {
                $or: [
                  { $eq: [{ $type: '$windowStart' }, 'missing'] },
                  { $lt: ['$windowStart', cutoff] },
                ],
              },
              then: now,
              else: '$windowStart',
            },
          },
          expiresAt: new Date(now + windowMs * 2),
        },
      },
    ],
    { upsert: true, returnDocument: 'after' },
  );

  if (!doc) return { allowed: true };

  if (doc.count > limit) {
    const ws = typeof doc.windowStart === 'number' ? doc.windowStart : now;
    const retryAfterSec = Math.max(1, Math.ceil((ws + windowMs - now) / 1000));
    return { allowed: false, retryAfterSec };
  }

  return { allowed: true };
}

// ── Auth Extraction ────────────────────────────────────────────────

/** Extracts a hex Bearer token from an Authorization header value. */
export function extractBearerToken(
  authHeader: string | undefined,
): string | null {
  if (!authHeader) return null;
  const match = /^Bearer\s+([a-fA-F0-9]{32,64})$/i.exec(authHeader.trim());
  return match ? match[1]! : null;
}

// ── Handler Input / Result ─────────────────────────────────────────

export interface StoreHandlerInput {
  method: string | undefined;
  storeId?: string;
  body?: unknown;
  authToken?: string | null;
  clientIp?: string;
  mongoUri: string | undefined;
  dbName?: string;
}

export interface StoreHandlerResult {
  status: number;
  headers?: Record<string, string>;
  body: Record<string, unknown>;
}

// ── POST Handler — Create New Store ────────────────────────────────

export async function handleStoreCreate(
  input: Omit<StoreHandlerInput, 'method' | 'storeId'>,
): Promise<StoreHandlerResult> {
  const { mongoUri, dbName = DEFAULT_DB_NAME, clientIp = 'unknown' } = input;

  if (!mongoUri || mongoUri.trim() === '') {
    return {
      status: 503,
      body: { error: 'MongoDB is not configured. Cloud sync unavailable.' },
    };
  }

  try {
    const client = await getMongoClient(mongoUri);
    const db = client.db(dbName);

    // Rate limit: store creation
    const rl = await checkRateLimit(
      db,
      `create:${clientIp}`,
      RATE_LIMITS['store-create'].limit,
      RATE_LIMITS['store-create'].windowMs,
    );
    if (!rl.allowed) {
      return {
        status: 429,
        headers: { 'Retry-After': String(rl.retryAfterSec ?? 60) },
        body: {
          error: 'Too many store creation requests. Please try again later.',
        },
      };
    }

    const storeId = generateStoreId();
    const accessToken = generateAccessToken();
    const tokenHash = hashToken(accessToken);
    const now = new Date().toISOString();

    const initialState = createEmptyStoreState();
    const collection = db.collection<StoreDocument>(STORES_COLLECTION);
    await collection.insertOne({
      _id: storeId,
      tokenHash,
      state: initialState,
      rev: 0,
      updatedAt: now,
      createdAt: now,
    });

    return {
      status: 201,
      body: {
        storeId,
        accessToken,
        rev: 0,
        message:
          'Store created. Save your access token now — it cannot be retrieved again.',
      },
    };
  } catch {
    return {
      status: 502,
      body: { error: 'Failed to create store in MongoDB.' },
    };
  }
}

// ── GET / PUT Handler — Authenticated Read & Write ─────────────────

export async function handleStoreRequest(
  input: StoreHandlerInput,
): Promise<StoreHandlerResult> {
  const {
    method,
    body,
    authToken,
    clientIp = 'unknown',
    mongoUri,
    dbName = DEFAULT_DB_NAME,
  } = input;

  if (method !== 'GET' && method !== 'PUT') {
    return {
      status: 405,
      body: { error: 'Method not allowed. Use GET, PUT, or POST.' },
    };
  }

  if (!mongoUri || mongoUri.trim() === '') {
    return {
      status: 503,
      body: {
        configured: false,
        error: 'MongoDB is not configured. Using local browser storage.',
      },
    };
  }

  // ── Authorization required ──
  if (!authToken) {
    return {
      status: 401,
      body: {
        error: 'Authorization required. Provide a Bearer access token.',
      },
    };
  }
  const tokenValid = accessTokenSchema.safeParse(authToken);
  if (!tokenValid.success) {
    return { status: 401, body: { error: 'Malformed access token.' } };
  }

  try {
    const client = await getMongoClient(mongoUri);
    const db = client.db(dbName);

    // ── GET ──
    if (method === 'GET') {
      const rl = await checkRateLimit(
        db,
        `read:${clientIp}`,
        RATE_LIMITS['store-read'].limit,
        RATE_LIMITS['store-read'].windowMs,
      );
      if (!rl.allowed) {
        return {
          status: 429,
          headers: { 'Retry-After': String(rl.retryAfterSec ?? 60) },
          body: { error: 'Too many read requests.' },
        };
      }

      const parsedId = storeIdSchema.safeParse(input.storeId);
      if (!parsedId.success) {
        return {
          status: 400,
          body: {
            error:
              parsedId.error.issues[0]?.message ?? 'Invalid store ID.',
          },
        };
      }

      const collection = db.collection<StoreDocument>(STORES_COLLECTION);
      const doc = await collection.findOne({ _id: parsedId.data });

      if (!doc) {
        return { status: 404, body: { error: 'Store not found.' } };
      }

      // Legacy record without tokenHash — deny access, do not expose data
      if (!doc.tokenHash) {
        return {
          status: 403,
          body: {
            error:
              'This store requires migration. Create a new cloud store to sync.',
          },
        };
      }

      // Constant-time token verification
      if (!verifyTokenHash(authToken, doc.tokenHash)) {
        return {
          status: 403,
          body: { error: 'Invalid access token for this store.' },
        };
      }

      const validatedState = appStateV2Schema.safeParse(doc.state);
      if (!validatedState.success) {
        return {
          status: 500,
          body: { error: 'Stored state failed schema validation.' },
        };
      }

      return {
        status: 200,
        body: {
          configured: true,
          found: true,
          state: validatedState.data,
          rev: doc.rev ?? 0,
          updatedAt: doc.updatedAt,
        },
      };
    }

    // ── PUT ──
    const rl = await checkRateLimit(
      db,
      `write:${clientIp}`,
      RATE_LIMITS['store-write'].limit,
      RATE_LIMITS['store-write'].windowMs,
    );
    if (!rl.allowed) {
      return {
        status: 429,
        headers: { 'Retry-After': String(rl.retryAfterSec ?? 60) },
        body: { error: 'Too many write requests.' },
      };
    }

    const parsedPut = putStoreBodySchema.safeParse(body);
    if (!parsedPut.success) {
      return {
        status: 400,
        body: {
          error: 'Invalid store payload.',
          details:
            parsedPut.error.issues[0]?.message ?? 'Validation failed',
        },
      };
    }

    const {
      storeId: targetStoreId,
      state: newState,
      expectedRev,
    } = parsedPut.data;

    const collection = db.collection<StoreDocument>(STORES_COLLECTION);
    const existing = await collection.findOne({ _id: targetStoreId });

    if (!existing) {
      return { status: 404, body: { error: 'Store not found.' } };
    }

    // Legacy record without tokenHash
    if (!existing.tokenHash) {
      return {
        status: 403,
        body: {
          error:
            'This store requires migration. Create a new cloud store to sync.',
        },
      };
    }

    // Constant-time token verification
    if (!verifyTokenHash(authToken, existing.tokenHash)) {
      return {
        status: 403,
        body: { error: 'Invalid access token for this store.' },
      };
    }

    // Optimistic concurrency: reject if revision mismatch
    const currentRev = existing.rev ?? 0;
    if (currentRev !== expectedRev) {
      return {
        status: 409,
        body: {
          error:
            'Conflict: store data has been modified since your last sync.',
          currentRev,
          expectedRev,
        },
      };
    }

    const newRev = currentRev + 1;
    const updatedAt = new Date().toISOString();

    // Atomic update with rev guard (prevents TOCTOU race)
    const updateResult = await collection.updateOne(
      { _id: targetStoreId, rev: currentRev },
      { $set: { state: newState, rev: newRev, updatedAt } },
    );

    if (updateResult.modifiedCount === 0) {
      return {
        status: 409,
        body: {
          error: 'Conflict: concurrent modification detected. Retry sync.',
        },
      };
    }

    return {
      status: 200,
      body: {
        configured: true,
        ok: true,
        storeId: targetStoreId,
        rev: newRev,
        updatedAt,
      },
    };
  } catch {
    return {
      status: 502,
      body: {
        error:
          method === 'GET'
            ? 'Failed to read from MongoDB.'
            : 'Failed to write to MongoDB.',
      },
    };
  }
}

// ── Vercel Serverless Handler ──────────────────────────────────────

export default async function handler(
  req: VercelRequest,
  res: VercelResponse,
): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const contentLength = Number(req.headers['content-length'] ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    res.status(413).json({ error: 'Request payload too large.' });
    return;
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    const serializedSize = JSON.stringify(req.body ?? {}).length;
    if (serializedSize > MAX_BODY_BYTES) {
      res.status(413).json({ error: 'Request payload too large.' });
      return;
    }
  }

  const clientIp =
    (Array.isArray(req.headers['x-forwarded-for'])
      ? req.headers['x-forwarded-for'][0]
      : req.headers['x-forwarded-for']?.split(',')[0]?.trim()) ??
    req.socket?.remoteAddress ??
    'unknown';

  const mongoUri = process.env.MONGODB_URI;
  const dbName = process.env.MONGODB_DB || DEFAULT_DB_NAME;

  // POST — create new store
  if (req.method === 'POST') {
    const result = await handleStoreCreate({
      body: req.body,
      mongoUri,
      dbName,
      clientIp,
    });
    if (result.headers) {
      for (const [k, v] of Object.entries(result.headers))
        res.setHeader(k, v);
    }
    res.status(result.status).json(result.body);
    return;
  }

  // GET / PUT — authenticated access
  const rawQueryId = Array.isArray(req.query.storeId)
    ? req.query.storeId[0]
    : req.query.storeId;
  const authToken = extractBearerToken(req.headers.authorization);

  const result = await handleStoreRequest({
    method: req.method,
    storeId: rawQueryId,
    body: req.body,
    authToken,
    clientIp,
    mongoUri,
    dbName,
  });

  if (result.headers) {
    for (const [k, v] of Object.entries(result.headers))
      res.setHeader(k, v);
  }
  res.status(result.status).json(result.body);
}
