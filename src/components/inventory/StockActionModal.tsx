import { useEffect, useState } from 'react';
import { getTodayISO } from '../../domain/dateUtils';
import type { Product, StoreSettings } from '../../domain/types';
import { Modal } from '../ui/Modal';

export type StockActionMode = 'sale' | 'restock' | 'damaged' | 'expired_writeoff';

export interface StockActionPayload {
  productId: string;
  mode: StockActionMode;
  qty: number;
  date: string;
  expiryDate?: string | null;
  supplier?: string;
  reason?: string;
  isClearance?: boolean;
}

interface StockActionModalProps {
  open: boolean;
  mode: StockActionMode;
  product: Product | null;
  settings: StoreSettings;
  suggestedRestockQty?: number;
  sellableQty?: number;
  expiredQty?: number;
  onClose: () => void;
  onConfirm: (payload: StockActionPayload) => void;
}

export function StockActionModal({
  open,
  mode,
  product,
  settings,
  suggestedRestockQty = 5,
  sellableQty,
  expiredQty = 0,
  onClose,
  onConfirm,
}: StockActionModalProps) {
  const [qty, setQty] = useState('1');
  const [date, setDate] = useState(getTodayISO());
  const [expiryDate, setExpiryDate] = useState('');
  const [supplier, setSupplier] = useState('');
  const [reason, setReason] = useState('');
  const [isClearance, setIsClearance] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !product) return;
    if (mode === 'restock') {
      setQty(String(Math.max(1, suggestedRestockQty)));
      setExpiryDate(product.isPerishable ? product.expiryDate ?? '' : '');
    } else if (mode === 'expired_writeoff') {
      setQty(String(Math.max(1, expiredQty)));
    } else {
      setQty('1');
    }
    setDate(getTodayISO());
    setSupplier('');
    setReason('');
    setIsClearance(false);
    setError(null);
  }, [open, mode, product, suggestedRestockQty, expiredQty]);

  if (!product) return null;

  const availableSellable = sellableQty ?? product.quantity;

  const titleMap: Record<StockActionMode, string> = {
    sale: `Record FEFO Sale — ${product.name}`,
    restock: `Receive Stock Batch — ${product.name}`,
    damaged: `Log Damaged Stock — ${product.name}`,
    expired_writeoff: `Quarantine & Write Off Expired — ${product.name}`,
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericQty = Number(qty);
    if (!Number.isFinite(numericQty) || numericQty <= 0) {
      setError('Enter a valid quantity greater than 0.');
      return;
    }
    if (mode === 'sale' && numericQty > availableSellable) {
      setError(
        `Only ${availableSellable} unexpired ${product.unit} available to sell (FEFO blocks expired batches).`,
      );
      return;
    }
    if (mode === 'damaged' && numericQty > product.quantity) {
      setError(`Cannot write off ${numericQty} ${product.unit}; only ${product.quantity} in stock.`);
      return;
    }
    if (mode === 'expired_writeoff' && numericQty > expiredQty) {
      setError(`Only ${expiredQty} expired ${product.unit} available to write off.`);
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please select a valid date.');
      return;
    }

    onConfirm({
      productId: product.id,
      mode,
      qty: numericQty,
      date,
      expiryDate: mode === 'restock' && product.isPerishable ? expiryDate || null : undefined,
      supplier: mode === 'restock' && supplier.trim() ? supplier.trim() : undefined,
      reason: reason.trim() || undefined,
      isClearance: mode === 'sale' ? isClearance : undefined,
    });
  };

  return (
    <Modal open={open} title={titleMap[mode]} onClose={onClose} maxWidthClass="max-w-md">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="rounded-xl bg-[#f5f2eb] p-3 text-xs text-slate-700">
          <p>
            Sellable stock:{' '}
            <strong className="text-slate-900">
              {availableSellable} {product.unit}
            </strong>
            {expiredQty > 0 && (
              <span className="ml-2 font-semibold text-rose-700">
                ({expiredQty} expired)
              </span>
            )}
            {' • '}MRP:{' '}
            <strong className="text-slate-900">
              {settings.currencySymbol}{product.sellingPrice}
            </strong>
          </p>
        </div>

        {mode === 'sale' && availableSellable <= 0 && (
          <p className="rounded-lg border border-rose-300 bg-rose-50 p-3 text-xs font-semibold text-rose-900">
            Safety block: 0 unexpired units available to sell.
          </p>
        )}

        <div>
          <label htmlFor="stock-action-qty" className="block text-sm font-medium text-slate-800">
            Quantity ({product.unit})
          </label>
          <input
            id="stock-action-qty"
            type="number"
            autoFocus
            min="0.01"
            step="any"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label htmlFor="stock-action-date" className="block text-sm font-medium text-slate-800">
            Transaction Date
          </label>
          <input
            id="stock-action-date"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        {mode === 'restock' && product.isPerishable && (
          <div>
            <label htmlFor="stock-action-exp" className="block text-sm font-medium text-slate-800">
              Batch Expiry Date
            </label>
            <input
              id="stock-action-exp"
              type="date"
              value={expiryDate}
              onChange={(e) => setExpiryDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        {mode === 'restock' && (
          <div>
            <label htmlFor="stock-action-sup" className="block text-sm font-medium text-slate-800">
              Supplier (Optional)
            </label>
            <input
              id="stock-action-sup"
              type="text"
              value={supplier}
              onChange={(e) => setSupplier(e.target.value)}
              placeholder="e.g., Local Wholesale Distributors"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        {mode === 'sale' && (
          <label className="flex items-center gap-2 text-xs font-medium text-slate-800">
            <input
              type="checkbox"
              checked={isClearance}
              onChange={(e) => setIsClearance(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-emerald-800"
            />
            Log as clearance sale (tracks actual clearance revenue)
          </label>
        )}

        {(mode === 'damaged' || mode === 'expired_writeoff') && (
          <div>
            <label htmlFor="stock-action-reason" className="block text-sm font-medium text-slate-800">
              Reason / Note (Optional)
            </label>
            <input
              id="stock-action-reason"
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g., Packaging torn or past shelf life"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        )}

        {error && (
          <p role="alert" className="text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={mode === 'sale' && availableSellable <= 0}
            className="rounded-lg bg-emerald-800 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-900 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Confirm
          </button>
        </div>
      </form>
    </Modal>
  );
}
