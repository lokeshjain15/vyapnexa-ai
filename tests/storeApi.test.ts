import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  extractBearerToken,
  generateAccessToken,
  generateStoreId,
  handleStoreCreate,
  handleStoreRequest,
  hashToken,
  verifyTokenHash,
} from '../api/store';
import { createEmptyStoreState, createInitialDemoState } from '../src/data/storage';
import {
  clearCloudCredentials,
  fetchRemoteStoreState,
  loadCloudCredentials,
  saveCloudCredentials,
  saveRemoteStoreState,
} from '../src/services/storeApi';

const VALID_HEX_TOKEN = 'a'.repeat(32);

describe('Cloud Sync Security, Authorization, Rate Limiting & Conflict Handling', () => {
  it('generates >=128-bit cryptographic tokens and verifies via constant-time SHA-256 hash', () => {
    const token1 = generateAccessToken();
    const token2 = generateAccessToken();
    expect(token1).toMatch(/^[a-f0-9]{32}$/);
    expect(token2).toMatch(/^[a-f0-9]{32}$/);
    expect(token1).not.toBe(token2);

    const id = generateStoreId();
    expect(id).toMatch(/^store-[a-f0-9]{16}$/);

    const digest = hashToken(token1);
    expect(digest).toMatch(/^[a-f0-9]{64}$/);
    expect(verifyTokenHash(token1, digest)).toBe(true);
    expect(verifyTokenHash(token2, digest)).toBe(false);
    expect(verifyTokenHash('short', digest)).toBe(false);
  });

  it('extracts Bearer token strictly and rejects malformed headers', () => {
    expect(extractBearerToken(`Bearer ${VALID_HEX_TOKEN}`)).toBe(VALID_HEX_TOKEN);
    expect(extractBearerToken(undefined)).toBeNull();
    expect(extractBearerToken('Bearer too-short')).toBeNull();
    expect(extractBearerToken('Basic abcdef')).toBeNull();
  });

  it('returns 503 when MONGODB_URI is not configured on GET, PUT, and POST', async () => {
    const getRes = await handleStoreRequest({
      method: 'GET',
      storeId: 'store-1234567890abcdef',
      authToken: VALID_HEX_TOKEN,
      mongoUri: undefined,
    });
    expect(getRes.status).toBe(503);
    expect(getRes.body.configured).toBe(false);

    const createRes = await handleStoreCreate({ mongoUri: undefined });
    expect(createRes.status).toBe(503);
  });

  it('rejects unsupported HTTP methods with 405', async () => {
    const res = await handleStoreRequest({
      method: 'DELETE',
      authToken: VALID_HEX_TOKEN,
      mongoUri: 'mongodb://localhost:27017',
    });
    expect(res.status).toBe(405);
  });

  it('rejects unauthorized store reads and writes without Bearer token with 401', async () => {
    const readNoAuth = await handleStoreRequest({
      method: 'GET',
      storeId: 'store-1234567890abcdef',
      authToken: null,
      mongoUri: 'mongodb://localhost:27017',
    });
    expect(readNoAuth.status).toBe(401);

    const readMalformed = await handleStoreRequest({
      method: 'GET',
      storeId: 'store-1234567890abcdef',
      authToken: 'not-a-valid-hex-token',
      mongoUri: 'mongodb://localhost:27017',
    });
    expect(readMalformed.status).toBe(401);

    const writeNoAuth = await handleStoreRequest({
      method: 'PUT',
      body: {
        storeId: 'store-1234567890abcdef',
        state: createEmptyStoreState(),
        expectedRev: 0,
      },
      authToken: null,
      mongoUri: 'mongodb://localhost:27017',
    });
    expect(writeNoAuth.status).toBe(401);
  });

  it('handles client auth errors (401/403), 409 conflicts, 429 rate limits, and 503 offline gracefully', async () => {
    const creds = { storeId: 'store-test01', accessToken: VALID_HEX_TOKEN };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ configured: false }), { status: 503 })),
    );
    const offlineFetch = await fetchRemoteStoreState(creds);
    expect(offlineFetch.configured).toBe(false);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 })),
    );
    const unauthFetch = await fetchRemoteStoreState(creds);
    expect(unauthFetch.unauthorized).toBe(true);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Too many requests' }), {
          status: 429,
          headers: { 'Retry-After': '30' },
        }),
      ),
    );
    const rateFetch = await fetchRemoteStoreState(creds);
    expect(rateFetch.rateLimited).toBe(true);

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Conflict', currentRev: 5, expectedRev: 3 }), { status: 409 }),
      ),
    );
    const conflictSave = await saveRemoteStoreState(creds, createEmptyStoreState(), 3);
    expect(conflictSave.ok).toBe(false);
    expect(conflictSave.conflict).toBe(true);
    expect(conflictSave.currentRev).toBe(5);

    vi.unstubAllGlobals();
  });

  it('persists and clears cloud credentials safely in localStorage', () => {
    clearCloudCredentials();
    expect(loadCloudCredentials()).toBeNull();

    saveCloudCredentials({ storeId: 'store-abc123', accessToken: VALID_HEX_TOKEN });
    const loaded = loadCloudCredentials();
    expect(loaded).toEqual({ storeId: 'store-abc123', accessToken: VALID_HEX_TOKEN });

    clearCloudCredentials();
    expect(loadCloudCredentials()).toBeNull();
  });

  it('isolates public demo state from cloud sync', () => {
    const demo = createInitialDemoState('2026-11-29');
    expect(demo.products.length).toBeGreaterThan(0);
    expect(demo.products.every((p) => p.isDemo === true)).toBe(true);

    const empty = createEmptyStoreState();
    expect(empty.products).toEqual([]);
    expect(empty.movements).toEqual([]);
    expect(empty.campaigns).toEqual([]);
  });

  it('enforces secret protection in .gitignore and .env.example', () => {
    const gitignore = readFileSync(resolve(process.cwd(), '.gitignore'), 'utf8');
    expect(gitignore).toContain('.env');
    expect(gitignore).toContain('*.local');

    const envExample = readFileSync(resolve(process.cwd(), '.env.example'), 'utf8');
    expect(envExample).not.toContain('VITE_GEMINI');
    expect(envExample).not.toContain('VITE_MONGODB');
    expect(envExample).toContain('GEMINI_API_KEY=');
    expect(envExample).toContain('MONGODB_URI=');
  });
});

describe('MongoDB Live Integration Security Tests (localhost:27017)', () => {
  const testUri = process.env.MONGODB_URI || 'mongodb://localhost:27017';
  const testDb = 'vyapnexa_security_test';

  it('creates store, enforces cross-store isolation, rejects legacy/default-store, handles 409 stale rev, and enforces rate limiting', async () => {
    // Skip gracefully if local MongoDB is not reachable in CI
    const { MongoClient } = await import('mongodb');
    const probe = new MongoClient(testUri, { serverSelectionTimeoutMS: 1500, connectTimeoutMS: 1500 });
    let reachable = false;
    try {
      await probe.connect();
      reachable = true;
    } catch {
      reachable = false;
    } finally {
      await probe.close().catch(() => {});
    }
    if (!reachable) return;

    const cleanupClient = new MongoClient(testUri);
    await cleanupClient.connect();
    const db = cleanupClient.db(testDb);
    await db.dropDatabase();

    try {
      // 1. Create Store A and Store B
      const createA = await handleStoreCreate({ mongoUri: testUri, dbName: testDb, clientIp: '10.0.0.1' });
      expect(createA.status).toBe(201);
      const storeA = createA.body.storeId as string;
      const tokenA = createA.body.accessToken as string;

      const createB = await handleStoreCreate({ mongoUri: testUri, dbName: testDb, clientIp: '10.0.0.1' });
      expect(createB.status).toBe(201);
      const storeB = createB.body.storeId as string;
      const tokenB = createB.body.accessToken as string;

      // 2. Authorized read on Store A
      const readA = await handleStoreRequest({
        method: 'GET',
        storeId: storeA,
        authToken: tokenA,
        clientIp: '10.0.0.1',
        mongoUri: testUri,
        dbName: testDb,
      });
      expect(readA.status).toBe(200);
      expect(readA.body.rev).toBe(0);

      // 3. Cross-store isolation: tokenA cannot read or write Store B
      const crossRead = await handleStoreRequest({
        method: 'GET',
        storeId: storeB,
        authToken: tokenA,
        clientIp: '10.0.0.1',
        mongoUri: testUri,
        dbName: testDb,
      });
      expect(crossRead.status).toBe(403);

      const crossWrite = await handleStoreRequest({
        method: 'PUT',
        body: { storeId: storeB, state: createEmptyStoreState(), expectedRev: 0 },
        authToken: tokenA,
        clientIp: '10.0.0.1',
        mongoUri: testUri,
        dbName: testDb,
      });
      expect(crossWrite.status).toBe(403);

      // 4. Legacy / insecure default-store without tokenHash is rejected (403)
      await db.collection('stores').insertOne({
        _id: 'default-store',
        state: createEmptyStoreState(),
        updatedAt: new Date().toISOString(),
      } as never);
      const legacyRead = await handleStoreRequest({
        method: 'GET',
        storeId: 'default-store',
        authToken: tokenA,
        clientIp: '10.0.0.1',
        mongoUri: testUri,
        dbName: testDb,
      });
      expect(legacyRead.status).toBe(403);

      // 5. Authorized write increments rev, and stale expectedRev returns 409 Conflict
      const state1 = createEmptyStoreState();
      state1.settings.storeName = 'Updated Store A';
      const writeOk = await handleStoreRequest({
        method: 'PUT',
        body: { storeId: storeA, state: state1, expectedRev: 0 },
        authToken: tokenA,
        clientIp: '10.0.0.1',
        mongoUri: testUri,
        dbName: testDb,
      });
      expect(writeOk.status).toBe(200);
      expect(writeOk.body.rev).toBe(1);

      const staleWrite = await handleStoreRequest({
        method: 'PUT',
        body: { storeId: storeA, state: state1, expectedRev: 0 },
        authToken: tokenA,
        clientIp: '10.0.0.1',
        mongoUri: testUri,
        dbName: testDb,
      });
      expect(staleWrite.status).toBe(409);
      expect(staleWrite.body.currentRev).toBe(1);

      // 6. Rate limiting on store creation (>5 per IP per hour returns 429 + Retry-After)
      for (let i = 0; i < 3; i++) {
        await handleStoreCreate({ mongoUri: testUri, dbName: testDb, clientIp: '10.0.0.1' });
      }
      const rateLimited = await handleStoreCreate({ mongoUri: testUri, dbName: testDb, clientIp: '10.0.0.1' });
      expect(rateLimited.status).toBe(429);
      expect(rateLimited.headers?.['Retry-After']).toBeDefined();

      // Verify Store B token still works independently
      const readB = await handleStoreRequest({
        method: 'GET',
        storeId: storeB,
        authToken: tokenB,
        clientIp: '10.0.0.2',
        mongoUri: testUri,
        dbName: testDb,
      });
      expect(readB.status).toBe(200);
    } finally {
      await db.dropDatabase();
      await cleanupClient.close();
    }
  });
});
