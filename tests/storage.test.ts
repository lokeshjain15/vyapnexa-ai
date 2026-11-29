import { describe, expect, it } from 'vitest';
import {
  createInitialDemoState,
  exportStateBackupJson,
  LEGACY_STORAGE_KEY_V1,
  loadAppState,
  parseAndValidateBackupJson,
  saveAppState,
  STORAGE_KEY,
} from '../src/data/storage';

describe('Versioned LocalStorage Persistence & Migration', () => {
  it('saves and loads validated v2 state cleanly', () => {
    const initial = createInitialDemoState('2026-11-29');
    initial.settings.storeName = 'Sharma Kirana Store';
    expect(saveAppState(initial)).toBe(true);

    const loaded = loadAppState('2026-11-29');
    expect(loaded.recoveredFromError).toBe(false);
    expect(loaded.state.schemaVersion).toBe(2);
    expect(loaded.state.settings.storeName).toBe('Sharma Kirana Store');
    expect(loaded.state.products.length).toBe(20);
  });

  it('migrates legacy v1 state into v2 with batches preserved', () => {
    const legacyV1 = {
      schemaVersion: 1,
      products: [
        {
          id: 'leg-1',
          name: 'Legacy Wheat Flour',
          sku: 'GRC-WHT-1',
          category: 'Groceries',
          quantity: 15,
          unit: 'packs',
          costPrice: 40,
          sellingPrice: 55,
          minStockThreshold: 5,
          isPerishable: false,
          expiryDate: null,
          lastSaleDate: null,
          salesHistory: [],
          createdAt: '2026-11-01',
        },
      ],
      settings: {
        storeName: 'Legacy Mart',
        locality: 'Dadar',
        contactInfo: '',
        currencySymbol: '₹',
        supplierLeadTimeDays: 3,
        safetyStockDays: 2,
        allowBelowCostOverride: false,
        enablePharmacyPromos: false,
      },
      thresholds: {
        nearExpiryDays: 7,
        deadStockDays: 30,
        minHistoryDaysForDeadStock: 14,
        excessStockDaysCover: 45,
      },
      campaigns: [],
      onboardingDismissed: true,
    };
    window.localStorage.setItem(LEGACY_STORAGE_KEY_V1, JSON.stringify(legacyV1));

    const loaded = loadAppState('2026-11-29');
    expect(loaded.migratedFromV1).toBe(true);
    expect(loaded.state.schemaVersion).toBe(2);
    expect(loaded.state.products[0]?.batches).toHaveLength(1);
    expect(loaded.state.products[0]?.batches[0]?.quantity).toBe(15);
  });

  it('validates JSON backup export and restore and rejects invalid files', () => {
    const initial = createInitialDemoState('2026-11-29');
    const json = exportStateBackupJson(initial);
    const restored = parseAndValidateBackupJson(json);
    expect(restored.valid).toBe(true);
    expect(restored.state?.products).toHaveLength(20);

    const invalid = parseAndValidateBackupJson('{"not":"valid"}');
    expect(invalid.valid).toBe(false);
  });

  it('recovers safely with demo state when localStorage is corrupted', () => {
    window.localStorage.setItem(STORAGE_KEY, '{corrupted-json');
    const loaded = loadAppState('2026-11-29');
    expect(loaded.recoveredFromError).toBe(true);
    expect(loaded.state.schemaVersion).toBe(2);
    expect(loaded.state.products.length).toBe(20);
  });
});
