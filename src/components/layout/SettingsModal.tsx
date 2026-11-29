import { useEffect, useState } from 'react';
import type { StoreSettings, TriageThresholds } from '../../domain/types';
import { storeSettingsSchema, triageThresholdsSchema } from '../../domain/validation';
import {
  createRemoteStore,
  saveCloudCredentials,
  type CloudCredentials,
} from '../../services/storeApi';
import { Modal } from '../ui/Modal';

type CloudFlow = 'idle' | 'creating' | 'created' | 'connecting';

interface SettingsModalProps {
  open: boolean;
  settings: StoreSettings;
  thresholds: TriageThresholds;
  cloudCredentials: CloudCredentials | null;
  onClose: () => void;
  onSave: (settings: StoreSettings, thresholds: TriageThresholds) => void;
  onCloudConnect: (creds: CloudCredentials) => void;
  onCloudDisconnect: () => void;
}

export function SettingsModal({
  open,
  settings,
  thresholds,
  cloudCredentials,
  onClose,
  onSave,
  onCloudConnect,
  onCloudDisconnect,
}: SettingsModalProps) {
  const [draftSettings, setDraftSettings] = useState<StoreSettings>(settings);
  const [draftThresholds, setDraftThresholds] = useState<TriageThresholds>(thresholds);
  const [error, setError] = useState<string | null>(null);

  // Cloud sync state
  const [cloudFlow, setCloudFlow] = useState<CloudFlow>('idle');
  const [newToken, setNewToken] = useState<string | null>(null);
  const [newStoreId, setNewStoreId] = useState<string | null>(null);
  const [connectStoreId, setConnectStoreId] = useState('');
  const [connectToken, setConnectToken] = useState('');
  const [tokenCopied, setTokenCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraftSettings(settings);
    setDraftThresholds(thresholds);
    setError(null);
    setCloudFlow('idle');
    setNewToken(null);
    setNewStoreId(null);
    setConnectStoreId('');
    setConnectToken('');
    setTokenCopied(false);
  }, [open, settings, thresholds]);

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
    onSave(sParsed.data, tParsed.data);
    onClose();
  };

  const handleCreateStore = async () => {
    setCloudFlow('creating');
    setError(null);
    const result = await createRemoteStore();
    if (result.ok && result.storeId && result.accessToken) {
      setNewStoreId(result.storeId);
      setNewToken(result.accessToken);
      setCloudFlow('created');
      const creds: CloudCredentials = {
        storeId: result.storeId,
        accessToken: result.accessToken,
      };
      saveCloudCredentials(creds);
      onCloudConnect(creds);
    } else {
      setError(result.error ?? 'Failed to create cloud store.');
      setCloudFlow('idle');
    }
  };

  const handleConnectExisting = () => {
    const sid = connectStoreId.trim();
    const tok = connectToken.trim();
    if (sid.length < 2 || tok.length < 32) {
      setError('Store ID must be ≥ 2 chars and token must be ≥ 32 hex chars.');
      return;
    }
    const creds: CloudCredentials = { storeId: sid, accessToken: tok };
    saveCloudCredentials(creds);
    onCloudConnect(creds);
    setCloudFlow('idle');
    setError(null);
  };

  const handleCopyToken = async () => {
    if (!newToken) return;
    try {
      await navigator.clipboard.writeText(newToken);
      setTokenCopied(true);
    } catch {
      // Fallback: select the text
    }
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

        {/* ── Cloud Sync Section ── */}
        <div className="rounded-xl border border-slate-200 p-3 space-y-2">
          <p className="text-xs font-semibold text-slate-700">Cloud Sync</p>

          {cloudFlow === 'created' && newStoreId && newToken ? (
            <div className="space-y-2">
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 space-y-2">
                <p className="text-xs font-semibold text-emerald-800">✓ Cloud Store Created</p>
                <p className="text-[11px] text-slate-600">
                  <strong>Store ID:</strong>{' '}
                  <code className="rounded bg-slate-100 px-1 py-0.5 text-[10px]">{newStoreId}</code>
                </p>
                <div>
                  <p className="text-[11px] font-semibold text-slate-700">Access Token:</p>
                  <div className="mt-1 flex items-center gap-2">
                    <code className="flex-1 break-all rounded bg-slate-100 px-2 py-1 text-[10px] font-mono">
                      {newToken}
                    </code>
                    <button
                      type="button"
                      onClick={handleCopyToken}
                      className="shrink-0 rounded-lg bg-emerald-800 px-3 py-1.5 text-[10px] font-semibold text-white hover:bg-emerald-900"
                    >
                      {tokenCopied ? 'Copied ✓' : 'Copy'}
                    </button>
                  </div>
                </div>
                <div className="rounded-lg bg-amber-50 border border-amber-200 p-2">
                  <p className="text-[11px] font-semibold text-amber-800">
                    ⚠️ SAVE THIS TOKEN NOW — it cannot be shown again.
                  </p>
                  <p className="text-[10px] text-amber-700 mt-1">
                    This is a bearer credential. Anyone with this token can access your store data. Keep it safe like a password.
                  </p>
                </div>
              </div>
            </div>
          ) : cloudFlow === 'connecting' ? (
            <div className="space-y-2">
              <div>
                <label htmlFor="connect-sid" className="block text-[11px] font-medium text-slate-600">
                  Store ID
                </label>
                <input
                  id="connect-sid"
                  type="text"
                  value={connectStoreId}
                  onChange={(e) => setConnectStoreId(e.target.value)}
                  placeholder="store-abc123..."
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                />
              </div>
              <div>
                <label htmlFor="connect-tok" className="block text-[11px] font-medium text-slate-600">
                  Access Token
                </label>
                <input
                  id="connect-tok"
                  type="password"
                  value={connectToken}
                  onChange={(e) => setConnectToken(e.target.value)}
                  placeholder="32+ hex characters"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-mono"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleConnectExisting}
                  className="rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900"
                >
                  Connect
                </button>
                <button
                  type="button"
                  onClick={() => { setCloudFlow('idle'); setError(null); }}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : cloudCredentials ? (
            <div className="space-y-1.5">
              <p className="text-[11px] text-emerald-700 font-medium">
                ✓ Connected to cloud store
              </p>
              <p className="text-[11px] text-slate-500">
                Store ID:{' '}
                <code className="rounded bg-slate-100 px-1 py-0.5 text-[10px]">
                  {cloudCredentials.storeId}
                </code>
              </p>
              <button
                type="button"
                onClick={onCloudDisconnect}
                className="rounded-lg border border-rose-300 bg-rose-50 px-3 py-1.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100"
              >
                Disconnect Cloud Sync
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-[11px] text-slate-500">
                Your data is stored locally in this browser. Create a cloud store to sync across devices.
              </p>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleCreateStore}
                  disabled={cloudFlow === 'creating'}
                  className="rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
                >
                  {cloudFlow === 'creating' ? 'Creating...' : 'Create Cloud Store'}
                </button>
                <button
                  type="button"
                  onClick={() => setCloudFlow('connecting')}
                  className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-slate-600 hover:bg-slate-50"
                >
                  Connect Existing Store
                </button>
              </div>
            </div>
          )}
        </div>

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
