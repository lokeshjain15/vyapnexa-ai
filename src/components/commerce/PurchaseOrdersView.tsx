import { useState } from 'react';
import { CheckCircle2, ClipboardList, PackageCheck, Plus, Printer, XCircle } from 'lucide-react';
import type { PurchaseOrder, Supplier } from '../../domain/saasTypes';
import type { Product, StoreSettings } from '../../domain/types';
import { getTodayISO } from '../../domain/dateUtils';
import { Modal } from '../ui/Modal';

interface PurchaseOrdersViewProps {
  purchaseOrders: PurchaseOrder[];
  suppliers: Supplier[];
  products: Product[];
  settings: StoreSettings;
  onCreatePo: (payload: {
    supplierId: string;
    expectedDeliveryDate: string;
    discountAmount: number;
    taxAmount: number;
    paidAmount: number;
    notes: string;
    status: 'Draft' | 'Ordered';
    items: Array<{ productId: string; orderedQty: number; unitCost: number; expiryDate: string | null }>;
  }) => Promise<void>;
  onReceivePo: (payload: {
    poId: string;
    idempotencyKey: string;
    receipts: Array<{ productId: string; receivedQty: number; expiryDate: string | null }>;
  }) => Promise<void>;
  onUpdatePoStatus: (poId: string, status: 'Ordered' | 'Cancelled') => Promise<void>;
}

export function PurchaseOrdersView({
  purchaseOrders,
  suppliers,
  products,
  settings,
  onCreatePo,
  onReceivePo,
  onUpdatePoStatus,
}: PurchaseOrdersViewProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState<PurchaseOrder | null>(null);
  const [previewPo, setPreviewPo] = useState<PurchaseOrder | null>(null);

  const [supplierId, setSupplierId] = useState('');
  const [expectedDate, setExpectedDate] = useState(getTodayISO());
  const [paidAmount, setPaidAmount] = useState(0);
  const [notes, setNotes] = useState('');
  const [items, setItems] = useState<Array<{ productId: string; orderedQty: number; unitCost: number; expiryDate: string }>>([]);
  const [receiveQtys, setReceiveQtys] = useState<Record<string, number>>({});
  const [receiveExpiries, setReceiveExpiries] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const activeSuppliers = suppliers.filter((s) => !s.archived);

  const openCreate = () => {
    setSupplierId(activeSuppliers[0]?.id ?? '');
    setExpectedDate(getTodayISO());
    setPaidAmount(0);
    setNotes('');
    setItems(
      products[0]
        ? [{ productId: products[0].id, orderedQty: 10, unitCost: products[0].costPrice, expiryDate: '' }]
        : [],
    );
    setError(null);
    setCreateOpen(true);
  };

  const openReceive = (po: PurchaseOrder) => {
    const qtys: Record<string, number> = {};
    const exps: Record<string, string> = {};
    for (const i of po.items) {
      qtys[i.productId] = Math.max(0, i.orderedQty - i.receivedQty);
      exps[i.productId] = i.expiryDate ?? '';
    }
    setReceiveQtys(qtys);
    setReceiveExpiries(exps);
    setError(null);
    setReceiveTarget(po);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supplierId || items.length === 0) {
      setError('Select a supplier and at least one product.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onCreatePo({
        supplierId,
        expectedDeliveryDate: expectedDate,
        discountAmount: 0,
        taxAmount: 0,
        paidAmount,
        notes,
        status: 'Ordered',
        items: items.map((i) => ({
          productId: i.productId,
          orderedQty: i.orderedQty,
          unitCost: i.unitCost,
          expiryDate: i.expiryDate ? i.expiryDate : null,
        })),
      });
      setCreateOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create purchase order.');
    } finally {
      setSaving(false);
    }
  };

  const handleReceiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiveTarget) return;
    const receipts = receiveTarget.items
      .map((i) => ({
        productId: i.productId,
        receivedQty: receiveQtys[i.productId] ?? 0,
        expiryDate: receiveExpiries[i.productId] || null,
      }))
      .filter((r) => r.receivedQty > 0);
    if (receipts.length === 0) {
      setError('Enter at least one positive received quantity.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onReceivePo({
        poId: receiveTarget.id,
        idempotencyKey: `rec-${receiveTarget.id}-${Date.now()}`,
        receipts,
      });
      setReceiveTarget(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to receive stock.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Purchase Orders</h1>
          <p className="text-xs text-slate-500">
            Order stock from suppliers and record partial or full deliveries directly into FEFO batches.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          disabled={activeSuppliers.length === 0 || products.length === 0}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          New Purchase Order
        </button>
      </div>

      {(activeSuppliers.length === 0 || products.length === 0) && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
          Add at least one supplier and one product before creating a Purchase Order.
        </p>
      )}

      {purchaseOrders.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <ClipboardList className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No purchase orders yet</p>
        </div>
      ) : (
        <div className="space-y-3">
          {purchaseOrders.map((po) => (
            <div key={po.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-bold text-slate-900">{po.poNumber}</span>
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {po.status}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {po.supplierName} · Expected {po.expectedDeliveryDate} · {po.items.length} item(s)
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold tabular-nums text-slate-900">
                    {settings.currencySymbol}{po.totalAmount.toFixed(2)}
                  </span>
                  {(po.status === 'Ordered' || po.status === 'Partially Received') && (
                    <button
                      type="button"
                      onClick={() => openReceive(po)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-900"
                    >
                      <PackageCheck className="h-3.5 w-3.5" />
                      Receive Stock
                    </button>
                  )}
                  {po.status === 'Ordered' && (
                    <button
                      type="button"
                      onClick={() => void onUpdatePoStatus(po.id, 'Cancelled')}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-300 px-2.5 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Cancel
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPreviewPo(po)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    View PO
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create PO Modal */}
      <Modal open={createOpen} title="Create Purchase Order" onClose={() => setCreateOpen(false)} maxWidthClass="max-w-xl">
        <form onSubmit={handleCreateSubmit} className="space-y-3">
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Supplier</label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              >
                {activeSuppliers.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Expected Delivery</label>
              <input
                type="date"
                value={expectedDate}
                onChange={(e) => setExpectedDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700">Order Items</span>
              <button
                type="button"
                onClick={() =>
                  products[0] &&
                  setItems([...items, { productId: products[0].id, orderedQty: 5, unitCost: products[0].costPrice, expiryDate: '' }])
                }
                className="text-xs font-semibold text-emerald-800 hover:underline"
              >
                + Add Line
              </button>
            </div>
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={item.productId}
                  onChange={(e) => {
                    const p = products.find((pr) => pr.id === e.target.value);
                    const next = [...items];
                    next[idx] = { ...item, productId: e.target.value, unitCost: p?.costPrice ?? item.unitCost };
                    setItems(next);
                  }}
                  className="col-span-5 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={item.orderedQty}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, orderedQty: Number(e.target.value) };
                    setItems(next);
                  }}
                  placeholder="Qty"
                  className="col-span-2 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  min={1}
                  step="0.01"
                  value={item.unitCost}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, unitCost: Number(e.target.value) };
                    setItems(next);
                  }}
                  placeholder="Cost"
                  className="col-span-2 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                />
                <input
                  type="date"
                  value={item.expiryDate}
                  onChange={(e) => {
                    const next = [...items];
                    next[idx] = { ...item, expiryDate: e.target.value };
                    setItems(next);
                  }}
                  className="col-span-3 rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                />
              </div>
            ))}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Paid Amount ({settings.currencySymbol})</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={paidAmount}
                onChange={(e) => setPaidAmount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Notes</label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button type="button" onClick={() => setCreateOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white">
              {saving ? 'Creating...' : 'Create PO'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Receive Stock Modal */}
      <Modal
        open={Boolean(receiveTarget)}
        title={`Receive Stock — ${receiveTarget?.poNumber ?? ''}`}
        onClose={() => setReceiveTarget(null)}
        maxWidthClass="max-w-lg"
      >
        {receiveTarget && (
          <form onSubmit={handleReceiveSubmit} className="space-y-3">
            {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
            {receiveTarget.items.map((item) => {
              const remaining = item.orderedQty - item.receivedQty;
              return (
                <div key={item.productId} className="rounded-xl border border-slate-200 p-3 space-y-2 text-xs">
                  <div className="flex justify-between font-semibold text-slate-800">
                    <span>{item.productName}</span>
                    <span>Remaining: {remaining}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="text-[11px] text-slate-500">Receive Qty</label>
                      <input
                        type="number"
                        min={0}
                        max={remaining}
                        value={receiveQtys[item.productId] ?? 0}
                        onChange={(e) =>
                          setReceiveQtys({ ...receiveQtys, [item.productId]: Number(e.target.value) })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] text-slate-500">Batch Expiry (if perishable)</label>
                      <input
                        type="date"
                        value={receiveExpiries[item.productId] ?? ''}
                        onChange={(e) =>
                          setReceiveExpiries({ ...receiveExpiries, [item.productId]: e.target.value })
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setReceiveTarget(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs">
                Cancel
              </button>
              <button type="submit" disabled={saving} className="inline-flex items-center gap-1 rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {saving ? 'Recording...' : 'Confirm Stock Receipt'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Printable PO Preview */}
      <Modal
        open={Boolean(previewPo)}
        title={`Purchase Order ${previewPo?.poNumber ?? ''}`}
        onClose={() => setPreviewPo(null)}
        maxWidthClass="max-w-lg"
      >
        {previewPo && (
          <div className="space-y-4 text-xs">
            <div className="flex justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-sm font-bold text-slate-900">{settings.storeName}</p>
                <p className="text-slate-500">{settings.locality}</p>
              </div>
              <div className="text-right">
                <p className="font-mono font-bold text-slate-900">{previewPo.poNumber}</p>
                <p className="text-slate-500">Supplier: {previewPo.supplierName}</p>
              </div>
            </div>
            <table className="w-full text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-1.5">Item</th>
                  <th className="py-1.5">Ordered</th>
                  <th className="py-1.5">Received</th>
                  <th className="py-1.5 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {previewPo.items.map((i) => (
                  <tr key={i.productId}>
                    <td className="py-1.5 font-medium">{i.productName}</td>
                    <td className="py-1.5">{i.orderedQty}</td>
                    <td className="py-1.5">{i.receivedQty}</td>
                    <td className="py-1.5 text-right">
                      {settings.currencySymbol}{(i.orderedQty * i.unitCost).toFixed(2)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between border-t border-slate-200 pt-3 font-bold text-sm">
              <span>Total</span>
              <span>{settings.currencySymbol}{previewPo.totalAmount.toFixed(2)}</span>
            </div>
            <div className="flex justify-end gap-2 no-print">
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
