import { useCallback } from 'react';
import type { BusinessStore } from '../domain/saasTypes';
import type { SyncStatus } from '../services/storeApi';

export type CloudMutationResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

/**
 * Provides a typed mutation wrapper that enforces active-store guards,
 * sync status transitions, and consistent user-facing error announcements.
 */
export function useCloudMutation(
  activeStore: BusinessStore | null,
  setSyncStatus: (status: SyncStatus) => void,
  announce: (msg: string) => void,
) {
  return useCallback(
    async <T,>(
      fn: () => Promise<T>,
      onSuccess: (result: T) => void,
      successMsg: string,
      errorMsg: string,
    ): Promise<CloudMutationResult<T>> => {
      if (!activeStore) {
        const msg = 'No active merchant store selected.';
        announce(msg);
        return { ok: false, error: msg };
      }
      setSyncStatus('syncing');
      try {
        const result = await fn();
        onSuccess(result);
        setSyncStatus('synced');
        if (successMsg) announce(successMsg);
        return { ok: true, data: result };
      } catch (err) {
        setSyncStatus('error');
        const msg = err instanceof Error ? err.message : errorMsg;
        announce(msg);
        return { ok: false, error: msg };
      }
    },
    [activeStore, setSyncStatus, announce],
  );
}
