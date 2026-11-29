import {
  AlertOctagon,
  AlertTriangle,
  Archive,
  CheckCircle2,
  Clock,
  Layers,
  PackageX,
} from 'lucide-react';
import type { PriorityLevel, RiskFlag } from '../../domain/types';

const FLAG_META: Record<
  RiskFlag,
  { label: string; classes: string; Icon: typeof AlertOctagon }
> = {
  EXPIRED: {
    label: 'Expired',
    classes: 'bg-rose-100 text-rose-900 border-rose-300',
    Icon: AlertOctagon,
  },
  NEAR_EXPIRY: {
    label: 'Near Expiry',
    classes: 'bg-amber-100 text-amber-950 border-amber-300',
    Icon: Clock,
  },
  OUT_OF_STOCK: {
    label: 'Out of Stock',
    classes: 'bg-red-100 text-red-900 border-red-300',
    Icon: PackageX,
  },
  LOW_STOCK: {
    label: 'Low Stock',
    classes: 'bg-orange-100 text-orange-950 border-orange-300',
    Icon: AlertTriangle,
  },
  DEAD_STOCK: {
    label: 'Slow / Dead',
    classes: 'bg-stone-200 text-stone-900 border-stone-400',
    Icon: Archive,
  },
  EXCESS_STOCK: {
    label: 'Excess Stock',
    classes: 'bg-sky-100 text-sky-900 border-sky-300',
    Icon: Layers,
  },
  HEALTHY: {
    label: 'Healthy',
    classes: 'bg-emerald-100 text-emerald-900 border-emerald-300',
    Icon: CheckCircle2,
  },
};

export function StatusBadge({ flag }: { flag: RiskFlag }) {
  const { label, classes, Icon } = FLAG_META[flag];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${classes}`}
    >
      <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}

const PRIORITY_META: Record<PriorityLevel, { label: string; classes: string }> = {
  CRITICAL: { label: 'Critical', classes: 'bg-rose-700 text-white' },
  HIGH: { label: 'High', classes: 'bg-amber-700 text-white' },
  MEDIUM: { label: 'Medium', classes: 'bg-emerald-800 text-white' },
  LOW: { label: 'Low', classes: 'bg-slate-600 text-white' },
};

export function PriorityBadge({ level }: { level: PriorityLevel }) {
  const { label, classes } = PRIORITY_META[level];
  return (
    <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${classes}`}>
      {label}
    </span>
  );
}
