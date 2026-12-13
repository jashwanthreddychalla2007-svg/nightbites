import { Controller, Delete, Get, Module, NotFoundException, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DatabaseService } from '../../common/db/database.module.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';

@Controller()
export class CatalogController {
  constructor(private readonly db: DatabaseService) {}

  @Get('categories')
  async listCategories() {
    const res = await this.db.query(
      `SELECT id, slug, name, sort_order AS "sortOrder", icon_name AS "iconName"
       FROM categories WHERE is_active = TRUE ORDER BY sort_order ASC`,
    );
    return { categories: res.rows };
  }

  @Get('collections')
  async listCollections() {
    const res = await this.db.query(
      `SELECT id, slug, title, subtitle, collection_type AS "collectionType", sort_order AS "sortOrder"
       FROM collections WHERE is_active = TRUE ORDER BY sort_order ASC`,
    );
    return { collections: res.rows };
  }

  @Get('offers')
  async listOffers() {
    const res = await this.db.query(
      `SELECT ci.id, ci.slug, ci.name, pv.id AS "variantId",
              pv.selling_price_paise AS "sellingPricePaise",
              pv.prior_30d_lowest_paise AS "prior30dLowestPaise",
              pv.mrp_paise AS "mrpPaise"
       FROM catalog_items ci
       JOIN product_variants pv ON pv.catalog_item_id = ci.id AND pv.is_active = TRUE
       WHERE ci.publication_status = 'PUBLISHED'
         AND pv.selling_price_paise < pv.prior_30d_lowest_paise
       ORDER BY (pv.prior_30d_lowest_paise - pv.selling_price_paise) DESC`,
    );
    return { offers: res.rows };
  }

  @Get('products')
  async listProducts(
    @Query('campusId') campusId?: string,
    @Query('category') categorySlug?: string,
    @Query('dietary') dietary?: string,
    @Query('source') source?: string,
  ) {
    const res = await this.db.query(
      `SELECT ci.id, pv.id AS "variantId", ci.sku, ci.slug, ci.name, ci.generic_name AS "genericName",
              cat.slug AS "categorySlug", cat.name AS "categoryName",
              s.id AS "sellerId", s.display_name AS "sellerDisplayName",
              s.fssai_license_number AS "fssaiLicenseNumber",
              ci.fulfillment_source AS "fulfillmentSource", ci.dietary_type AS "dietaryType",
              ci.prep_time_minutes AS "prepTimeMinutes", ci.is_sponsored AS "isSponsored",
              ci.tax_classification AS "taxClassification", ci.gst_rate_bps AS "gstRateBps",
              pv.mrp_paise AS "mrpPaise", pv.selling_price_paise AS "sellingPricePaise",
              pv.prior_30d_lowest_paise AS "prior30dLowestPaise",
              pv.unit_price_display AS "unitPriceDisplay", pv.pack_quantity AS "packQuantity",
              pv.net_weight_value AS "netWeightValue", pv.net_weight_unit AS "netWeightUnit",
              pv.customization_schema AS "customizationSchema",
              ci.country_of_origin AS "countryOfOrigin", ci.ingredients_text AS "ingredientsText",
              ci.storage_requirements AS "storageRequirements",
              COALESCE(ib.quantity_sellable, 99) AS "availableQty",
              (ci.publication_status = 'PUBLISHED' AND (ci.fulfillment_source = 'CANTEEN_FRESH' OR COALESCE(ib.quantity_sellable, 0) > 0)) AS "inStock"
       FROM catalog_items ci
       JOIN categories cat ON cat.id = ci.category_id
       JOIN sellers s ON s.id = ci.seller_id
       JOIN product_variants pv ON pv.catalog_item_id = ci.id AND pv.is_active = TRUE
       LEFT JOIN warehouses w ON w.campus_id = $1::uuid
       LEFT JOIN inventory_balances ib ON ib.warehouse_id = w.id AND ib.variant_id = pv.id
       WHERE ci.publication_status IN ('PUBLISHED', 'OUT_OF_STOCK')
         AND ($2::text IS NULL OR cat.slug = $2)
         AND ($3::text IS NULL OR ci.dietary_type = $3)
         AND ($4::text IS NULL OR ci.fulfillment_source = $4)
       ORDER BY ci.name ASC`,
      [campusId ?? null, categorySlug ?? null, dietary ?? null, source ?? null],
    );
    return { products: res.rows };
  }

  @Get('products/:slug')
  async getProduct(@Param('slug') slug: string) {
    const res = await this.db.query(
      `SELECT ci.*, pv.id AS "variantId", pv.mrp_paise AS "mrpPaise",
              pv.selling_price_paise AS "sellingPricePaise", pv.prior_30d_lowest_paise AS "prior30dLowestPaise",
              pv.unit_price_display AS "unitPriceDisplay", pv.pack_quantity AS "packQuantity",
              pv.net_weight_value AS "netWeightValue", pv.net_weight_unit AS "netWeightUnit",
              pv.customization_schema AS "customizationSchema",
              s.display_name AS "sellerDisplayName", s.fssai_license_number AS "fssaiLicenseNumber",
              s.consumer_care_email AS "consumerCareEmail", s.consumer_care_phone AS "consumerCarePhone",
              s.registered_address AS "sellerAddress"
       FROM catalog_items ci
       JOIN sellers s ON s.id = ci.seller_id
       JOIN product_variants pv ON pv.catalog_item_id = ci.id AND pv.is_active = TRUE
       WHERE ci.slug = $1 AND ci.publication_status = 'PUBLISHED'
       LIMIT 1`,
      [slug],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }
    return { product: res.rows[0] };
  }

  @Get('search')
  async search(
    @Query('campusId') campusId: string,
    @Query('q') query = '',
    @Query('dietary') dietary?: string,
    @Query('maxPrepMinutes') maxPrepMinutes?: string,
  ) {
    const res = await this.db.query(
      `SELECT * FROM fn_search_catalog($1::uuid, $2::text, $3::text, $4::integer, 24, 0)`,
      [campusId, query, dietary ?? null, maxPrepMinutes ? Number(maxPrepMinutes) : null],
    );
    return { results: res.rows, query };
  }

  @Get('favorites')
  @UseGuards(AuthGuard)
  async listFavorites(@Req() req: Request) {
    const res = await this.db.query(
      `SELECT ci.id, ci.slug, ci.name FROM favorites f JOIN catalog_items ci ON ci.id = f.catalog_item_id WHERE f.user_id = $1`,
      [req.principal!.userId],
    );
    return { favorites: res.rows };
  }

  @Post('favorites/:catalogItemId')
  @UseGuards(AuthGuard)
  async addFavorite(@Req() req: Request, @Param('catalogItemId') catalogItemId: string) {
    await this.db.query(
      `INSERT INTO favorites (user_id, catalog_item_id) VALUES ($1, $2) ON CONFLICT DO NOTHING`,
      [req.principal!.userId, catalogItemId],
    );
    return { saved: true };
  }

  @Delete('favorites/:catalogItemId')
  @UseGuards(AuthGuard)
  async removeFavorite(@Req() req: Request, @Param('catalogItemId') catalogItemId: string) {
    await this.db.query(`DELETE FROM favorites WHERE user_id = $1 AND catalog_item_id = $2`, [
      req.principal!.userId,
      catalogItemId,
    ]);
    return { removed: true };
  }
}

@Module({ controllers: [CatalogController] })
export class CatalogModule {}
