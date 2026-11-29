import { useMemo, useState } from 'react';
import { Archive, Edit2, Plus, Search, Truck } from 'lucide-react';
import type { PurchaseOrder, Supplier } from '../../domain/saasTypes';
import { Modal } from '../ui/Modal';

interface SuppliersViewProps {
  suppliers: Supplier[];
  purchaseOrders: PurchaseOrder[];
  currencySymbol: string;
  onUpsertSupplier: (data: Omit<Supplier, 'id' | 'storeId' | 'ownerUid' | 'archived' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onArchiveSupplier: (id: string) => Promise<void>;
}

const EMPTY_FORM = {
  name: '',
  businessName: '',
  contactPerson: '',
  phone: '',
  email: '',
  address: '',
  gstin: '',
  leadTimeDays: 3,
  paymentTerms: 'Net 15',
  notes: '',
};

export function SuppliersView({
  suppliers,
  purchaseOrders,
  currencySymbol,
  onUpsertSupplier,
  onArchiveSupplier,
}: SuppliersViewProps) {
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return suppliers.filter(
      (s) =>
        !s.archived &&
        (!q ||
          s.name.toLowerCase().includes(q) ||
          s.businessName.toLowerCase().includes(q) ||
          s.phone.toLowerCase().includes(q)),
    );
  }, [suppliers, query]);

  const openAdd = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setError(null);
    setModalOpen(true);
  };

  const openEdit = (s: Supplier) => {
    setEditingId(s.id);
    setForm({
      name: s.name,
      businessName: s.businessName,
      contactPerson: s.contactPerson,
      phone: s.phone,
      email: s.email,
      address: s.address,
      gstin: s.gstin,
      leadTimeDays: s.leadTimeDays,
      paymentTerms: s.paymentTerms,
      notes: s.notes,
    });
    setError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2 || form.phone.trim().length < 5) {
      setError('Supplier name and valid phone number are required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onUpsertSupplier(form, editingId ?? undefined);
      setModalOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save supplier.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Suppliers</h1>
          <p className="text-xs text-slate-500">
            Manage vendor contacts, lead times, purchase history, and outstanding payables.
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Supplier
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search suppliers by name or phone..."
          className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Truck className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No suppliers found</p>
          <p className="mt-1 text-xs text-slate-500">Add a supplier to start creating purchase orders.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((s) => {
            const supplierPos = purchaseOrders.filter((po) => po.supplierId === s.id);
            const pendingCount = supplierPos.filter(
              (po) => po.status === 'Ordered' || po.status === 'Partially Received',
            ).length;
            const payable = supplierPos
              .filter((po) => po.status !== 'Cancelled')
              .reduce((acc, po) => acc + po.outstandingAmount, 0);

            return (
              <div key={s.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="truncate text-sm font-bold text-slate-900">{s.name}</h2>
                    {s.businessName && (
                      <p className="truncate text-xs text-slate-500">{s.businessName}</p>
                    )}
                  </div>
                  <div className="flex shrink-0 gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(s)}
                      aria-label={`Edit ${s.name}`}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onArchiveSupplier(s.id)}
                      aria-label={`Archive ${s.name}`}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-xs text-slate-600">
                  <p>Phone: <span className="font-medium text-slate-800">{s.phone}</span></p>
                  {s.contactPerson && <p>Contact: {s.contactPerson}</p>}
                  <p>Lead Time: {s.leadTimeDays} days · Terms: {s.paymentTerms}</p>
                </div>

                <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2.5 text-center text-[11px]">
                  <div>
                    <p className="text-slate-400">Orders</p>
                    <p className="font-bold text-slate-800">{supplierPos.length}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Pending</p>
                    <p className="font-bold text-amber-700">{pendingCount}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Payable</p>
                    <p className="font-bold text-rose-700">
                      {currencySymbol}{payable.toFixed(0)}
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={editingId ? 'Edit Supplier' : 'Add Supplier'}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSubmit} className="space-y-3">
          {error && <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs text-rose-700">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-700">Supplier Name *</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Business Name</label>
              <input
                type="text"
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Phone *</label>
              <input
                type="text"
                required
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Contact Person</label>
              <input
                type="text"
                value={form.contactPerson}
                onChange={(e) => setForm({ ...form, contactPerson: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Email</label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Lead Time (days)</label>
              <input
                type="number"
                min={1}
                max={60}
                value={form.leadTimeDays}
                onChange={(e) => setForm({ ...form, leadTimeDays: Number(e.target.value) })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Payment Terms</label>
              <input
                type="text"
                value={form.paymentTerms}
                onChange={(e) => setForm({ ...form, paymentTerms: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">GSTIN (Optional)</label>
              <input
                type="text"
                value={form.gstin}
                onChange={(e) => setForm({ ...form, gstin: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700">Address</label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-medium text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Supplier'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
