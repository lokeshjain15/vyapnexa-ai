import {
  AlertOctagon,
  ArrowUpRight,
  Boxes,
  Clock,
  IndianRupee,
  Megaphone,
  PackageCheck,
  PackageX,
  RefreshCw,
  TrendingDown,
} from 'lucide-react';
import type {
  DashboardMetrics,
  HealthBreakdownItem,
} from '../../domain/analyticsEngine';
import type { Product, StoreSettings, TriageResult } from '../../domain/types';
import { PriorityBadge, StatusBadge } from '../ui/StatusBadge';
import type { ActiveTab } from '../layout/AppShell';

interface DashboardViewProps {
  products: Product[];
  triageMap: Map<string, TriageResult>;
  metrics: DashboardMetrics;
  healthBreakdown: HealthBreakdownItem[];
  settings: StoreSettings;
  onNavigate: (tab: ActiveTab) => void;
  onPromoteProduct: (productId: string) => void;
  onRestockProduct: (product: Product) => void;
  onQuarantineProduct: (product: Product) => void;
}

const FLAG_BAR_COLORS: Record<string, string> = {
  EXPIRED: 'bg-rose-600',
  NEAR_EXPIRY: 'bg-amber-500',
  OUT_OF_STOCK: 'bg-red-600',
  LOW_STOCK: 'bg-orange-500',
  DEAD_STOCK: 'bg-stone-500',
  EXCESS_STOCK: 'bg-sky-600',
  HEALTHY: 'bg-emerald-600',
};

const FLAG_STROKE_COLORS: Record<string, string> = {
  EXPIRED: '#e11d48',
  NEAR_EXPIRY: '#f59e0b',
  OUT_OF_STOCK: '#dc2626',
  LOW_STOCK: '#f97316',
  DEAD_STOCK: '#78716c',
  EXCESS_STOCK: '#0284c7',
  HEALTHY: '#059669',
};

export function DashboardView({
  products,
  triageMap,
  metrics,
  healthBreakdown,
  settings,
  onNavigate,
  onPromoteProduct,
  onRestockProduct,
  onQuarantineProduct,
}: DashboardViewProps) {
  const c = settings.currencySymbol;

  const prioritizedActions = products
    .map((product) => ({
      product,
      triage: triageMap.get(product.id)!,
    }))
    .filter((item) => item.triage && item.triage.primaryFlag !== 'HEALTHY')
    .sort((a, b) => b.triage.priorityScore - a.triage.priorityScore)
    .slice(0, 8);

  const nonZero = healthBreakdown.filter((h) => h.count > 0);
  const totalCount = products.length || 1;
  const radius = 52;
  const circumference = 2 * Math.PI * radius;
  let offsetAccumulator = 0;

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-emerald-950 sm:text-2xl">
            Smart Inventory Dashboard
          </h1>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            {metrics.uniqueAtRiskCount} at-risk SKU(s) of {metrics.totalProducts} products · Deterministic batch analysis.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('inventory')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-900/20 bg-white px-3 py-2 text-xs font-semibold text-emerald-950 hover:bg-emerald-50 sm:text-sm"
          >
            Manage Inventory
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => onNavigate('promo')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 sm:text-sm"
          >
            <Megaphone className="h-4 w-4" aria-hidden="true" />
            Launch Promo
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <section aria-label="Key inventory metrics" className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <article className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-xs transition-shadow hover:shadow-sm sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 sm:text-xs">
              Total Stock Value
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Boxes className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-lg font-bold tabular-nums text-slate-900 sm:text-2xl">
            {c}{metrics.totalCostValue.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-slate-600 sm:text-xs">
            {metrics.totalProducts} SKUs · {metrics.totalUnits} units
          </p>
          <p className="text-[11px] tabular-nums text-slate-500 sm:text-xs">
            Retail {c}{metrics.totalRetailValue.toLocaleString('en-IN')}
          </p>
        </article>

        <article className="min-w-0 rounded-2xl border border-amber-200 bg-white p-3.5 shadow-xs transition-shadow hover:shadow-sm sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-amber-800 sm:text-xs">
              Capital at Risk
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <IndianRupee className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-lg font-bold tabular-nums text-amber-950 sm:text-2xl">
            {c}{metrics.valueAtRisk.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-slate-600 sm:text-xs">
            Near-exp {c}{metrics.nearExpiryStockValue.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] tabular-nums text-slate-500 sm:text-xs">
            Dead {c}{metrics.deadStockValue.toLocaleString('en-IN')}
          </p>
        </article>

        <article className="min-w-0 rounded-2xl border border-rose-200 bg-white p-3.5 shadow-xs transition-shadow hover:shadow-sm sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-rose-800 sm:text-xs">
              Expiry &amp; Stockouts
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-700">
              <Clock className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-lg font-bold tabular-nums text-rose-950 sm:text-2xl">
            {metrics.nearExpiryCount} Near · {metrics.expiredCount} Exp
          </p>
          <p className="mt-1 text-[11px] text-slate-600 sm:text-xs">
            {metrics.outOfStockCount} out-of-stock
          </p>
          <p className="text-[11px] text-slate-500 sm:text-xs">
            {metrics.lowStockCount} low-stock
          </p>
        </article>

        <article className="min-w-0 rounded-2xl border border-emerald-200 bg-white p-3.5 shadow-xs transition-shadow hover:shadow-sm sm:p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800 sm:text-xs">
              Recovery vs Realized
            </span>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <TrendingDown className="h-4 w-4" aria-hidden="true" />
            </span>
          </div>
          <p className="mt-2 text-lg font-bold tabular-nums text-emerald-950 sm:text-2xl">
            {c}{metrics.potentialClearanceRecovery.toLocaleString('en-IN')}
          </p>
          <p className="mt-1 text-[11px] text-slate-600 sm:text-xs">
            Est. clearance recovery
          </p>
          <p className="text-[11px] tabular-nums text-slate-500 sm:text-xs">
            Recorded sales {c}{metrics.actualRecordedSalesRevenue.toLocaleString('en-IN')}
          </p>
        </article>
      </section>

      {/* Health Visualization + Today's Action Plan */}
      <div className="grid gap-4 sm:gap-6 lg:grid-cols-12">
        <section
          aria-labelledby="health-heading"
          className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 lg:col-span-5"
        >
          <div className="flex items-center justify-between">
            <h2 id="health-heading" className="text-base font-semibold text-emerald-950">
              Primary Risk Classification
            </h2>
            <span className="text-xs font-medium text-slate-500">
              {metrics.totalProducts} unique SKUs
            </span>
          </div>

          <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row">
            <div className="relative h-36 w-36 shrink-0">
              <svg
                viewBox="0 0 140 140"
                className="h-full w-full -rotate-90"
                role="img"
                aria-label={`Inventory health chart: ${healthBreakdown
                  .filter((h) => h.count > 0)
                  .map((h) => `${h.label} ${h.count}`)
                  .join(', ')}`}
              >
                <circle
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke="#e2e8f0"
                  strokeWidth="16"
                />
                {nonZero.map((item) => {
                  const len = (item.count / totalCount) * circumference;
                  const dashArray = `${len} ${circumference - len}`;
                  const dashOffset = -offsetAccumulator;
                  offsetAccumulator += len;
                  return (
                    <circle
                      key={item.flag}
                      cx="70"
                      cy="70"
                      r={radius}
                      fill="none"
                      stroke={FLAG_STROKE_COLORS[item.flag] ?? '#059669'}
                      strokeWidth="16"
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                    />
                  );
                })}
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-xl font-bold text-emerald-950">
                  {Math.round((metrics.healthyCount / totalCount) * 100)}%
                </span>
                <span className="text-[11px] font-medium text-slate-600">Healthy</span>
              </div>
            </div>

            <ul className="w-full space-y-2" aria-label="Inventory health counts">
              {healthBreakdown.map((item) => (
                <li key={item.flag} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{item.label}</span>
                    <span className="font-semibold text-slate-700">
                      {item.count} ({item.percentage}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${FLAG_BAR_COLORS[item.flag] ?? 'bg-emerald-600'}`}
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-[#f5f2eb] p-3 text-center text-xs">
            <div>
              <p className="text-slate-600">Expired Value</p>
              <p className="mt-0.5 font-bold text-rose-800">
                {c}{metrics.expiredStockValue.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Realized Profit</p>
              <p className="mt-0.5 font-bold text-emerald-900">
                {c}{metrics.realizedGrossProfit.toLocaleString('en-IN')}
              </p>
            </div>
            <div>
              <p className="text-slate-600">Clearance Sales</p>
              <p className="mt-0.5 font-bold text-slate-900">
                {c}{metrics.actualClearanceRevenue.toLocaleString('en-IN')}
              </p>
            </div>
          </div>
        </section>

        <section
          aria-labelledby="actions-heading"
          className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5 lg:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 id="actions-heading" className="text-base font-semibold text-emerald-950">
                Today&apos;s Action Plan
              </h2>
              <p className="text-xs text-slate-600">
                Prioritized queue for quarantine, urgent restocks, and local clearance promos.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('clearance')}
              className="text-xs font-semibold text-emerald-800 underline-offset-2 hover:underline"
            >
              Open Clearance Simulator
            </button>
          </div>

          {products.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-6 text-center sm:p-8">
              <Boxes className="h-8 w-8 text-emerald-700" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-emerald-950">
                Your store inventory is empty
              </p>
              <p className="mt-1 max-w-md text-xs text-slate-600">
                Add your first product or import a CSV file to unlock real-time expiry alerts, reorder points, and hyperlocal promos.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('inventory')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
              >
                Add or Import Inventory
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          ) : prioritizedActions.length === 0 ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-emerald-200 bg-emerald-50/50 p-6 text-center sm:p-8">
              <PackageCheck className="h-8 w-8 text-emerald-700" aria-hidden="true" />
              <p className="mt-2 text-sm font-semibold text-emerald-950">
                All products are currently healthy!
              </p>
              <p className="mt-1 text-xs text-slate-600">
                No urgent expiry, stockout, or dead-stock risks detected.
              </p>
            </div>
          ) : (
            <ul className="mt-4 divide-y divide-slate-100">
              {prioritizedActions.map(({ product, triage }) => (
                <li
                  key={product.id}
                  className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <PriorityBadge level={triage.priorityLevel} />
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {product.name}
                      </span>
                      {triage.flags.map((flag) => (
                        <StatusBadge key={flag} flag={flag} />
                      ))}
                    </div>
                    <p className="text-xs text-slate-700">{triage.recommendedAction}</p>
                    <p className="text-[11px] text-slate-500">
                      Why: {triage.reasons[0]}
                    </p>
                  </div>

                  <div className="flex flex-wrap shrink-0 items-center gap-2">
                    {triage.expiredQuantity > 0 && (
                      <button
                        type="button"
                        onClick={() => onQuarantineProduct(product)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100"
                      >
                        <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                        Quarantine ({triage.expiredQuantity})
                      </button>
                    )}

                    {(triage.flags.includes('OUT_OF_STOCK') ||
                      triage.flags.includes('LOW_STOCK')) && (
                      <button
                        type="button"
                        onClick={() => onRestockProduct(product)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-800/25 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        Restock +{triage.reorder.recommendedQty}
                      </button>
                    )}

                    {triage.canPromote &&
                      (triage.flags.includes('NEAR_EXPIRY') ||
                        triage.flags.includes('DEAD_STOCK') ||
                        triage.flags.includes('EXCESS_STOCK')) && (
                        <button
                          type="button"
                          onClick={() => onPromoteProduct(product.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900"
                        >
                          <Megaphone className="h-3.5 w-3.5" aria-hidden="true" />
                          Promote
                        </button>
                      )}

                    {!triage.flags.includes('EXPIRED') &&
                      !triage.canPromote &&
                      triage.sellableQuantity > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1.5 text-xs font-medium text-slate-700">
                          <PackageX className="h-3.5 w-3.5" aria-hidden="true" />
                          Promo Locked
                        </span>
                      )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
