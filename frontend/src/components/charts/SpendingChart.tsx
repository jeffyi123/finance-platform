'use client';

import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { SpendingCategory } from '@/lib/api';
import { formatCurrency, categoryColor, categoryLabel } from '@/lib/format';

interface Props {
  data: SpendingCategory[];
}

const CustomTooltip = ({ active, payload }: any) => {
  if (!active || !payload?.length) return null;
  const d = payload[0];
  return (
    <div className="bg-slate-900 border border-white/10 rounded-xl p-3 shadow-xl text-xs">
      <p className="text-white font-medium mb-1">{categoryLabel(d.name)}</p>
      <p className="text-slate-300">{formatCurrency(d.value)}</p>
      <p className="text-slate-400">{d.payload.transaction_count} transactions</p>
    </div>
  );
};

export function SpendingChart({ data }: Props) {
  const top = data.slice(0, 8);
  const total = top.reduce((s, d) => s + Number(d.total), 0);

  return (
    <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
      <h3 className="text-sm font-medium text-slate-300 mb-4">Spending by Category</h3>
      <div className="flex gap-4 items-center">
        <ResponsiveContainer width={160} height={160}>
          <PieChart>
            <Pie
              data={top}
              dataKey="total"
              nameKey="category"
              cx="50%" cy="50%"
              innerRadius={48} outerRadius={72}
              strokeWidth={0}
              paddingAngle={2}
            >
              {top.map((entry) => (
                <Cell key={entry.category} fill={categoryColor(entry.category)} />
              ))}
            </Pie>
            <Tooltip content={<CustomTooltip />} />
          </PieChart>
        </ResponsiveContainer>

        <div className="flex-1 space-y-2">
          {top.map((entry) => {
            const pct = total > 0 ? (Number(entry.total) / total) * 100 : 0;
            return (
              <div key={entry.category}>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-300">{categoryLabel(entry.category)}</span>
                  <span className="text-white font-medium">{formatCurrency(Number(entry.total))}</span>
                </div>
                <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-700"
                    style={{ width: `${pct}%`, background: categoryColor(entry.category) }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
