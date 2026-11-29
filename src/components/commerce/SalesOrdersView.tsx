import { useState } from 'react';
import { Download, FileText, Plus, Printer, RotateCcw, ShoppingBag } from 'lucide-react';
import { PAYMENT_METHODS, type Customer, type PaymentMethod, type SalesOrder } from '../../domain/saasTypes';
import type { Product, StoreSettings } from '../../domain/types';
import { Modal } from '../ui/Modal';

interface SalesOrdersViewProps {
  salesOrders: SalesOrder[];
  customers: Customer[];
  products: Product[];
  settings: StoreSettings;
  gstin?: string;
  onCreateSo: (payload: {
    customerId: string | null;
    customerName: string;
    paymentMethod: PaymentMethod;
    discountAmount: number;
    taxAmount: number;
    paidAmount: number;
    notes: string;
    completeImmediately: boolean;
    idempotencyKey: string;
    items: Array<{ productId: string; quantity: number; discountPct: number }>;
  }) => Promise<void>;
  onRefundSo: (soId: string) => Promise<void>;
}

export function SalesOrdersView({
  salesOrders,
  customers,
  products,
  settings,
  gstin,
  onCreateSo,
  onRefundSo,
}: SalesOrdersViewProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [invoiceOrder, setInvoiceOrder] = useState<SalesOrder | null>(null);

  const [customerId, setCustomerId] = useState<string>('WALKIN');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Cash');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [items, setItems] = useState<Array<{ productId: string; quantity: number; discountPct: number }>>([]);
  const [paidAmount, setPaidAmount] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeCustomers = customers.filter((c) => !c.archived);

  const openCreate = () => {
    setCustomerId('WALKIN');
    setPaymentMethod('Cash');
    setDiscountAmount(0);
    setPaidAmount('');
    setItems(products[0] ? [{ productId: products[0].id, quantity: 1, discountPct: 0 }] : []);
    setError(null);
    setCreateOpen(true);
  };

  const estimatedTotal = Math.max(
    0,
    items.reduce((acc, i) => {
      const p = products.find((pr) => pr.id === i.productId);
      if (!p) return acc;
      return acc + p.sellingPrice * (1 - i.discountPct / 100) * i.quantity;
    }, 0) - discountAmount,
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (items.length === 0) {
      setError('Add at least one item.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const cust = activeCustomers.find((c) => c.id === customerId);
      const paid = paidAmount.trim() === '' ? estimatedTotal : Number(paidAmount);
      await onCreateSo({
        customerId: cust ? cust.id : null,
        customerName: cust ? cust.name : 'Walk-in Customer',
        paymentMethod,
        discountAmount,
        taxAmount: 0,
        paidAmount: Math.max(0, paid),
        notes: '',
        completeImmediately: true,
        idempotencyKey: `so-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        items,
      });
      setCreateOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to complete sale.');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadReceiptJson = (so: SalesOrder) => {
    const blob = new Blob([JSON.stringify(so, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${so.invoiceNumber}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Sales Orders &amp; Invoices</h1>
          <p className="text-xs text-slate-500">
            Create sales with automatic First Expiry, First Out (FEFO) batch deduction and printable receipts.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={products.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          New Sale / Invoice
        </button>
      </div>

      {salesOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <ShoppingBag className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No sales orders recorded yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {salesOrders.map((so) => (
            <div key={so.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">{so.invoiceNumber}</span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        so.status === 'Completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : so.status === 'Refunded'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {so.status}
                    </span>
                    <span className="text-[11px] text-slate-500">{so.paymentMethod}</span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {so.customerName} · {so.createdAt.slice(0, 10)} · Gross Profit:{' '}
                    <span className="font-semibold text-emerald-700">
                      {settings.currencySymbol}{so.grossProfit.toFixed(2)}
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold tabular-nums text-slate-900">
                    {settings.currencySymbol}{so.totalAmount.toFixed(2)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInvoiceOrder(so)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    Invoice
                  </button>
                  {so.status === 'Completed' && (
                    <button
                      type="button"
                      onClick={() => void onRefundSo(so.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Refund
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create SO Modal */}
      <Modal open={createOpen} title="Create Sales Order (FEFO)" onClose={() => setCreateOpen(false)} maxWidthClass="max-w-xl">
        <form onSubmit={handleSubmit} className="space-y-3">
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Customer</label>
              <select
                value={customerId}
                onChange={(e) => setCustomerId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                <option value="WALKIN">Walk-in Customer</option>
                {activeCustomers.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Payment Method</label>
              <select
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>{m}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Line Items</span>
              <button
                type="button"
                onClick={() =>
                  products[0] &&
                  setItems([...items, { productId: products[0].id, quantity: 1, discountPct: 0 }])
                }
                className="text-xs font-semibold text-emerald-800 hover:underline"
              >
                + Add Item
              </button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={item.productId}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, productId: e.target.value };
                    setItems(next);
                  }}
                  className="col-span-6 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({settings.currencySymbol}{p.sellingPrice}, qty: {p.quantity})
                    </option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={item.quantity}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, quantity: Number(e.target.value) };
                    setItems(next);
                  }}
                  className="col-span-3 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={0}
                  max={90}
                  value={item.discountPct}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, discountPct: Number(e.target.value) };
                    setItems(next);
                  }}
                  placeholder="Disc %"
                  className="col-span-3 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Order Discount ({settings.currencySymbol})</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={discountAmount}
                onChange={(e) => setDiscountAmount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">
                Paid Amount (defaults to {settings.currencySymbol}{estimatedTotal.toFixed(2)})
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder={estimatedTotal.toFixed(2)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 pt-3">
            <span className="text-sm font-bold text-slate-900">
              Total: {settings.currencySymbol}{estimatedTotal.toFixed(2)}
            </span>
            <div className="flex gap-2">
              <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white">
                {saving ? 'Completing...' : 'Complete Sale & Invoice'}
              </button>
            </div>
          </div>
        </form>
      </Modal>

      {/* Printable Invoice Modal */}
      <Modal
        open={Boolean(invoiceOrder)}
        title={gstin ? `Tax Invoice — ${invoiceOrder?.invoiceNumber ?? ''}` : `Receipt — ${invoiceOrder?.invoiceNumber ?? ''}`}
        onClose={() => setInvoiceOrder(null)}
        maxWidthClass="max-w-lg"
      >
        {invoiceOrder && (
          <div className="space-y-4 text-xs">
            <div className="flex justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-sm font-bold text-slate-900">{settings.storeName}</p>
                <p className="text-slate-500">{settings.locality}</p>
                {gstin && <p className="font-mono text-[11px] text-slate-600">GSTIN: {gstin}</p>}
              </div>
              <div className="text-right">
                <p className="font-mono font-bold text-slate-900">{invoiceOrder.invoiceNumber}</p>
                <p className="text-slate-500">Date: {invoiceOrder.createdAt.slice(0, 10)}</p>
                <p className="text-slate-500">Customer: {invoiceOrder.customerName}</p>
              </div>
            </div>

            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5">Item</th>
                  <th className="py-1.5">Qty</th>
                  <th className="py-1.5">Price</th>
                  <th className="py-1.5 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {invoiceOrder.items.map((i) => (
                  <tr key={i.productId}>
                    <td className="py-1.5 font-medium">{i.productName}</td>
                    <td className="py-1.5">{i.quantity}</td>
                    <td className="py-1.5">
                      {settings.currencySymbol}{i.unitPrice.toFixed(2)}
                      {i.discountPct > 0 ? ` (-${i.discountPct}%)` : ''}
                    </td>
                    <td className="py-1.5 text-right">
                      {settings.currencySymbol}{i.lineTotal.toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="space-y-1 border-t border-slate-200 pt-3">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{settings.currencySymbol}{invoiceOrder.subtotal.toFixed(2)}</span>
              </div>
              {invoiceOrder.discountAmount > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Discount</span>
                  <span>-{settings.currencySymbol}{invoiceOrder.discountAmount.toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-sm font-bold text-slate-900">
                <span>Grand Total</span>
                <span>{settings.currencySymbol}{invoiceOrder.totalAmount.toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-slate-500">
                <span>Paid ({invoiceOrder.paymentMethod})</span>
                <span>{settings.currencySymbol}{invoiceOrder.paidAmount.toFixed(2)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 no-print">
              <button
                type="button"
                onClick={() => handleDownloadReceiptJson(invoiceOrder)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-3.5 w-3.5" />
                Download Record
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white"
              >
                <Printer className="h-3.5 w-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
