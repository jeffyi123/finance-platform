# 💰 Personal Finance Analytics Platform

A full-stack personal finance platform built with Next.js, Node.js, PostgreSQL, and Plaid.

Check it out here: https://finance-platform-frontend-phi.vercel.app/dashboard

## Features

- **Bank account linking** via Plaid Link (12,000+ institutions)
- **Transaction sync** with cursor-based incremental updates
- **Smart categorization** using Plaid's personal finance categories
- **Analytics dashboard** — net worth, cash flow, spending breakdown
- **Budget tracking** with per-category limits
- **Net worth history** with time-series snapshots
- **Auto-sync** via webhooks + scheduled cron job (every 4h)

---

## Project Structure

```
finance-platform/
├── frontend/          # Next.js 14 App Router
│   └── src/
│       ├── app/dashboard/page.tsx   # Main dashboard
│       ├── components/
│       │   ├── charts/              # Recharts components
│       │   ├── ui/StatCard.tsx
│       │   ├── PlaidConnect.tsx
│       │   └── TransactionList.tsx
│       └── lib/
│           ├── api.ts               # Typed API client
│           └── format.ts            # Currency/date helpers
│
├── backend/           # Node.js + Express API
│   └── src/
│       ├── index.ts                 # Server entry + cron jobs
│       ├── routes/index.ts          # All API routes
│       ├── services/
│       │   ├── plaid.service.ts     # Plaid integration
│       │   └── analytics.service.ts # All SQL analytics queries
│       └── db/client.ts             # PostgreSQL pool
│
└── database/
    └── migrations/
        └── 001_initial_schema.sql   # Full schema with RLS
```

---

## Prerequisites

- Node.js 18+
- PostgreSQL 14+
- A [Plaid account](https://dashboard.plaid.com) (free sandbox)

---

## Setup

### 1. Database

```bash
createdb finance_platform
psql finance_platform < database/migrations/001_initial_schema.sql
```

### 2. Backend

```bash
cd backend
cp .env.example .env
# Edit .env with your DATABASE_URL and Plaid keys
npm install
npm run dev
# Runs on http://localhost:3001
```

**Required env vars:**
```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/finance_platform
PLAID_CLIENT_ID=your_client_id        # From https://dashboard.plaid.com
PLAID_SECRET=your_sandbox_secret      # Use sandbox secret for development
PLAID_ENV=sandbox
PLAID_WEBHOOK_URL=https://your-ngrok.ngrok.io/api/plaid/webhook
```

### 3. Frontend

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
# Runs on http://localhost:3000
```

---

## Plaid Setup

1. Create a free account at [dashboard.plaid.com](https://dashboard.plaid.com)
2. Go to **Team Settings → Keys** and copy your **Client ID** and **Sandbox Secret**
3. Add them to `backend/.env`
4. In the sandbox, use Plaid test credentials:
   - **Username:** `user_good`
   - **Password:** `pass_good`

---

## API Routes

| Method | Path | Description |
|--------|------|-------------|
| POST | `/api/plaid/link-token` | Create Plaid Link token |
| POST | `/api/plaid/exchange-token` | Exchange public token + sync accounts |
| POST | `/api/plaid/sync` | Manually trigger full sync |
| POST | `/api/plaid/webhook` | Plaid webhook receiver |
| GET | `/api/dashboard` | Full dashboard summary |
| GET | `/api/transactions` | Paginated transactions (`?limit&offset&category`) |
| PATCH | `/api/transactions/:id/category` | Override transaction category |
| GET | `/api/accounts` | All linked accounts |
| GET | `/api/spending` | Spending by category (`?months=1`) |
| GET | `/api/cash-flow` | Monthly income vs expenses (`?months=6`) |
| GET | `/api/net-worth` | Net worth history (`?months=12`) |
| GET | `/api/budgets` | Budget utilization |
| POST | `/api/budgets` | Create/update budget |

**Auth:** All routes require `x-user-id` header. Replace with JWT verification in production.

---

## Production Checklist

### Security
- [ ] Replace `x-user-id` header auth with proper JWT validation (use [jose](https://github.com/panva/jose))
- [ ] Encrypt Plaid access tokens at rest using `pgcrypto.pgp_sym_encrypt()` or AWS KMS
- [ ] Enable PostgreSQL Row Level Security policies (template in schema)
- [ ] Add HTTPS / TLS termination
- [ ] Set `PLAID_ENV=production` and use production Plaid secret

### Infrastructure
- [ ] Use a managed Postgres (Supabase, Railway, RDS)
- [ ] Move cron jobs to a proper queue (BullMQ + Redis) for reliability
- [ ] Set `PLAID_WEBHOOK_URL` to your production domain
- [ ] Add structured logging + error tracking (Sentry)

### Performance
- [ ] Add Redis caching for dashboard aggregates (TTL: 5 min)
- [ ] Install TimescaleDB extension for net worth time-series at scale
- [ ] Add a `?cursor` parameter to `/transactions` for infinite scroll

---

## Adding AI Insights (Claude)

Install the Anthropic SDK in the backend:

```bash
npm install @anthropic-ai/sdk
```

Then add to `analytics.service.ts`:

```typescript
import Anthropic from '@anthropic-ai/sdk';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

export async function getAIInsights(userId: string) {
  const [spending, cashFlow] = await Promise.all([
    getSpendingByCategory(userId, 3),
    getMonthlyCashFlow(userId, 3),
  ]);

  const context = `
    Last 3 months spending: ${JSON.stringify(spending)}
    Monthly cash flow: ${JSON.stringify(cashFlow)}
  `;

  const message = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 500,
    messages: [{
      role: 'user',
      content: `Based on this financial data, give 3 specific, actionable insights:\n${context}`,
    }],
  });

  return (message.content[0] as any).text;
}
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 14, React, TypeScript |
| Styling | Tailwind CSS |
| Charts | Recharts |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL |
| Bank data | Plaid API |
| Validation | Zod |
| Logging | Winston |
| Scheduling | node-cron |
