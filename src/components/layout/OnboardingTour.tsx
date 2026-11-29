import { ArrowRight, CheckCircle2, Info, X } from 'lucide-react';
import type { ActiveTab } from './AppShell';

interface OnboardingTourProps {
  onDismiss: () => void;
  onNavigate: (tab: ActiveTab) => void;
}

export function OnboardingTour({ onDismiss, onNavigate }: OnboardingTourProps) {
  return (
    <section
      aria-label="Quick start guide"
      className="no-print mb-4 rounded-2xl border border-emerald-800/20 bg-emerald-50/80 p-4 sm:mb-6 sm:p-5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="mt-0.5 shrink-0 rounded-lg bg-emerald-800 p-2 text-white">
            <Info className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-emerald-950">
              Welcome to VyapNexa AI — Intelligence for Every Local Store.
            </h2>
            <p className="mt-1 text-sm text-emerald-900/90">
              Explore a live 20-item demo store right away. All metrics are computed deterministically from your browser-saved inventory.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss quick start guide"
          className="rounded-lg p-1.5 text-emerald-900 hover:bg-emerald-200/60"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => onNavigate('inventory')}
          className="flex items-center justify-between rounded-xl border border-emerald-900/15 bg-white p-3 text-left transition-colors hover:border-emerald-700"
        >
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Step 1
            </span>
            <p className="mt-1 text-sm font-semibold text-slate-900">Manage Stock & CSV</p>
            <p className="text-xs text-slate-600">Record sales, restock, or import CSV</p>
          </div>
          <ArrowRight className="h-4 w-4 text-emerald-800" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('clearance')}
          className="flex items-center justify-between rounded-xl border border-emerald-900/15 bg-white p-3 text-left transition-colors hover:border-emerald-700"
        >
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Step 2
            </span>
            <p className="mt-1 text-sm font-semibold text-slate-900">Review Margin-Safe Discounts</p>
            <p className="text-xs text-slate-600">Triage near-expiry & slow items</p>
          </div>
          <ArrowRight className="h-4 w-4 text-emerald-800" aria-hidden="true" />
        </button>

        <button
          type="button"
          onClick={() => onNavigate('promo')}
          className="flex items-center justify-between rounded-xl border border-emerald-900/15 bg-white p-3 text-left transition-colors hover:border-emerald-700"
        >
          <div>
            <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Step 3
            </span>
            <p className="mt-1 text-sm font-semibold text-slate-900">Generate WhatsApp & Poster</p>
            <p className="text-xs text-slate-600">English, Hindi, or Marathi offers</p>
          </div>
          <ArrowRight className="h-4 w-4 text-emerald-800" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
