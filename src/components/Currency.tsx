import { formatCurrency } from '@/lib/format';

interface CurrencyTextProps {
  amount: number;
  currency: string;
  showSign?: boolean;
  className?: string;
}

export function CurrencyText({ amount, currency, showSign = false, className = '' }: CurrencyTextProps) {
  const isPositive = amount > 0;
  const isNegative = amount < 0;
  const sign = isPositive ? '+' : '';
  const display = showSign ? `${sign}${formatCurrency(amount, currency)}` : formatCurrency(amount, currency);

  const colorClass = showSign
    ? isPositive
      ? 'text-green-600'
      : isNegative
        ? 'text-red-600'
        : 'text-stone-700'
    : 'text-stone-900';

  return <span className={`${colorClass} ${className} font-semibold tabular-nums`}>{display}</span>;
}

interface BalanceCardProps {
  amount: number;
  currency: string;
  label: string;
}

export function BalanceCard({ amount, currency, label }: BalanceCardProps) {
  const isPositive = amount > 0.01;
  const isNegative = amount < -0.01;
  const displayLabel = isPositive ? `${label} (you're owed)` : isNegative ? `${label} (you owe)` : label;

  return (
    <div className="card p-5">
      <div className="text-sm text-stone-500 font-medium mb-1">{displayLabel}</div>
      <div
        className={`text-3xl font-bold tabular-nums ${
          isPositive ? 'text-green-600' : isNegative ? 'text-red-600' : 'text-stone-700'
        }`}
      >
        {isPositive ? '+' : ''}{formatCurrency(amount, currency)}
      </div>
    </div>
  );
}
