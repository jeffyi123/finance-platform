const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001/api';

// Personal deployment: set NEXT_PUBLIC_USER_ID in your Vercel env vars
const USER_ID = process.env.NEXT_PUBLIC_USER_ID || 'demo-user-id';

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'x-user-id': USER_ID,
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `API error ${res.status}`);
  }
  return res.json();
}

export const api = {
  getDashboard:      () => apiFetch<DashboardData>('/dashboard'),
  getTransactions:   (params?: { limit?: number; offset?: number; category?: string }) =>
    apiFetch<Transaction[]>(`/transactions?${new URLSearchParams(params as any)}`),
  getNetWorth:       (months = 12) => apiFetch<NetWorthPoint[]>(`/net-worth?months=${months}`),
  getCashFlow:       (months = 6)  => apiFetch<CashFlowPoint[]>(`/cash-flow?months=${months}`),
  getSpending:       (months = 1)  => apiFetch<SpendingCategory[]>(`/spending?months=${months}`),
  getBudgets:        () => apiFetch<Budget[]>('/budgets'),
  getAccounts:       () => apiFetch<Account[]>('/accounts'),
  createLinkToken:   () => apiFetch<{ link_token: string }>('/plaid/link-token', { method: 'POST' }),
  exchangeToken:     (public_token: string) =>
    apiFetch('/plaid/exchange-token', { method: 'POST', body: JSON.stringify({ public_token }) }),
  syncTransactions:  () => apiFetch('/plaid/sync', { method: 'POST' }),
  updateCategory:    (id: string, category: string) =>
    apiFetch(`/transactions/${id}/category`, { method: 'PATCH', body: JSON.stringify({ category }) }),
};

// ─── Types ──────────────────────────────────────────────────────────────────────

export interface DashboardData {
  netWorth: number;
  totalAssets: number;
  totalLiabilities: number;
  monthlyIncome: number;
  monthlyExpenses: number;
  accounts: Account[];
  cashFlow: CashFlowPoint[];
  spendingByCategory: SpendingCategory[];
  netWorthHistory: NetWorthPoint[];
}

export interface Transaction {
  id: string;
  amount: number;
  merchant_name: string | null;
  name: string;
  date: string;
  category: string;
  pending: boolean;
  logo_url: string | null;
  payment_channel: string | null;
  account_name: string;
  account_type: string;
}

export interface Account {
  id: string;
  name: string;
  type: string;
  subtype: string;
  current_balance: number;
  available_balance: number;
  institution_name: string;
}

export interface CashFlowPoint {
  month: string;
  income: number;
  expenses: number;
}

export interface SpendingCategory {
  category: string;
  total: number;
  transaction_count: number;
}

export interface NetWorthPoint {
  date: string;
  assets: number;
  liabilities: number;
  net_worth: number;
}

export interface Budget {
  id: string;
  category: string;
  monthly_limit: number;
  spent: number;
  color: string;
}
