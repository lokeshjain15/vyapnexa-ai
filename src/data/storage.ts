import { z } from 'zod';
import { ensureProductBatches } from '../domain/batchEngine.js';
import { getTodayISO } from '../domain/dateUtils.js';
import type { AppStateV2 } from '../domain/types.js';
import {
  DEFAULT_SETTINGS,
  DEFAULT_THRESHOLDS,
  inventoryMovementSchema,
  productSchema,
  storeSettingsSchema,
  triageThresholdsSchema,
} from '../domain/validation.js';
import { createDemoProducts, createInitialDemoMovements } from './demoData.js';

export const STORAGE_KEY = 'shopsense_ai_state_v2';
export const LEGACY_STORAGE_KEY_V1 = 'shopsense_ai_state_v1';

const campaignRecordSchema = z.object({
  id: z.string().min(1),
  createdAt: z.string().min(1),
  storeName: z.string().min(1),
  locality: z.string().min(1),
  language: z.enum(['English', 'Hindi', 'Hinglish', 'Marathi', 'Gujarati']),
  tone: z.string().min(1),
  offerValidUntil: z.string().min(1),
  source: z.enum(['gemini', 'template-fallback']),
  productNames: z.array(z.string()),
  headline: z.string(),
  whatsappMessage: z.string(),
  whatsappStatus: z.string(),
  posterTitle: z.string(),
  posterBody: z.string(),
  callToAction: z.string(),
});

export const appStateV2Schema: z.ZodType<AppStateV2> = z.object({
  schemaVersion: z.literal(2),
  products: z.array(productSchema),
  movements: z.array(inventoryMovementSchema),
  settings: storeSettingsSchema,
  thresholds: triageThresholdsSchema,
  campaigns: z.array(campaignRecordSchema),
  onboardingDismissed: z.boolean(),
});

export function createInitialDemoState(referenceDate: string = getTodayISO()): AppStateV2 {
  const products = createDemoProducts(referenceDate);
  return {
    schemaVersion: 2,
    products,
    movements: createInitialDemoMovements(products, referenceDate),
    settings: { ...DEFAULT_SETTINGS },
    thresholds: { ...DEFAULT_THRESHOLDS },
    campaigns: [],
    onboardingDismissed: false,
  };
}

export function createEmptyStoreState(
  settings: AppStateV2['settings'] = DEFAULT_SETTINGS,
  thresholds: AppStateV2['thresholds'] = DEFAULT_THRESHOLDS,
): AppStateV2 {
  return {
    schemaVersion: 2,
    products: [],
    movements: [],
    settings: { ...settings },
    thresholds: { ...thresholds },
    campaigns: [],
    onboardingDismissed: true,
  };
}

/**
 * Migrates a legacy v1 state payload (without batches/movements/minProfitMarginPct)
 * into a validated v2 state without losing merchant data.
 */
export function migrateLegacyState(raw: unknown): AppStateV2 | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  if (obj.schemaVersion !== 1 || !Array.isArray(obj.products)) return null;

  const migratedProducts = obj.products.map((p) => {
    const prod = p as Record<string, unknown>;
    return ensureProductBatches({
      ...(prod as unknown as AppStateV2['products'][number]),
      batches: Array.isArray(prod.batches)
        ? (prod.batches as AppStateV2['products'][number]['batches'])
        : [],
    });
  });

  const rawSettings = (obj.settings ?? {}) as Record<string, unknown>;
  const migratedSettings = {
    ...DEFAULT_SETTINGS,
    ...rawSettings,
    minProfitMarginPct:
      typeof rawSettings.minProfitMarginPct === 'number'
        ? rawSettings.minProfitMarginPct
        : DEFAULT_SETTINGS.minProfitMarginPct,
  };

  const rawCampaigns = Array.isArray(obj.campaigns) ? obj.campaigns : [];
  const migratedCampaigns = rawCampaigns.map((c) => ({
    ...(c as Record<string, unknown>),
    whatsappStatus:
      typeof (c as Record<string, unknown>).whatsappStatus === 'string'
        ? (c as Record<string, unknown>).whatsappStatus
        : '',
  }));

  const candidate = {
    schemaVersion: 2 as const,
    products: migratedProducts.map((batches, idx) => ({
      ...(obj.products as AppStateV2['products'])[idx],
      batches,
    })),
    movements: [],
    settings: migratedSettings,
    thresholds: obj.thresholds ?? DEFAULT_THRESHOLDS,
    campaigns: migratedCampaigns,
    onboardingDismissed: Boolean(obj.onboardingDismissed),
  };

  const validated = appStateV2Schema.safeParse(candidate);
  return validated.success ? validated.data : null;
}

export function loadAppState(referenceDate: string = getTodayISO()): {
  state: AppStateV2;
  recoveredFromError: boolean;
  migratedFromV1: boolean;
} {
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY);
    if (rawV2) {
      const parsedJson: unknown = JSON.parse(rawV2);
      const validated = appStateV2Schema.safeParse(parsedJson);
      if (validated.success) {
        return { state: validated.data, recoveredFromError: false, migratedFromV1: false };
      }
      return {
        state: createInitialDemoState(referenceDate),
        recoveredFromError: true,
        migratedFromV1: false,
      };
    }

    const rawV1 = window.localStorage.getItem(LEGACY_STORAGE_KEY_V1);
    if (rawV1) {
      const parsedV1: unknown = JSON.parse(rawV1);
      const migrated = migrateLegacyState(parsedV1);
      if (migrated) {
        saveAppState(migrated);
        return { state: migrated, recoveredFromError: false, migratedFromV1: true };
      }
      return {
        state: createInitialDemoState(referenceDate),
        recoveredFromError: true,
        migratedFromV1: false,
      };
    }

    return {
      state: createInitialDemoState(referenceDate),
      recoveredFromError: false,
      migratedFromV1: false,
    };
  } catch {
    return {
      state: createInitialDemoState(referenceDate),
      recoveredFromError: true,
      migratedFromV1: false,
    };
  }
}

export function saveAppState(state: AppStateV2): boolean {
  try {
    const validated = appStateV2Schema.safeParse(state);
    if (!validated.success) return false;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(validated.data));
    return true;
  } catch {
    return false;
  }
}

export function exportStateBackupJson(state: AppStateV2): string {
  return JSON.stringify(state, null, 2);
}

export function parseAndValidateBackupJson(jsonText: string): {
  valid: boolean;
  state?: AppStateV2;
  error?: string;
} {
  if (jsonText.length > 2 * 1024 * 1024) {
    return { valid: false, error: 'Backup file exceeds 2 MB size limit.' };
  }
  try {
    const parsed: unknown = JSON.parse(jsonText);
    const v2 = appStateV2Schema.safeParse(parsed);
    if (v2.success) {
      return { valid: true, state: v2.data };
    }
    const migrated = migrateLegacyState(parsed);
    if (migrated) {
      return { valid: true, state: migrated };
    }
    return { valid: false, error: 'Backup JSON does not match VyapNexa AI schema.' };
  } catch {
    return { valid: false, error: 'Invalid JSON file.' };
  }
}
