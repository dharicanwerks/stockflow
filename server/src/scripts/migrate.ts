import fs from 'fs';
import path from 'path';
import { pool } from '../db';

/** Applies every .sql file in db/ in name order. Use --reset to drop all tables first. */
async function main() {
  if (process.argv.includes('--reset')) {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    console.log('[migrate] schema reset');
  }
  const dir = path.join(__dirname, '..', '..', 'db');
  for (const file of fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    await pool.query(fs.readFileSync(path.join(dir, file), 'utf8'));
    console.log(`[migrate] applied ${file}`);
  }
  await pool.end();
}

main().catch((err) => { console.error(err); process.exit(1); });
