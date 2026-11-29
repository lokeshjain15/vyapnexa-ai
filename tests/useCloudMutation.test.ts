import { renderHook, act } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCloudMutation } from '../src/hooks/useCloudMutation';
import type { BusinessStore } from '../src/domain/saasTypes';
import { DEFAULT_SETTINGS, DEFAULT_THRESHOLDS } from '../src/domain/validation';

const mockStore: BusinessStore = {
  storeId: 'store-1',
  ownerUid: 'uid-1',
  storeName: 'Sharma Kirana',
  businessType: 'Grocery / Kirana',
  locality: 'Indiranagar',
  city: 'Bengaluru',
  state: 'Karnataka',
  gstin: '',
  contactInfo: '9876543210',
  invoicePrefix: 'INV',
  rev: 1,
  settings: DEFAULT_SETTINGS,
  thresholds: DEFAULT_THRESHOLDS,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
};

describe('useCloudMutation', () => {
  it('fails safely without calling fn when activeStore is null', async () => {
    const setSyncStatus = vi.fn();
    const announce = vi.fn();
    const fn = vi.fn();

    const { result } = renderHook(() => useCloudMutation(null, setSyncStatus, announce));

    let outcome;
    await act(async () => {
      outcome = await result.current(fn, vi.fn(), 'Saved', 'Failed');
    });

    expect(fn).not.toHaveBeenCalled();
    expect(outcome).toEqual({ ok: false, error: 'No active merchant store selected.' });
    expect(announce).toHaveBeenCalledWith('No active merchant store selected.');
  });

  it('transitions syncing -> synced and invokes onSuccess on resolution', async () => {
    const setSyncStatus = vi.fn();
    const announce = vi.fn();
    const onSuccess = vi.fn();

    const { result } = renderHook(() => useCloudMutation(mockStore, setSyncStatus, announce));

    let outcome;
    await act(async () => {
      outcome = await result.current(async () => ({ id: 'x' }), onSuccess, 'Done!', 'Err');
    });

    expect(setSyncStatus).toHaveBeenNthCalledWith(1, 'syncing');
    expect(setSyncStatus).toHaveBeenNthCalledWith(2, 'synced');
    expect(onSuccess).toHaveBeenCalledWith({ id: 'x' });
    expect(announce).toHaveBeenCalledWith('Done!');
    expect(outcome).toEqual({ ok: true, data: { id: 'x' } });
  });

  it('transitions syncing -> error and announces error message on rejection', async () => {
    const setSyncStatus = vi.fn();
    const announce = vi.fn();
    const onSuccess = vi.fn();

    const { result } = renderHook(() => useCloudMutation(mockStore, setSyncStatus, announce));

    let outcome;
    await act(async () => {
      outcome = await result.current(
        async () => {
          throw new Error('Conflict 409');
        },
        onSuccess,
        'Done!',
        'Fallback error',
      );
    });

    expect(setSyncStatus).toHaveBeenNthCalledWith(1, 'syncing');
    expect(setSyncStatus).toHaveBeenNthCalledWith(2, 'error');
    expect(onSuccess).not.toHaveBeenCalled();
    expect(announce).toHaveBeenCalledWith('Conflict 409');
    expect(outcome).toEqual({ ok: false, error: 'Conflict 409' });
  });
});
