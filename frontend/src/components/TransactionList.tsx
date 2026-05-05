'use client';

import { useState } from 'react';
import { Transaction } from '@/lib/api';
import { formatCurrency, formatDate, categoryColor, categoryLabel } from '@/lib/format';
import { clsx } from 'clsx';
import { ArrowUpRight, ArrowDownLeft, Clock } from 'lucide-react';

interface Props {
  transactions: Transaction[];
  onCategoryChange?: (id: string, category: string) => void;
}

const CATEGORIES = [
  'FOOD_AND_DRINK', 'SHOPPING', 'TRAVEL', 'TRANSPORTATION', 'ENTERTAINMENT',
  'HEALTH', 'UTILITIES', 'RENT_AND_UTILITIES', 'INCOME', 'TRANSFER', 'Uncategorized',
];

export function TransactionList({ transactions, onCategoryChange }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);

  if (!transactions.length) {
    return (
      <div className="rounded-2xl bg-white/5 border border-white/10 p-8 text-center text-slate-400 text-sm">
        No transactions yet. Connect a bank account to get started.
      </div>
    );
  }

  return (
    <div className="rounded-2xl bg-white/5 border border-white/10 overflow-hidden">
      <div className="p-5 border-b border-white/10">
        <h3 className="text-sm font-medium text-slate-300">Recent Transactions</h3>
      </div>
      <div className="divide-y divide-white/5">
        {transactions.map((tx) => (
          <div key={tx.id} className="flex items-center gap-4 px-5 py-3.5 hover:bg-white/3 transition-colors group">
            {/* Icon */}
            <div className={clsx(
              'w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 text-xs font-bold',
              tx.amount > 0
                ? 'bg-rose-500/20 text-rose-400'
                : 'bg-emerald-500/20 text-emerald-400'
            )}>
              {tx.logo_url ? (
                <img src={tx.logo_url} alt="" className="w-5 h-5 rounded" onError={(e) => (e.currentTarget.style.display = 'none')} />
              ) : tx.amount > 0 ? (
                <ArrowUpRight className="w-4 h-4" />
              ) : (
                <ArrowDownLeft className="w-4 h-4" />
              )}
            </div>

            {/* Info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <p className="text-sm text-white truncate">
                  {tx.merchant_name || tx.name}
                </p>
                {tx.pending && (
                  <span className="flex items-center gap-1 text-[10px] text-amber-400 bg-amber-400/10 rounded-full px-2 py-0.5">
                    <Clock className="w-2.5 h-2.5" /> Pending
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 mt-0.5">
                <span className="text-xs text-slate-500">{formatDate(tx.date)}</span>
                <span className="text-slate-700">·</span>
                <span className="text-xs text-slate-500">{tx.account_name}</span>
              </div>
            </div>

            {/* Category pill */}
            <div className="hidden sm:block">
              {editingId === tx.id ? (
                <select
                  autoFocus
                  className="text-xs bg-slate-800 border border-white/10 rounded-lg px-2 py-1 text-white outline-none"
                  defaultValue={tx.category}
                  onBlur={() => setEditingId(null)}
                  onChange={(e) => {
                    onCategoryChange?.(tx.id, e.target.value);
                    setEditingId(null);
                  }}
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>{categoryLabel(c)}</option>
                  ))}
                </select>
              ) : (
                <button
                  onClick={() => setEditingId(tx.id)}
                  className="text-[11px] px-2.5 py-1 rounded-full border cursor-pointer opacity-70 hover:opacity-100 transition-opacity"
                  style={{
                    borderColor: categoryColor(tx.category) + '40',
                    color: categoryColor(tx.category),
                    background: categoryColor(tx.category) + '15',
                  }}
                >
                  {categoryLabel(tx.category)}
                </button>
              )}
            </div>

            {/* Amount */}
            <div className={clsx(
              'text-sm font-medium tabular-nums w-24 text-right flex-shrink-0',
              tx.amount > 0 ? 'text-rose-400' : 'text-emerald-400'
            )}>
              {tx.amount > 0 ? '-' : '+'}{formatCurrency(Math.abs(tx.amount))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
