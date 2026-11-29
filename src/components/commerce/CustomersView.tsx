import { useMemo, useState } from 'react';
import { Archive, Edit2, Plus, Search, Users } from 'lucide-react';
import type { Customer, SalesOrder } from '../../domain/saasTypes';
import { Modal } from '../ui/Modal';

interface CustomersViewProps {
  customers: Customer[];
  salesOrders: SalesOrder[];
  currencySymbol: string;
  onUpsertCustomer: (data: Omit<Customer, 'id' | 'storeId' | 'ownerUid' | 'archived' | 'createdAt' | 'updatedAt'>, existingId?: string) => Promise<void>;
  onArchiveCustomer: (id: string) => Promise<void>;
}

const EMPTY_FORM = { name: '', phone: '', email: '', address: '', notes: '' };

export function CustomersView({
  customers,
  salesOrders,
  currencySymbol,
  onUpsertCustomer,
  onArchiveCustomer,
}: CustomersViewProps) {
  const [query, setQuery] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter(
      (c) =>
        !c.archived &&
        (!q || c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)),
    );
  }, [customers, query]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return;
    setSaving(true);
    try {
      await onUpsertCustomer(form, editingId ?? undefined);
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Customers</h1>
          <p className="text-xs text-slate-500">
            Track regular neighborhood buyers, purchase history, and recorded receivables.
          </p>
        </div>
        <button
          type="button"
          onClick={() => { setEditingId(null); setForm(EMPTY_FORM); setModalOpen(true); }}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Customer
        </button>
      </div>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search customers..."
          className="w-full rounded-xl border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Users className="mx-auto h-8 w-8 text-slate-400" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No saved customers yet</p>
          <p className="mt-1 text-xs text-slate-500">Walk-in sales are always supported without registration.</p>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filtered.map((c) => {
            const orders = salesOrders.filter((so) => so.customerId === c.id && so.status !== 'Cancelled');
            const totalSpent = orders.reduce((acc, o) => acc + o.totalAmount, 0);
            const receivable = orders.reduce((acc, o) => acc + o.outstandingAmount, 0);
            return (
              <div key={c.id} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2.5">
                <div className="flex items-start justify-between">
                  <div>
                    <h2 className="text-sm font-bold text-slate-900">{c.name}</h2>
                    {c.phone && <p className="text-xs text-slate-500">{c.phone}</p>}
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(c.id);
                        setForm({ name: c.name, phone: c.phone, email: c.email, address: c.address, notes: c.notes });
                        setModalOpen(true);
                      }}
                      aria-label={`Edit ${c.name}`}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
                    >
                      <Edit2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void onArchiveCustomer(c.id)}
                      aria-label={`Archive ${c.name}`}
                      className="rounded-lg p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                    >
                      <Archive className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 border-t border-slate-100 pt-2 text-center text-[11px]">
                  <div>
                    <p className="text-slate-400">Orders</p>
                    <p className="font-bold text-slate-800">{orders.length}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Spent</p>
                    <p className="font-bold text-emerald-700">{currencySymbol}{totalSpent.toFixed(0)}</p>
                  </div>
                  <div>
                    <p className="text-slate-400">Due</p>
                    <p className="font-bold text-amber-700">{currencySymbol}{receivable.toFixed(0)}</p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} title={editingId ? 'Edit Customer' : 'Add Customer'} onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Customer Name *</label>
            <input
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Phone (Optional)</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Address (Optional)</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white">
              {saving ? 'Saving...' : 'Save Customer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
