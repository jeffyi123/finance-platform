import { ReactNode } from 'react';
import { clsx } from 'clsx';
import { formatCurrency } from '@/lib/format';

interface StatCardProps {
  label: string;
  value: number;
  icon: ReactNode;
  trend?: number;    // positive = up, negative = down
  color?: 'default' | 'green' | 'red' | 'blue' | 'purple';
  compact?: boolean;
}

export function StatCard({ label, value, icon, trend, color = 'default', compact }: StatCardProps) {
  const colorMap = {
    default: 'bg-white/5 border-white/10',
    green:   'bg-emerald-500/10 border-emerald-500/20',
    red:     'bg-rose-500/10 border-rose-500/20',
    blue:    'bg-blue-500/10 border-blue-500/20',
    purple:  'bg-indigo-500/10 border-indigo-500/20',
  };
  const iconColorMap = {
    default: 'text-slate-400',
    green:   'text-emerald-400',
    red:     'text-rose-400',
    blue:    'text-blue-400',
    purple:  'text-indigo-400',
  };

  return (
    <div className={clsx(
      'rounded-2xl border p-5 flex flex-col gap-3 backdrop-blur-sm',
      colorMap[color]
    )}>
      <div className="flex items-center justify-between">
        <span className="text-xs text-slate-400 font-medium tracking-wide uppercase">{label}</span>
        <span className={clsx('w-8 h-8 flex items-center justify-center', iconColorMap[color])}>
          {icon}
        </span>
      </div>
      <div>
        <div className="text-2xl font-semibold text-white">
          {formatCurrency(value, compact)}
        </div>
        {trend !== undefined && (
          <div className={clsx(
            'text-xs mt-1 font-medium',
            trend >= 0 ? 'text-emerald-400' : 'text-rose-400'
          )}>
            {trend >= 0 ? '↑' : '↓'} {Math.abs(trend).toFixed(1)}% vs last month
          </div>
        )}
      </div>
    </div>
  );
}
