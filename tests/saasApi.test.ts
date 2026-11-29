import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/services/firebaseClient', () => ({
  getFreshIdToken: vi.fn(),
}));

import { getFreshIdToken } from '../src/services/firebaseClient';
import { saasApi } from '../src/services/saasApi';

const mockGetFreshIdToken = vi.mocked(getFreshIdToken);

describe('saasApi authFetch client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    mockGetFreshIdToken.mockReset();
  });

  it('throws clear session error when Firebase ID token is missing', async () => {
    mockGetFreshIdToken.mockResolvedValueOnce(null);
    await expect(saasApi.getSession()).rejects.toThrow(/Authentication session unavailable/i);
  });

  it('retries once with a refreshed token on HTTP 401 and returns parsed JSON', async () => {
    mockGetFreshIdToken
      .mockResolvedValueOnce('stale-token')
      .mockResolvedValueOnce('fresh-token');

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ error: 'Token expired' }), { status: 401 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ profile: { uid: 'u1' }, stores: [] }), { status: 200 }),
      );

    const res = await saasApi.getSession();
    expect(res.profile.uid).toBe('u1');
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    expect(mockGetFreshIdToken).toHaveBeenCalledWith(true);
  });

  it('surfaces server error message on non-401 HTTP failures', async () => {
    mockGetFreshIdToken.mockResolvedValueOnce('valid-token');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ error: 'Store not found.' }), { status: 404 }),
    );

    await expect(saasApi.getBusiness('store-missing')).rejects.toThrow('Store not found.');
  });
});
