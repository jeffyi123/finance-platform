'use client';

import { useState, useEffect, useCallback } from 'react';
import { api, DashboardData, Transaction } from '@/lib/api';
import { StatCard } from '@/components/ui/StatCard';
import { NetWorthChart } from '@/components/charts/NetWorthChart';
import { CashFlowChart } from '@/components/charts/CashFlowChart';
import { SpendingChart } from '@/components/charts/SpendingChart';
import { TransactionList } from '@/components/TransactionList';
import { PlaidConnectButton } from '@/components/PlaidConnect';
import { formatCurrency } from '@/lib/format';
import {
  TrendingUp, Wallet, CreditCard, ArrowDownLeft,
  ArrowUpRight, RefreshCw, BarChart3, Loader2
} from 'lucide-react';
import { clsx } from 'clsx';

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'overview' | 'transactions'>('overview');

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [dash, txns] = await Promise.all([
        api.getDashboard(),
        api.getTransactions({ limit: 50 }),
      ]);
      setData(dash);
      setTransactions(txns);
    } catch (err: any) {
      setError(err.message || 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await api.syncTransactions();
      await loadData();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSyncing(false);
    }
  };

  const handleCategoryChange = async (id: string, category: string) => {
    await api.updateCategory(id, category);
    setTransactions((prev) =>
      prev.map((tx) => (tx.id === id ? { ...tx, category } : tx))
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-indigo-400 animate-spin" />
          <p className="text-slate-400 text-sm">Loading your finances…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      {/* Subtle grid background */}
      <div className="fixed inset-0 bg-[linear-gradient(rgba(99,102,241,0.03)_1px,transparent_1px),linear-gradient(90deg,rgba(99,102,241,0.03)_1px,transparent_1px)] bg-[size:32px_32px] pointer-events-none" />

      <div className="relative max-w-6xl mx-auto px-4 py-8 space-y-6">

        {/* ── Header ────────────────────────────────────── */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 flex items-center justify-center">
              <BarChart3 className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-semibold text-white">Finance</h1>
              <p className="text-xs text-slate-500">Personal analytics</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={handleSync}
              disabled={syncing}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs text-slate-400
                         hover:text-white hover:bg-white/5 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={clsx('w-3.5 h-3.5', syncing && 'animate-spin')} />
              {syncing ? 'Syncing…' : 'Sync'}
            </button>
            <PlaidConnectButton onSuccess={loadData} />
          </div>
        </div>

        {/* ── Error banner ──────────────────────────────── */}
        {error && (
          <div className="rounded-xl bg-rose-500/10 border border-rose-500/20 px-4 py-3 text-sm text-rose-300">
            {error}
          </div>
        )}

        {/* ── Net worth hero ────────────────────────────── */}
        {data && (
          <div className="rounded-2xl bg-gradient-to-br from-indigo-600/20 to-purple-600/10 border border-indigo-500/20 p-6">
            <p className="text-sm text-indigo-300 mb-1">Total Net Worth</p>
            <p className="text-4xl font-bold text-white">
              {formatCurrency(data.netWorth)}
            </p>
            <div className="flex gap-6 mt-4">
              <div>
                <p className="text-xs text-slate-400">Assets</p>
                <p className="text-lg font-semibold text-emerald-400">{formatCurrency(data.totalAssets, true)}</p>
              </div>
              <div className="w-px bg-white/10" />
              <div>
                <p className="text-xs text-slate-400">Liabilities</p>
                <p className="text-lg font-semibold text-rose-400">{formatCurrency(data.totalLiabilities, true)}</p>
              </div>
              <div className="w-px bg-white/10" />
              <div>
                <p className="text-xs text-slate-400">This month income</p>
                <p className="text-lg font-semibold text-white">{formatCurrency(data.monthlyIncome, true)}</p>
              </div>
              <div className="w-px bg-white/10" />
              <div>
                <p className="text-xs text-slate-400">This month expenses</p>
                <p className="text-lg font-semibold text-white">{formatCurrency(data.monthlyExpenses, true)}</p>
              </div>
            </div>
          </div>
        )}

        {/* ── Stat cards ────────────────────────────────── */}
        {data && (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <StatCard
              label="Net Worth"
              value={data.netWorth}
              icon={<TrendingUp className="w-5 h-5" />}
              color="purple"
              compact
            />
            <StatCard
              label="Total Assets"
              value={data.totalAssets}
              icon={<Wallet className="w-5 h-5" />}
              color="green"
              compact
            />
            <StatCard
              label="Total Debt"
              value={data.totalLiabilities}
              icon={<CreditCard className="w-5 h-5" />}
              color="red"
              compact
            />
            <StatCard
              label="Monthly Savings"
              value={data.monthlyIncome - data.monthlyExpenses}
              icon={<ArrowDownLeft className="w-5 h-5" />}
              color={data.monthlyIncome - data.monthlyExpenses >= 0 ? 'green' : 'red'}
              compact
            />
          </div>
        )}

        {/* ── Tabs ──────────────────────────────────────── */}
        <div className="flex gap-1 p-1 bg-white/5 rounded-xl w-fit">
          {(['overview', 'transactions'] as const).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={clsx(
                'px-4 py-1.5 rounded-lg text-sm font-medium transition-colors capitalize',
                activeTab === tab
                  ? 'bg-white/10 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              )}
            >
              {tab}
            </button>
          ))}
        </div>

        {/* ── Overview tab ──────────────────────────────── */}
        {activeTab === 'overview' && data && (
          <>
            {/* Charts row */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <NetWorthChart data={data.netWorthHistory} />
              <CashFlowChart data={data.cashFlow} />
            </div>

            {/* Spending + Accounts */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <SpendingChart data={data.spendingByCategory} />

              {/* Accounts list */}
              <div className="rounded-2xl bg-white/5 border border-white/10 p-5">
                <h3 className="text-sm font-medium text-slate-300 mb-4">Accounts</h3>
                {data.accounts.length === 0 ? (
                  <div className="text-center py-8 text-slate-500 text-sm">
                    <p>No accounts linked yet.</p>
                    <p className="mt-1 text-xs">Click "Connect Account" to get started.</p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {data.accounts.map((acct) => (
                      <div key={acct.id} className="flex items-center justify-between py-2.5 px-3 rounded-xl bg-white/3 hover:bg-white/5 transition-colors">
                        <div>
                          <p className="text-sm text-white">{acct.name}</p>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {acct.institution_name} · {acct.subtype}
                          </p>
                        </div>
                        <p className={clsx(
                          'text-sm font-medium tabular-nums',
                          acct.type === 'credit' || acct.type === 'loan'
                            ? 'text-rose-400' : 'text-white'
                        )}>
                          {formatCurrency(Number(acct.current_balance))}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {/* ── Transactions tab ──────────────────────────── */}
        {activeTab === 'transactions' && (
          <TransactionList
            transactions={transactions}
            onCategoryChange={handleCategoryChange}
          />
        )}

        {/* ── Empty state ───────────────────────────────── */}
        {!data?.accounts.length && !loading && (
          <div className="rounded-2xl border border-dashed border-white/10 p-12 text-center">
            <div className="w-12 h-12 rounded-2xl bg-indigo-600/20 flex items-center justify-center mx-auto mb-4">
              <Wallet className="w-6 h-6 text-indigo-400" />
            </div>
            <h3 className="text-white font-medium mb-2">Connect your first account</h3>
            <p className="text-slate-400 text-sm mb-6 max-w-sm mx-auto">
              Link a bank account with Plaid to start tracking your finances, spending, and net worth.
            </p>
            <PlaidConnectButton onSuccess={loadData} />
          </div>
        )}
      </div>
    </div>
  );
}
