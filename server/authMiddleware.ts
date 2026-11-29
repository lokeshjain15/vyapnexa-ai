import type { VercelRequest, VercelResponse } from '@vercel/node';
import type { Db } from 'mongodb';
import type { ZodType, ZodTypeDef } from 'zod';
import { checkRateLimit } from '../api/store.js';
import { DbConfigError, getMongoDb } from './db.js';
import {
  defaultVerifyFirebaseIdToken,
  extractIdToken,
  FirebaseAuthError,
  type TokenVerifier,
  type VerifiedFirebaseUser,
} from './firebaseAdmin.js';

export interface AuthContext {
  user: VerifiedFirebaseUser;
  db: Db;
  clientIp: string;
}

export interface AuthOptions {
  requireVerifiedEmail?: boolean;
  rateLimit?: { bucket: string; limit: number; windowMs: number };
  verifyToken?: TokenVerifier;
  db?: Db;
}

/**
 * Extracts a single string query parameter from a Vercel request,
 * normalizing array values (Vercel parses repeated keys as arrays).
 */
export function getQueryParam(req: VercelRequest, key: string): string | undefined {
  const val = req.query[key];
  if (Array.isArray(val)) return val[0];
  return val;
}

/**
 * Validates any input value against a Zod schema and sends a 400 JSON error if invalid.
 * Returns the parsed data on success, or `null` when an error response was sent.
 */
export function parseSchema<T>(
  res: VercelResponse,
  schema: ZodType<T, ZodTypeDef, unknown>,
  input: unknown,
  fallbackError = 'Invalid request payload.',
): T | null {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? fallbackError });
    return null;
  }
  return parsed.data;
}

/**
 * Validates `req.body` against a Zod schema and sends a 400 JSON error if invalid.
 * Returns the parsed data on success, or `null` when an error response was sent.
 */
export function parseBody<T>(
  req: VercelRequest,
  res: VercelResponse,
  schema: ZodType<T, ZodTypeDef, unknown>,
  fallbackError = 'Invalid request payload.',
): T | null {
  return parseSchema(res, schema, req.body, fallbackError);
}

export function getClientIp(req: VercelRequest): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (Array.isArray(forwarded) && forwarded[0]) return forwarded[0];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0]?.trim() ?? 'unknown';
  }
  return req.socket?.remoteAddress ?? 'unknown';
}

export function setSecurityHeaders(res: VercelResponse): void {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');
}

export async function authenticateSaasRequest(
  req: VercelRequest,
  res: VercelResponse,
  options: AuthOptions = {},
): Promise<AuthContext | null> {
  setSecurityHeaders(res);

  const authHeader = Array.isArray(req.headers.authorization)
    ? req.headers.authorization[0]
    : req.headers.authorization;
  const idToken = extractIdToken(authHeader);
  if (!idToken) {
    res.status(401).json({ error: 'Authentication required. Provide a valid Bearer ID token.' });
    return null;
  }

  const verifier = options.verifyToken ?? defaultVerifyFirebaseIdToken;
  let user: VerifiedFirebaseUser;
  try {
    user = await verifier(idToken);
  } catch (err) {
    if (err instanceof FirebaseAuthError) {
      res.status(err.status).json({ error: err.message });
      return null;
    }
    res.status(401).json({ error: 'Invalid or expired authentication session.' });
    return null;
  }

  if (options.requireVerifiedEmail && !user.emailVerified) {
    res.status(403).json({
      error: 'Email verification is required before accessing merchant store operations.',
      code: 'EMAIL_NOT_VERIFIED',
    });
    return null;
  }

  let db: Db;
  try {
    db = options.db ?? (await getMongoDb());
  } catch (err) {
    if (err instanceof DbConfigError) {
      res.status(503).json({ error: err.message });
      return null;
    }
    res.status(502).json({ error: 'Database connection failed.' });
    return null;
  }

  const clientIp = getClientIp(req);
  if (options.rateLimit) {
    const rl = await checkRateLimit(
      db,
      `${options.rateLimit.bucket}:${user.uid}:${clientIp}`,
      options.rateLimit.limit,
      options.rateLimit.windowMs,
    );
    if (!rl.allowed) {
      res.setHeader('Retry-After', String(rl.retryAfterSec ?? 60));
      res.status(429).json({ error: 'Too many requests. Please slow down.' });
      return null;
    }
  }

  return { user, db, clientIp };
}

/**
 * Verifies that the authenticated user owns the requested storeId.
 * Never trusts frontend-supplied ownerId/uid.
 */
export async function requireStoreOwnership(
  db: Db,
  storeId: string,
  ownerUid: string,
): Promise<{ ok: true; store: Record<string, unknown> } | { ok: false; status: number; error: string }> {
  if (!storeId || !/^[a-zA-Z0-9_-]{2,64}$/.test(storeId)) {
    return { ok: false, status: 400, error: 'Invalid store identifier.' };
  }
  const store = await db.collection('stores').findOne({ _id: storeId as never });
  if (!store) {
    return { ok: false, status: 404, error: 'Store not found.' };
  }
  if (store.ownerUid !== ownerUid) {
    return { ok: false, status: 403, error: 'Forbidden: you do not own this store.' };
  }
  return { ok: true, store: store as Record<string, unknown> };
}
