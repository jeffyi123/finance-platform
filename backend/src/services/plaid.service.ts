import {
  Configuration,
  PlaidApi,
  PlaidEnvironments,
  Products,
  CountryCode,
  Transaction,
  RemovedTransaction,
} from 'plaid';
import { query, getClient } from '../db/client.js';
import { logger } from '../lib/logger.js';

const config = new Configuration({
  basePath: PlaidEnvironments[process.env.PLAID_ENV as keyof typeof PlaidEnvironments || 'sandbox'],
  baseOptions: {
    headers: {
      'PLAID-CLIENT-ID': process.env.PLAID_CLIENT_ID!,
      'PLAID-SECRET': process.env.PLAID_SECRET!,
    },
  },
});

export const plaidClient = new PlaidApi(config);

// ─── Link Token ────────────────────────────────────────────────────────────────

export async function createLinkToken(userId: string) {
  const response = await plaidClient.linkTokenCreate({
    user: { client_user_id: userId },
    client_name: 'Finance Platform',
    products: [Products.Transactions],
    country_codes: [CountryCode.Us],
    language: 'en',
    webhook: process.env.PLAID_WEBHOOK_URL,
  });
  return response.data;
}

// ─── Exchange public token for access token ────────────────────────────────────

export async function exchangePublicToken(publicToken: string, userId: string) {
  const exchangeRes = await plaidClient.itemPublicTokenExchange({
    public_token: publicToken,
  });

  const { access_token, item_id } = exchangeRes.data;

  // Get institution info
  const itemRes = await plaidClient.itemGet({ access_token });
  const institutionId = itemRes.data.item.institution_id;

  let institutionName = 'Unknown Bank';
  if (institutionId) {
    try {
      const instRes = await plaidClient.institutionsGetById({
        institution_id: institutionId,
        country_codes: [CountryCode.Us],
      });
      institutionName = instRes.data.institution.name;
    } catch (e) {
      logger.warn('Could not fetch institution name', { institutionId });
    }
  }

  // Store item (access token should be encrypted in production — use pgcrypto or KMS)
  const itemResult = await query(
    `INSERT INTO plaid_items (user_id, plaid_item_id, access_token_enc, institution_id, institution_name)
     VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (plaid_item_id) DO UPDATE SET access_token_enc = $3
     RETURNING id`,
    [userId, item_id, access_token, institutionId, institutionName]
  );

  const plaidItemDbId = itemResult.rows[0].id;

  // Sync accounts
  await syncAccounts(access_token, userId, plaidItemDbId);

  return { itemId: plaidItemDbId, institutionName };
}

// ─── Sync accounts ─────────────────────────────────────────────────────────────

export async function syncAccounts(accessToken: string, userId: string, plaidItemDbId: string) {
  const res = await plaidClient.accountsGet({ access_token: accessToken });

  for (const acct of res.data.accounts) {
    await query(
      `INSERT INTO accounts
         (user_id, plaid_item_id, plaid_account_id, name, official_name, type, subtype,
          current_balance, available_balance, limit_balance)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
       ON CONFLICT (plaid_account_id) DO UPDATE SET
         current_balance = $8, available_balance = $9, updated_at = NOW()`,
      [
        userId, plaidItemDbId, acct.account_id, acct.name, acct.official_name,
        acct.type, acct.subtype,
        acct.balances.current, acct.balances.available, acct.balances.limit,
      ]
    );
  }
}

// ─── Sync transactions (cursor-based incremental sync) ─────────────────────────

export async function syncTransactions(plaidItemDbId: string) {
  const itemRes = await query(
    `SELECT access_token_enc, cursor, user_id FROM plaid_items WHERE id = $1`,
    [plaidItemDbId]
  );

  if (!itemRes.rows.length) throw new Error('Plaid item not found');

  const { access_token_enc: accessToken, cursor, user_id: userId } = itemRes.rows[0];

  let currentCursor = cursor || undefined;
  let added: Transaction[] = [];
  let modified: Transaction[] = [];
  let removed: RemovedTransaction[] = [];
  let hasMore = true;

  // Page through all changes since last cursor
  while (hasMore) {
    const syncRes = await plaidClient.transactionsSync({
      access_token: accessToken,
      cursor: currentCursor,
      count: 500,
    });

    added = added.concat(syncRes.data.added);
    modified = modified.concat(syncRes.data.modified);
    removed = removed.concat(syncRes.data.removed);
    hasMore = syncRes.data.has_more;
    currentCursor = syncRes.data.next_cursor;
  }

  const client = await getClient();
  try {
    await client.query('BEGIN');

    // Upsert added/modified transactions
    for (const tx of [...added, ...modified]) {
      const accountRes = await client.query(
        `SELECT id FROM accounts WHERE plaid_account_id = $1`,
        [tx.account_id]
      );
      if (!accountRes.rows.length) continue;

      const accountId = accountRes.rows[0].id;
      const category = tx.personal_finance_category?.primary ||
                       (tx.category?.[0] ?? 'Uncategorized');

      await client.query(
        `INSERT INTO transactions
           (user_id, account_id, plaid_transaction_id, amount, merchant_name, name,
            category, plaid_category, date, authorized_date, pending, payment_channel,
            location_city, location_state, logo_url)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
         ON CONFLICT (plaid_transaction_id) DO UPDATE SET
           amount = $4, name = $6, category = $7, pending = $11, updated_at = NOW()`,
        [
          userId, accountId, tx.transaction_id,
          tx.amount, tx.merchant_name, tx.name,
          category, tx.category,
          tx.date, tx.authorized_date, tx.pending,
          tx.payment_channel,
          tx.location?.city, tx.location?.region,
          tx.logo_url,
        ]
      );
    }

    // Remove deleted transactions
    for (const tx of removed) {
      await client.query(
        `DELETE FROM transactions WHERE plaid_transaction_id = $1`,
        [tx.transaction_id]
      );
    }

    // Update cursor
    await client.query(
      `UPDATE plaid_items SET cursor = $1, last_synced_at = NOW() WHERE id = $2`,
      [currentCursor, plaidItemDbId]
    );

    await client.query('COMMIT');

    logger.info('Transaction sync complete', {
      plaidItemDbId, added: added.length, modified: modified.length, removed: removed.length,
    });
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  return { added: added.length, modified: modified.length, removed: removed.length };
}

// ─── Sync all items for a user ─────────────────────────────────────────────────

export async function syncAllItemsForUser(userId: string) {
  const items = await query(
    `SELECT id FROM plaid_items WHERE user_id = $1`,
    [userId]
  );
  for (const item of items.rows) {
    await syncTransactions(item.id);
  }
}
