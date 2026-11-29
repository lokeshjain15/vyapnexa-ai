import dns from 'node:dns';
import { MongoClient, type Db } from 'mongodb';

const DEFAULT_DB_NAME = 'vyapnexa';

let appliedDnsConfig: string | null = null;

/**
 * Applies custom DNS servers (e.g. 8.8.8.8,1.1.1.1) before MongoClient initialization
 * ONLY when MONGODB_DNS_SERVERS is explicitly configured.
 */
export function applyConfiguredMongoDns(
  rawServers: string | undefined = process.env.MONGODB_DNS_SERVERS,
): void {
  const trimmed = rawServers?.trim();
  if (!trimmed || trimmed === appliedDnsConfig) return;
  const servers = trimmed
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  if (servers.length > 0) {
    dns.setServers(servers);
    appliedDnsConfig = trimmed;
  }
}

interface MongoCache {
  uri: string;
  clientPromise: Promise<MongoClient>;
  indexesEnsured: boolean;
}

declare global {
  var __vyapnexaSaasMongoCache: MongoCache | undefined;
}

export async function getMongoDb(
  mongoUri: string | undefined = process.env.MONGODB_URI,
  dbName: string = process.env.MONGODB_DB || DEFAULT_DB_NAME,
): Promise<Db> {
  if (!mongoUri || mongoUri.trim() === '') {
    throw new DbConfigError('MongoDB is not configured on the server.');
  }

  applyConfiguredMongoDns();

  if (
    globalThis.__vyapnexaSaasMongoCache &&
    globalThis.__vyapnexaSaasMongoCache.uri === mongoUri
  ) {
    const client = await globalThis.__vyapnexaSaasMongoCache.clientPromise;
    const db = client.db(dbName);
    if (!globalThis.__vyapnexaSaasMongoCache.indexesEnsured) {
      globalThis.__vyapnexaSaasMongoCache.indexesEnsured = true;
      await ensureTenantIndexes(db).catch(() => {
        if (globalThis.__vyapnexaSaasMongoCache) {
          globalThis.__vyapnexaSaasMongoCache.indexesEnsured = false;
        }
      });
    }
    return db;
  }

  const client = new MongoClient(mongoUri, {
    serverSelectionTimeoutMS: 10_000,
    connectTimeoutMS: 10_000,
  });

  const clientPromise = client.connect().catch((err) => {
    if (globalThis.__vyapnexaSaasMongoCache?.clientPromise === clientPromise) {
      globalThis.__vyapnexaSaasMongoCache = undefined;
    }
    throw err;
  });

  globalThis.__vyapnexaSaasMongoCache = {
    uri: mongoUri,
    clientPromise,
    indexesEnsured: false,
  };

  const connected = await clientPromise;
  const db = connected.db(dbName);
  globalThis.__vyapnexaSaasMongoCache.indexesEnsured = true;
  await ensureTenantIndexes(db).catch(() => { });
  return db;
}

export class DbConfigError extends Error {
  readonly status = 503;
  constructor(message: string) {
    super(message);
    this.name = 'DbConfigError';
  }
}

export async function ensureTenantIndexes(db: Db): Promise<void> {
  await Promise.all([
    db.collection('users').createIndex({ email: 1 }, { unique: true, sparse: true }),
    db.collection('stores').createIndex({ ownerUid: 1 }),
    db.collection('products').createIndex({ storeId: 1, sku: 1 }, { unique: true }),
    db.collection('products').createIndex({ storeId: 1, ownerUid: 1 }),
    db.collection('suppliers').createIndex({ storeId: 1, ownerUid: 1 }),
    db.collection('customers').createIndex({ storeId: 1, ownerUid: 1 }),
    db.collection('purchaseOrders').createIndex({ storeId: 1, createdAt: -1 }),
    db.collection('salesOrders').createIndex({ storeId: 1, createdAt: -1 }),
    db.collection('expenses').createIndex({ storeId: 1, date: -1 }),
    db.collection('inventoryMovements').createIndex({ storeId: 1, timestamp: -1 }),
    db.collection('campaigns').createIndex({ storeId: 1, createdAt: -1 }),
    db.collection('auditLogs').createIndex({ storeId: 1, timestamp: -1 }),
    db.collection('rate_limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
  ]);
}

export async function writeAuditLog(
  db: Db,
  entry: {
    storeId: string;
    ownerUid: string;
    action: string;
    resourceType: string;
    resourceId: string;
    details: string;
  },
): Promise<void> {
  try {
    await db.collection('auditLogs').insertOne({
      id: `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      ...entry,
      timestamp: new Date().toISOString(),
    });
  } catch {
    // Audit logging should never crash the primary mutation if DB write fails transiently
  }
}
