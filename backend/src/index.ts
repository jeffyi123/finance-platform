import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import { router } from './routes/index.js';
import { logger } from './lib/logger.js';
import { pool } from './db/client.js';

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Security middleware ────────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json());

// Rate limiting: 100 req/15min per IP
app.use('/api', rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
}));

// ─── Routes ─────────────────────────────────────────────────────────────────────
app.use('/api', router);

app.get('/health', (_, res) => res.json({ ok: true, ts: new Date().toISOString() }));

// ─── Start (local dev only — Vercel handles listening in production) ─────────────
if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    logger.info(`Backend running on http://localhost:${PORT}`);
  });

  process.on('SIGTERM', async () => {
    logger.info('SIGTERM received, shutting down');
    await pool.end();
    process.exit(0);
  });
}

export default app;
