import { Controller, Delete, Get, Module, NotFoundException, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { DatabaseService } from '../../common/db/database.module.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';

@Controller()
export class CatalogController {
  constructor(private readonly db: DatabaseService) {}

  @Get('categories')
  async listCategories(@Query('hostelId') hostelId?: string) {
    const res = await this.db.query(
      `SELECT c.id, c.hostel_id AS "hostelId", c.slug, c.name,
              COALESCE(hcs.sort_order, c.sort_order) AS "sortOrder",
              c.icon_name AS "iconName",
              COALESCE(hcs.is_active, c.is_active) AS "isActive"
       FROM categories c
       LEFT JOIN hostel_category_settings hcs
         ON $1::uuid IS NOT NULL AND hcs.hostel_id = $1::uuid AND hcs.category_id = c.id
       WHERE COALESCE(hcs.is_active, c.is_active) = TRUE
         AND (c.hostel_id IS NULL OR ($1::uuid IS NOT NULL AND c.hostel_id = $1::uuid))
       ORDER BY COALESCE(hcs.sort_order, c.sort_order) ASC, c.name ASC`,
      [hostelId?.trim() || null],
    );
    return { categories: res.rows };
  }

  @Get('banners')
  async listBanners(@Query('hostelId') hostelId?: string) {
    const res = await this.db.query(
      `SELECT id, hostel_id AS "hostelId", title, subtitle, cta_label AS "ctaLabel", cta_href AS "ctaHref",
              image_url AS "imageUrl", sort_order AS "sortOrder", is_active AS "isActive"
       FROM banners
       WHERE is_active = TRUE
         AND (hostel_id IS NULL OR ($1::uuid IS NOT NULL AND hostel_id = $1::uuid))
       ORDER BY sort_order ASC, title ASC`,
      [hostelId?.trim() || null],
    );
    return { banners: res.rows };
  }

  @Get('coupons/active')
  async listActiveCoupons(@Query('hostelId') hostelId?: string) {
    const res = await this.db.query(
      `SELECT id, hostel_id AS "hostelId", code, discount_type AS "discountType", discount_value AS "discountValue",
              max_discount_paise AS "maxDiscountPaise", min_order_paise AS "minOrderPaise",
              first_order_only AS "firstOrderOnly", max_redemptions_total AS "maxRedemptionsTotal",
              starts_at AS "startsAt", ends_at AS "endsAt", is_active AS "isActive"
       FROM coupons
       WHERE is_active = TRUE AND NOW() BETWEEN starts_at AND ends_at
         AND (hostel_id IS NULL OR ($1::uuid IS NOT NULL AND hostel_id = $1::uuid))
       ORDER BY min_order_paise ASC, code ASC`,
      [hostelId?.trim() || null],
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
    @Query('hostelId') hostelId?: string,
    @Query('category') categorySlug?: string,
    @Query('dietary') dietary?: string,
    @Query('source') source?: string,
  ) {
    const cleanHostelId = hostelId?.trim() || null;
    const res = await this.db.query<Record<string, unknown>>(
      `SELECT ci.id, pv.id AS "variantId", ci.sku, ci.slug, ci.name, ci.generic_name AS "genericName",
              ci.hostel_id AS "hostelId",
              cat.slug AS "categorySlug", cat.name AS "categoryName",
              s.id AS "sellerId", s.display_name AS "sellerDisplayName",
              s.fssai_license_number AS "fssaiLicenseNumber", s.consumer_care_email AS "consumerCareEmail",
              s.consumer_care_phone AS "consumerCarePhone",
              ci.fulfillment_source AS "fulfillmentSource", ci.dietary_type AS "dietaryType",
              ci.prep_time_minutes AS "prepTimeMinutes", ci.is_sponsored AS "isSponsored",
              ci.tax_classification AS "taxClassification", ci.gst_rate_bps AS "gstRateBps",
              pv.mrp_paise AS "mrpPaise",
              LEAST(pv.mrp_paise, COALESCE(hps.selling_price_paise, pv.selling_price_paise)) AS "sellingPricePaise",
              pv.prior_30d_lowest_paise AS "prior30dLowestPaise",
              pv.unit_price_display AS "unitPriceDisplay", pv.pack_quantity AS "packQuantity",
              pv.net_weight_value AS "netWeightValue", pv.net_weight_unit AS "netWeightUnit",
              ci.country_of_origin AS "countryOfOrigin", ci.ingredients_text AS "ingredientsText",
              ci.storage_requirements AS "storageRequirements",
              COALESCE(pi.image_url, '/images/products/chips.svg') AS "imageUrl",
              CASE WHEN ci.fulfillment_source = 'CANTEEN_FRESH' THEN NULL ELSE COALESCE(ib.quantity_sellable, 0) END AS "availableQty",
              (
                CASE
                  WHEN hps.is_in_stock_override IS NOT NULL THEN hps.is_in_stock_override
                  ELSE (ci.publication_status = 'PUBLISHED')
                END
                AND (ci.fulfillment_source = 'CANTEEN_FRESH' OR COALESCE(ib.quantity_sellable, 0) > 0)
              ) AS "inStock",
              rv.avg_rating AS "avgRating",
              COALESCE(rv.review_count, 0)::int AS "reviewCount",
              COALESCE(sales.units_sold_7d, 0)::int AS "unitsSold7d",
              COALESCE(sales.units_sold_30d, 0)::int AS "unitsSold30d",
              COALESCE(favs.likes_count, 0)::int AS "likesCount",
              (CASE WHEN ci.fulfillment_source = 'CANTEEN_FRESH' THEN ci.updated_at ELSE ib.restocked_at END) AS "restockedAt",
              ROUND((
                LN(1 + GREATEST(0, COALESCE(sales.units_sold_7d, 0))) * 28.0 +
                LN(1 + GREATEST(0, COALESCE(sales.units_sold_30d, 0))) * 18.0 +
                LN(1 + GREATEST(0, COALESCE(favs.likes_count, 0))) * 16.0 +
                CASE
                  WHEN COALESCE(rv.review_count, 0) > 0 AND COALESCE(rv.avg_rating, 0) > 2.5
                  THEN (rv.avg_rating - 2.5) * LEAST(rv.review_count, 12) * 2.5
                  ELSE 0
                END +
                CASE
                  WHEN (COALESCE(sales.units_sold_30d, 0) > 0 OR COALESCE(favs.likes_count, 0) > 0)
                       AND COALESCE(
                         CASE WHEN ci.fulfillment_source = 'CANTEEN_FRESH' THEN ci.updated_at ELSE ib.restocked_at END,
                         '1970-01-01'::timestamptz
                       ) >= NOW() - INTERVAL '72 hours'
                  THEN 6.0
                  ELSE 0
                END +
                CASE WHEN ci.is_sponsored THEN 2.0 ELSE 0 END
              )::numeric, 4)::float AS "merchScore",
              COALESCE((
                SELECT json_agg(json_build_object(
                  'variantId', pv2.id,
                  'sku', pv2.variant_sku,
                  'label', pv2.label,
                  'packQuantity', pv2.pack_quantity,
                  'sellingPricePaise', pv2.selling_price_paise::int,
                  'mrpPaise', pv2.mrp_paise::int,
                  'unitPriceDisplay', pv2.unit_price_display,
                  'availableQty', CASE WHEN ci.fulfillment_source = 'CANTEEN_FRESH' THEN NULL ELSE COALESCE((
                    SELECT COALESCE(SUM(ib3.quantity_sellable), 0)::int
                    FROM inventory_balances ib3
                    JOIN warehouses w3 ON w3.id = ib3.warehouse_id
                    WHERE ib3.variant_id = pv2.id
                      AND ($5::uuid IS NULL OR w3.hostel_id = $5::uuid)
                  ), 0) END,
                  'inStock', (
                    CASE
                      WHEN hps.is_in_stock_override IS NOT NULL THEN hps.is_in_stock_override
                      ELSE (ci.publication_status = 'PUBLISHED')
                    END
                    AND (ci.fulfillment_source = 'CANTEEN_FRESH' OR COALESCE((
                      SELECT COALESCE(SUM(ib3.quantity_sellable), 0)::int
                      FROM inventory_balances ib3
                      JOIN warehouses w3 ON w3.id = ib3.warehouse_id
                      WHERE ib3.variant_id = pv2.id
                        AND ($5::uuid IS NULL OR w3.hostel_id = $5::uuid)
                    ), 0) > 0)
                  )
                ) ORDER BY pv2.selling_price_paise ASC)
                FROM product_variants pv2
                WHERE pv2.catalog_item_id = ci.id AND pv2.is_active = TRUE
              ), '[]'::json) AS variants
       FROM catalog_items ci
       JOIN categories cat ON cat.id = ci.category_id
       JOIN sellers s ON s.id = ci.seller_id
       LEFT JOIN hostel_product_settings hps
         ON $5::uuid IS NOT NULL AND hps.hostel_id = $5::uuid AND hps.catalog_item_id = ci.id
       JOIN LATERAL (
         SELECT pv_main.*
         FROM product_variants pv_main
         WHERE pv_main.catalog_item_id = ci.id AND pv_main.is_active = TRUE
         ORDER BY pv_main.selling_price_paise ASC
         LIMIT 1
       ) pv ON TRUE
       LEFT JOIN LATERAL (
         SELECT ROUND(AVG(r2.rating)::numeric, 1)::float AS avg_rating, COUNT(*)::int AS review_count
         FROM reviews r2
         WHERE r2.catalog_item_id = ci.id
       ) rv ON TRUE
       LEFT JOIN LATERAL (
         SELECT COALESCE(SUM(CASE WHEN o.created_at >= NOW() - INTERVAL '7 days' THEN oi.quantity ELSE 0 END), 0)::int AS units_sold_7d,
                COALESCE(SUM(oi.quantity), 0)::int AS units_sold_30d
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id AND o.order_status <> 'CANCELLED'
         JOIN product_variants pv_s ON pv_s.id = oi.variant_id
         WHERE pv_s.catalog_item_id = ci.id
           AND ($5::uuid IS NULL OR o.hostel_id = $5::uuid)
           AND o.created_at >= NOW() - INTERVAL '30 days'
       ) sales ON TRUE
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS likes_count
         FROM favorites f2
         WHERE f2.catalog_item_id = ci.id
       ) favs ON TRUE
       LEFT JOIN LATERAL (
         SELECT COALESCE(SUM(ib2.quantity_sellable), 0)::int AS quantity_sellable,
                MAX(ib2.updated_at) AS restocked_at
         FROM inventory_balances ib2
         JOIN warehouses w ON w.id = ib2.warehouse_id
         WHERE ib2.variant_id = pv.id
           AND (
             ($5::uuid IS NOT NULL AND w.hostel_id = $5::uuid)
             OR ($5::uuid IS NULL AND ($1::uuid IS NULL OR w.campus_id = $1::uuid))
           )
       ) ib ON TRUE
       LEFT JOIN LATERAL (
         SELECT image_url FROM product_images WHERE catalog_item_id = ci.id ORDER BY is_primary DESC, sort_order ASC LIMIT 1
       ) pi ON TRUE
       WHERE ci.publication_status IN ('PUBLISHED', 'OUT_OF_STOCK')
         AND (ci.hostel_id IS NULL OR ($5::uuid IS NOT NULL AND ci.hostel_id = $5::uuid))
         AND COALESCE(hps.is_enabled, TRUE) = TRUE
         AND ($2::text IS NULL OR cat.slug = $2)
         AND ($3::text IS NULL OR ci.dietary_type = $3)
         AND ($4::text IS NULL OR ci.fulfillment_source = $4)
       ORDER BY
         (
           CASE
             WHEN hps.is_in_stock_override IS NOT NULL THEN hps.is_in_stock_override
             ELSE (ci.publication_status = 'PUBLISHED')
           END
           AND (ci.fulfillment_source = 'CANTEEN_FRESH' OR COALESCE(ib.quantity_sellable, 0) > 0)
         ) DESC,
         "merchScore" DESC,
         COALESCE(sales.units_sold_30d, 0) DESC,
         COALESCE(favs.likes_count, 0) DESC,
         ci.name ASC`,
      [campusId ?? null, categorySlug ?? null, dietary ?? null, source ?? null, cleanHostelId],
    );
    const products = res.rows.map((r) => ({
      id: r.id,
      variantId: r.variantId,
      sku: r.sku,
      slug: r.slug,
      name: r.name,
      hostelId: r.hostelId ? String(r.hostelId) : null,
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
      avgRating: r.avgRating === null || r.avgRating === undefined ? null : Number(r.avgRating),
      reviewCount: Number(r.reviewCount ?? 0),
      unitsSold7d: Number(r.unitsSold7d ?? 0),
      unitsSold30d: Number(r.unitsSold30d ?? 0),
      likesCount: Number(r.likesCount ?? 0),
      merchScore: r.merchScore === null || r.merchScore === undefined ? 0 : Number(r.merchScore),
      restockedAt: r.restockedAt ? String(r.restockedAt) : null,
      variants: Array.isArray(r.variants) ? r.variants : [],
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
       WHERE ci.slug = $1 AND ci.publication_status IN ('PUBLISHED', 'OUT_OF_STOCK')
       LIMIT 1`,
      [slug],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }
    return { product: res.rows[0] };
  }

  @Get('highlights')
  async getHighlights(@Query('hostelId') hostelId?: string) {
    const res = await this.db.query<{ id: string }>(
      `SELECT ci.id
       FROM catalog_items ci
       JOIN product_variants pv ON pv.catalog_item_id = ci.id AND pv.is_active = TRUE
       LEFT JOIN hostel_product_settings hps
         ON $1::uuid IS NOT NULL AND hps.hostel_id = $1::uuid AND hps.catalog_item_id = ci.id
       LEFT JOIN LATERAL (
         SELECT COALESCE(SUM(oi.quantity), 0)::int AS units_sold_30d
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id AND o.order_status <> 'CANCELLED'
         JOIN product_variants pv_s ON pv_s.id = oi.variant_id
         WHERE pv_s.catalog_item_id = ci.id
           AND ($1::uuid IS NULL OR o.hostel_id = $1::uuid)
           AND o.created_at >= NOW() - INTERVAL '30 days'
       ) sales ON TRUE
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::int AS likes_count FROM favorites f WHERE f.catalog_item_id = ci.id
       ) favs ON TRUE
       LEFT JOIN LATERAL (
         SELECT COALESCE(SUM(ib.quantity_sellable), 0)::int AS qty
         FROM inventory_balances ib
         JOIN warehouses w ON w.id = ib.warehouse_id
         WHERE ib.variant_id = pv.id
           AND ($1::uuid IS NULL OR w.hostel_id = $1::uuid)
       ) stock ON TRUE
       WHERE (ci.hostel_id IS NULL OR ($1::uuid IS NOT NULL AND ci.hostel_id = $1::uuid))
         AND COALESCE(hps.is_enabled, TRUE) = TRUE
         AND (
           CASE
             WHEN hps.is_in_stock_override IS NOT NULL THEN hps.is_in_stock_override
             ELSE (ci.publication_status = 'PUBLISHED')
           END
           AND (ci.fulfillment_source = 'CANTEEN_FRESH' OR COALESCE(stock.qty, 0) > 0)
         )
         AND (COALESCE(sales.units_sold_30d, 0) > 0 OR COALESCE(favs.likes_count, 0) > 0)
       GROUP BY ci.id, sales.units_sold_30d, favs.likes_count
       ORDER BY (COALESCE(sales.units_sold_30d, 0) * 3 + COALESCE(favs.likes_count, 0) * 2) DESC, ci.id ASC
       LIMIT 12`,
      [hostelId?.trim() || null],
    );
    return { trendingIds: res.rows.map((r) => r.id), source: 'orders_30d_and_likes' };
  }

  @Get('products/:slug/reviews')
  async getProductReviews(@Param('slug') slug: string) {
    const itemRes = await this.db.query<{ id: string }>(
      `SELECT id FROM catalog_items WHERE slug = $1 LIMIT 1`,
      [slug],
    );
    if (itemRes.rowCount === 0) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }
    const itemId = itemRes.rows[0]!.id;
    const aggRes = await this.db.query<{ avgRating: number | null; reviewCount: number }>(
      `SELECT ROUND(AVG(rating)::numeric, 1)::float AS "avgRating", COUNT(*)::int AS "reviewCount"
       FROM reviews WHERE catalog_item_id = $1`,
      [itemId],
    );
    const listRes = await this.db.query(
      `SELECT r.id, r.rating, r.comment, r.created_at AS "createdAt",
              COALESCE(SPLIT_PART(p.full_name, ' ', 1), 'Resident') || ' · Verified Buyer' AS "reviewerLabel"
       FROM reviews r
       JOIN profiles p ON p.id = r.user_id
       WHERE r.catalog_item_id = $1
       ORDER BY r.created_at DESC
       LIMIT 25`,
      [itemId],
    );
    return {
      avgRating: aggRes.rows[0]?.avgRating ?? null,
      reviewCount: Number(aggRes.rows[0]?.reviewCount ?? 0),
      reviews: listRes.rows,
    };
  }

  @Get('search')
  async search(
    @Query('campusId') _campusId?: string,
    @Query('q') query = '',
    @Query('dietary') dietary?: string,
    @Query('maxPrepMinutes') maxPrepMinutes?: string,
  ) {
    const q = query.trim();
    const prepLimit = maxPrepMinutes ? Number(maxPrepMinutes) : null;
    const res = await this.db.query(
      `SELECT ci.id AS catalog_item_id, ci.sku, ci.slug, ci.name,
              ci.fulfillment_source, ci.dietary_type, ci.prep_time_minutes, ci.is_sponsored,
              (
                CASE WHEN $1 = '' THEN 1.0
                     ELSE COALESCE(ts_rank_cd(ci.search_tsv, plainto_tsquery('english', $1)), 0) * 2.0 +
                          GREATEST(
                            word_similarity($1, ci.name),
                            word_similarity($1, cat.name),
                            similarity(ci.name, $1)
                          )
                END
              )::REAL AS rank_score
       FROM catalog_items ci
       JOIN categories cat ON cat.id = ci.category_id
       WHERE ci.publication_status IN ('PUBLISHED', 'OUT_OF_STOCK')
         AND ($2::text IS NULL OR ci.dietary_type = $2)
         AND ($3::integer IS NULL OR ci.prep_time_minutes <= $3)
         AND (
           $1 = ''
           OR ci.search_tsv @@ plainto_tsquery('english', $1)
           OR word_similarity($1, ci.name) > 0.30
           OR word_similarity($1, cat.name) > 0.35
           OR similarity(ci.name, $1) > 0.16
           OR ci.name ILIKE '%' || $1 || '%'
           OR cat.name ILIKE '%' || $1 || '%'
           OR ci.ingredients_text ILIKE '%' || $1 || '%'
           OR ci.sku ILIKE '%' || $1 || '%'
         )
       ORDER BY rank_score DESC, ci.name ASC
       LIMIT 36`,
      [q, dietary ?? null, prepLimit],
    );
    return { results: res.rows, query: q };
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
