import {
  ArrowRight,
  BarChart3,
  FileText,
  Layers,
  Megaphone,
  PackageCheck,
  ShieldCheck,
  Sparkles,
  Store,
  Truck,
} from 'lucide-react';

interface LandingPageProps {
  onSignIn: () => void;
  onSignUp: () => void;
  onExploreDemo: () => void;
}

export function LandingPage({ onSignIn, onSignUp, onExploreDemo }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-[#faf8f4] text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-emerald-950/10 bg-[#064e3b] text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700/80 ring-1 ring-emerald-300/30">
              <img src="/logo.svg" alt="VyapNexa AI logo" className="h-6 w-6" />
            </div>
            <div>
              <span className="text-base font-bold tracking-tight">VyapNexa AI</span>
              <p className="hidden text-[11px] text-emerald-100/80 sm:block">
                Intelligence for Every Local Store
              </p>
            </div>
          </div>

          <nav aria-label="Public navigation" className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={onExploreDemo}
              className="rounded-lg border border-emerald-300/30 bg-emerald-800/60 px-3 py-2 text-xs font-medium text-emerald-50 hover:bg-emerald-800 sm:text-sm"
            >
              Explore Live Demo
            </button>
            <button
              type="button"
              onClick={onSignIn}
              className="rounded-lg px-3 py-2 text-xs font-medium text-emerald-100 hover:bg-emerald-800/50 sm:text-sm"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onSignUp}
              className="rounded-lg bg-white px-3.5 py-2 text-xs font-semibold text-emerald-950 shadow-sm hover:bg-emerald-50 sm:text-sm"
            >
              Sign Up
            </button>
          </nav>
        </div>
      </header>

      {/* Hero */}
      <main>
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:py-20">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-800/20 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-900">
              <Sparkles className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              ShopSense · QUASTECH PromptWars × TECHVANZA 2026
            </span>
            <h1 className="mt-5 text-3xl font-extrabold tracking-tight text-slate-900 sm:text-5xl">
              Turn Every Stock Into Opportunity.
            </h1>
            <p className="mt-4 text-base leading-relaxed text-slate-600 sm:text-lg">
              VyapNexa AI helps independent neighborhood retailers—kirana stores, bakeries,
              pharmacies, and boutiques—automate batch-level expiry triage, run margin-safe
              clearance, manage suppliers &amp; invoices, and launch multilingual WhatsApp
              promotions.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onSignUp}
                className="inline-flex items-center gap-2 rounded-xl bg-emerald-800 px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-emerald-900"
              >
                Get Started Free
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={onExploreDemo}
                className="inline-flex items-center gap-2 rounded-xl border border-emerald-800/30 bg-white px-6 py-3 text-sm font-semibold text-emerald-900 shadow-sm hover:bg-emerald-50"
              >
                Explore Live Demo (No Login Required)
              </button>
            </div>
          </div>
        </section>

        {/* Core Benefits */}
        <section className="border-t border-slate-200 bg-white py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <h2 className="text-center text-2xl font-bold text-slate-900">
              Built for Real Local Retail Operations
            </h2>
            <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  Icon: Layers,
                  title: 'Deterministic FEFO & Expiry Triage',
                  desc: 'Track batches with First Expiry, First Out (FEFO) deductions, quarantine expired items automatically, and get velocity-based reorder alerts.',
                },
                {
                  Icon: Megaphone,
                  title: 'AI Hyperlocal Promo Studio',
                  desc: 'Generate verified WhatsApp messages, Status copy, and printable posters in 5 languages with anti-hallucination and medical safety checks.',
                },
                {
                  Icon: Truck,
                  title: 'Suppliers & Purchase Orders',
                  desc: 'Manage supplier terms, create multi-item purchase orders, record partial or full deliveries, and update batches atomically.',
                },
                {
                  Icon: FileText,
                  title: 'Sales Orders & Printable Invoices',
                  desc: 'Complete walk-in or customer sales with automatic FEFO batch deduction, gross profit calculation, and printable receipts.',
                },
                {
                  Icon: BarChart3,
                  title: 'Expenses & Business Analytics',
                  desc: 'Record operating expenses alongside sales revenue to track gross profit, capital at risk, receivables, and supplier payables.',
                },
                {
                  Icon: ShieldCheck,
                  title: 'Multi-Tenant Cloud Isolation',
                  desc: 'Authenticated with Firebase Auth and stored in isolated MongoDB merchant records, while keeping the public demo strictly browser-local.',
                },
              ].map(({ Icon, title, desc }) => (
                <div
                  key={title}
                  className="rounded-2xl border border-slate-200 bg-[#faf8f4] p-5 shadow-xs"
                >
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-800/10 text-emerald-800">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-3 text-base font-bold text-slate-900">{title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-slate-600">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* How It Works */}
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
          <h2 className="text-center text-2xl font-bold text-slate-900">How It Works</h2>
          <div className="mt-8 grid gap-6 md:grid-cols-3">
            {[
              {
                step: '1',
                Icon: Store,
                title: 'Set Up Your Store',
                desc: 'Sign in with Google or Email, complete the quick merchant profile wizard, and import your catalog via CSV or add items.',
              },
              {
                step: '2',
                Icon: PackageCheck,
                title: 'Track Batches, POs & Sales',
                desc: 'Receive stock from suppliers, sell with automatic FEFO batch deduction, and spot near-expiry or slow-moving capital at risk.',
              },
              {
                step: '3',
                Icon: Sparkles,
                title: 'Recover Capital with AI Promos',
                desc: 'Simulate margin-safe clearance discounts and share ready-to-post WhatsApp offers & counter posters in your local language.',
              },
            ].map(({ step, Icon, title, desc }) => (
              <div key={step} className="rounded-2xl border border-slate-200 bg-white p-6">
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-800 text-xs font-bold text-white">
                    {step}
                  </span>
                  <Icon className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                </div>
                <h3 className="mt-4 text-base font-bold text-slate-900">{title}</h3>
                <p className="mt-1.5 text-sm text-slate-600">{desc}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-slate-200 bg-white py-6">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <p>VyapNexa AI — Intelligence for Every Local Store.</p>
          <div className="flex items-center gap-4">
            <button type="button" onClick={onExploreDemo} className="hover:text-emerald-800">
              Live Demo
            </button>
            <button type="button" onClick={onSignIn} className="hover:text-emerald-800">
              Sign In
            </button>
            <button type="button" onClick={onSignUp} className="hover:text-emerald-800">
              Sign Up
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
