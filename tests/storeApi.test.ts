import { describe, expect, it, vi } from 'vitest';
import { handleStoreRequest } from '../api/store';
import { createEmptyStoreState } from '../src/data/storage';
import {
  fetchRemoteStoreState,
  sanitizeStoreId,
  saveRemoteStoreState,
} from '../src/services/storeApi';

describe('MongoDB store API handler & client', () => {
  it('returns 503 when MONGODB_URI is not configured', async () => {
    const res = await handleStoreRequest({
      method: 'GET',
      storeId: 'default-store',
      mongoUri: undefined,
    });
    expect(res.status).toBe(503);
    expect(res.body.configured).toBe(false);
  });

  it('rejects unsupported HTTP methods with 405', async () => {
    const res = await handleStoreRequest({
      method: 'DELETE',
      mongoUri: 'mongodb://localhost:27017',
    });
    expect(res.status).toBe(405);
  });

  it('rejects invalid storeId on GET with 400', async () => {
    const res = await handleStoreRequest({
      method: 'GET',
      storeId: 'bad store id!@#',
      mongoUri: 'mongodb://localhost:27017',
    });
    expect(res.status).toBe(400);
  });

  it('rejects invalid PUT payload with 400', async () => {
    const res = await handleStoreRequest({
      method: 'PUT',
      body: { storeId: 'valid-store', state: { broken: true } },
      mongoUri: 'mongodb://localhost:27017',
    });
    expect(res.status).toBe(400);
  });

  it('sanitizes storeId safely and falls back on invalid values', () => {
    expect(sanitizeStoreId('my-kirana_01')).toBe('my-kirana_01');
    expect(sanitizeStoreId('a')).toBe('default-store');
  });

  it('creates an empty real store state while preserving settings', () => {
    const empty = createEmptyStoreState();
    expect(empty.products).toEqual([]);
    expect(empty.movements).toEqual([]);
    expect(empty.campaigns).toEqual([]);
    expect(empty.onboardingDismissed).toBe(true);
  });

  it('handles 503 unconfigured response gracefully in fetchRemoteStoreState & saveRemoteStoreState', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ configured: false }), { status: 503 }),
      ),
    );

    const fetchRes = await fetchRemoteStoreState('test-store');
    expect(fetchRes.configured).toBe(false);
    expect(fetchRes.found).toBe(false);

    const saveRes = await saveRemoteStoreState('test-store', createEmptyStoreState());
    expect(saveRes.configured).toBe(false);
    expect(saveRes.ok).toBe(false);

    vi.unstubAllGlobals();
  });
});
