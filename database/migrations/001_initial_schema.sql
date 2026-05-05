-- ============================================================
-- Personal Finance Platform — Initial Schema
-- ============================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- USERS
-- ============================================================
CREATE TABLE users (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email             TEXT UNIQUE NOT NULL,
  name              TEXT,
  -- Plaid access tokens encrypted at rest (AES-256 via pgcrypto)
  plaid_access_token_enc TEXT,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- PLAID ITEMS (one per linked institution)
-- ============================================================
CREATE TABLE plaid_items (
  id              UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plaid_item_id   TEXT UNIQUE NOT NULL,
  access_token_enc TEXT NOT NULL,   -- encrypted
  institution_id  TEXT,
  institution_name TEXT,
  cursor          TEXT,             -- Plaid sync cursor for incremental updates
  last_synced_at  TIMESTAMPTZ,
  created_at      TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- ACCOUNTS (checking, savings, credit, investment, etc.)
-- ============================================================
CREATE TABLE accounts (
  id                UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id           UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plaid_item_id     UUID REFERENCES plaid_items(id) ON DELETE CASCADE,
  plaid_account_id  TEXT UNIQUE NOT NULL,
  name              TEXT NOT NULL,
  official_name     TEXT,
  type              TEXT NOT NULL,   -- depository | credit | investment | loan
  subtype           TEXT,            -- checking | savings | credit card | 401k | etc.
  currency_code     TEXT DEFAULT 'USD',
  current_balance   NUMERIC(15,2),
  available_balance NUMERIC(15,2),
  limit_balance     NUMERIC(15,2),
  is_active         BOOLEAN DEFAULT TRUE,
  created_at        TIMESTAMPTZ DEFAULT NOW(),
  updated_at        TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================================
-- TRANSACTIONS
-- ============================================================
CREATE TABLE transactions (
  id                    UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id               UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  account_id            UUID NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  plaid_transaction_id  TEXT UNIQUE NOT NULL,
  amount                NUMERIC(15,2) NOT NULL, -- positive = debit, negative = credit
  currency_code         TEXT DEFAULT 'USD',
  merchant_name         TEXT,
  name                  TEXT NOT NULL,
  category              TEXT,           -- user-facing category
  plaid_category        TEXT[],         -- raw Plaid categories
  category_icon_url     TEXT,
  date                  DATE NOT NULL,
  authorized_date       DATE,
  pending               BOOLEAN DEFAULT FALSE,
  payment_channel       TEXT,           -- online | in store | other
  location_city         TEXT,
  location_state        TEXT,
  logo_url              TEXT,
  user_category         TEXT,           -- user override
  notes                 TEXT,
  created_at            TIMESTAMPTZ DEFAULT NOW(),
  updated_at            TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_transactions_user_id     ON transactions(user_id);
CREATE INDEX idx_transactions_account_id  ON transactions(account_id);
CREATE INDEX idx_transactions_date        ON transactions(date DESC);
CREATE INDEX idx_transactions_category    ON transactions(category);
CREATE INDEX idx_transactions_pending     ON transactions(pending);

-- ============================================================
-- BUDGETS
-- ============================================================
CREATE TABLE budgets (
  id            UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category      TEXT NOT NULL,
  monthly_limit NUMERIC(15,2) NOT NULL,
  color         TEXT DEFAULT '#6366f1',
  is_active     BOOLEAN DEFAULT TRUE,
  created_at    TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, category)
);

-- ============================================================
-- NET WORTH SNAPSHOTS (time-series)
-- ============================================================
CREATE TABLE net_worth_snapshots (
  id               UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id          UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  snapshot_date    DATE NOT NULL,
  total_assets     NUMERIC(15,2) NOT NULL DEFAULT 0,
  total_liabilities NUMERIC(15,2) NOT NULL DEFAULT 0,
  net_worth        NUMERIC(15,2) GENERATED ALWAYS AS (total_assets - total_liabilities) STORED,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, snapshot_date)
);

CREATE INDEX idx_net_worth_user_date ON net_worth_snapshots(user_id, snapshot_date DESC);

-- ============================================================
-- ROW-LEVEL SECURITY (enable for all user-scoped tables)
-- ============================================================
ALTER TABLE users              ENABLE ROW LEVEL SECURITY;
ALTER TABLE plaid_items        ENABLE ROW LEVEL SECURITY;
ALTER TABLE accounts           ENABLE ROW LEVEL SECURITY;
ALTER TABLE transactions       ENABLE ROW LEVEL SECURITY;
ALTER TABLE budgets            ENABLE ROW LEVEL SECURITY;
ALTER TABLE net_worth_snapshots ENABLE ROW LEVEL SECURITY;

-- Example policy (adapt to your auth strategy — e.g., Supabase JWT claims)
-- CREATE POLICY "Users own their data" ON transactions
--   USING (user_id = auth.uid());

-- ============================================================
-- UPDATED_AT trigger
-- ============================================================
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = NOW(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_users_updated_at
  BEFORE UPDATE ON users FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_accounts_updated_at
  BEFORE UPDATE ON accounts FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_transactions_updated_at
  BEFORE UPDATE ON transactions FOR EACH ROW EXECUTE FUNCTION set_updated_at();
