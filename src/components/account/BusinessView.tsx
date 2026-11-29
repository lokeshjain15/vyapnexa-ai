import { useState } from 'react';
import { Building2, History, Save } from 'lucide-react';
import {
  BUSINESS_CATEGORIES,
  LANGUAGES,
  type AppLanguage,
  type AuditLogRecord,
  type BusinessCategory,
  type BusinessStore,
} from '../../domain/saasTypes';
import { saasApi } from '../../services/saasApi';

interface BusinessViewProps {
  store: BusinessStore;
  auditLogs: AuditLogRecord[];
  isDemoMode: boolean;
  onStoreUpdated: (store: BusinessStore) => void;
  onAnnounce: (msg: string) => void;
}

export function BusinessView({
  store,
  auditLogs,
  isDemoMode,
  onStoreUpdated,
  onAnnounce,
}: BusinessViewProps) {
  const [draft, setDraft] = useState<BusinessStore>(store);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isDemoMode) {
      onAnnounce('Business settings are read-only in public Demo Mode.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const res = await saasApi.updateBusiness(store.storeId, {
        shopName: draft.shopName,
        businessCategory: draft.businessCategory,
        address: draft.address,
        neighborhood: draft.neighborhood,
        city: draft.city,
        state: draft.state,
        pinCode: draft.pinCode,
        contactNumber: draft.contactNumber,
        gstin: draft.gstin,
        description: draft.description,
        currency: draft.currency,
        timeZone: draft.timeZone,
        preferredPromoLanguage: draft.preferredPromoLanguage,
        invoicePrefix: draft.invoicePrefix,
        taxEnabled: draft.taxEnabled,
        taxRatePct: draft.taxRatePct,
        settings: {
          ...draft.settings,
          storeName: draft.shopName,
          locality: `${draft.neighborhood}, ${draft.city}`,
          contactInfo: draft.contactNumber || draft.settings.contactInfo,
          currencySymbol: draft.currency,
        },
        thresholds: draft.thresholds,
        expectedRev: store.rev,
      });
      onStoreUpdated(res.store);
      setDraft(res.store);
      onAnnounce('Saved business profile and store preferences to MongoDB.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save business settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">My Business</h1>
          <p className="text-xs text-slate-500">
            Shop details, invoice configuration, stock thresholds, and audit history.
          </p>
        </div>
        <span className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-mono text-slate-600">
          Store ID: {store.storeId} · rev {store.rev}
        </span>
      </div>

      {error && (
        <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-700">
          {error}
        </p>
      )}

      <form onSubmit={handleSave} className="rounded-2xl border border-slate-200 bg-white p-5 space-y-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <Building2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Shop Profile &amp; Preferences
        </h2>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Shop Name</label>
            <input
              type="text"
              value={draft.shopName}
              onChange={(e) => setDraft({ ...draft, shopName: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Category</label>
            <select
              value={draft.businessCategory}
              onChange={(e) => setDraft({ ...draft, businessCategory: e.target.value as BusinessCategory })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {BUSINESS_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Contact Number</label>
            <input
              type="text"
              value={draft.contactNumber}
              onChange={(e) => setDraft({ ...draft, contactNumber: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Neighborhood</label>
            <input
              type="text"
              value={draft.neighborhood}
              onChange={(e) => setDraft({ ...draft, neighborhood: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">City</label>
            <input
              type="text"
              value={draft.city}
              onChange={(e) => setDraft({ ...draft, city: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">State</label>
            <input
              type="text"
              value={draft.state}
              onChange={(e) => setDraft({ ...draft, state: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700">Address</label>
            <input
              type="text"
              value={draft.address}
              onChange={(e) => setDraft({ ...draft, address: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">PIN Code</label>
            <input
              type="text"
              value={draft.pinCode}
              onChange={(e) => setDraft({ ...draft, pinCode: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">GSTIN (Optional)</label>
            <input
              type="text"
              value={draft.gstin}
              onChange={(e) => setDraft({ ...draft, gstin: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Invoice Prefix</label>
            <input
              type="text"
              value={draft.invoicePrefix}
              onChange={(e) => setDraft({ ...draft, invoicePrefix: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Promo Language</label>
            <select
              value={draft.preferredPromoLanguage}
              onChange={(e) => setDraft({ ...draft, preferredPromoLanguage: e.target.value as AppLanguage })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {LANGUAGES.map((l) => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Near-Expiry Window (days)</label>
            <input
              type="number"
              min={1}
              max={60}
              value={draft.thresholds.nearExpiryDays}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  thresholds: { ...draft.thresholds, nearExpiryDays: Number(e.target.value) },
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Supplier Lead Time (days)</label>
            <input
              type="number"
              min={1}
              max={60}
              value={draft.settings.supplierLeadTimeDays}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  settings: { ...draft.settings, supplierLeadTimeDays: Number(e.target.value) },
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Min Profit Margin (%)</label>
            <input
              type="number"
              min={0}
              max={60}
              value={draft.settings.minProfitMarginPct}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  settings: { ...draft.settings, minProfitMarginPct: Number(e.target.value) },
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 pt-4">
          <button
            type="submit"
            disabled={saving || isDemoMode}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Business Profile'}
          </button>
        </div>
      </form>

      {/* Audit History */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <History className="h-4 w-4 text-emerald-700" aria-hidden="true" />
          Recent Audit Logs
        </h2>
        {auditLogs.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">No audit events recorded yet.</p>
        ) : (
          <div className="mt-3 max-h-64 overflow-y-auto divide-y divide-slate-100">
            {auditLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                <div>
                  <span className="font-semibold text-slate-800">{log.action}</span>{' '}
                  <span className="text-slate-500">— {log.details}</span>
                </div>
                <span className="shrink-0 font-mono text-[11px] text-slate-400">
                  {log.timestamp.slice(0, 16).replace('T', ' ')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
