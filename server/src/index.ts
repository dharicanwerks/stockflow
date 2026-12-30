import { app } from './app';
import { config } from './config';
import { pool } from './db';

async function start() {
  await pool.query('SELECT 1'); // fail fast if the database is unreachable
  app.listen(config.port, () => console.log(`[stockflow] API listening on http://localhost:${config.port}`));
}

start().catch((err) => {
  console.error('[stockflow] failed to start:', err.message);
  process.exit(1);
});
