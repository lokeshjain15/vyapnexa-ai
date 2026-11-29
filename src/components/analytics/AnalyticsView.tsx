import type {
  CategoryDistribution,
  DailySalesPoint,
  DashboardMetrics,
  HealthBreakdownItem,
} from '../../domain/analyticsEngine';
import type { Product, StoreSettings, TriageResult } from '../../domain/types';

interface AnalyticsViewProps {
  products: Product[];
  triageMap: Map<string, TriageResult>;
  metrics: DashboardMetrics;
  healthBreakdown: HealthBreakdownItem[];
  categoryDistribution: CategoryDistribution[];
  salesTrend: DailySalesPoint[];
  settings: StoreSettings;
}

export function AnalyticsView({
  products,
  triageMap,
  metrics,
  healthBreakdown,
  categoryDistribution,
  salesTrend,
  settings,
}: AnalyticsViewProps) {
  const c = settings.currencySymbol;
  const maxCategoryValue = Math.max(1, ...categoryDistribution.map((d) => d.costValue));
  const maxDailyRevenue = Math.max(1, ...salesTrend.map((d) => d.revenue));

  const actionableItems = products
    .map((p) => ({ product: p, triage: triageMap.get(p.id)! }))
    .filter((item) => item.triage.valueAtRisk > 0 || item.triage.reorder.shouldReorder)
    .sort((a, b) => b.triage.valueAtRisk - a.triage.valueAtRisk)
    .slice(0, 8);

  return (
    <div className="space-y-4 sm:space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight text-emerald-950 sm:text-2xl">
          Business Analytics &amp; Insights
        </h1>
        <p className="mt-1 text-xs text-slate-600 sm:text-sm">
          Realized revenue and profit come strictly from logged transactions; clearance recovery values are clearly labeled as hypothetical estimates.
        </p>
      </div>

      {/* Realized vs At-Risk Summary */}
      <section aria-label="Financial breakdown" className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 sm:gap-4 lg:grid-cols-4">
        <article className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Recorded Sales Revenue</p>
          <p className="mt-1 text-xl font-bold text-slate-900">
            {c}{metrics.actualRecordedSalesRevenue.toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Actual logged transactions</p>
        </article>
        <article className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-slate-500">Realized Gross Profit</p>
          <p className="mt-1 text-xl font-bold text-emerald-800">
            {c}{metrics.realizedGrossProfit.toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Clearance sales: {c}{metrics.actualClearanceRevenue.toLocaleString('en-IN')}
          </p>
        </article>
        <article className="rounded-2xl border border-amber-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-amber-800">Near-Expiry + Dead Stock</p>
          <p className="mt-1 text-xl font-bold text-amber-950">
            {c}{(metrics.nearExpiryStockValue + metrics.deadStockValue).toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">
            Expired write-off risk: {c}{metrics.expiredStockValue.toLocaleString('en-IN')}
          </p>
        </article>
        <article className="rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs">
          <p className="text-xs font-medium text-emerald-800">Potential Clearance Recovery</p>
          <p className="mt-1 text-xl font-bold text-emerald-950">
            {c}{metrics.potentialClearanceRecovery.toLocaleString('en-IN')}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500">Hypothetical estimate if cleared</p>
        </article>
      </section>

      <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
        {/* Category Cost & At-Risk Distribution */}
        <section
          aria-labelledby="cat-dist-heading"
          className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5"
        >
          <h2 id="cat-dist-heading" className="text-base font-semibold text-emerald-950">
            Category Stock Distribution &amp; At-Risk Capital
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Total stock cost ({c}{metrics.totalCostValue.toLocaleString('en-IN')}) vs at-risk capital ({c}{metrics.valueAtRisk.toLocaleString('en-IN')})
          </p>

          <ul className="mt-4 space-y-3">
            {categoryDistribution.map((cat) => {
              const widthPct = Math.round((cat.costValue / maxCategoryValue) * 100);
              const riskPct =
                cat.costValue > 0 ? Math.round((cat.valueAtRisk / cat.costValue) * 100) : 0;
              return (
                <li key={cat.category} className="space-y-1 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="min-w-0 font-semibold text-slate-800">
                      {cat.category} ({cat.productCount} SKUs)
                    </span>
                    <span className="text-slate-600">
                      {c}{cat.costValue.toLocaleString('en-IN')}
                      {cat.valueAtRisk > 0 && (
                        <span className="ml-1.5 font-semibold text-amber-800">
                          ({c}{cat.valueAtRisk.toLocaleString('en-IN')} at risk)
                        </span>
                      )}
                    </span>
                  </div>
                  <div className="relative h-3 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-emerald-700"
                      style={{ width: `${widthPct}%` }}
                    />
                    {cat.valueAtRisk > 0 && (
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-amber-500/85"
                        style={{ width: `${Math.round((widthPct * riskPct) / 100)}%` }}
                      />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {/* Recorded Sales Trend (Lightweight SVG Chart) */}
        <section
          aria-labelledby="sales-trend-heading"
          className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5"
        >
          <h2 id="sales-trend-heading" className="text-base font-semibold text-emerald-950">
            Recorded Sales Activity (Last 14 Days)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Displays actual logged sales dates only.
          </p>

          {salesTrend.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-200 p-8 text-center text-xs text-slate-500">
              No sales recorded in the past 14 days yet. Record sales in Inventory to populate this chart.
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <svg
                viewBox="0 0 420 150"
                className="h-44 w-full overflow-visible"
                role="img"
                aria-label={`Recorded sales chart across ${salesTrend.length} active sale days`}
              >
                {salesTrend.map((point, index) => {
                  const barWidth = Math.max(12, Math.floor(380 / salesTrend.length) - 6);
                  const x = 16 + index * (barWidth + 6);
                  const barHeight = Math.max(8, Math.round((point.revenue / maxDailyRevenue) * 105));
                  const y = 120 - barHeight;
                  return (
                    <g key={point.date}>
                      <rect
                        x={x}
                        y={y}
                        width={barWidth}
                        height={barHeight}
                        rx={4}
                        fill="#047857"
                      >
                        <title>
                          {point.date}: {point.unitsSold} units ({c}{point.revenue})
                        </title>
                      </rect>
                      <text
                        x={x + barWidth / 2}
                        y={138}
                        textAnchor="middle"
                        fontSize="9"
                        fill="#475569"
                      >
                        {point.date.slice(5)}
                      </text>
                    </g>
                  );
                })}
              </svg>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#f5f2eb] p-3 text-xs">
                <div>
                  <p className="text-slate-600">Recorded Units Sold (14d)</p>
                  <p className="font-bold text-slate-900">
                    {salesTrend.reduce((acc, p) => acc + p.unitsSold, 0)}
                  </p>
                </div>
                <div>
                  <p className="text-slate-600">Recorded Revenue (14d)</p>
                  <p className="font-bold text-emerald-900">
                    {c}{salesTrend.reduce((acc, p) => acc + p.revenue, 0).toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Product-Level Capital Exposure */}
      <section
        aria-labelledby="risk-table-heading"
        className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="risk-table-heading" className="text-base font-semibold text-emerald-950">
            Product-Level Capital Exposure &amp; Reorder Intelligence
          </h2>
          <span className="text-xs text-slate-500">
            Healthy SKUs: {healthBreakdown.find((h) => h.flag === 'HEALTHY')?.count ?? 0} / {metrics.totalProducts}
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-[#f5f2eb] font-semibold uppercase text-slate-700">
                <th scope="col" className="px-3 py-2.5">Product</th>
                <th scope="col" className="px-3 py-2.5">Velocity &amp; ROP</th>
                <th scope="col" className="px-3 py-2.5">Value at Risk</th>
                <th scope="col" className="px-3 py-2.5">Recommended Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {actionableItems.map(({ product, triage }) => (
                <tr key={product.id}>
                  <td className="px-3 py-2.5 font-semibold text-slate-900">{product.name}</td>
                  <td className="px-3 py-2.5 text-slate-700">
                    {triage.averageDailySales !== null
                      ? `${triage.averageDailySales} ${product.unit}/day (ROP ${triage.reorder.reorderPoint})`
                      : 'Insufficient history'}
                  </td>
                  <td className="px-3 py-2.5 font-semibold text-amber-900">
                    {triage.valueAtRisk > 0
                      ? `${c}${triage.valueAtRisk.toLocaleString('en-IN')}`
                      : '—'}
                  </td>
                  <td className="px-3 py-2.5 text-slate-700">{triage.recommendedAction}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
