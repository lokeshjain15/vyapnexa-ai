import { appStateV2Schema } from '../data/storage';
import type { AppStateV2 } from '../domain/types';

// ── Constants ──────────────────────────────────────────────────────
const CREDENTIALS_KEY = 'vyapnexa_cloud_credentials';
const CLIENT_TIMEOUT_MS = 10_000;

// ── Types ──────────────────────────────────────────────────────────

export type SyncStatus =
  | 'idle'
  | 'syncing'
  | 'synced'
  | 'local'
  | 'conflict'
  | 'unauthorized'
  | 'error';

export interface CloudCredentials {
  storeId: string;
  accessToken: string;
}

// ── Credential Persistence ─────────────────────────────────────────

export function loadCloudCredentials(): CloudCredentials | null {
  try {
    const raw = window.localStorage.getItem(CREDENTIALS_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed === 'object' &&
      'storeId' in parsed &&
      'accessToken' in parsed &&
      typeof (parsed as CloudCredentials).storeId === 'string' &&
      typeof (parsed as CloudCredentials).accessToken === 'string' &&
      (parsed as CloudCredentials).storeId.length >= 2 &&
      (parsed as CloudCredentials).accessToken.length >= 32
    ) {
      return {
        storeId: (parsed as CloudCredentials).storeId,
        accessToken: (parsed as CloudCredentials).accessToken,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCloudCredentials(creds: CloudCredentials): void {
  try {
    window.localStorage.setItem(CREDENTIALS_KEY, JSON.stringify(creds));
  } catch {
    // Ignore quota errors
  }
}

export function clearCloudCredentials(): void {
  try {
    window.localStorage.removeItem(CREDENTIALS_KEY);
    // Remove legacy storeId key
    window.localStorage.removeItem('vyapnexa_store_id');
  } catch {
    // Ignore
  }
}

// ── Create Remote Store ────────────────────────────────────────────

export interface CreateStoreResult {
  ok: boolean;
  storeId?: string;
  accessToken?: string;
  rev?: number;
  error?: string;
}

export async function createRemoteStore(): Promise<CreateStoreResult> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const res = await fetch('/api/store', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: '{}',
    });

    if (res.status === 429) {
      return {
        ok: false,
        error: 'Too many requests. Please wait and try again.',
      };
    }
    if (res.status === 503) {
      return {
        ok: false,
        error: 'Cloud sync is not available. MongoDB not configured on server.',
      };
    }
    if (!res.ok) {
      return { ok: false, error: `Store creation failed (${res.status}).` };
    }

    const data = (await res.json()) as Record<string, unknown>;
    if (
      typeof data.storeId === 'string' &&
      typeof data.accessToken === 'string'
    ) {
      return {
        ok: true,
        storeId: data.storeId,
        accessToken: data.accessToken,
        rev: typeof data.rev === 'number' ? data.rev : 0,
      };
    }
    return { ok: false, error: 'Invalid server response.' };
  } catch {
    return {
      ok: false,
      error: 'Network error — could not reach the server.',
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

// ── Fetch Remote Store (Authenticated) ─────────────────────────────

export interface RemoteFetchResult {
  configured: boolean;
  found: boolean;
  state: AppStateV2 | null;
  rev: number;
  error?: string;
  unauthorized?: boolean;
  rateLimited?: boolean;
}

export async function fetchRemoteStoreState(
  creds: CloudCredentials,
): Promise<RemoteFetchResult> {
  if (typeof fetch !== 'function') {
    return { configured: false, found: false, state: null, rev: 0 };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const res = await fetch(
      `/api/store?storeId=${encodeURIComponent(creds.storeId)}`,
      {
        method: 'GET',
        headers: { Authorization: `Bearer ${creds.accessToken}` },
        signal: controller.signal,
      },
    );

    if (res.status === 503) {
      return { configured: false, found: false, state: null, rev: 0 };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        configured: true,
        found: false,
        state: null,
        rev: 0,
        unauthorized: true,
        error: 'Invalid credentials.',
      };
    }
    if (res.status === 404) {
      return {
        configured: true,
        found: false,
        state: null,
        rev: 0,
        error: 'Store not found.',
      };
    }
    if (res.status === 429) {
      return {
        configured: true,
        found: false,
        state: null,
        rev: 0,
        rateLimited: true,
        error: 'Rate limited.',
      };
    }
    if (!res.ok) {
      return {
        configured: true,
        found: false,
        state: null,
        rev: 0,
        error: `Status ${res.status}`,
      };
    }

    const data = (await res.json()) as Record<string, unknown>;

    if (!data.found || !data.state) {
      return {
        configured: true,
        found: false,
        state: null,
        rev: typeof data.rev === 'number' ? data.rev : 0,
      };
    }

    const parsed = appStateV2Schema.safeParse(data.state);
    if (!parsed.success) {
      return {
        configured: true,
        found: false,
        state: null,
        rev: 0,
        error: 'Remote state schema mismatch.',
      };
    }

    return {
      configured: true,
      found: true,
      state: parsed.data,
      rev: typeof data.rev === 'number' ? data.rev : 0,
    };
  } catch {
    return { configured: false, found: false, state: null, rev: 0 };
  } finally {
    clearTimeout(timeoutId);
  }
}

// ── Save Remote Store (Authenticated + Revision) ───────────────────

export interface RemoteSaveResult {
  configured: boolean;
  ok: boolean;
  rev?: number;
  conflict?: boolean;
  currentRev?: number;
  unauthorized?: boolean;
  rateLimited?: boolean;
  error?: string;
}

export async function saveRemoteStoreState(
  creds: CloudCredentials,
  state: AppStateV2,
  expectedRev: number,
): Promise<RemoteSaveResult> {
  if (typeof fetch !== 'function') {
    return { configured: false, ok: false };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const res = await fetch('/api/store', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${creds.accessToken}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        storeId: creds.storeId,
        state,
        expectedRev,
      }),
    });

    if (res.status === 503) {
      return { configured: false, ok: false };
    }
    if (res.status === 401 || res.status === 403) {
      return {
        configured: true,
        ok: false,
        unauthorized: true,
        error: 'Invalid credentials.',
      };
    }
    if (res.status === 409) {
      const data = (await res.json().catch(() => ({}))) as Record<
        string,
        unknown
      >;
      return {
        configured: true,
        ok: false,
        conflict: true,
        currentRev: typeof data.currentRev === 'number' ? data.currentRev : undefined,
        error: 'Conflict: store data was modified elsewhere.',
      };
    }
    if (res.status === 429) {
      return {
        configured: true,
        ok: false,
        rateLimited: true,
        error: 'Rate limited.',
      };
    }
    if (!res.ok) {
      return {
        configured: true,
        ok: false,
        error: `Save failed (${res.status})`,
      };
    }

    const data = (await res.json()) as Record<string, unknown>;
    return {
      configured: true,
      ok: true,
      rev: typeof data.rev === 'number' ? data.rev : undefined,
    };
  } catch {
    return { configured: false, ok: false };
  } finally {
    clearTimeout(timeoutId);
  }
}
