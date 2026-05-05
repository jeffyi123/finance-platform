'use client';

import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Cell
} from 'recharts';
import { CashFlowPoint } from '@/lib/api';
import { formatCurrency, formatMonth } from '@/lib/format';

interface Props {
  data: CashFlowPoint[];
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  const income   = payload.find((p: any) => p.dataKey === 'income')?.value || 0;
  const expenses = payload.find((p: any) => p.dataKey === 'expenses')?.value || 0;
  const net = income - expenses;
  return (
    <div className="bg-slate-900 border border-white/10 rounded-xl p-3 shadow-xl text-xs">
      <p className="text-slate-400 mb-2">{label}</p>
      <div className="flex items-center gap-2 py-0.5">
        <div className="w-2 h-2 rounded-full bg-emerald-400" />
        <span className="text-slate-300">Income:</span>
        <span className="text-white font-medium">{formatCurrency(income)}</span>
      </div>
      <div className="flex items-center gap-2 py-0.5">
        <div className="w-2 h-2 rounded-full bg-rose-400" />
        <span className="text-slate-300">Expenses:</span>
        <span className="text-white font-medium">{formatCurrency(expenses)}</span>
      </div>
      <div className="border-t border-white/10 mt-2 pt-2 flex justify-between">
        <span className="text-slate-400">Net:</span>
        <span className={net >= 0 ? 'text-emerald-400 font-medium' : 'text-rose-400 font-medium'}>
          {net >= 0 ? '+' : ''}{formatCurrency(net)}
        </span>
      </div>
    </div>
  );
};

export function CashFlowChart({ data }: Props) {
  const formatted = data.map((d) => ({
    month: formatMonth(d.month),
    income:   Number(d.income),
    expenses: Number(d.expenses),
  }));

  return (
    <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
      <h3 className="text-sm font-medium text-slate-300 mb-4">Monthly Cash Flow</h3>
      <ResponsiveContainer width="100%" height={240}>
        <BarChart data={formatted} margin={{ top: 4, right: 4, left: 0, bottom: 0 }} barGap={4}>
          <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.05)" vertical={false} />
          <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis tickFormatter={(v) => formatCurrency(v, true)} tick={{ fill: '#64748b', fontSize: 11 }} axisLine={false} tickLine={false} width={60} />
          <Tooltip content={<CustomTooltip />} cursor={{ fill: 'rgba(255,255,255,0.03)' }} />
          <Legend wrapperStyle={{ fontSize: 11, color: '#94a3b8', paddingTop: 8 }} />
          <Bar dataKey="income"   fill="#34d399" radius={[4,4,0,0]} maxBarSize={32} />
          <Bar dataKey="expenses" fill="#f87171" radius={[4,4,0,0]} maxBarSize={32} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
