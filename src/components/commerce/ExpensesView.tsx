import { useMemo, useState } from 'react';
import { Download, Plus, Receipt, Trash2 } from 'lucide-react';
import { EXPENSE_CATEGORIES, type ExpenseCategory, type ExpenseRecord } from '../../domain/saasTypes';
import { getTodayISO } from '../../domain/dateUtils';
import { sanitizeCsvCell } from '../../domain/csvUtils';
import { Modal } from '../ui/Modal';

interface ExpensesViewProps {
  expenses: ExpenseRecord[];
  recordedGrossProfit: number;
  currencySymbol: string;
  onUpsertExpense: (data: { category: ExpenseCategory; amount: number; date: string; description: string }, existingId?: string) => Promise<void>;
  onArchiveExpense: (id: string) => Promise<void>;
}

export function ExpensesView({
  expenses,
  recordedGrossProfit,
  currencySymbol,
  onUpsertExpense,
  onArchiveExpense,
}: ExpensesViewProps) {
  const [catFilter, setCatFilter] = useState<string>('ALL');
  const [modalOpen, setModalOpen] = useState(false);
  const [category, setCategory] = useState<ExpenseCategory>('Rent');
  const [amount, setAmount] = useState(0);
  const [date, setDate] = useState(getTodayISO());
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const active = useMemo(
    () =>
      expenses.filter(
        (e) => !e.archived && (catFilter === 'ALL' || e.category === catFilter),
      ),
    [expenses, catFilter],
  );

  const totalOpEx = useMemo(
    () => expenses.filter((e) => !e.archived).reduce((acc, e) => acc + e.amount, 0),
    [expenses],
  );
  const estimatedOperatingProfit = recordedGrossProfit - totalOpEx;

  const handleExport = () => {
    const header = ['Date', 'Category', 'Amount', 'Description'].join(',');
    const rows = active.map((e) =>
      [e.date, e.category, e.amount, e.description].map((v) => sanitizeCsvCell(v)).join(','),
    );
    const blob = new Blob([[header, ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vyapnexa-expenses-${getTodayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (amount <= 0 || description.trim().length < 2) return;
    setSaving(true);
    try {
      await onUpsertExpense({ category, amount, date, description });
      setModalOpen(false);
      setAmount(0);
      setDescription('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Operating Expenses</h1>
          <p className="text-xs text-slate-500">
            Track shop rent, electricity, transport, salaries, and compare against gross profit.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-800 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-900"
          >
            <Plus className="h-4 w-4" />
            Add Expense
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Recorded Gross Profit</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-emerald-800">
            {currencySymbol}{recordedGrossProfit.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Recorded Operating Expenses</p>
          <p className="mt-1 text-xl font-bold tabular-nums text-rose-700">
            {currencySymbol}{totalOpEx.toFixed(2)}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Est. Operating Profit (Unaudited)</p>
          <p className={`mt-1 text-xl font-bold tabular-nums ${estimatedOperatingProfit >= 0 ? 'text-slate-900' : 'text-rose-700'}`}>
            {currencySymbol}{estimatedOperatingProfit.toFixed(2)}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium"
        >
          <option value="ALL">All Categories</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
      </div>

      {active.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <Receipt className="mx-auto h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-semibold text-slate-700">No expenses recorded</p>
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {active.map((exp) => (
            <div key={exp.id} className="flex items-center justify-between gap-3 px-4 py-3 text-xs">
              <div>
                <p className="font-semibold text-slate-900">{exp.description}</p>
                <p className="text-slate-500">{exp.category} · {exp.date}</p>
              </div>
              <div className="flex items-center gap-3">
                <span className="font-bold tabular-nums text-rose-700">
                  {currencySymbol}{exp.amount.toFixed(2)}
                </span>
                <button
                  type="button"
                  onClick={() => void onArchiveExpense(exp.id)}
                  aria-label={`Archive expense ${exp.description}`}
                  className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title="Record Operating Expense" onClose={() => setModalOpen(false)}>
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-medium text-slate-700">Category</label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-700">Amount ({currencySymbol})</label>
              <input
                type="number"
                min={1}
                step="0.01"
                required
                value={amount || ''}
                onChange={(e) => setAmount(Number(e.target.value))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700">Date</label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700">Description</label>
            <input
              type="text"
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Monthly shop electricity bill"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="rounded-lg border border-slate-300 px-4 py-2 text-xs">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="rounded-lg bg-emerald-800 px-4 py-2 text-xs font-semibold text-white">
              {saving ? 'Saving...' : 'Save Expense'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
