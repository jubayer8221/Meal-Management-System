import type { PurchaseStatus, SettlementStatus } from '@/lib/types';

interface StatusChipProps {
  status: PurchaseStatus | SettlementStatus;
}

const statusConfig: Record<string, { label: string; className: string }> = {
  pending: { label: 'Pending', className: 'bg-amber-50 text-amber-700' },
  approved: { label: 'Approved', className: 'bg-green-50 text-green-700' },
  rejected: { label: 'Rejected', className: 'bg-red-50 text-red-700' },
  paid: { label: 'Paid', className: 'bg-green-50 text-green-700' },
};

export function StatusChip({ status }: StatusChipProps) {
  const config = statusConfig[status] || { label: status, className: 'bg-stone-100 text-stone-600' };
  return <span className={`chip ${config.className}`}>{config.label}</span>;
}

interface MealTypeChipProps {
  mealType: string;
}

const mealTypeConfig: Record<string, { label: string; className: string }> = {
  breakfast: { label: 'Breakfast', className: 'bg-amber-50 text-amber-700' },
  lunch: { label: 'Lunch', className: 'bg-sky-50 text-sky-700' },
  dinner: { label: 'Dinner', className: 'bg-violet-50 text-violet-700' },
  snack: { label: 'Snack', className: 'bg-rose-50 text-rose-700' },
};

export function MealTypeChip({ mealType }: MealTypeChipProps) {
  const config = mealTypeConfig[mealType] || { label: mealType, className: 'bg-stone-100 text-stone-600' };
  return <span className={`chip ${config.className}`}>{config.label}</span>;
}

interface RoleChipProps {
  role: string;
}

export function RoleChip({ role }: RoleChipProps) {
  if (role === 'admin') {
    return <span className="chip bg-green-100 text-green-800">Admin</span>;
  }
  return <span className="chip bg-stone-100 text-stone-600">Member</span>;
}
