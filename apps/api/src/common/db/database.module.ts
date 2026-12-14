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
        ALTER TABLE warehouses ADD COLUMN IF NOT EXISTS hostel_id UUID REFERENCES hostels(id) ON DELETE CASCADE;
        CREATE UNIQUE INDEX IF NOT EXISTS idx_warehouses_hostel_unique ON warehouses (hostel_id) WHERE hostel_id IS NOT NULL;
        ALTER TABLE catalog_items ADD COLUMN IF NOT EXISTS hostel_id UUID REFERENCES hostels(id) ON DELETE CASCADE;
        ALTER TABLE categories ADD COLUMN IF NOT EXISTS hostel_id UUID REFERENCES hostels(id) ON DELETE CASCADE;
        ALTER TABLE banners ADD COLUMN IF NOT EXISTS hostel_id UUID REFERENCES hostels(id) ON DELETE CASCADE;
        ALTER TABLE coupons ADD COLUMN IF NOT EXISTS hostel_id UUID REFERENCES hostels(id) ON DELETE CASCADE;
        ALTER TABLE support_tickets ADD COLUMN IF NOT EXISTS hostel_id UUID REFERENCES hostels(id) ON DELETE CASCADE;
        ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS hostel_id UUID REFERENCES hostels(id) ON DELETE SET NULL;
        CREATE TABLE IF NOT EXISTS hostel_product_settings (
          hostel_id UUID NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
          catalog_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
          is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
          selling_price_paise BIGINT CHECK (selling_price_paise IS NULL OR selling_price_paise > 0),
          is_in_stock_override BOOLEAN,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (hostel_id, catalog_item_id)
        );
        CREATE TABLE IF NOT EXISTS hostel_category_settings (
          hostel_id UUID NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
          category_id UUID NOT NULL REFERENCES categories(id) ON DELETE CASCADE,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          sort_order INTEGER,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (hostel_id, category_id)
        );
        CREATE TABLE IF NOT EXISTS hostel_store_settings (
          hostel_id UUID PRIMARY KEY REFERENCES hostels(id) ON DELETE CASCADE,
          availability_mode TEXT NOT NULL DEFAULT 'AUTO' CHECK (availability_mode IN ('AUTO', 'MANUAL_OPEN', 'MANUAL_CLOSED')),
          manual_reason TEXT NOT NULL DEFAULT '',
          delivery_fee_paise BIGINT NOT NULL DEFAULT 1500 CHECK (delivery_fee_paise >= 0),
          processing_fee_paise BIGINT NOT NULL DEFAULT 0 CHECK (processing_fee_paise >= 0),
          min_order_paise BIGINT NOT NULL DEFAULT 0 CHECK (min_order_paise >= 0),
          commission_bps INTEGER NOT NULL DEFAULT 1200,
          canteen_accepting BOOLEAN NOT NULL DEFAULT TRUE,
          canteen_capacity INTEGER NOT NULL DEFAULT 15,
          maintenance_mode BOOLEAN NOT NULL DEFAULT FALSE,
          updated_by UUID REFERENCES profiles(id),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS hostel_operating_hours (
          hostel_id UUID NOT NULL REFERENCES hostels(id) ON DELETE CASCADE,
          day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 0 AND 6),
          opens_at TIME NOT NULL,
          closes_at TIME NOT NULL,
          is_active BOOLEAN NOT NULL DEFAULT TRUE,
          PRIMARY KEY (hostel_id, day_of_week)
        );
        DO $$
        DECLARE
          pilot_hostel_id UUID;
        BEGIN
          SELECT id INTO pilot_hostel_id FROM hostels ORDER BY is_pilot DESC, created_at ASC LIMIT 1;
          IF pilot_hostel_id IS NOT NULL THEN
            UPDATE warehouses w
            SET hostel_id = pilot_hostel_id
            WHERE w.id = (SELECT id FROM warehouses WHERE hostel_id IS NULL ORDER BY code ASC LIMIT 1)
              AND NOT EXISTS (SELECT 1 FROM warehouses WHERE hostel_id = pilot_hostel_id);
          END IF;
        END $$;
        INSERT INTO warehouses (campus_id, hostel_id, code, name, pickup_instructions, is_active)
        SELECT h.campus_id, h.id, h.code || '-PANTRY', h.name || ' Pantry Store',
               'Pick packed pantry snacks from ' || h.code || ' hostel storage rack.', TRUE
        FROM hostels h
        WHERE NOT EXISTS (SELECT 1 FROM warehouses w WHERE w.hostel_id = h.id)
        ON CONFLICT (code) DO UPDATE SET hostel_id = COALESCE(warehouses.hostel_id, EXCLUDED.hostel_id);
        INSERT INTO hostel_store_settings (
          hostel_id, availability_mode, manual_reason, delivery_fee_paise, processing_fee_paise,
          min_order_paise, commission_bps, canteen_accepting, canteen_capacity, maintenance_mode
        )
        SELECT
          h.id,
          COALESCE((SELECT value_json->>'availabilityMode' FROM application_settings WHERE key = 'store.operations'), 'AUTO'),
          COALESCE((SELECT value_json->>'manualReason' FROM application_settings WHERE key = 'store.operations'), ''),
          COALESCE(sz.delivery_fee_paise, (SELECT (value_json->>'defaultDeliveryFeePaise')::bigint FROM application_settings WHERE key = 'pilot.assumptions'), 1500),
          COALESCE((SELECT (value_json->>'defaultProcessingFeePaise')::bigint FROM application_settings WHERE key = 'pilot.assumptions'), 0),
          COALESCE(sz.min_order_paise, 0),
          COALESCE((SELECT (value_json->>'defaultCommissionBps')::int FROM application_settings WHERE key = 'pilot.assumptions'), 1200),
          COALESCE((SELECT (value_json->>'canteenAccepting')::boolean FROM application_settings WHERE key = 'pilot.assumptions'), TRUE),
          COALESCE((SELECT (value_json->>'canteenCapacity')::int FROM application_settings WHERE key = 'pilot.assumptions'), 15),
          COALESCE((SELECT (value_json->>'maintenanceMode')::boolean FROM application_settings WHERE key = 'pilot.assumptions'), FALSE)
        FROM hostels h
        LEFT JOIN LATERAL (
          SELECT s.delivery_fee_paise, s.min_order_paise
          FROM delivery_locations dl
          JOIN service_zones s ON s.id = dl.service_zone_id
          WHERE dl.hostel_id = h.id
          ORDER BY dl.created_at ASC
          LIMIT 1
        ) sz ON TRUE
        ON CONFLICT (hostel_id) DO NOTHING;
        INSERT INTO hostel_operating_hours (hostel_id, day_of_week, opens_at, closes_at, is_active)
        SELECT h.id, oh.day_of_week, oh.opens_at, oh.closes_at, oh.is_active
        FROM hostels h
        JOIN operating_hours oh ON oh.campus_id = h.campus_id
        ON CONFLICT (hostel_id, day_of_week) DO NOTHING;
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
