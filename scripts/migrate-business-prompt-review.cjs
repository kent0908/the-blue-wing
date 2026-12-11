const { readFileSync } = require('node:fs');
const path = require('node:path');
require('@next/env').loadEnvConfig(process.cwd(), false, {info() {}, error() {}});
process.env.POSTGRES_URL ||= process.env.DATABASE_URL || process.env.POSTGRES_PRISMA_URL;
const { sql } = require('@vercel/postgres');
(async () => {
  const client = await sql.connect();
  try {
    await client.query('BEGIN');
    await client.query(readFileSync(path.join(__dirname, 'business-prompt-review.sql'), 'utf8'));
    await client.query('COMMIT');
    console.log('Verified business prompt review schema. No reviewer grants or prompt reads.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally { client.release(); await sql.end(); }
})().catch(() => { console.error('Business prompt review migration failed.'); process.exitCode = 1; });
