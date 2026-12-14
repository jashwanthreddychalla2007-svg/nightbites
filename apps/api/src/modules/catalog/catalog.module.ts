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
      `SELECT id, slug, name, sort_order AS "sortOrder", icon_name AS "iconName", is_active AS "isActive"
       FROM categories WHERE is_active = TRUE ORDER BY sort_order ASC`,
    );
    return { categories: res.rows };
  }

  @Get('banners')
  async listBanners() {
    const res = await this.db.query(
      `SELECT id, title, subtitle, cta_label AS "ctaLabel", cta_href AS "ctaHref",
              image_url AS "imageUrl", sort_order AS "sortOrder", is_active AS "isActive"
       FROM banners
       WHERE is_active = TRUE
       ORDER BY sort_order ASC, title ASC`,
    );
    return { banners: res.rows };
  }

  @Get('coupons/active')
  async listActiveCoupons() {
    const res = await this.db.query(
      `SELECT id, code, discount_type AS "discountType", discount_value AS "discountValue",
              max_discount_paise AS "maxDiscountPaise", min_order_paise AS "minOrderPaise",
              first_order_only AS "firstOrderOnly", max_redemptions_total AS "maxRedemptionsTotal",
              starts_at AS "startsAt", ends_at AS "endsAt", is_active AS "isActive"
       FROM coupons
       WHERE is_active = TRUE AND NOW() BETWEEN starts_at AND ends_at
       ORDER BY min_order_paise ASC, code ASC`,
    );
    return { coupons: res.rows };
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
    const res = await this.db.query<Record<string, unknown>>(
      `SELECT ci.id, pv.id AS "variantId", ci.sku, ci.slug, ci.name, ci.generic_name AS "genericName",
              cat.slug AS "categorySlug", cat.name AS "categoryName",
              s.id AS "sellerId", s.display_name AS "sellerDisplayName",
              s.fssai_license_number AS "fssaiLicenseNumber", s.consumer_care_email AS "consumerCareEmail",
              s.consumer_care_phone AS "consumerCarePhone",
              ci.fulfillment_source AS "fulfillmentSource", ci.dietary_type AS "dietaryType",
              ci.prep_time_minutes AS "prepTimeMinutes", ci.is_sponsored AS "isSponsored",
              ci.tax_classification AS "taxClassification", ci.gst_rate_bps AS "gstRateBps",
              pv.mrp_paise AS "mrpPaise", pv.selling_price_paise AS "sellingPricePaise",
              pv.prior_30d_lowest_paise AS "prior30dLowestPaise",
              pv.unit_price_display AS "unitPriceDisplay", pv.pack_quantity AS "packQuantity",
              pv.net_weight_value AS "netWeightValue", pv.net_weight_unit AS "netWeightUnit",
              ci.country_of_origin AS "countryOfOrigin", ci.ingredients_text AS "ingredientsText",
              ci.storage_requirements AS "storageRequirements",
              COALESCE(pi.image_url, '/images/products/chips.svg') AS "imageUrl",
              CASE WHEN ci.fulfillment_source = 'CANTEEN_FRESH' THEN NULL ELSE COALESCE(ib.quantity_sellable, 0) END AS "availableQty",
              (ci.publication_status = 'PUBLISHED' AND (ci.fulfillment_source = 'CANTEEN_FRESH' OR COALESCE(ib.quantity_sellable, 0) > 0)) AS "inStock"
       FROM catalog_items ci
       JOIN categories cat ON cat.id = ci.category_id
       JOIN sellers s ON s.id = ci.seller_id
       JOIN product_variants pv ON pv.catalog_item_id = ci.id AND pv.is_active = TRUE
       LEFT JOIN LATERAL (
         SELECT COALESCE(SUM(ib2.quantity_sellable), 0)::int AS quantity_sellable
         FROM inventory_balances ib2
         JOIN warehouses w ON w.id = ib2.warehouse_id
         WHERE ib2.variant_id = pv.id
           AND ($1::uuid IS NULL OR w.campus_id = $1::uuid)
       ) ib ON TRUE
       LEFT JOIN LATERAL (
         SELECT image_url FROM product_images WHERE catalog_item_id = ci.id ORDER BY is_primary DESC, sort_order ASC LIMIT 1
       ) pi ON TRUE
       WHERE ci.publication_status IN ('PUBLISHED', 'OUT_OF_STOCK')
         AND ($2::text IS NULL OR cat.slug = $2)
         AND ($3::text IS NULL OR ci.dietary_type = $3)
         AND ($4::text IS NULL OR ci.fulfillment_source = $4)
       ORDER BY ci.name ASC`,
      [campusId ?? null, categorySlug ?? null, dietary ?? null, source ?? null],
    );
    const products = res.rows.map((r) => ({
      id: r.id,
      variantId: r.variantId,
      sku: r.sku,
      slug: r.slug,
      name: r.name,
      categorySlug: r.categorySlug,
      categoryName: r.categoryName,
      sellerId: r.sellerId,
      sellerDisplayName: r.sellerDisplayName,
      fulfillmentSource: r.fulfillmentSource,
      dietaryType: r.dietaryType,
      prepTimeMinutes: Number(r.prepTimeMinutes ?? 0),
      isSponsored: Boolean(r.isSponsored),
      taxClassification: r.taxClassification,
      gstRateBps: Number(r.gstRateBps ?? 0),
      inStock: Boolean(r.inStock),
      availableQty: r.availableQty === null ? null : Number(r.availableQty),
      imageUrl: String(r.imageUrl ?? '/images/products/chips.svg'),
      disclosure: {
        genericName: String(r.genericName ?? r.name),
        packQuantity: String(r.packQuantity ?? '1 Pack'),
        netWeightValue: Number(r.netWeightValue ?? 100),
        netWeightUnit: String(r.netWeightUnit ?? 'g'),
        unitPriceDisplay: String(r.unitPriceDisplay ?? ''),
        mrpPaise: Number(r.mrpPaise),
        sellingPricePaise: Number(r.sellingPricePaise),
        prior30dLowestPaise: Number(r.prior30dLowestPaise ?? r.mrpPaise),
        countryOfOrigin: String(r.countryOfOrigin ?? 'India'),
        manufacturerDetails: String(r.sellerDisplayName ?? 'NIGHTBITE Supplier'),
        importerDetails: null,
        consumerCareEmail: String(r.consumerCareEmail ?? 'support@nightbite.example'),
        consumerCarePhone: String(r.consumerCarePhone ?? '+91-0000000000'),
        storageRequirements: String(r.storageRequirements ?? 'Store hygienically.'),
        ingredientsText: String(r.ingredientsText ?? 'Approved ingredients.'),
        allergens: [],
        fssaiLicenseNumber: r.fssaiLicenseNumber ? String(r.fssaiLicenseNumber) : null,
      },
    }));
    return { products };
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
