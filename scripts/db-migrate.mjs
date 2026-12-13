import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

const SQL_FILES = [
  'database/migrations/0001_extensions_and_identity.sql',
  'database/migrations/0002_locations_and_partners.sql',
  'database/migrations/0003_catalog_and_inventory.sql',
  'database/migrations/0004_commerce_delivery_finance.sql',
  'database/migrations/0005_support_marketing_infra.sql',
  'database/functions/0001_core_functions.sql',
  'database/policies/0001_rls_policies.sql',
  'database/seeds/0001_dev_seed.sql',
];

async function createPool(databaseUrl) {
  const isNeon = databaseUrl.includes('neon.tech') || process.env.DB_TRANSPORT === 'neon-ws';
  if (isNeon) {
    const { Pool: NeonPool, neonConfig } = await import('@neondatabase/serverless');
    if (typeof globalThis.WebSocket !== 'undefined') {
      neonConfig.webSocketConstructor = globalThis.WebSocket;
    }
    return new NeonPool({ connectionString: databaseUrl });
  }

  const { Pool } = require(resolve(dirname(fileURLToPath(import.meta.url)), '../apps/api/node_modules/pg'));
  const useSsl = !databaseUrl.includes('localhost') && !databaseUrl.includes('127.0.0.1');
  return new Pool({
    connectionString: databaseUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  });
}

async function run() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    console.error('Missing DATABASE_URL environment variable.');
    process.exit(1);
  }

  const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const pool = await createPool(databaseUrl);

  try {
    // Provide Supabase-compatible auth.uid() helper if running on Neon / standard PostgreSQL
    await pool.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'auth') THEN
          CREATE SCHEMA auth;
        END IF;
        IF to_regprocedure('auth.uid()') IS NULL THEN
          EXECUTE 'CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS ''SELECT NULLIF(current_setting(''''request.jwt.claim.sub'''', true), '''''''')::uuid''';
        END IF;
      END $$;
    `);

    for (const relPath of SQL_FILES) {
      const fullPath = resolve(rootDir, relPath);
      const sql = readFileSync(fullPath, 'utf8');
      console.log(`Applying ${relPath}...`);
      await pool.query(sql);
      console.log(`OK: ${relPath}`);
    }
    console.log('All NIGHTBITE migrations, functions, policies, and seeds completed.');
  } finally {
    await pool.end();
  }
}

run().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
