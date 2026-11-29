import { appStateV2Schema } from '../data/storage';
import type { AppStateV2 } from '../domain/types';

const STORE_ID_KEY = 'vyapnexa_store_id';
const DEFAULT_STORE_ID = 'default-store';
const CLIENT_TIMEOUT_MS = 10_000;

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'local' | 'error';

export function sanitizeStoreId(raw: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, '-');
  if (cleaned.length >= 2 && cleaned.length <= 48) {
    return cleaned;
  }
  return DEFAULT_STORE_ID;
}

export function loadStoreId(): string {
  try {
    const raw = window.localStorage.getItem(STORE_ID_KEY);
    return raw ? sanitizeStoreId(raw) : DEFAULT_STORE_ID;
  } catch {
    return DEFAULT_STORE_ID;
  }
}

export function saveStoreId(storeId: string): string {
  const safe = sanitizeStoreId(storeId);
  try {
    window.localStorage.setItem(STORE_ID_KEY, safe);
  } catch {
    // Ignore storage quota errors
  }
  return safe;
}

export interface RemoteFetchResult {
  configured: boolean;
  found: boolean;
  state: AppStateV2 | null;
  error?: string;
}

export async function fetchRemoteStoreState(storeId: string): Promise<RemoteFetchResult> {
  if (typeof fetch !== 'function') {
    return { configured: false, found: false, state: null };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const res = await fetch(`/api/store?storeId=${encodeURIComponent(sanitizeStoreId(storeId))}`, {
      method: 'GET',
      signal: controller.signal,
    });

    if (res.status === 503) {
      return { configured: false, found: false, state: null };
    }

    if (!res.ok) {
      return { configured: true, found: false, state: null, error: `Sync status ${res.status}` };
    }

    const data = (await res.json()) as {
      configured?: boolean;
      found?: boolean;
      state?: unknown;
    };

    if (!data.configured) {
      return { configured: false, found: false, state: null };
    }

    if (!data.found || !data.state) {
      return { configured: true, found: false, state: null };
    }

    const parsed = appStateV2Schema.safeParse(data.state);
    if (!parsed.success) {
      return { configured: true, found: false, state: null, error: 'Remote state schema mismatch.' };
    }

    return { configured: true, found: true, state: parsed.data };
  } catch {
    return { configured: false, found: false, state: null };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function saveRemoteStoreState(
  storeId: string,
  state: AppStateV2,
): Promise<{ configured: boolean; ok: boolean; error?: string }> {
  if (typeof fetch !== 'function') {
    return { configured: false, ok: false };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), CLIENT_TIMEOUT_MS);

  try {
    const res = await fetch('/api/store', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        storeId: sanitizeStoreId(storeId),
        state,
      }),
    });

    if (res.status === 503) {
      return { configured: false, ok: false };
    }

    if (!res.ok) {
      return { configured: true, ok: false, error: `Save failed (${res.status})` };
    }

    return { configured: true, ok: true };
  } catch {
    return { configured: false, ok: false };
  } finally {
    clearTimeout(timeoutId);
  }
}
