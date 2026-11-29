import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownToLine,
  ArrowUpFromLine,
  DatabaseBackup,
  Edit3,
  History,
  Plus,
  PlusCircle,
  Search,
  ShoppingBag,
  Trash2,
  Upload,
} from 'lucide-react';
import { exportMovementsToCsv } from '../../domain/batchEngine';
import { exportProductsToCsv } from '../../domain/csvUtils';
import {
  PRODUCT_CATEGORIES,
  type InventoryMovement,
  type MovementType,
  type Product,
  type RiskFlag,
  type StoreSettings,
  type TriageResult,
} from '../../domain/types';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { StatusBadge } from '../ui/StatusBadge';
import { CsvImportModal } from './CsvImportModal';
import { ProductFormModal, type ProductFormValues } from './ProductFormModal';
import {
  StockActionModal,
  type StockActionMode,
  type StockActionPayload,
} from './StockActionModal';

interface InventoryViewProps {
  products: Product[];
  movements: InventoryMovement[];
  triageMap: Map<string, TriageResult>;
  settings: StoreSettings;
  onAddProduct: (values: ProductFormValues) => void;
  onEditProduct: (productId: string, values: ProductFormValues) => void;
  onDeleteProduct: (productId: string) => void;
  onStockAction: (payload: StockActionPayload) => void;
  onImportProducts: (products: Product[]) => void;
  onExportJsonBackup: () => void;
  onRestoreJsonBackup: (jsonText: string) => void;
  onAnnounce: (msg: string) => void;
}

type SortKey = 'priority' | 'name' | 'quantity' | 'expiry';

const MOVEMENT_LABELS: Record<MovementType, string> = {
  STOCK_RECEIVED: 'Stock Received',
  SALE: 'Sale (FEFO)',
  CLEARANCE_SALE: 'Clearance Sale',
  ADJUSTMENT: 'Adjustment',
  DAMAGED: 'Damaged',
  EXPIRED_WRITEOFF: 'Expired Write-Off',
};

function triggerDownload(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function useIsLargeScreen(): boolean {
  const [isLarge, setIsLarge] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return true;
    }
    return window.matchMedia('(min-width: 1024px)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mql = window.matchMedia('(min-width: 1024px)');
    setIsLarge(mql.matches);
    const onChange = (e: MediaQueryListEvent) => setIsLarge(e.matches);
    mql.addEventListener('change', onChange);
    return () => mql.removeEventListener('change', onChange);
  }, []);

  return isLarge;
}

export function InventoryView({
  products,
  movements,
  triageMap,
  settings,
  onAddProduct,
  onEditProduct,
  onDeleteProduct,
  onStockAction,
  onImportProducts,
  onExportJsonBackup,
  onRestoreJsonBackup,
  onAnnounce,
}: InventoryViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [flagFilter, setFlagFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<SortKey>('priority');
  const [movementFilter, setMovementFilter] = useState<string>('ALL');

  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [pendingRestoreJson, setPendingRestoreJson] = useState<string | null>(null);
  const backupInputRef = useRef<HTMLInputElement>(null);

  const [stockModal, setStockModal] = useState<{
    open: boolean;
    mode: StockActionMode;
    product: Product | null;
  }>({ open: false, mode: 'sale', product: null });
  const [csvOpen, setCsvOpen] = useState(false);
  const isLargeScreen = useIsLargeScreen();

  const c = settings.currencySymbol;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => {
        if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) {
          return false;
        }
        if (categoryFilter !== 'ALL' && p.category !== categoryFilter) {
          return false;
        }
        if (flagFilter !== 'ALL') {
          const triage = triageMap.get(p.id);
          if (!triage || !triage.flags.includes(flagFilter as RiskFlag)) {
            return false;
          }
        }
        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'name') return a.name.localeCompare(b.name);
        if (sortBy === 'quantity') return a.quantity - b.quantity;
        if (sortBy === 'expiry') {
          const ae = a.expiryDate ?? '9999-12-31';
          const be = b.expiryDate ?? '9999-12-31';
          return ae.localeCompare(be);
        }
        const pa = triageMap.get(a.id)?.priorityScore ?? 0;
        const pb = triageMap.get(b.id)?.priorityScore ?? 0;
        return pb - pa;
      });
  }, [products, triageMap, search, categoryFilter, flagFilter, sortBy]);

  const filteredMovements = useMemo(() => {
    return movements
      .filter((m) => movementFilter === 'ALL' || m.movementType === movementFilter)
      .slice(0, 20);
  }, [movements, movementFilter]);

  const handleExportCsv = () => {
    triggerDownload(
      exportProductsToCsv(products),
      'vyapnexa-inventory.csv',
      'text/csv;charset=utf-8;',
    );
    onAnnounce(`Exported ${products.length} products to CSV.`);
  };

  const handleExportMovementsCsv = () => {
    triggerDownload(
      exportMovementsToCsv(movements),
      'vyapnexa-movements.csv',
      'text/csv;charset=utf-8;',
    );
    onAnnounce(`Exported ${movements.length} stock movements to CSV.`);
  };

  const handleBackupFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    setPendingRestoreJson(text);
  };

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl font-bold tracking-tight text-emerald-950 sm:text-2xl">
            Inventory &amp; Batch Management
          </h1>
          <p className="mt-1 text-xs text-slate-600 sm:text-sm">
            FEFO batch tracking, sales &amp; damage logging, validated CSV import/export, and JSON backup/restore.
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <ArrowUpFromLine className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Import</span> CSV
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <ArrowDownToLine className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Export</span> CSV
          </button>
          <button
            type="button"
            onClick={onExportJsonBackup}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <DatabaseBackup className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Backup</span> JSON
          </button>
          <button
            type="button"
            onClick={() => backupInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Upload className="h-4 w-4" aria-hidden="true" />
            <span className="hidden sm:inline">Restore</span> JSON
          </button>
          <input
            ref={backupInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleBackupFileSelected}
            className="sr-only"
            aria-label="Restore JSON backup file"
          />
          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setFormOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-900 sm:px-3.5 sm:text-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Product
          </button>
        </div>
      </div>

      {/* Filters */}
      <section
        aria-label="Filter and sort inventory"
        className="grid gap-2 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs sm:gap-3 sm:p-4 sm:grid-cols-2 lg:grid-cols-4"
      >
        <div>
          <label htmlFor="inv-search" className="block text-xs font-medium text-slate-600">
            Search Name or SKU
          </label>
          <div className="relative mt-1">
            <Search
              className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400"
              aria-hidden="true"
            />
            <input
              id="inv-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="e.g., Milk or DRY-MLK"
              className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
            />
          </div>
        </div>

        <div>
          <label htmlFor="inv-cat" className="block text-xs font-medium text-slate-600">
            Category
          </label>
          <select
            id="inv-cat"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">All Categories</option>
            {PRODUCT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="inv-flag" className="block text-xs font-medium text-slate-600">
            Triage Risk Status
          </label>
          <select
            id="inv-flag"
            value={flagFilter}
            onChange={(e) => setFlagFilter(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="ALL">All Statuses</option>
            <option value="EXPIRED">Expired</option>
            <option value="NEAR_EXPIRY">Near Expiry</option>
            <option value="OUT_OF_STOCK">Out of Stock</option>
            <option value="LOW_STOCK">Low Stock</option>
            <option value="DEAD_STOCK">Slow / Dead Stock</option>
            <option value="EXCESS_STOCK">Excess Stock</option>
            <option value="HEALTHY">Healthy</option>
          </select>
        </div>

        <div>
          <label htmlFor="inv-sort" className="block text-xs font-medium text-slate-600">
            Sort By
          </label>
          <select
            id="inv-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="priority">Urgency Priority</option>
            <option value="name">Product Name (A-Z)</option>
            <option value="quantity">Stock Quantity (Low-High)</option>
            <option value="expiry">Nearest Expiry Date</option>
          </select>
        </div>
      </section>

      {/* Mobile Cards (< lg) or Desktop Table (>= lg) */}
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>
          Showing <strong className="text-slate-800">{filtered.length}</strong> of{' '}
          <strong className="text-slate-800">{products.length}</strong> products
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-slate-200/90 bg-white px-4 py-10 text-center text-sm text-slate-600">
          No matching products found. Adjust your filters or add a new product.
        </div>
      ) : !isLargeScreen ? (
        <ul className="space-y-3" aria-label="Product inventory cards">
            {filtered.map((product) => {
              const triage = triageMap.get(product.id)!;
              const activeBatchCount = (product.batches ?? []).filter(
                (b) => !b.quarantined && b.quantity > 0,
              ).length;
              return (
                <li
                  key={product.id}
                  className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
                >
                  {/* Card header */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-sm font-semibold text-slate-900">{product.name}</span>
                        {activeBatchCount > 1 && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                            {activeBatchCount} batches (FEFO)
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {product.sku} · {product.category}
                      </p>
                    </div>
                    {/* Action buttons (44x44 touch targets on mobile) */}
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        disabled={triage.sellableQuantity <= 0}
                        onClick={() => setStockModal({ open: true, mode: 'sale', product })}
                        aria-label={`Record sale for ${product.name}`}
                        title={triage.sellableQuantity <= 0 ? 'No sellable stock' : 'Record FEFO Sale'}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setStockModal({ open: true, mode: 'restock', product })}
                        aria-label={`Add stock for ${product.name}`}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"
                      >
                        <PlusCircle className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => { setEditingProduct(product); setFormOpen(true); }}
                        aria-label={`Edit ${product.name}`}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                      >
                        <Edit3 className="h-4 w-4" aria-hidden="true" />
                      </button>
                      {triage.expiredQuantity === 0 && (
                        <button
                          type="button"
                          disabled={product.quantity <= 0}
                          onClick={() => setStockModal({ open: true, mode: 'damaged', product })}
                          aria-label={`Log damaged stock for ${product.name}`}
                          title="Log Damaged Stock"
                          className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-40"
                        >
                          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(product)}
                        aria-label={`Delete ${product.name}`}
                        className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-slate-200 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  {/* Card stats */}
                  <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                    <div>
                      <p className="text-slate-500">Stock</p>
                      <p className="font-semibold text-slate-900">
                        {triage.sellableQuantity} {product.unit}
                      </p>
                      {triage.expiredQuantity > 0 && (
                        <p className="text-rose-700">{triage.expiredQuantity} expired</p>
                      )}
                    </div>
                    <div>
                      <p className="text-slate-500">Price / Cost</p>
                      <p className="font-semibold text-slate-900">{c}{product.sellingPrice}</p>
                      <p className="text-slate-500">Cost: {c}{product.costPrice}</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Expiry</p>
                      <p className="font-semibold text-slate-700">
                        {product.isPerishable && product.expiryDate
                          ? product.expiryDate
                          : 'Non-perishable'}
                      </p>
                      <p className="text-slate-500">
                        ROP: {triage.reorder.reorderPoint}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Status</p>
                      <div className="mt-0.5 flex flex-wrap gap-1">
                        {triage.flags.map((flag) => (
                          <StatusBadge key={flag} flag={flag} />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Quarantine / alert action */}
                  {triage.expiredQuantity > 0 && (
                    <button
                      type="button"
                      onClick={() => setStockModal({ open: true, mode: 'expired_writeoff', product })}
                      aria-label={`Quarantine expired stock for ${product.name}`}
                      className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900 hover:bg-rose-100"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                      Quarantine {triage.expiredQuantity} Expired Units
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
      ) : (
        <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xs">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-[#f5f2eb] text-xs font-semibold uppercase tracking-wide text-slate-700">
                    <th scope="col" className="px-4 py-3">Product &amp; Batches</th>
                    <th scope="col" className="px-4 py-3">Stock</th>
                    <th scope="col" className="px-4 py-3">Price / Cost</th>
                    <th scope="col" className="px-4 py-3">Expiry &amp; Reorder</th>
                    <th scope="col" className="px-4 py-3">Triage Status</th>
                    <th scope="col" className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((product) => {
                    const triage = triageMap.get(product.id)!;
                    const activeBatchCount = (product.batches ?? []).filter(
                      (b) => !b.quarantined && b.quantity > 0,
                    ).length;
                    return (
                      <tr key={product.id} className="hover:bg-emerald-50/30">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{product.name}</div>
                          <div className="text-xs text-slate-500">
                            {product.sku} • {product.category}
                            {activeBatchCount > 1 && (
                              <span className="ml-1.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                                {activeBatchCount} batches (FEFO)
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {triage.sellableQuantity} {product.unit}
                          </div>
                          <div className="text-xs text-slate-500">
                            Min: {product.minStockThreshold} • ROP: {triage.reorder.reorderPoint}
                            {triage.expiredQuantity > 0 && (
                              <span className="ml-1 font-semibold text-rose-700">
                                • {triage.expiredQuantity} exp
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">
                            {c}{product.sellingPrice}
                          </div>
                          <div className="text-xs text-slate-500">
                            Cost: {c}{product.costPrice}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-xs text-slate-700">
                          <div>
                            {product.isPerishable && product.expiryDate
                              ? `Exp: ${product.expiryDate}`
                              : 'Non-perishable'}
                          </div>
                          <div className="text-slate-500">
                            {triage.averageDailySales !== null
                              ? `${triage.averageDailySales} ${product.unit}/day${triage.reorder.estimatedDaysUntilStockout !== null
                                ? ` (~${triage.reorder.estimatedDaysUntilStockout}d left)`
                                : ''
                              }`
                              : 'Insufficient history'}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {triage.flags.map((flag) => (
                              <StatusBadge key={flag} flag={flag} />
                            ))}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={triage.sellableQuantity <= 0}
                              onClick={() =>
                                setStockModal({ open: true, mode: 'sale', product })
                              }
                              aria-label={`Record sale for ${product.name}`}
                              title={
                                triage.sellableQuantity <= 0
                                  ? 'No sellable unexpired stock'
                                  : 'Record FEFO Sale'
                              }
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setStockModal({ open: true, mode: 'restock', product })
                              }
                              aria-label={`Add stock for ${product.name}`}
                              title="Receive Stock Batch"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-emerald-50 hover:text-emerald-900"
                            >
                              <PlusCircle className="h-4 w-4" aria-hidden="true" />
                            </button>
                            {triage.expiredQuantity > 0 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setStockModal({
                                    open: true,
                                    mode: 'expired_writeoff',
                                    product,
                                  })
                                }
                                aria-label={`Quarantine expired stock for ${product.name}`}
                                title="Quarantine & Write Off Expired"
                                className="rounded-lg border border-rose-200 bg-rose-50 p-1.5 text-rose-700 hover:bg-rose-100"
                              >
                                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={product.quantity <= 0}
                                onClick={() =>
                                  setStockModal({ open: true, mode: 'damaged', product })
                                }
                                aria-label={`Log damaged stock for ${product.name}`}
                                title="Log Damaged Stock"
                                className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-40"
                              >
                                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingProduct(product);
                                setFormOpen(true);
                              }}
                              aria-label={`Edit ${product.name}`}
                              title="Edit Product"
                              className="rounded-lg border border-slate-200 p-1.5 text-slate-700 hover:bg-slate-100"
                            >
                              <Edit3 className="h-4 w-4" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(product)}
                              aria-label={`Delete ${product.name}`}
                              title="Delete Product"
                              className="rounded-lg border border-slate-200 p-1.5 text-rose-700 hover:bg-rose-50"
                            >
                              <Trash2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
      )}

      {/* Inventory Movement History */}
      <section
        aria-labelledby="movements-heading"
        className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4 text-emerald-800" aria-hidden="true" />
            <h2 id="movements-heading" className="text-base font-semibold text-emerald-950">
              Inventory Movement Timeline ({movements.length})
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter movement type"
              value={movementFilter}
              onChange={(e) => setMovementFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="ALL">All Movements</option>
              {Object.entries(MOVEMENT_LABELS).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleExportMovementsCsv}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <ArrowDownToLine className="h-3.5 w-3.5" aria-hidden="true" />
              Export Log CSV
            </button>
          </div>
        </div>

        {filteredMovements.length === 0 ? (
          <p className="mt-4 text-xs text-slate-500">
            No stock movements recorded for this filter yet.
          </p>
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-[#f5f2eb] font-semibold uppercase text-slate-700">
                  <th scope="col" className="px-3 py-2">Date</th>
                  <th scope="col" className="px-3 py-2">Product</th>
                  <th scope="col" className="px-3 py-2">Type</th>
                  <th scope="col" className="px-3 py-2">Qty</th>
                  <th scope="col" className="px-3 py-2">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="px-3 py-2 text-slate-600">{m.date}</td>
                    <td className="px-3 py-2 font-semibold text-slate-900">{m.productName}</td>
                    <td className="px-3 py-2">{MOVEMENT_LABELS[m.movementType]}</td>
                    <td
                      className={`px-3 py-2 font-semibold ${m.quantityDelta >= 0 ? 'text-emerald-800' : 'text-slate-800'
                        }`}
                    >
                      {m.quantityDelta > 0 ? `+${m.quantityDelta}` : m.quantityDelta} {m.unit}
                    </td>
                    <td className="px-3 py-2 text-slate-600">{m.reason ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ProductFormModal
        open={formOpen}
        editingProduct={editingProduct}
        existingProducts={products}
        onClose={() => {
          setFormOpen(false);
          setEditingProduct(null);
        }}
        onSubmit={(values) => {
          if (editingProduct) {
            onEditProduct(editingProduct.id, values);
          } else {
            onAddProduct(values);
          }
          setFormOpen(false);
          setEditingProduct(null);
        }}
      />

      <StockActionModal
        open={stockModal.open}
        mode={stockModal.mode}
        product={stockModal.product}
        settings={settings}
        suggestedRestockQty={
          stockModal.product
            ? triageMap.get(stockModal.product.id)?.reorder.recommendedQty ?? 5
            : 5
        }
        sellableQty={
          stockModal.product
            ? triageMap.get(stockModal.product.id)?.sellableQuantity ?? stockModal.product.quantity
            : 0
        }
        expiredQty={
          stockModal.product
            ? triageMap.get(stockModal.product.id)?.expiredQuantity ?? 0
            : 0
        }
        onClose={() => setStockModal({ open: false, mode: 'sale', product: null })}
        onConfirm={(payload) => {
          onStockAction(payload);
          setStockModal({ open: false, mode: 'sale', product: null });
        }}
      />

      <CsvImportModal
        open={csvOpen}
        existingProducts={products}
        onClose={() => setCsvOpen(false)}
        onImportProducts={onImportProducts}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Product?"
        description={
          deleteTarget
            ? `Are you sure you want to remove "${deleteTarget.name}" (${deleteTarget.sku}) from your inventory? This action cannot be undone.`
            : ''
        }
        confirmLabel="Delete Product"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) {
            onDeleteProduct(deleteTarget.id);
            setDeleteTarget(null);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(pendingRestoreJson)}
        title="Restore JSON Backup?"
        description="Restoring a backup will replace your current local inventory, movement log, settings, and campaign history. Proceed?"
        confirmLabel="Restore Backup"
        confirmTone="primary"
        onCancel={() => setPendingRestoreJson(null)}
        onConfirm={() => {
          if (pendingRestoreJson) {
            onRestoreJsonBackup(pendingRestoreJson);
            setPendingRestoreJson(null);
          }
        }}
      />
    </div>
  );
}
