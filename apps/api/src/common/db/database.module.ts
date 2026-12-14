import { Global, Injectable, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from 'pg';

@Injectable()
export class DatabaseService implements OnModuleInit, OnModuleDestroy {
  private readonly pool: Pool;

  constructor() {
    const connStr = process.env.DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5432/nightbite_dev';
    const isLocal = connStr.includes('localhost') || connStr.includes('127.0.0.1');
    this.pool = new Pool({
      connectionString: connStr,
      ssl: isLocal ? undefined : { rejectUnauthorized: false },
      max: process.env.VERCEL ? 5 : 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
    });
  }

  async onModuleInit(): Promise<void> {
    if (!process.env.DATABASE_URL) return;
    try {
      await this.pool.query(`
        ALTER TABLE riders
          ADD COLUMN IF NOT EXISTS username TEXT,
          ADD COLUMN IF NOT EXISTS staff_code TEXT,
          ADD COLUMN IF NOT EXISTS passcode_hash TEXT;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_riders_username_lower
          ON riders (LOWER(username))
          WHERE username IS NOT NULL;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_riders_staff_code_upper
          ON riders (UPPER(staff_code))
          WHERE staff_code IS NOT NULL;
        DO $$
        DECLARE
          con_name TEXT;
        BEGIN
          SELECT conname INTO con_name
          FROM pg_constraint
          WHERE conrelid = 'catalog_items'::regclass
            AND contype = 'c'
            AND pg_get_constraintdef(oid) LIKE '%publication_status%'
          LIMIT 1;
          IF con_name IS NOT NULL AND NOT EXISTS (
            SELECT 1 FROM pg_constraint
            WHERE conrelid = 'catalog_items'::regclass
              AND contype = 'c'
              AND pg_get_constraintdef(oid) LIKE '%OUT_OF_STOCK%'
          ) THEN
            EXECUTE format('ALTER TABLE catalog_items DROP CONSTRAINT %I', con_name);
            ALTER TABLE catalog_items
              ADD CONSTRAINT catalog_items_publication_status_check
              CHECK (publication_status IN ('DRAFT', 'PUBLISHED', 'OUT_OF_STOCK', 'RECALLED', 'ARCHIVED'));
          END IF;
        END $$;
      `);
    } catch {
      // Skip automatic column sync if database is offline during local unit tests
    }
  }

  query<T extends QueryResultRow = QueryResultRow>(text: string, params: unknown[] = []): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params);
  }

  async withTransaction<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}

@Global()
@Module({
  providers: [DatabaseService],
  exports: [DatabaseService],
})
export class DatabaseModule {}
