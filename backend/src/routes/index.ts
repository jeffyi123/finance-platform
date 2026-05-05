import { Router, Request, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  createLinkToken,
  exchangePublicToken,
  syncTransactions,
  syncAllItemsForUser,
} from '../services/plaid.service.js';
import {
  getDashboardSummary,
  getRecentTransactions,
  getSpendingByCategory,
  getMonthlyCashFlow,
  getNetWorthHistory,
  getBudgetUtilization,
  computeAndSnapshotNetWorth,
} from '../services/analytics.service.js';
import { query } from '../db/client.js';
import { logger } from '../lib/logger.js';

export const router = Router();

// ─── Middleware: inject userId from header (replace with real JWT auth) ─────────
// In production, verify a JWT and extract userId from claims
function requireAuth(req: Request, res: Response, next: NextFunction) {
  const userId = req.headers['x-user-id'] as string;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });
  (req as any).userId = userId;
  next();
}

// ─── Plaid routes ───────────────────────────────────────────────────────────────

router.post('/plaid/link-token', requireAuth, async (req, res) => {
  try {
    const data = await createLinkToken((req as any).userId);
    res.json(data);
  } catch (err: any) {
    logger.error('link-token error', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/plaid/exchange-token', requireAuth, async (req, res) => {
  const schema = z.object({ public_token: z.string() });
  const parse = schema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.errors });

  try {
    const result = await exchangePublicToken(parse.data.public_token, (req as any).userId);
    res.json(result);
  } catch (err: any) {
    logger.error('exchange-token error', err);
    res.status(500).json({ error: err.message });
  }
});

router.post('/plaid/sync', requireAuth, async (req, res) => {
  try {
    await syncAllItemsForUser((req as any).userId);
    await computeAndSnapshotNetWorth((req as any).userId);
    res.json({ ok: true });
  } catch (err: any) {
    logger.error('sync error', err);
    res.status(500).json({ error: err.message });
  }
});

// Plaid webhook receiver
router.post('/plaid/webhook', async (req, res) => {
  const { webhook_type, webhook_code, item_id } = req.body;
  logger.info('Plaid webhook received', { webhook_type, webhook_code, item_id });

  if (webhook_type === 'TRANSACTIONS' &&
      ['SYNC_UPDATES_AVAILABLE', 'DEFAULT_UPDATE'].includes(webhook_code)) {
    const itemRes = await query(
      `SELECT id FROM plaid_items WHERE plaid_item_id = $1`, [item_id]
    );
    if (itemRes.rows.length) {
      // Fire and forget — queue in production
      syncTransactions(itemRes.rows[0].id).catch((e) =>
        logger.error('Webhook sync failed', e)
      );
    }
  }

  res.json({ ok: true });
});

// ─── Analytics routes ───────────────────────────────────────────────────────────

router.get('/dashboard', requireAuth, async (req, res) => {
  try {
    const data = await getDashboardSummary((req as any).userId);
    res.json(data);
  } catch (err: any) {
    logger.error('dashboard error', err);
    res.status(500).json({ error: err.message });
  }
});

router.get('/transactions', requireAuth, async (req, res) => {
  const limit  = Math.min(Number(req.query.limit)  || 50, 200);
  const offset = Number(req.query.offset) || 0;
  const category = req.query.category as string | undefined;

  try {
    const rows = await getRecentTransactions((req as any).userId, limit, offset, category);
    res.json(rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/transactions/:id/category', requireAuth, async (req, res) => {
  const { category } = req.body;
  await query(
    `UPDATE transactions SET user_category = $1 WHERE id = $2 AND user_id = $3`,
    [category, req.params.id, (req as any).userId]
  );
  res.json({ ok: true });
});

router.get('/spending', requireAuth, async (req, res) => {
  const months = Number(req.query.months) || 1;
  const rows = await getSpendingByCategory((req as any).userId, months);
  res.json(rows);
});

router.get('/cash-flow', requireAuth, async (req, res) => {
  const months = Number(req.query.months) || 6;
  const rows = await getMonthlyCashFlow((req as any).userId, months);
  res.json(rows);
});

router.get('/net-worth', requireAuth, async (req, res) => {
  const months = Number(req.query.months) || 12;
  const rows = await getNetWorthHistory((req as any).userId, months);
  res.json(rows);
});

router.get('/budgets', requireAuth, async (req, res) => {
  const rows = await getBudgetUtilization((req as any).userId);
  res.json(rows);
});

router.post('/budgets', requireAuth, async (req, res) => {
  const schema = z.object({
    category: z.string(),
    monthly_limit: z.number().positive(),
    color: z.string().optional(),
  });
  const parse = schema.safeParse(req.body);
  if (!parse.success) return res.status(400).json({ error: parse.error.errors });

  const { category, monthly_limit, color } = parse.data;
  const result = await query(
    `INSERT INTO budgets (user_id, category, monthly_limit, color)
     VALUES ($1,$2,$3,$4)
     ON CONFLICT (user_id, category) DO UPDATE SET monthly_limit = $3
     RETURNING *`,
    [(req as any).userId, category, monthly_limit, color || '#6366f1']
  );
  res.json(result.rows[0]);
});

// ─── User / accounts ────────────────────────────────────────────────────────────

router.get('/accounts', requireAuth, async (req, res) => {
  const result = await query(
    `SELECT a.*, pi.institution_name
     FROM accounts a
     LEFT JOIN plaid_items pi ON pi.id = a.plaid_item_id
     WHERE a.user_id = $1 AND a.is_active = TRUE
     ORDER BY a.type, a.current_balance DESC NULLS LAST`,
    [(req as any).userId]
  );
  res.json(result.rows);
});

// ─── Vercel Cron endpoint ────────────────────────────────────────────────────────
// Called by Vercel on schedule (see vercel.json). Secured by CRON_SECRET.

router.post('/cron/sync', async (req, res) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers['authorization'] !== `Bearer ${secret}`) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const users = await query(`SELECT DISTINCT user_id FROM plaid_items`);
    for (const row of users.rows) {
      const items = await query(
        `SELECT id FROM plaid_items WHERE user_id = $1`, [row.user_id]
      );
      for (const item of items.rows) {
        await syncTransactions(item.id).catch((e: Error) =>
          logger.error('Cron sync failed', { itemId: item.id, error: e.message })
        );
      }
      await computeAndSnapshotNetWorth(row.user_id).catch((e: Error) =>
        logger.error('Net worth snapshot failed', e)
      );
    }
    res.json({ ok: true });
  } catch (err: any) {
    logger.error('Cron job error', err);
    res.status(500).json({ error: err.message });
  }
});
