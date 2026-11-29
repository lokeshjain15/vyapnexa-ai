import type { VercelRequest, VercelResponse } from '@vercel/node';
import { MongoClient } from 'mongodb';
import { z } from 'zod';
import { appStateV2Schema } from '../src/data/storage';
import type { AppStateV2 } from '../src/domain/types';

const MAX_BODY_BYTES = 2 * 1024 * 1024;
const DEFAULT_DB_NAME = 'vyapnexa';
const COLLECTION_NAME = 'stores';

export const storeIdSchema = z
  .string()
  .trim()
  .regex(/^[a-zA-Z0-9_-]{2,48}$/, 'Store ID must be 2–48 alphanumeric, hyphen, or underscore characters.');

const putStoreBodySchema = z.object({
  storeId: storeIdSchema.optional(),
  state: appStateV2Schema,
});

interface StoreDocument {
  _id: string;
  state: AppStateV2;
  updatedAt: string;
}

interface MongoCache {
  uri: string;
  clientPromise: Promise<MongoClient>;
}

declare global {
  var __vyapnexaMongoCache: MongoCache | undefined;
}

async function getMongoClient(mongoUri: string): Promise<MongoClient> {
  if (globalThis.__vyapnexaMongoCache && globalThis.__vyapnexaMongoCache.uri === mongoUri) {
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

export interface StoreHandlerInput {
  method: string | undefined;
  storeId?: string;
  body?: unknown;
  mongoUri: string | undefined;
  dbName?: string;
}

export interface StoreHandlerResult {
  status: number;
  body: Record<string, unknown>;
}

export async function handleStoreRequest(
  input: StoreHandlerInput,
): Promise<StoreHandlerResult> {
  const { method, body, mongoUri, dbName = DEFAULT_DB_NAME } = input;

  if (method !== 'GET' && method !== 'PUT') {
    return {
      status: 405,
      body: { error: 'Method not allowed. Use GET or PUT.' },
    };
  }

  if (!mongoUri || mongoUri.trim() === '') {
    return {
      status: 503,
      body: {
        configured: false,
        error: 'MongoDB is not configured on the server. Using local browser storage.',
      },
    };
  }

  if (method === 'GET') {
    const parsedId = storeIdSchema.safeParse(input.storeId || 'default-store');
    if (!parsedId.success) {
      return {
        status: 400,
        body: { error: parsedId.error.issues[0]?.message ?? 'Invalid store ID.' },
      };
    }

    try {
      const client = await getMongoClient(mongoUri);
      const collection = client.db(dbName).collection<StoreDocument>(COLLECTION_NAME);
      const doc = await collection.findOne({ _id: parsedId.data });

      if (!doc) {
        return {
          status: 200,
          body: { configured: true, found: false, state: null },
        };
      }

      const validatedState = appStateV2Schema.safeParse(doc.state);
      if (!validatedState.success) {
        return {
          status: 500,
          body: { configured: true, error: 'Stored database state failed schema validation.' },
        };
      }

      return {
        status: 200,
        body: {
          configured: true,
          found: true,
          state: validatedState.data,
          updatedAt: doc.updatedAt,
        },
      };
    } catch {
      return {
        status: 502,
        body: { configured: true, error: 'Failed to read store data from MongoDB.' },
      };
    }
  }

  const parsedPut = putStoreBodySchema.safeParse(body);
  if (!parsedPut.success) {
    return {
      status: 400,
      body: {
        error: 'Invalid store payload.',
        details: parsedPut.error.issues[0]?.message ?? 'Validation failed',
      },
    };
  }

  const targetStoreId = parsedPut.data.storeId ?? 'default-store';
  const updatedAt = new Date().toISOString();

  try {
    const client = await getMongoClient(mongoUri);
    const collection = client.db(dbName).collection<StoreDocument>(COLLECTION_NAME);
    await collection.updateOne(
      { _id: targetStoreId },
      {
        $set: {
          state: parsedPut.data.state,
          updatedAt,
        },
      },
      { upsert: true },
    );

    return {
      status: 200,
      body: {
        configured: true,
        ok: true,
        storeId: targetStoreId,
        updatedAt,
      },
    };
  } catch {
    return {
      status: 502,
      body: { configured: true, error: 'Failed to save store data to MongoDB.' },
    };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  res.setHeader('X-Content-Type-Options', 'nosniff');

  const contentLength = Number(req.headers['content-length'] ?? 0);
  if (Number.isFinite(contentLength) && contentLength > MAX_BODY_BYTES) {
    res.status(413).json({ error: 'Request payload too large.' });
    return;
  }

  if (req.method === 'PUT') {
    const serializedSize = JSON.stringify(req.body ?? {}).length;
    if (serializedSize > MAX_BODY_BYTES) {
      res.status(413).json({ error: 'Request payload too large.' });
      return;
    }
  }

  const rawQueryId = Array.isArray(req.query.storeId) ? req.query.storeId[0] : req.query.storeId;

  const result = await handleStoreRequest({
    method: req.method,
    storeId: rawQueryId,
    body: req.body,
    mongoUri: process.env.MONGODB_URI,
    dbName: process.env.MONGODB_DB || DEFAULT_DB_NAME,
  });

  res.status(result.status).json(result.body);
}
