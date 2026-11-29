import { useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Megaphone,
  ShieldAlert,
  Square,
  Tag,
} from 'lucide-react';
import { buildClearanceRecommendation } from '../../domain/discountEngine';
import type { Product, StoreSettings, TriageResult } from '../../domain/types';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusBadge } from '../ui/StatusBadge';

interface ClearanceViewProps {
  products: Product[];
  triageMap: Map<string, TriageResult>;
  settings: StoreSettings;
  customDiscounts: Record<string, number>;
  onChangeDiscount: (productId: string, discountPct: number) => void;
  onToggleBelowCostOverride: (allowed: boolean) => void;
  onSendToPromo: (productIds: string[]) => void;
}

export function ClearanceView({
  products,
  triageMap,
  settings,
  customDiscounts,
  onChangeDiscount,
  onToggleBelowCostOverride,
  onSendToPromo,
}: ClearanceViewProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [overrideConfirmOpen, setOverrideConfirmOpen] = useState(false);
  const c = settings.currencySymbol;

  const candidates = products
    .map((product) => {
      const triage = triageMap.get(product.id)!;
      const customDiscountPct = customDiscounts[product.id];
      return buildClearanceRecommendation(product, triage, {
        customDiscountPct,
        settings,
      });
    })
    .filter(
      (rec) =>
        rec.triage.flags.includes('NEAR_EXPIRY') ||
        rec.triage.flags.includes('DEAD_STOCK') ||
        rec.triage.flags.includes('EXCESS_STOCK') ||
        rec.triage.flags.includes('EXPIRED'),
    )
    .sort((a, b) => b.triage.priorityScore - a.triage.priorityScore);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const eligibleSelected = selectedIds.filter((id) =>
    candidates.some((item) => item.product.id === id && item.promoEligible),
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-emerald-950 sm:text-2xl">
            Smart Clearance &amp; Profit Simulator
          </h1>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            Simulate markdowns for eligible near-expiry, slow-moving, and excess stock. Zero-stock, expired, and restricted pharmacy items are automatically blocked.
          </p>
        </div>

        <button
          type="button"
          disabled={eligibleSelected.length === 0}
          onClick={() => onSendToPromo(eligibleSelected)}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
        >
          <Megaphone className="h-4 w-4" aria-hidden="true" />
          Promote {eligibleSelected.length > 0 ? `${eligibleSelected.length} Selected` : 'Selected'}
        </button>
      </div>

      {/* Policy Bar */}
      <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-2.5 text-xs text-amber-950">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <p className="font-semibold">
              Margin &amp; Safety Guardrails Active (Min Target Margin: {settings.minProfitMarginPct}%)
            </p>
            <p className="mt-0.5 text-amber-900/90">
              Expired and zero-stock items are permanently blocked. Pharmacy/OTC promos are off by default. Below-cost discounts require explicit confirmation.
            </p>
          </div>
        </div>

        <label className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800">
          <input
            type="checkbox"
            checked={settings.allowBelowCostOverride}
            onChange={(e) => {
              if (e.target.checked) {
                setOverrideConfirmOpen(true);
              } else {
                onToggleBelowCostOverride(false);
              }
            }}
            className="h-4 w-4 rounded border-slate-300 text-emerald-800"
          />
          Allow below-cost override
        </label>
      </div>

      {settings.allowBelowCostOverride && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-xs font-semibold text-rose-900"
        >
          <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
          LOSS WARNING: Below-cost override is enabled. Clearing items below purchase cost will incur negative gross profit.
        </div>
      )}

      {candidates.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-emerald-200 bg-white p-8 text-center sm:p-10">
          <Tag className="h-8 w-8 text-emerald-700" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-emerald-950">
            {products.length === 0
              ? 'Your store inventory is empty'
              : 'No items currently require clearance'}
          </p>
          <p className="mt-1 max-w-md text-xs text-slate-600">
            {products.length === 0
              ? 'Add products in Inventory first to simulate near-expiry, slow-moving, or excess-stock markdowns.'
              : 'None of your products are near expiry, slow-moving, or overstocked right now. To promote regular in-stock items, use Promo Assistant.'}
          </p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {candidates.map((rec) => {
            const isSelected = eligibleSelected.includes(rec.product.id);
            return (
              <article
                key={rec.product.id}
                className={`min-w-0 rounded-2xl border bg-white p-4 shadow-xs sm:p-5 ${
                  rec.promoEligible
                    ? isSelected
                      ? 'border-emerald-700 ring-2 ring-emerald-700/20'
                      : 'border-slate-200/90'
                    : 'border-rose-200 bg-rose-50/30'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h2 className="text-base font-semibold text-slate-900">
                        {rec.product.name}
                      </h2>
                      {rec.triage.flags.map((flag) => (
                        <StatusBadge key={flag} flag={flag} />
                      ))}
                    </div>
                    <p className="mt-1 text-xs text-slate-600">
                      {rec.targetClearanceQty} {rec.product.unit} eligible • Cost {c}{rec.product.costPrice} • MRP {c}{rec.product.sellingPrice}
                      {rec.product.expiryDate ? ` • Exp: ${rec.product.expiryDate}` : ''}
                    </p>
                  </div>

                  {rec.promoEligible && (
                    <button
                      type="button"
                      onClick={() => toggleSelect(rec.product.id)}
                      aria-pressed={isSelected}
                      aria-label={`Select ${rec.product.name} for promotion`}
                      className="rounded-lg p-1.5 text-emerald-800 hover:bg-emerald-50"
                    >
                      {isSelected ? (
                        <CheckSquare className="h-5 w-5" aria-hidden="true" />
                      ) : (
                        <Square className="h-5 w-5" aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>

                {!rec.promoEligible ? (
                  <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900">
                    <p className="font-semibold">Promotion Blocked</p>
                    <p className="mt-0.5">{rec.blockedReason}</p>
                    <p className="mt-1 font-medium text-rose-800">
                      Recommended action: {rec.triage.recommendedAction}
                    </p>
                  </div>
                ) : (
                  <div className="mt-4 space-y-3">
                    <div className="space-y-2 rounded-xl bg-[#f5f2eb] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor={`disc-${rec.product.id}`}
                          className="flex items-center gap-1 text-xs font-medium text-slate-700"
                        >
                          <Tag className="h-3.5 w-3.5 text-emerald-800" aria-hidden="true" />
                          Simulator Discount % (Suggested {rec.suggestedDiscountPct}%, Break-even max {rec.maxSafeDiscountPct}%)
                        </label>
                        <span className="text-xs font-semibold text-slate-600">
                          Valid ≤ {rec.maxValidUntil}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
                        <input
                          type="range"
                          min={0}
                          max={settings.allowBelowCostOverride ? 80 : Math.max(rec.maxSafeDiscountPct, 0)}
                          value={rec.appliedDiscountPct}
                          aria-label={`Discount slider for ${rec.product.name}`}
                          onChange={(e) =>
                            onChangeDiscount(rec.product.id, Number(e.target.value))
                          }
                          className="h-2 min-w-[120px] flex-1 accent-emerald-800"
                        />
                        <input
                          id={`disc-${rec.product.id}`}
                          type="number"
                          min={0}
                          max={90}
                          value={rec.appliedDiscountPct}
                          onChange={(e) =>
                            onChangeDiscount(rec.product.id, Number(e.target.value))
                          }
                          className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1 text-sm font-semibold"
                        />
                        <span className="text-sm font-bold text-emerald-900">
                          Offer: {c}{rec.discountedPrice}
                        </span>
                      </div>
                    </div>

                    {(rec.belowCostWarning || rec.belowMinMarginWarning) && (
                      <p className="text-xs font-medium text-amber-800">
                        {rec.isBelowCost
                          ? 'Loss alert: Discounted price is below purchase cost (negative margin).'
                          : rec.belowCostWarning
                            ? `Capped at ${rec.maxSafeDiscountPct}% to prevent selling below cost.`
                            : `Margin (${rec.estimatedMarginPct}%) is below your ${settings.minProfitMarginPct}% target.`}
                      </p>
                    )}

                    <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                      <div className="rounded-lg border border-slate-200 p-2">
                        <p className="text-[11px] text-slate-500">Hypothetical Rev.</p>
                        <p className="mt-0.5 font-bold text-slate-900">
                          {c}{rec.estimatedRecoveryValue.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 p-2">
                        <p className="text-[11px] text-slate-500">Est. Gross Profit</p>
                        <p
                          className={`mt-0.5 font-bold ${
                            rec.estimatedGrossMargin >= 0 ? 'text-emerald-800' : 'text-rose-700'
                          }`}
                        >
                          {c}{rec.estimatedGrossMargin.toLocaleString('en-IN')} ({rec.estimatedMarginPct}%)
                        </p>
                      </div>
                      <div className="rounded-lg border border-slate-200 p-2">
                        <p className="text-[11px] text-slate-500">Avoided Write-Off</p>
                        <p className="mt-0.5 font-bold text-slate-900">
                          {c}{rec.estimatedAvoidedWriteOff.toLocaleString('en-IN')}
                        </p>
                      </div>
                      <div className="flex items-center">
                        <button
                          type="button"
                          onClick={() => onSendToPromo([rec.product.id])}
                          aria-label={`Create promotion for ${rec.product.name}`}
                          className="w-full rounded-lg border border-emerald-800/30 bg-emerald-50 px-2.5 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                        >
                          Create Promo
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={overrideConfirmOpen}
        title="Enable Below-Cost Pricing Override?"
        description="Allowing discounts below purchase cost can cause direct financial losses. Only enable this for urgent perishable recovery. Continue?"
        confirmLabel="Enable Override"
        onCancel={() => setOverrideConfirmOpen(false)}
        onConfirm={() => {
          onToggleBelowCostOverride(true);
          setOverrideConfirmOpen(false);
        }}
      />
    </div>
  );
}
