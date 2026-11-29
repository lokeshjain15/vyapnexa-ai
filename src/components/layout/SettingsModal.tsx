import { useEffect, useState } from 'react';
import type { StoreSettings, TriageThresholds } from '../../domain/types';
import { storeSettingsSchema, triageThresholdsSchema } from '../../domain/validation';
import { sanitizeStoreId } from '../../services/storeApi';
import { Modal } from '../ui/Modal';

interface SettingsModalProps {
  open: boolean;
  settings: StoreSettings;
  thresholds: TriageThresholds;
  storeId: string;
  onClose: () => void;
  onSave: (settings: StoreSettings, thresholds: TriageThresholds, storeId: string) => void;
}

export function SettingsModal({
  open,
  settings,
  thresholds,
  storeId,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);
  const [draftThresholds, setDraftThresholds] = useState<TriageThresholds>(thresholds);
  const [draftStoreId, setDraftStoreId] = useState(storeId);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraftSettings(settings);
    setDraftThresholds(thresholds);
    setDraftStoreId(storeId);
    setError(null);
  }, [open, settings, thresholds, storeId]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const sParsed = storeSettingsSchema.safeParse(draftSettings);
    const tParsed = triageThresholdsSchema.safeParse(draftThresholds);

    if (!sParsed.success) {
      setError(sParsed.error.issues[0]?.message ?? 'Invalid store settings.');
      return;
    }
    if (!tParsed.success) {
      setError(tParsed.error.issues[0]?.message ?? 'Invalid triage thresholds.');
      return;
    }
    onSave(sParsed.data, tParsed.data, sanitizeStoreId(draftStoreId));
    onClose();
  };

  return (
    <Modal open={open} title="Store & Triage Settings" onClose={onClose} maxWidthClass="max-w-lg">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="set-store" className="block text-xs font-medium text-slate-700">
              Store Name
            </label>
            <input
              id="set-store"
              type="text"
              autoFocus
              value={draftSettings.storeName}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, storeName: e.target.value })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-loc" className="block text-xs font-medium text-slate-700">
              Locality
            </label>
            <input
              id="set-loc"
              type="text"
              value={draftSettings.locality}
              onChange={(e) =>
                setDraftSettings({ ...draftSettings, locality: e.target.value })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-lead" className="block text-xs font-medium text-slate-700">
              Supplier Lead Time (days)
            </label>
            <input
              id="set-lead"
              type="number"
              min={1}
              max={60}
              value={draftSettings.supplierLeadTimeDays}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  supplierLeadTimeDays: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-safety" className="block text-xs font-medium text-slate-700">
              Safety Stock Buffer (days)
            </label>
            <input
              id="set-safety"
              type="number"
              min={0}
              max={30}
              value={draftSettings.safetyStockDays}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  safetyStockDays: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-margin" className="block text-xs font-medium text-slate-700">
              Min Target Profit Margin (%)
            </label>
            <input
              id="set-margin"
              type="number"
              min={0}
              max={60}
              value={draftSettings.minProfitMarginPct}
              onChange={(e) =>
                setDraftSettings({
                  ...draftSettings,
                  minProfitMarginPct: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label htmlFor="set-near" className="block text-xs font-medium text-slate-700">
              Near-Expiry Window (days)
            </label>
            <input
              id="set-near"
              type="number"
              min={1}
              max={60}
              value={draftThresholds.nearExpiryDays}
              onChange={(e) =>
                setDraftThresholds({
                  ...draftThresholds,
                  nearExpiryDays: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="set-dead" className="block text-xs font-medium text-slate-700">
              Dead-Stock Inactivity Window (days)
            </label>
            <input
              id="set-dead"
              type="number"
              min={7}
              max={180}
              value={draftThresholds.deadStockDays}
              onChange={(e) =>
                setDraftThresholds({
                  ...draftThresholds,
                  deadStockDays: Number(e.target.value),
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="sm:col-span-2">
            <label htmlFor="set-store-id" className="block text-xs font-medium text-slate-700">
              Cloud Sync Store ID (MongoDB)
            </label>
            <input
              id="set-store-id"
              type="text"
              value={draftStoreId}
              onChange={(e) => setDraftStoreId(e.target.value)}
              placeholder="default-store"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <p className="mt-1 text-[11px] text-slate-500">
              Use the same Store ID (letters, numbers, hyphens) across devices to sync inventory via MongoDB.
            </p>
          </div>
        </div>

        <label className="flex items-start gap-2 rounded-xl border border-slate-200 p-3 text-xs text-slate-800">
          <input
            type="checkbox"
            checked={draftSettings.enablePharmacyPromos}
            onChange={(e) =>
              setDraftSettings({
                ...draftSettings,
                enablePharmacyPromos: e.target.checked,
              })
            }
            className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-800"
          />
          <span>
            <strong>Allow OTC wellness promotions</strong> (Disabled by default for safety; prescription medicines remain permanently blocked).
          </span>
        </label>

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900"
          >
            Save Settings
          </button>
        </div>
      </form>
    </Modal>
  );
}
