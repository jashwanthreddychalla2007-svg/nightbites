-- ============================================================================
-- NIGHTBITE — Migration 0003: Catalogue, Legal Metrology, FTS & FEFO Inventory
-- ============================================================================

CREATE TABLE categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id UUID REFERENCES categories(id) ON DELETE SET NULL,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  icon_name TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  manufacturer_name TEXT NOT NULL,
  manufacturer_address TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE dietary_attributes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE CHECK (code IN ('VEG', 'VEGAN', 'NON_VEG', 'EGG', 'CONTAINS_DAIRY', 'CONTAINS_NUTS', 'GLUTEN_FREE')),
  label TEXT NOT NULL
);

CREATE TABLE allergens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL
);

CREATE TABLE catalog_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  generic_name TEXT NOT NULL,
  brand_id UUID REFERENCES brands(id) ON DELETE SET NULL,
  category_id UUID NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  seller_id UUID NOT NULL REFERENCES sellers(id) ON DELETE RESTRICT,
  fulfillment_source TEXT NOT NULL CHECK (fulfillment_source IN ('NIGHTBITE_STOCK', 'CANTEEN_FRESH')),
  description TEXT NOT NULL,
  dietary_type TEXT NOT NULL CHECK (dietary_type IN ('VEG', 'VEGAN', 'NON_VEG', 'EGG', 'NA')),
  ingredients_text TEXT NOT NULL,
  nutrition_json JSONB DEFAULT '{}'::jsonb,
  storage_requirements TEXT NOT NULL,
  country_of_origin TEXT NOT NULL DEFAULT 'India',
  importer_details TEXT,
  tax_classification TEXT NOT NULL CHECK (tax_classification IN ('PACKAGED_GOODS_GST', 'ECO_SEC_9_5_RESTAURANT', 'EXEMPT')),
  gst_rate_bps INTEGER NOT NULL DEFAULT 500 CHECK (gst_rate_bps IN (0, 500, 1200, 1800, 2800)),
  prep_time_minutes INTEGER NOT NULL DEFAULT 0 CHECK (prep_time_minutes >= 0),
  is_sponsored BOOLEAN NOT NULL DEFAULT FALSE,
  publication_status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (publication_status IN ('DRAFT', 'PUBLISHED', 'OUT_OF_STOCK', 'RECALLED', 'ARCHIVED')),
  search_tsv TSVECTOR GENERATED ALWAYS AS (
    setweight(to_tsvector('english', coalesce(name, '')), 'A') ||
    setweight(to_tsvector('english', coalesce(generic_name, '')), 'B') ||
    setweight(to_tsvector('english', coalesce(description, '')), 'C')
  ) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_catalog_items_tsv ON catalog_items USING GIN (search_tsv);
CREATE INDEX idx_catalog_items_name_trgm ON catalog_items USING GIN (name gin_trgm_ops);
CREATE INDEX idx_catalog_items_category ON catalog_items(category_id, publication_status);

CREATE TRIGGER trg_catalog_items_updated_at
BEFORE UPDATE ON catalog_items FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  variant_sku TEXT NOT NULL UNIQUE,
  label TEXT NOT NULL,
  flavor TEXT,
  pack_quantity TEXT NOT NULL,
  net_weight_value NUMERIC(10, 2) NOT NULL CHECK (net_weight_value > 0),
  net_weight_unit TEXT NOT NULL CHECK (net_weight_unit IN ('g', 'kg', 'ml', 'l', 'pcs')),
  mrp_paise BIGINT NOT NULL CHECK (mrp_paise > 0),
  selling_price_paise BIGINT NOT NULL CHECK (selling_price_paise > 0 AND selling_price_paise <= mrp_paise),
  prior_30d_lowest_paise BIGINT NOT NULL CHECK (prior_30d_lowest_paise > 0),
  unit_price_display TEXT NOT NULL,
  barcode_ean TEXT,
  customization_schema JSONB NOT NULL DEFAULT '[]'::jsonb,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  image_url TEXT NOT NULL,
  alt_text TEXT NOT NULL,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_primary BOOLEAN NOT NULL DEFAULT FALSE
);

CREATE TABLE seller_offers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  seller_id UUID NOT NULL REFERENCES sellers(id) ON DELETE CASCADE,
  campus_id UUID NOT NULL REFERENCES campuses(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  offer_price_paise BIGINT NOT NULL CHECK (offer_price_paise > 0),
  prior_30d_lowest_paise BIGINT NOT NULL CHECK (prior_30d_lowest_paise > 0),
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  max_qty_per_order INTEGER NOT NULL DEFAULT 10 CHECK (max_qty_per_order > 0),
  UNIQUE (seller_id, campus_id, variant_id)
);

CREATE TABLE product_allergens (
  catalog_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  allergen_id UUID NOT NULL REFERENCES allergens(id) ON DELETE CASCADE,
  severity TEXT NOT NULL DEFAULT 'CONTAINS' CHECK (severity IN ('CONTAINS', 'MAY_CONTAIN')),
  PRIMARY KEY (catalog_item_id, allergen_id)
);

CREATE TABLE collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  subtitle TEXT,
  collection_type TEXT NOT NULL CHECK (collection_type IN ('STUDY_SESSION', 'STUDENT_BUDGET', 'EXAM_SEASON', 'POPULAR', 'TRENDING', 'FRESH_MEALS', 'COMBOS')),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE collection_items (
  collection_id UUID NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES catalog_items(id) ON DELETE CASCADE,
  sort_order INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (collection_id, catalog_item_id)
);

-- Inventory & FEFO Batches
CREATE TABLE warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campus_id UUID NOT NULL REFERENCES campuses(id) ON DELETE RESTRICT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  pickup_instructions TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE inventory_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  supplier_id UUID REFERENCES suppliers(id) ON DELETE SET NULL,
  batch_code TEXT NOT NULL,
  manufactured_on DATE,
  expiry_date DATE NOT NULL,
  unit_cost_paise BIGINT NOT NULL CHECK (unit_cost_paise >= 0),
  quantity_received INTEGER NOT NULL CHECK (quantity_received >= 0),
  quantity_available INTEGER NOT NULL CHECK (quantity_available >= 0),
  quantity_reserved INTEGER NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'QUARANTINED', 'RECALLED', 'EXPIRED', 'DEPLETED')),
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (warehouse_id, variant_id, batch_code)
);
CREATE INDEX idx_batches_fefo ON inventory_batches(warehouse_id, variant_id, expiry_date ASC) WHERE status = 'ACTIVE' AND quantity_available > 0;

CREATE TABLE inventory_balances (
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  quantity_on_hand INTEGER NOT NULL DEFAULT 0 CHECK (quantity_on_hand >= 0),
  quantity_reserved INTEGER NOT NULL DEFAULT 0 CHECK (quantity_reserved >= 0),
  quantity_sellable INTEGER GENERATED ALWAYS AS (quantity_on_hand - quantity_reserved) STORED,
  reorder_threshold INTEGER NOT NULL DEFAULT 10,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (warehouse_id, variant_id),
  CHECK (quantity_on_hand >= quantity_reserved)
);

CREATE TABLE inventory_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  batch_id UUID NOT NULL REFERENCES inventory_batches(id) ON DELETE RESTRICT,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'RESERVED' CHECK (status IN ('RESERVED', 'COMMITTED', 'RELEASED', 'EXPIRED')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_reservations_order ON inventory_reservations(order_id, status);
CREATE INDEX idx_reservations_expiry ON inventory_reservations(expires_at) WHERE status = 'RESERVED';

CREATE TABLE inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  batch_id UUID REFERENCES inventory_batches(id) ON DELETE RESTRICT,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('GRN_RECEIVE', 'RESERVE', 'RELEASE', 'PICK_COMMIT', 'ADJUSTMENT', 'WASTAGE', 'RECALL')),
  quantity_delta INTEGER NOT NULL,
  reference_type TEXT NOT NULL,
  reference_id UUID,
  reason TEXT,
  performed_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number TEXT NOT NULL UNIQUE,
  supplier_id UUID NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  status TEXT NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'ORDERED', 'PARTIAL_RECEIVED', 'RECEIVED', 'CANCELLED')),
  total_cost_paise BIGINT NOT NULL DEFAULT 0 CHECK (total_cost_paise >= 0),
  created_by UUID REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  purchase_order_id UUID NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  variant_id UUID NOT NULL REFERENCES product_variants(id) ON DELETE RESTRICT,
  ordered_qty INTEGER NOT NULL CHECK (ordered_qty > 0),
  received_qty INTEGER NOT NULL DEFAULT 0 CHECK (received_qty >= 0),
  unit_cost_paise BIGINT NOT NULL CHECK (unit_cost_paise >= 0)
);

CREATE TABLE stock_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  batch_id UUID NOT NULL REFERENCES inventory_batches(id) ON DELETE RESTRICT,
  quantity_delta INTEGER NOT NULL,
  reason_code TEXT NOT NULL CHECK (reason_code IN ('CYCLE_COUNT', 'DAMAGED', 'THEFT_LOSS', 'CORRECTION')),
  notes TEXT NOT NULL,
  approved_by UUID REFERENCES profiles(id),
  created_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE wastage_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  warehouse_id UUID NOT NULL REFERENCES warehouses(id) ON DELETE RESTRICT,
  batch_id UUID NOT NULL REFERENCES inventory_batches(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  reason TEXT NOT NULL CHECK (reason IN ('EXPIRED', 'DAMAGED_IN_STORAGE', 'QUALITY_FAILURE', 'RECALLED')),
  cost_loss_paise BIGINT NOT NULL CHECK (cost_loss_paise >= 0),
  recorded_by UUID NOT NULL REFERENCES profiles(id),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
