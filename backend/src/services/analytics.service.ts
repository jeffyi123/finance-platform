import { query } from '../db/client.js';

// ─── Spending by category (current month) ──────────────────────────────────────

export async function getSpendingByCategory(userId: string, months = 1) {
  const res = await query(
    `SELECT
       COALESCE(user_category, category, 'Uncategorized') AS category,
       SUM(amount)::NUMERIC(15,2) AS total,
       COUNT(*) AS transaction_count
     FROM transactions
     WHERE user_id = $1
       AND pending = FALSE
       AND amount > 0
       AND date >= date_trunc('month', NOW()) - ($2 - 1) * INTERVAL '1 month'
     GROUP BY 1
     ORDER BY total DESC`,
    [userId, months]
  );
  return res.rows;
}

// ─── Monthly cash flow (income vs expenses, last N months) ─────────────────────

export async function getMonthlyCashFlow(userId: string, months = 6) {
  const res = await query(
    `SELECT
       to_char(date_trunc('month', date), 'YYYY-MM') AS month,
       SUM(CASE WHEN amount < 0 THEN ABS(amount) ELSE 0 END)::NUMERIC(15,2) AS income,
       SUM(CASE WHEN amount > 0 THEN amount ELSE 0 END)::NUMERIC(15,2)        AS expenses
     FROM transactions
     WHERE user_id = $1
       AND pending = FALSE
       AND date >= date_trunc('month', NOW()) - ($2 - 1) * INTERVAL '1 month'
     GROUP BY 1
     ORDER BY 1`,
    [userId, months]
  );
  return res.rows;
}

// ─── Recent transactions ────────────────────────────────────────────────────────

export async function getRecentTransactions(
  userId: string,
  limit = 50,
  offset = 0,
  category?: string
) {
  const categoryClause = category ? `AND COALESCE(user_category, category) = $4` : '';
  const params: any[] = [userId, limit, offset];
  if (category) params.push(category);

  const res = await query(
    `SELECT
       t.id, t.amount, t.merchant_name, t.name, t.date,
       COALESCE(t.user_category, t.category, 'Uncategorized') AS category,
       t.pending, t.logo_url, t.payment_channel,
       a.name AS account_name, a.type AS account_type
     FROM transactions t
     JOIN accounts a ON a.id = t.account_id
     WHERE t.user_id = $1
       ${categoryClause}
     ORDER BY t.date DESC, t.created_at DESC
     LIMIT $2 OFFSET $3`,
    params
  );
  return res.rows;
}

// ─── Account balances summary ───────────────────────────────────────────────────

export async function getAccountsSummary(userId: string) {
  const res = await query(
    `SELECT
       a.id, a.name, a.type, a.subtype, a.current_balance, a.available_balance,
       pi.institution_name
     FROM accounts a
     LEFT JOIN plaid_items pi ON pi.id = a.plaid_item_id
     WHERE a.user_id = $1 AND a.is_active = TRUE
     ORDER BY a.type, a.current_balance DESC NULLS LAST`,
    [userId]
  );
  return res.rows;
}

// ─── Net worth snapshot + history ──────────────────────────────────────────────

export async function computeAndSnapshotNetWorth(userId: string) {
  const res = await query(
    `SELECT
       SUM(CASE WHEN type IN ('depository','investment') THEN COALESCE(current_balance,0) ELSE 0 END) AS assets,
       SUM(CASE WHEN type IN ('credit','loan')           THEN COALESCE(current_balance,0) ELSE 0 END) AS liabilities
     FROM accounts
     WHERE user_id = $1 AND is_active = TRUE`,
    [userId]
  );

  const { assets = 0, liabilities = 0 } = res.rows[0];

  await query(
    `INSERT INTO net_worth_snapshots (user_id, snapshot_date, total_assets, total_liabilities)
     VALUES ($1, CURRENT_DATE, $2, $3)
     ON CONFLICT (user_id, snapshot_date) DO UPDATE SET
       total_assets = $2, total_liabilities = $3`,
    [userId, assets, liabilities]
  );

  return { assets: Number(assets), liabilities: Number(liabilities), netWorth: Number(assets) - Number(liabilities) };
}

export async function getNetWorthHistory(userId: string, months = 12) {
  const res = await query(
    `SELECT
       to_char(snapshot_date, 'YYYY-MM-DD') AS date,
       total_assets::NUMERIC(15,2) AS assets,
       total_liabilities::NUMERIC(15,2) AS liabilities,
       net_worth::NUMERIC(15,2) AS net_worth
     FROM net_worth_snapshots
     WHERE user_id = $1
       AND snapshot_date >= NOW() - $2 * INTERVAL '1 month'
     ORDER BY snapshot_date`,
    [userId, months]
  );
  return res.rows;
}

// ─── Budget utilization ─────────────────────────────────────────────────────────

export async function getBudgetUtilization(userId: string) {
  const res = await query(
    `SELECT
       b.id, b.category, b.monthly_limit, b.color,
       COALESCE(SUM(t.amount), 0)::NUMERIC(15,2) AS spent
     FROM budgets b
     LEFT JOIN transactions t ON
       t.user_id = b.user_id
       AND COALESCE(t.user_category, t.category) = b.category
       AND t.date >= date_trunc('month', NOW())
       AND t.pending = FALSE
       AND t.amount > 0
     WHERE b.user_id = $1 AND b.is_active = TRUE
     GROUP BY b.id, b.category, b.monthly_limit, b.color
     ORDER BY b.category`,
    [userId]
  );
  return res.rows;
}

// ─── Dashboard summary ──────────────────────────────────────────────────────────

export async function getDashboardSummary(userId: string) {
  const [accounts, cashFlow, spending, netWorth] = await Promise.all([
    getAccountsSummary(userId),
    getMonthlyCashFlow(userId, 6),
    getSpendingByCategory(userId, 1),
    getNetWorthHistory(userId, 6),
  ]);

  const totalAssets = accounts
    .filter((a) => ['depository', 'investment'].includes(a.type))
    .reduce((s, a) => s + Number(a.current_balance || 0), 0);

  const totalLiabilities = accounts
    .filter((a) => ['credit', 'loan'].includes(a.type))
    .reduce((s, a) => s + Number(a.current_balance || 0), 0);

  const currentMonth = cashFlow[cashFlow.length - 1] || { income: 0, expenses: 0 };

  return {
    netWorth: totalAssets - totalLiabilities,
    totalAssets,
    totalLiabilities,
    monthlyIncome: Number(currentMonth.income),
    monthlyExpenses: Number(currentMonth.expenses),
    accounts,
    cashFlow,
    spendingByCategory: spending,
    netWorthHistory: netWorth,
  };
}
