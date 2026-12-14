import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  Get,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { randomInt } from 'node:crypto';
import {
  adminBannerSchema,
  adminCategorySchema,
  adminCouponSchema,
  adminCreateHostelSchema,
  adminCreateProductSchema,
  adminManageBlockSchema,
  adminRiderSchema,
  adminSiteMediaSchema,
  adminUpdateProductSchema,
  adminUpdateStoreAvailabilitySchema,
  adminUpdateWeeklyHoursSchema,
  adminVariantSchema,
} from '@nightbite/validation';
import { DatabaseService } from '../../common/db/database.module.js';
import { loadStoreConfigSnapshot } from '../../common/db/store-config.helper.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { Roles, RolesGuard } from '../../common/guards/roles.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';
import { hashPasscode } from '../../common/security/passcode.js';

@Controller('admin')
@UseGuards(AuthGuard, RolesGuard)
@Roles('super_admin', 'operations_manager', 'security_admin', 'campus_manager', 'inventory_operator')
export class AdminController {
  constructor(private readonly db: DatabaseService) {}

  @Get('products')
  async listAdminProducts() {
    const res = await this.db.query<Record<string, unknown>>(
      `SELECT ci.id, pv.id AS "variantId", ci.sku, ci.slug, ci.name, ci.generic_name AS "genericName",
              cat.slug AS "categorySlug", cat.name AS "categoryName",
              s.id AS "sellerId", s.display_name AS "sellerDisplayName",
              s.fssai_license_number AS "fssaiLicenseNumber", s.consumer_care_email AS "consumerCareEmail",
              s.consumer_care_phone AS "consumerCarePhone",
              ci.fulfillment_source AS "fulfillmentSource", ci.dietary_type AS "dietaryType",
              ci.prep_time_minutes AS "prepTimeMinutes", ci.publication_status AS "publicationStatus",
              ci.tax_classification AS "taxClassification", ci.gst_rate_bps AS "gstRateBps",
              ci.country_of_origin AS "countryOfOrigin", ci.ingredients_text AS "ingredientsText",
              ci.storage_requirements AS "storageRequirements",
              pv.mrp_paise AS "mrpPaise", pv.selling_price_paise AS "sellingPricePaise",
              pv.prior_30d_lowest_paise AS "prior30dLowestPaise", pv.pack_quantity AS "packQuantity",
              pv.unit_price_display AS "unitPriceDisplay", pv.net_weight_value AS "netWeightValue",
              pv.net_weight_unit AS "netWeightUnit",
              CASE WHEN ci.fulfillment_source = 'CANTEEN_FRESH' THEN NULL ELSE COALESCE(ib.quantity_sellable, 0) END AS "availableQty",
              (ci.publication_status = 'PUBLISHED' AND (ci.fulfillment_source = 'CANTEEN_FRESH' OR COALESCE(ib.quantity_sellable, 0) > 0)) AS "inStock",
              COALESCE(pi.image_url, '/images/products/chips.svg') AS "imageUrl"
       FROM catalog_items ci
       JOIN categories cat ON cat.id = ci.category_id
       JOIN sellers s ON s.id = ci.seller_id
       JOIN product_variants pv ON pv.catalog_item_id = ci.id AND pv.is_active = TRUE
       LEFT JOIN inventory_balances ib ON ib.variant_id = pv.id
       LEFT JOIN LATERAL (
         SELECT image_url FROM product_images WHERE catalog_item_id = ci.id ORDER BY is_primary DESC, sort_order ASC LIMIT 1
       ) pi ON TRUE
       WHERE ci.publication_status <> 'ARCHIVED'
       ORDER BY ci.created_at DESC`,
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
      isSponsored: false,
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

  @Post('products')
  @Roles('super_admin', 'operations_manager', 'inventory_operator')
  async createProduct(
    @Req() req: Request,
    @Body(new ZodValidationPipe(adminCreateProductSchema)) body: Record<string, unknown>,
  ) {
    const b = body as {
      sku: string;
      name: string;
      genericName: string;
      categorySlug: string;
      fulfillmentSource: 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH';
      dietaryType: string;
      packQuantity: string;
      netWeightValue: number;
      netWeightUnit: string;
      mrpPaise: number;
      sellingPricePaise: number;
      prior30dLowestPaise?: number;
      prepTimeMinutes: number;
      initialStockQty: number;
      imageUrl: string;
      ingredientsText: string;
      countryOfOrigin: string;
      storageRequirements: string;
      publicationStatus: 'DRAFT' | 'PUBLISHED';
    };

    const slug = `${b.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`;
    const unitPriceDisplay = `₹${(b.sellingPricePaise / 100).toFixed(2)} / ${b.packQuantity}`;
    const sellerId =
      b.fulfillmentSource === 'CANTEEN_FRESH'
        ? '11111111-1111-4111-8111-111111111102'
        : '11111111-1111-4111-8111-111111111101';
    const taxClassification =
      b.fulfillmentSource === 'CANTEEN_FRESH' ? 'ECO_SEC_9_5_RESTAURANT' : 'PACKAGED_GOODS_GST';
    const gstRateBps = b.fulfillmentSource === 'CANTEEN_FRESH' ? 500 : 1200;

    return this.db.withTransaction(async (client) => {
      const catRes = await client.query<{ id: string }>(`SELECT id FROM categories WHERE slug = $1 LIMIT 1`, [
        b.categorySlug,
      ]);
      const categoryId = catRes.rows[0]?.id;
      if (!categoryId) {
        throw new BadRequestException({ code: 'INVALID_CATEGORY', message: 'Category slug not found.' });
      }

      const itemRes = await client.query<{ id: string }>(
        `INSERT INTO catalog_items
           (sku, slug, name, generic_name, category_id, seller_id, fulfillment_source, description, dietary_type,
            ingredients_text, storage_requirements, country_of_origin, tax_classification, gst_rate_bps,
            prep_time_minutes, publication_status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
         RETURNING id`,
        [
          b.sku.toUpperCase(),
          slug,
          b.name,
          b.genericName,
          categoryId,
          sellerId,
          b.fulfillmentSource,
          `${b.name} (${b.packQuantity})`,
          b.dietaryType,
          b.ingredientsText,
          b.storageRequirements,
          b.countryOfOrigin,
          taxClassification,
          gstRateBps,
          b.prepTimeMinutes,
          b.publicationStatus,
        ],
      );
      const itemId = itemRes.rows[0]!.id;

      const variantRes = await client.query<{ id: string }>(
        `INSERT INTO product_variants
           (catalog_item_id, variant_sku, label, pack_quantity, net_weight_value, net_weight_unit,
            mrp_paise, selling_price_paise, prior_30d_lowest_paise, unit_price_display)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING id`,
        [
          itemId,
          `${b.sku.toUpperCase()}-STD`,
          b.packQuantity,
          b.packQuantity,
          b.netWeightValue,
          b.netWeightUnit,
          b.mrpPaise,
          b.sellingPricePaise,
          b.prior30dLowestPaise ?? b.mrpPaise,
          unitPriceDisplay,
        ],
      );
      const variantId = variantRes.rows[0]!.id;

      await client.query(
        `INSERT INTO product_images (catalog_item_id, image_url, alt_text, is_primary) VALUES ($1,$2,$3,TRUE)`,
        [itemId, b.imageUrl, b.name],
      );

      if (b.fulfillmentSource === 'NIGHTBITE_STOCK') {
        await client.query(
          `INSERT INTO inventory_balances (warehouse_id, variant_id, quantity_on_hand, quantity_reserved, reorder_threshold)
           SELECT id, $1, $2, 0, 5 FROM warehouses LIMIT 1
           ON CONFLICT DO NOTHING`,
          [variantId, b.initialStockQty],
        );
      }

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
         VALUES ($1, 'PRODUCT_CREATED', 'catalog_item', $2, $3, $4::jsonb)`,
        [
          req.principal!.userId,
          itemId,
          (req.headers['x-correlation-id'] as string) ?? 'none',
          JSON.stringify({ sku: b.sku, name: b.name, sellingPricePaise: b.sellingPricePaise }),
        ],
      );

      return { created: true, productId: itemId, variantId, slug };
    });
  }

  @Post('products/:productId/variants')
  @Roles('super_admin', 'operations_manager', 'inventory_operator')
  async addProductVariant(
    @Param('productId') productId: string,
    @Body(new ZodValidationPipe(adminVariantSchema)) body: ReturnType<typeof adminVariantSchema.parse>,
  ) {
    return this.db.withTransaction(async (client) => {
      const itemRes = await client.query<{ id: string; sku: string; fulfillment_source: string }>(
        `SELECT id, sku, fulfillment_source FROM catalog_items WHERE id = $1 LIMIT 1`,
        [productId],
      );
      if (itemRes.rowCount === 0) {
        throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
      }
      const item = itemRes.rows[0]!;
      const variantSku = `${item.sku}-${body.label.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)}-${randomInt(10, 99)}`;
      const unitDisplay =
        body.netWeightUnit === 'g' || body.netWeightUnit === 'ml'
          ? `₹${(((body.sellingPricePaise / 100) / body.netWeightValue) * 100).toFixed(2)} / 100${body.netWeightUnit}`
          : `₹${(body.sellingPricePaise / 100 / body.netWeightValue).toFixed(2)} / ${body.netWeightUnit}`;

      const vRes = await client.query<{ id: string }>(
        `INSERT INTO product_variants
           (catalog_item_id, variant_sku, label, pack_quantity, net_weight_value, net_weight_unit,
            mrp_paise, selling_price_paise, prior_30d_lowest_paise, unit_price_display)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)
         RETURNING id`,
        [
          productId,
          variantSku,
          body.label,
          body.packQuantity,
          body.netWeightValue,
          body.netWeightUnit,
          Math.max(body.mrpPaise, body.sellingPricePaise),
          body.sellingPricePaise,
          Math.max(body.mrpPaise, body.sellingPricePaise),
          unitDisplay,
        ],
      );
      const variantId = vRes.rows[0]!.id;
      if (item.fulfillment_source === 'NIGHTBITE_STOCK') {
        await client.query(
          `INSERT INTO inventory_balances (warehouse_id, variant_id, quantity_on_hand, quantity_reserved, reorder_threshold)
           SELECT id, $1, $2, 0, 5 FROM warehouses LIMIT 1
           ON CONFLICT DO NOTHING`,
          [variantId, body.initialStockQty],
        );
      }
      return { created: true, variantId };
    });
  }

  @Patch('products/:productId')
  @Roles('super_admin', 'operations_manager', 'inventory_operator')
  async updateProduct(
    @Req() req: Request,
    @Param('productId') productId: string,
    @Body(new ZodValidationPipe(adminUpdateProductSchema))
    body: {
      name?: string;
      genericName?: string;
      packQuantity?: string;
      netWeightValue?: number;
      netWeightUnit?: string;
      dietaryType?: string;
      prepTimeMinutes?: number;
      imageUrl?: string;
      ingredientsText?: string;
      storageRequirements?: string;
      countryOfOrigin?: string;
      sellingPricePaise?: number;
      mrpPaise?: number;
      availableQty?: number | null;
      inStock?: boolean;
      publicationStatus?: string;
    },
  ) {
    return this.db.withTransaction(async (client) => {
      const existing = await client.query<{ id: string; mrp_paise: number; selling_price_paise: number; variant_id: string }>(
        `SELECT ci.id, pv.id AS variant_id, pv.mrp_paise, pv.selling_price_paise
         FROM catalog_items ci
         JOIN product_variants pv ON pv.catalog_item_id = ci.id AND pv.is_active = TRUE
         WHERE ci.id = $1 LIMIT 1`,
        [productId],
      );
      if (existing.rowCount === 0) {
        throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
      }
      const row = existing.rows[0]!;
      const nextMrp = body.mrpPaise ?? Number(row.mrp_paise);
      const nextPrice = body.sellingPricePaise ?? Number(row.selling_price_paise);
      if (nextPrice > nextMrp) {
        throw new BadRequestException({ code: 'INVALID_PRICE', message: 'Selling price cannot exceed MRP.' });
      }

      const nextPubStatus =
        body.publicationStatus ??
        (body.inStock === false
          ? 'OUT_OF_STOCK'
          : body.inStock === true
            ? 'PUBLISHED'
            : typeof body.availableQty === 'number'
              ? body.availableQty <= 0
                ? 'OUT_OF_STOCK'
                : 'PUBLISHED'
              : undefined);

      if (
        body.name ||
        body.genericName ||
        body.dietaryType ||
        body.prepTimeMinutes !== undefined ||
        body.ingredientsText ||
        body.storageRequirements ||
        body.countryOfOrigin ||
        nextPubStatus
      ) {
        await client.query(
          `UPDATE catalog_items
           SET name = COALESCE($2, name),
               generic_name = COALESCE($3, generic_name),
               dietary_type = COALESCE($4, dietary_type),
               prep_time_minutes = COALESCE($5, prep_time_minutes),
               ingredients_text = COALESCE($6, ingredients_text),
               storage_requirements = COALESCE($7, storage_requirements),
               country_of_origin = COALESCE($8, country_of_origin),
               publication_status = COALESCE($9, publication_status),
               updated_at = NOW()
           WHERE id = $1`,
          [
            productId,
            body.name ?? null,
            body.genericName ?? null,
            body.dietaryType ?? null,
            body.prepTimeMinutes ?? null,
            body.ingredientsText ?? null,
            body.storageRequirements ?? null,
            body.countryOfOrigin ?? null,
            nextPubStatus ?? null,
          ],
        );
      }

      if (
        body.sellingPricePaise !== undefined ||
        body.mrpPaise !== undefined ||
        body.packQuantity ||
        body.netWeightValue !== undefined ||
        body.netWeightUnit
      ) {
        await client.query(
          `UPDATE product_variants
           SET mrp_paise = $2,
               selling_price_paise = $3,
               pack_quantity = COALESCE($4, pack_quantity),
               net_weight_value = COALESCE($5, net_weight_value),
               net_weight_unit = COALESCE($6, net_weight_unit),
               updated_at = NOW()
           WHERE id = $1`,
          [row.variant_id, nextMrp, nextPrice, body.packQuantity ?? null, body.netWeightValue ?? null, body.netWeightUnit ?? null],
        );
      }

      if (body.imageUrl) {
        const imgUpdated = await client.query(
          `UPDATE product_images SET image_url = $2 WHERE catalog_item_id = $1 AND is_primary = TRUE`,
          [productId, body.imageUrl],
        );
        if (imgUpdated.rowCount === 0) {
          await client.query(
            `INSERT INTO product_images (catalog_item_id, image_url, alt_text, is_primary) VALUES ($1, $2, COALESCE($3, 'Product image'), TRUE)`,
            [productId, body.imageUrl, body.name ?? null],
          );
        }
      }

      if (typeof body.availableQty === 'number') {
        const safeSellableQty = Math.max(0, Math.trunc(body.availableQty));
        const invUpdated = await client.query(
          `UPDATE inventory_balances
           SET quantity_on_hand = quantity_reserved + $2,
               updated_at = NOW()
           WHERE variant_id = $1`,
          [row.variant_id, safeSellableQty],
        );
        if (invUpdated.rowCount === 0) {
          await client.query(
            `INSERT INTO inventory_balances (warehouse_id, variant_id, quantity_on_hand, quantity_reserved, reorder_threshold)
             SELECT id, $1, $2, 0, 5 FROM warehouses LIMIT 1
             ON CONFLICT (warehouse_id, variant_id)
             DO UPDATE SET quantity_on_hand = inventory_balances.quantity_reserved + EXCLUDED.quantity_on_hand, updated_at = NOW()`,
            [row.variant_id, safeSellableQty],
          );
        }
      }

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
         VALUES ($1, 'PRODUCT_UPDATED', 'catalog_item', $2, $3, $4::jsonb)`,
        [
          req.principal!.userId,
          productId,
          (req.headers['x-correlation-id'] as string) ?? 'none',
          JSON.stringify(body),
        ],
      );

      return { updated: true, productId };
    });
  }

  @Delete('products/:productId')
  @Roles('super_admin', 'operations_manager')
  async removeProduct(@Req() req: Request, @Param('productId') productId: string) {
    const res = await this.db.query(
      `UPDATE catalog_items SET publication_status = 'ARCHIVED', updated_at = NOW() WHERE id = $1 RETURNING id, sku`,
      [productId],
    );
    if (res.rowCount === 0) {
      throw new NotFoundException({ code: 'PRODUCT_NOT_FOUND', message: 'Product not found.' });
    }
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'PRODUCT_ARCHIVED', 'catalog_item', $2, $3, $4::jsonb)`,
      [
        req.principal!.userId,
        productId,
        (req.headers['x-correlation-id'] as string) ?? 'none',
        JSON.stringify({ sku: res.rows[0]!.sku }),
      ],
    );
    return { removed: true, productId };
  }

  @Get('settings')
  async getSettings() {
    const res = await this.db.query(
      `SELECT key, value_json AS "value", description, is_public AS "isPublic" FROM application_settings ORDER BY key ASC`,
    );
    return { settings: res.rows };
  }

  @Put('settings/:key')
  @Roles('super_admin')
  async updateSetting(@Req() req: Request, @Param('key') key: string, @Body() body: { value: Record<string, unknown> }) {
    await this.db.query(
      `INSERT INTO application_settings (key, value_json, description, is_public, updated_by, updated_at)
       VALUES ($1, $2::jsonb, $1, TRUE, $3, NOW())
       ON CONFLICT (key) DO UPDATE
       SET value_json = EXCLUDED.value_json, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [key, JSON.stringify(body.value), req.principal!.userId],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'SETTING_UPDATED', 'application_setting', $2, $3, $4::jsonb)`,
      [req.principal!.userId, key, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body.value)],
    );
    return { updated: true };
  }

  @Post('feature-flags/:key')
  @Roles('super_admin')
  async toggleFeatureFlag(@Req() req: Request, @Param('key') key: string, @Body() body: { enabled: boolean }) {
    await this.db.query(
      `UPDATE feature_flags SET enabled = $2, updated_by = $3, updated_at = NOW() WHERE key = $1`,
      [key, Boolean(body.enabled), req.principal!.userId],
    );
    return { updated: true };
  }

  @Get('analytics')
  async getAnalytics() {
    const [summaryRes, byHostelRes, bySourceRes] = await Promise.all([
      this.db.query(
        `SELECT
           COUNT(*)::int AS "totalOrders",
           COUNT(*) FILTER (WHERE order_status = 'DELIVERED')::int AS "completedOrders",
           COUNT(*) FILTER (WHERE order_status = 'CANCELLED')::int AS "cancelledOrders",
           COUNT(*) FILTER (WHERE order_status NOT IN ('DELIVERED', 'CANCELLED', 'FAILED_REFUNDED'))::int AS "activeOrders",
           COALESCE(SUM(total_payable_paise) FILTER (WHERE order_status <> 'CANCELLED'), 0)::bigint AS "gmvPaise",
           COALESCE(SUM(delivery_fee_paise) FILTER (WHERE order_status <> 'CANCELLED'), 0)::bigint AS "deliveryFeeRevenuePaise",
           COALESCE(AVG(total_payable_paise) FILTER (WHERE order_status <> 'CANCELLED'), 0)::bigint AS "avgOrderValuePaise"
         FROM orders`,
      ),
      this.db.query(
        `SELECT h.code AS "hostelCode", h.name AS "hostelName",
                COUNT(o.id)::int AS "orderCount",
                COALESCE(SUM(o.total_payable_paise) FILTER (WHERE o.order_status <> 'CANCELLED'), 0)::bigint AS "gmvPaise"
         FROM hostels h
         LEFT JOIN orders o ON o.hostel_id = h.id
         GROUP BY h.id, h.code, h.name
         ORDER BY "orderCount" DESC, h.code ASC`,
      ),
      this.db.query(
        `SELECT ci.tax_classification AS "taxClassification",
                COUNT(ci.id)::int AS "lineCount",
                COALESCE(SUM(ci.line_total_paise), 0)::bigint AS "grossPaise"
         FROM order_items ci
         JOIN orders o ON o.id = ci.order_id AND o.order_status <> 'CANCELLED'
         GROUP BY ci.tax_classification`,
      ),
    ]);
    return {
      analytics: {
        ...summaryRes.rows[0],
        byHostel: byHostelRes.rows,
        bySource: bySourceRes.rows,
      },
      isTestEnvironment: process.env.PAYMENT_MODE !== 'live',
    };
  }

  @Get('audit-logs')
  @Roles('security_admin', 'super_admin')
  async getAuditLogs() {
    const res = await this.db.query(
      `SELECT id, actor_id AS "actorId", actor_role AS "actorRole", action, resource_type AS "resourceType",
              resource_id AS "resourceId", correlation_id AS "correlationId", diff_json AS "diffJson", created_at AS "createdAt"
       FROM audit_logs ORDER BY created_at DESC LIMIT 100`,
    );
    return { auditLogs: res.rows };
  }

  @Get('store-settings')
  async getStoreSettings() {
    return { storeConfig: await loadStoreConfigSnapshot(this.db) };
  }

  @Put('store-settings/availability')
  @Roles('super_admin', 'campus_manager', 'operations_manager')
  async updateStoreAvailability(
    @Req() req: Request,
    @Body(new ZodValidationPipe(adminUpdateStoreAvailabilitySchema))
    body: ReturnType<typeof adminUpdateStoreAvailabilitySchema.parse>,
  ) {
    const payload = {
      availabilityMode: body.mode,
      manualReason: body.manualReason ?? '',
      timezone: 'Asia/Kolkata',
    };
    await this.db.query(
      `INSERT INTO application_settings (key, value_json, description, is_public, updated_by, updated_at)
       VALUES ('store.operations', $1::jsonb, 'Live store availability override mode (AUTO, MANUAL_OPEN, MANUAL_CLOSED)', TRUE, $2, NOW())
       ON CONFLICT (key) DO UPDATE
       SET value_json = EXCLUDED.value_json, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [JSON.stringify(payload), req.principal!.userId],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'STORE_AVAILABILITY_UPDATED', 'store_operations', 'store.operations', $2, $3::jsonb)`,
      [req.principal!.userId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(payload)],
    );
    return { updated: true, storeConfig: await loadStoreConfigSnapshot(this.db) };
  }

  @Put('store-settings/operating-hours')
  @Roles('super_admin', 'campus_manager', 'operations_manager')
  async updateWeeklyHours(
    @Req() req: Request,
    @Body(new ZodValidationPipe(adminUpdateWeeklyHoursSchema))
    body: ReturnType<typeof adminUpdateWeeklyHoursSchema.parse>,
  ) {
    const storeConfig = await this.db.withTransaction(async (client) => {
      const campusRes = await client.query<{ id: string }>(`SELECT id FROM campuses WHERE is_active = TRUE LIMIT 1`);
      const campusId = campusRes.rows[0]?.id;
      if (!campusId) {
        throw new BadRequestException({ code: 'NO_CAMPUS', message: 'No active campus configured.' });
      }
      for (const day of body.days) {
        if (day.opensAt === day.closesAt) {
          throw new BadRequestException({
            code: 'INVALID_OPERATING_HOURS',
            message: 'Opening time and closing time cannot be identical.',
          });
        }
        await client.query(
          `INSERT INTO operating_hours (campus_id, day_of_week, opens_at, closes_at, is_active)
           VALUES ($1, $2, $3::time, $4::time, $5)
           ON CONFLICT (campus_id, day_of_week) DO UPDATE
           SET opens_at = EXCLUDED.opens_at, closes_at = EXCLUDED.closes_at, is_active = EXCLUDED.is_active`,
          [campusId, day.dayOfWeek, `${day.opensAt}:00`, `${day.closesAt}:00`, day.isActive],
        );
      }
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
         VALUES ($1, 'OPERATING_HOURS_UPDATED', 'operating_hours', $2, $3, $4::jsonb)`,
        [req.principal!.userId, campusId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body.days)],
      );
      return loadStoreConfigSnapshot(client, campusId);
    });
    return { updated: true, storeConfig };
  }

  @Get('banners')
  async listAdminBanners() {
    const res = await this.db.query(
      `SELECT id, title, subtitle, cta_label AS "ctaLabel", cta_href AS "ctaHref",
              image_url AS "imageUrl", sort_order AS "sortOrder", is_active AS "isActive"
       FROM banners ORDER BY sort_order ASC, title ASC`,
    );
    return { banners: res.rows };
  }

  @Post('banners')
  @Roles('super_admin', 'operations_manager', 'campus_manager')
  async createBanner(
    @Req() req: Request,
    @Body(new ZodValidationPipe(adminBannerSchema)) body: ReturnType<typeof adminBannerSchema.parse>,
  ) {
    const campusRes = await this.db.query<{ id: string }>(`SELECT id FROM campuses WHERE is_active = TRUE LIMIT 1`);
    const campusId = campusRes.rows[0]?.id ?? null;
    const res = await this.db.query(
      `INSERT INTO banners (campus_id, title, subtitle, cta_label, cta_href, image_url, theme_variant, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, 'modern', $7, $8)
       RETURNING id, title, subtitle, cta_label AS "ctaLabel", cta_href AS "ctaHref", image_url AS "imageUrl", sort_order AS "sortOrder", is_active AS "isActive"`,
      [campusId, body.title, body.subtitle, body.ctaLabel, body.ctaHref, body.imageUrl, body.sortOrder, body.isActive],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'BANNER_CREATED', 'banner', $2, $3, $4::jsonb)`,
      [req.principal!.userId, res.rows[0]!.id, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body)],
    );
    return { created: true, banner: res.rows[0] };
  }

  @Patch('banners/:bannerId')
  @Roles('super_admin', 'operations_manager', 'campus_manager')
  async updateBanner(
    @Req() req: Request,
    @Param('bannerId') bannerId: string,
    @Body() body: { isActive?: boolean; title?: string; subtitle?: string; ctaLabel?: string; ctaHref?: string; imageUrl?: string; sortOrder?: number },
  ) {
    await this.db.query(
      `UPDATE banners
       SET is_active = COALESCE($2, is_active),
           title = COALESCE($3, title),
           subtitle = COALESCE($4, subtitle),
           cta_label = COALESCE($5, cta_label),
           cta_href = COALESCE($6, cta_href),
           image_url = COALESCE($7, image_url),
           sort_order = COALESCE($8, sort_order)
       WHERE id = $1`,
      [
        bannerId,
        body.isActive ?? null,
        body.title ?? null,
        body.subtitle ?? null,
        body.ctaLabel ?? null,
        body.ctaHref ?? null,
        body.imageUrl ?? null,
        body.sortOrder ?? null,
      ],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'BANNER_UPDATED', 'banner', $2, $3, $4::jsonb)`,
      [req.principal!.userId, bannerId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body)],
    );
    return { updated: true };
  }

  @Put('site-media')
  @Roles('super_admin', 'operations_manager', 'campus_manager')
  async updateSiteMedia(
    @Req() req: Request,
    @Body(new ZodValidationPipe(adminSiteMediaSchema)) body: ReturnType<typeof adminSiteMediaSchema.parse>,
  ) {
    await this.db.query(
      `INSERT INTO application_settings (key, value_json, description, is_public, updated_by, updated_at)
       VALUES ('site.media', $1::jsonb, 'Configurable brand logos, portal illustrations, and category photos', TRUE, $2, NOW())
       ON CONFLICT (key) DO UPDATE
       SET value_json = EXCLUDED.value_json, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [JSON.stringify(body), req.principal!.userId],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'SITE_MEDIA_UPDATED', 'site_media', 'site.media', $2, $3::jsonb)`,
      [req.principal!.userId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify({ updatedKeys: Object.keys(body) })],
    );
    return { updated: true, siteMedia: body };
  }

  @Delete('banners/:bannerId')
  @Roles('super_admin', 'operations_manager', 'campus_manager')
  async deleteBanner(@Req() req: Request, @Param('bannerId') bannerId: string) {
    await this.db.query(`DELETE FROM banners WHERE id = $1`, [bannerId]);
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'BANNER_DELETED', 'banner', $2, $3, '{}'::jsonb)`,
      [req.principal!.userId, bannerId, (req.headers['x-correlation-id'] as string) ?? 'none'],
    );
    return { removed: true };
  }

  @Get('categories')
  async listAdminCategories() {
    const res = await this.db.query(
      `SELECT c.id, c.slug, c.name, c.icon_name AS "iconName", c.sort_order AS "sortOrder", c.is_active AS "isActive",
              COUNT(ci.id) FILTER (WHERE ci.publication_status <> 'ARCHIVED')::int AS "productCount"
       FROM categories c
       LEFT JOIN catalog_items ci ON ci.category_id = c.id
       GROUP BY c.id
       ORDER BY c.sort_order ASC, c.name ASC`,
    );
    return { categories: res.rows };
  }

  @Post('categories')
  @Roles('super_admin', 'operations_manager', 'inventory_operator')
  async createCategory(
    @Req() req: Request,
    @Body(new ZodValidationPipe(adminCategorySchema)) body: ReturnType<typeof adminCategorySchema.parse>,
  ) {
    const res = await this.db.query(
      `INSERT INTO categories (slug, name, icon_name, sort_order, is_active)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name, icon_name = EXCLUDED.icon_name, sort_order = EXCLUDED.sort_order, is_active = EXCLUDED.is_active
       RETURNING id, slug, name, icon_name AS "iconName", sort_order AS "sortOrder", is_active AS "isActive"`,
      [body.slug, body.name, body.iconName ?? 'tag', body.sortOrder, body.isActive],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'CATEGORY_SAVED', 'category', $2, $3, $4::jsonb)`,
      [req.principal!.userId, res.rows[0]!.id, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body)],
    );
    return { created: true, category: res.rows[0] };
  }

  @Patch('categories/:categoryId')
  @Roles('super_admin', 'operations_manager', 'inventory_operator')
  async updateCategory(
    @Req() req: Request,
    @Param('categoryId') categoryId: string,
    @Body() body: { isActive?: boolean; name?: string; sortOrder?: number },
  ) {
    await this.db.query(
      `UPDATE categories SET is_active = COALESCE($2, is_active), name = COALESCE($3, name), sort_order = COALESCE($4, sort_order) WHERE id = $1`,
      [categoryId, body.isActive ?? null, body.name ?? null, body.sortOrder ?? null],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'CATEGORY_UPDATED', 'category', $2, $3, $4::jsonb)`,
      [req.principal!.userId, categoryId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body)],
    );
    return { updated: true };
  }

  @Delete('categories/:categoryId')
  @Roles('super_admin', 'operations_manager')
  async deleteCategory(@Req() req: Request, @Param('categoryId') categoryId: string) {
    const inUse = await this.db.query<{ cnt: string }>(`SELECT COUNT(*) AS cnt FROM catalog_items WHERE category_id = $1 AND publication_status <> 'ARCHIVED'`, [categoryId]);
    if (Number(inUse.rows[0]?.cnt ?? 0) > 0) {
      await this.db.query(`UPDATE categories SET is_active = FALSE WHERE id = $1`, [categoryId]);
    } else {
      await this.db.query(`DELETE FROM categories WHERE id = $1`, [categoryId]);
    }
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'CATEGORY_REMOVED', 'category', $2, $3, '{}'::jsonb)`,
      [req.principal!.userId, categoryId, (req.headers['x-correlation-id'] as string) ?? 'none'],
    );
    return { removed: true };
  }

  @Get('coupons')
  async listAdminCoupons() {
    const res = await this.db.query(
      `SELECT id, code, discount_type AS "discountType", discount_value AS "discountValue",
              max_discount_paise AS "maxDiscountPaise", min_order_paise AS "minOrderPaise",
              first_order_only AS "firstOrderOnly", max_redemptions_total AS "maxRedemptionsTotal",
              starts_at AS "startsAt", ends_at AS "endsAt", is_active AS "isActive"
       FROM coupons ORDER BY is_active DESC, code ASC`,
    );
    return { coupons: res.rows };
  }

  @Post('coupons')
  @Roles('super_admin', 'operations_manager')
  async createCoupon(
    @Req() req: Request,
    @Body(new ZodValidationPipe(adminCouponSchema)) body: ReturnType<typeof adminCouponSchema.parse>,
  ) {
    const res = await this.db.query(
      `INSERT INTO coupons (code, discount_type, discount_value, max_discount_paise, min_order_paise, first_order_only, max_redemptions_total, starts_at, ends_at, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NOW(), NOW() + make_interval(days => $8), $9)
       ON CONFLICT (code) DO UPDATE
       SET discount_type = EXCLUDED.discount_type, discount_value = EXCLUDED.discount_value,
           max_discount_paise = EXCLUDED.max_discount_paise, min_order_paise = EXCLUDED.min_order_paise,
           first_order_only = EXCLUDED.first_order_only, max_redemptions_total = EXCLUDED.max_redemptions_total,
           ends_at = EXCLUDED.ends_at, is_active = EXCLUDED.is_active
       RETURNING id, code, discount_type AS "discountType", discount_value AS "discountValue",
                 max_discount_paise AS "maxDiscountPaise", min_order_paise AS "minOrderPaise",
                 first_order_only AS "firstOrderOnly", max_redemptions_total AS "maxRedemptionsTotal",
                 starts_at AS "startsAt", ends_at AS "endsAt", is_active AS "isActive"`,
      [
        body.code,
        body.discountType,
        body.discountValue,
        body.maxDiscountPaise ?? null,
        body.minOrderPaise,
        body.firstOrderOnly,
        body.maxRedemptionsTotal ?? null,
        body.daysValid,
        body.isActive,
      ],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'COUPON_SAVED', 'coupon', $2, $3, $4::jsonb)`,
      [req.principal!.userId, res.rows[0]!.id, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body)],
    );
    return { created: true, coupon: res.rows[0] };
  }

  @Patch('coupons/:couponId')
  @Roles('super_admin', 'operations_manager')
  async updateCoupon(
    @Req() req: Request,
    @Param('couponId') couponId: string,
    @Body() body: { isActive: boolean },
  ) {
    await this.db.query(`UPDATE coupons SET is_active = $2 WHERE id = $1`, [couponId, Boolean(body.isActive)]);
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'COUPON_TOGGLED', 'coupon', $2, $3, $4::jsonb)`,
      [req.principal!.userId, couponId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body)],
    );
    return { updated: true };
  }

  @Delete('coupons/:couponId')
  @Roles('super_admin', 'operations_manager')
  async deleteCoupon(@Req() req: Request, @Param('couponId') couponId: string) {
    await this.db.query(`DELETE FROM coupons WHERE id = $1`, [couponId]);
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'COUPON_DELETED', 'coupon', $2, $3, '{}'::jsonb)`,
      [req.principal!.userId, couponId, (req.headers['x-correlation-id'] as string) ?? 'none'],
    );
    return { removed: true };
  }

  @Get('riders')
  async listRiders() {
    const res = await this.db.query(
      `SELECT r.id,
              COALESCE(r.display_name, p.full_name, 'Campus Rider') AS "displayName",
              COALESCE(r.phone, p.phone_e164, '') AS phone,
              r.username,
              r.staff_code AS "staffCode",
              (r.passcode_hash IS NOT NULL) AS "hasPasscode",
              r.vehicle_type AS "vehicleType",
              COALESCE(r.assigned_hostel_code, 'ALL') AS "assignedHostelCode",
              r.is_active AS "isActive",
              COALESCE(ra.is_online, FALSE) AS "isOnline",
              COALESCE(ra.active_deliveries_count, 0)::int AS "activeDeliveriesCount"
       FROM riders r
       LEFT JOIN profiles p ON p.id = r.user_id
       LEFT JOIN rider_availability ra ON ra.rider_id = r.id
       ORDER BY r.is_active DESC, "displayName" ASC`,
    );
    return { riders: res.rows };
  }

  @Post('riders')
  @Roles('super_admin', 'operations_manager', 'campus_manager')
  async createRider(
    @Req() req: Request,
    @Body(new ZodValidationPipe(adminRiderSchema)) body: ReturnType<typeof adminRiderSchema.parse>,
  ) {
    return this.db.withTransaction(async (client) => {
      const campusRes = await client.query<{ id: string }>(`SELECT id FROM campuses WHERE is_active = TRUE LIMIT 1`);
      const campusId = campusRes.rows[0]?.id;
      if (!campusId) {
        throw new BadRequestException({ code: 'NO_CAMPUS', message: 'No active campus configured.' });
      }
      const hostelUpper = body.assignedHostelCode.toUpperCase();
      const hostelSlug = hostelUpper.toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
      const nameSlug = body.displayName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 12) || 'runner';
      const username = (body.username?.trim().toLowerCase() || `${hostelSlug}.${nameSlug}.${randomInt(10, 99)}`).slice(0, 40);
      const staffCode = (body.staffCode?.trim().toUpperCase() || `NB-${hostelUpper.replace(/[^A-Z0-9]/g, '')}-${randomInt(100, 999)}`).slice(0, 32);
      const passcodeHash = body.passcode ? hashPasscode(body.passcode) : null;

      const existingHandle = await client.query<{ id: string }>(
        `SELECT id FROM riders WHERE LOWER(username) = LOWER($1) OR UPPER(staff_code) = UPPER($2) LIMIT 1`,
        [username, staffCode],
      );
      if (existingHandle.rowCount! > 0) {
        throw new ConflictException({ code: 'RIDER_USERNAME_TAKEN', message: `Username "${username}" is already assigned to another rider.` });
      }

      const rRes = await client.query<{ id: string }>(
        `INSERT INTO riders (campus_id, vehicle_type, is_active, display_name, phone, assigned_hostel_code, username, staff_code, passcode_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id`,
        [campusId, body.vehicleType, body.isActive, body.displayName, body.phone, hostelUpper, username, staffCode, passcodeHash],
      );
      const riderId = rRes.rows[0]!.id;
      await client.query(
        `INSERT INTO rider_availability (rider_id, is_online, active_deliveries_count)
         VALUES ($1, $2, 0)
         ON CONFLICT (rider_id) DO UPDATE SET is_online = EXCLUDED.is_online`,
        [riderId, body.isOnline],
      );
      const safeAuditDiff = {
        displayName: body.displayName,
        phone: body.phone,
        username,
        staffCode,
        assignedHostelCode: hostelUpper,
        vehicleType: body.vehicleType,
        hasPasscode: Boolean(passcodeHash),
      };
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
         VALUES ($1, 'RIDER_CREATED', 'rider', $2, $3, $4::jsonb)`,
        [req.principal!.userId, riderId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(safeAuditDiff)],
      );
      return {
        created: true,
        rider: {
          id: riderId,
          displayName: body.displayName,
          phone: body.phone,
          username,
          staffCode,
          hasPasscode: Boolean(passcodeHash),
          vehicleType: body.vehicleType,
          assignedHostelCode: hostelUpper,
          isActive: body.isActive,
          isOnline: body.isOnline,
          activeDeliveriesCount: 0,
        },
      };
    });
  }

  @Patch('riders/:riderId')
  @Roles('super_admin', 'operations_manager', 'campus_manager')
  async updateRider(
    @Req() req: Request,
    @Param('riderId') riderId: string,
    @Body()
    body: {
      isActive?: boolean;
      isOnline?: boolean;
      assignedHostelCode?: string;
      vehicleType?: 'ON_FOOT' | 'BICYCLE' | 'SCOOTER';
      username?: string;
      passcode?: string;
    },
  ) {
    const cleanUsername = body.username?.trim().toLowerCase() ?? null;
    if (cleanUsername) {
      const conflict = await this.db.query<{ id: string }>(
        `SELECT id FROM riders WHERE LOWER(username) = LOWER($1) AND id <> $2 LIMIT 1`,
        [cleanUsername, riderId],
      );
      if (conflict.rowCount! > 0) {
        throw new ConflictException({ code: 'RIDER_USERNAME_TAKEN', message: `Username "${cleanUsername}" is already in use.` });
      }
    }
    const cleanPasscode = body.passcode?.trim() ?? '';
    if (cleanPasscode && cleanPasscode.length < 6) {
      throw new BadRequestException({ code: 'PASSCODE_TOO_SHORT', message: 'Rider passcode must be at least 6 characters.' });
    }
    const newHash = cleanPasscode ? hashPasscode(cleanPasscode) : null;

    await this.db.query(
      `UPDATE riders
       SET is_active = COALESCE($2, is_active),
           assigned_hostel_code = COALESCE($3, assigned_hostel_code),
           vehicle_type = COALESCE($4, vehicle_type),
           username = COALESCE($5, username),
           passcode_hash = COALESCE($6, passcode_hash)
       WHERE id = $1`,
      [riderId, body.isActive ?? null, body.assignedHostelCode?.toUpperCase() ?? null, body.vehicleType ?? null, cleanUsername, newHash],
    );
    if (body.isOnline !== undefined) {
      await this.db.query(
        `INSERT INTO rider_availability (rider_id, is_online, active_deliveries_count, updated_at)
         VALUES ($1, $2, 0, NOW())
         ON CONFLICT (rider_id) DO UPDATE SET is_online = EXCLUDED.is_online, updated_at = NOW()`,
        [riderId, body.isOnline],
      );
    }
    const safePatch = {
      isActive: body.isActive,
      isOnline: body.isOnline,
      assignedHostelCode: body.assignedHostelCode?.toUpperCase(),
      vehicleType: body.vehicleType,
      username: cleanUsername ?? undefined,
      passcodeReset: Boolean(newHash),
    };
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'RIDER_UPDATED', 'rider', $2, $3, $4::jsonb)`,
      [req.principal!.userId, riderId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(safePatch)],
    );
    return { updated: true, hasPasscode: newHash ? true : undefined };
  }

  @Post('emergency-suspension')
  @Roles('super_admin', 'campus_manager')
  async toggleEmergencySuspension(
    @Req() req: Request,
    @Body() body: { campusId: string; suspended: boolean; reason: string },
  ) {
    await this.db.query(
      `UPDATE campuses SET emergency_suspended = $2, suspension_reason = $3 WHERE id = $1`,
      [body.campusId, Boolean(body.suspended), String(body.reason ?? 'Operator action').slice(0, 200)],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'CAMPUS_EMERGENCY_SUSPENSION', 'campus', $2, $3, $4::jsonb)`,
      [
        req.principal!.userId,
        body.campusId,
        (req.headers['x-correlation-id'] as string) ?? 'none',
        JSON.stringify({ suspended: body.suspended, reason: body.reason }),
      ],
    );
    return { updated: true };
  }

  @Get('hostels')
  async listAdminHostels() {
    const res = await this.db.query(
      `SELECT h.id AS "hostelId", h.code AS "hostelCode", h.name AS "hostelName",
              h.is_pilot AS "isPilot",
              h.is_serviceable AS "isServiceable", h.room_delivery_authorized AS "roomDeliveryAuthorized",
              dl.id AS "deliveryLocationId",
              COALESCE(dl.label, h.code || ' Room & Lobby Delivery') AS "locationLabel",
              COALESCE(dl.handover_instructions, 'Deliver to selected block & room with 6-digit OTP.') AS "handoverInstructions",
              COALESCE(sz.delivery_fee_paise, 1500)::int AS "deliveryFeePaise",
              COALESCE(sz.min_order_paise, 7900)::int AS "minOrderPaise",
              COALESCE(sz.estimated_delivery_min_minutes, 12)::int AS "estimatedMinutesMin",
              COALESCE(sz.estimated_delivery_max_minutes, 22)::int AS "estimatedMinutesMax",
              COALESCE((
                SELECT json_agg(json_build_object('id', hb.id, 'code', hb.code, 'name', hb.name, 'isActive', hb.is_active) ORDER BY hb.code)
                FROM hostel_blocks hb WHERE hb.hostel_id = h.id
              ), '[]'::json) AS blocks
       FROM hostels h
       LEFT JOIN LATERAL (
         SELECT d.id, d.label, d.handover_instructions, d.service_zone_id
         FROM delivery_locations d
         WHERE d.hostel_id = h.id AND d.is_approved = TRUE AND d.is_active = TRUE
         ORDER BY d.created_at ASC
         LIMIT 1
       ) dl ON TRUE
       LEFT JOIN service_zones sz ON sz.id = dl.service_zone_id
       ORDER BY h.code ASC`,
    );
    return { hostels: res.rows };
  }

  @Post('hostels')
  @Roles('super_admin', 'campus_manager', 'operations_manager')
  async createHostel(
    @Req() req: Request,
    @Body(new ZodValidationPipe(adminCreateHostelSchema))
    body: {
      hostelCode: string;
      hostelName: string;
      locationLabel?: string;
      blocks: string[];
      deliveryFeePaise: number;
      minOrderPaise: number;
      estimatedMinutesMin: number;
      estimatedMinutesMax: number;
      roomDeliveryAuthorized: boolean;
    },
  ) {
    return this.db.withTransaction(async (client) => {
      const campusRes = await client.query<{ id: string }>(`SELECT id FROM campuses WHERE is_active = TRUE LIMIT 1`);
      const campusId = campusRes.rows[0]?.id;
      if (!campusId) {
        throw new BadRequestException({ code: 'NO_CAMPUS', message: 'No active campus configured.' });
      }
      const code = body.hostelCode.toUpperCase();
      const hostelRes = await client.query<{ id: string }>(
        `INSERT INTO hostels (campus_id, code, name, is_pilot, is_serviceable, room_delivery_authorized)
         VALUES ($1, $2, $3, FALSE, TRUE, $4)
         RETURNING id`,
        [campusId, code, body.hostelName, body.roomDeliveryAuthorized],
      );
      const hostelId = hostelRes.rows[0]!.id;

      for (const blk of body.blocks) {
        const cleanCode = blk.trim().toUpperCase();
        if (!cleanCode) continue;
        await client.query(
          `INSERT INTO hostel_blocks (hostel_id, code, name, is_active) VALUES ($1, $2, $3, TRUE) ON CONFLICT DO NOTHING`,
          [hostelId, cleanCode, `Block ${cleanCode}`],
        );
      }

      const zoneRes = await client.query<{ id: string }>(
        `INSERT INTO service_zones (campus_id, code, name, delivery_fee_paise, min_order_paise, estimated_delivery_min_minutes, estimated_delivery_max_minutes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         ON CONFLICT (campus_id, code) DO UPDATE SET delivery_fee_paise = EXCLUDED.delivery_fee_paise
         RETURNING id`,
        [
          campusId,
          `${code}-ZONE`,
          `${body.hostelName} Zone`,
          body.deliveryFeePaise,
          body.minOrderPaise,
          body.estimatedMinutesMin,
          body.estimatedMinutesMax,
        ],
      );

      await client.query(
        `INSERT INTO delivery_locations (campus_id, hostel_id, service_zone_id, location_type, label, handover_instructions, is_approved, is_active)
         VALUES ($1, $2, $3, 'APPROVED_BLOCK_LOBBY', $4, $5, TRUE, TRUE)`,
        [
          campusId,
          hostelId,
          zoneRes.rows[0]!.id,
          body.locationLabel ?? `${code} Hostel Room & Lobby Delivery`,
          `Deliver to ${code} student block/room with 6-digit NIGHTBITE OTP verification.`,
        ],
      );

      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
         VALUES ($1, 'HOSTEL_CREATED', 'hostel', $2, $3, $4::jsonb)`,
        [
          req.principal!.userId,
          hostelId,
          (req.headers['x-correlation-id'] as string) ?? 'none',
          JSON.stringify({ code, blocks: body.blocks }),
        ],
      );

      return { created: true, hostelId, hostelCode: code };
    });
  }

  @Patch('hostels/:hostelId')
  @Roles('super_admin', 'campus_manager', 'operations_manager')
  async updateHostel(
    @Req() req: Request,
    @Param('hostelId') hostelId: string,
    @Body() body: { isServiceable?: boolean; roomDeliveryAuthorized?: boolean },
  ) {
    await this.db.query(
      `UPDATE hostels
       SET is_serviceable = COALESCE($2, is_serviceable),
           room_delivery_authorized = COALESCE($3, room_delivery_authorized),
           updated_at = NOW()
       WHERE id = $1`,
      [hostelId, body.isServiceable ?? null, body.roomDeliveryAuthorized ?? null],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'HOSTEL_UPDATED', 'hostel', $2, $3, $4::jsonb)`,
      [req.principal!.userId, hostelId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body)],
    );
    return { updated: true };
  }

  @Post('hostels/:hostelId/blocks')
  @Roles('super_admin', 'campus_manager', 'operations_manager')
  async addHostelBlock(
    @Param('hostelId') hostelId: string,
    @Body(new ZodValidationPipe(adminManageBlockSchema)) body: { code: string; name: string; isActive: boolean },
  ) {
    const res = await this.db.query<{ id: string }>(
      `INSERT INTO hostel_blocks (hostel_id, code, name, is_active)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (hostel_id, code) DO UPDATE SET name = EXCLUDED.name, is_active = EXCLUDED.is_active
       RETURNING id`,
      [hostelId, body.code.toUpperCase(), body.name, body.isActive],
    );
    return { added: true, blockId: res.rows[0]!.id };
  }

  @Patch('hostels/:hostelId/blocks/:blockId')
  @Roles('super_admin', 'campus_manager', 'operations_manager')
  async toggleBlock(
    @Param('hostelId') hostelId: string,
    @Param('blockId') blockId: string,
    @Body() body: { isActive: boolean },
  ) {
    await this.db.query(`UPDATE hostel_blocks SET is_active = $3 WHERE id = $2 AND hostel_id = $1`, [
      hostelId,
      blockId,
      Boolean(body.isActive),
    ]);
    return { updated: true };
  }

  @Delete('hostels/:hostelId/blocks/:blockId')
  @Roles('super_admin', 'campus_manager')
  async removeBlock(@Param('hostelId') hostelId: string, @Param('blockId') blockId: string) {
    await this.db.query(`DELETE FROM hostel_blocks WHERE id = $2 AND hostel_id = $1`, [hostelId, blockId]);
    return { removed: true };
  }

  @Get('orders')
  @Roles('super_admin', 'operations_manager', 'campus_manager', 'support_agent')
  async listOrdersByHostel(@Query('hostelCode') hostelCode?: string) {
    const res = await this.db.query(
      `SELECT o.id AS "orderId", o.order_number AS "orderNumber", o.order_status AS "status",
              o.payment_status AS "paymentStatus", o.subtotal_paise AS "subtotalPaise",
              o.discount_paise AS "discountPaise", o.delivery_fee_paise AS "deliveryFeePaise",
              o.total_payable_paise AS "totalPayablePaise",
              o.customer_note AS "customerNote", o.created_at AS "createdAt",
              h.id AS "hostelId", h.code AS "hostelCode", h.name AS "hostelName",
              dl.label AS "deliveryLabel",
              p.full_name AS "customerName", p.email AS "customerEmail",
              d.delivery_status AS "deliveryStatus",
              d.rider_id AS "assignedRiderId",
              COALESCE(rd.display_name, rp.full_name) AS "assignedRiderName",
              COALESCE(rd.phone, rp.phone_e164) AS "assignedRiderPhone",
              COALESCE((
                SELECT json_agg(json_build_object(
                  'title', oi.item_name_snapshot,
                  'quantity', oi.quantity,
                  'unitPricePaise', oi.unit_price_paise,
                  'taxClassification', oi.tax_classification,
                  'fulfillmentSource', COALESCE(ci.fulfillment_source, CASE WHEN oi.tax_classification = 'ECO_SEC_9_5_RESTAURANT' THEN 'CANTEEN_FRESH' ELSE 'NIGHTBITE_STOCK' END)
                ))
                FROM order_items oi
                LEFT JOIN product_variants pv ON pv.id = oi.variant_id
                LEFT JOIN catalog_items ci ON ci.id = pv.catalog_item_id
                WHERE oi.order_id = o.id
              ), '[]'::json) AS items
       FROM orders o
       JOIN hostels h ON h.id = o.hostel_id
       JOIN delivery_locations dl ON dl.id = o.delivery_location_id
       JOIN profiles p ON p.id = o.customer_id
       LEFT JOIN deliveries d ON d.order_id = o.id
       LEFT JOIN riders rd ON rd.id = d.rider_id
       LEFT JOIN profiles rp ON rp.id = rd.user_id
       WHERE ($1::text IS NULL OR h.code = $1)
       ORDER BY o.created_at DESC
       LIMIT 200`,
      [hostelCode?.trim() || null],
    );
    return { orders: res.rows };
  }

  @Post('orders/:orderId/assign-rider')
  @Roles('super_admin', 'operations_manager', 'campus_manager')
  async assignRiderToOrder(
    @Req() req: Request,
    @Param('orderId') orderIdParam: string,
    @Body() body: { riderIdentifier?: string; productSku?: string; note?: string },
  ) {
    const cleanOrderKey = orderIdParam.trim();
    const cleanRiderKey = String(body.riderIdentifier ?? '').trim();
    if (!cleanRiderKey) {
      throw new BadRequestException({ code: 'RIDER_REQUIRED', message: 'Delivery rider ID, name, or phone is required.' });
    }

    return this.db.withTransaction(async (client) => {
      const ordRes = await client.query<{ id: string; delivery_location_id: string; delivery_fee_paise: string }>(
        `SELECT id, delivery_location_id, delivery_fee_paise
         FROM orders
         WHERE id::text = $1 OR UPPER(order_number) = UPPER($1)
         LIMIT 1`,
        [cleanOrderKey],
      );
      if (ordRes.rowCount === 0) {
        throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: `Order "${cleanOrderKey}" not found.` });
      }
      const order = ordRes.rows[0]!;

      const riderRes = await client.query<{ id: string; display_name: string | null }>(
        `SELECT r.id, COALESCE(r.display_name, p.full_name, 'Campus Rider') AS display_name
         FROM riders r
         LEFT JOIN profiles p ON p.id = r.user_id
         WHERE r.is_active = TRUE
           AND (
             r.id::text = $1
             OR (r.username IS NOT NULL AND LOWER(r.username) = LOWER($1))
             OR (r.staff_code IS NOT NULL AND UPPER(r.staff_code) = UPPER($1))
             OR LOWER(COALESCE(r.display_name, p.full_name, '')) = LOWER($1)
             OR COALESCE(r.phone, p.phone_e164, '') = $1
           )
         LIMIT 1`,
        [cleanRiderKey],
      );
      if (riderRes.rowCount === 0) {
        throw new NotFoundException({ code: 'RIDER_NOT_FOUND', message: `Active rider "${cleanRiderKey}" not found.` });
      }
      const rider = riderRes.rows[0]!;
      const riderName = rider.display_name || 'Campus Rider';

      const delRes = await client.query<{ id: string }>(
        `INSERT INTO deliveries (order_id, rider_id, delivery_location_id, delivery_status, rider_payout_paise, assigned_at)
         VALUES ($1, $2, $3, 'ASSIGNED', $4, NOW())
         ON CONFLICT (order_id) DO UPDATE
         SET rider_id = EXCLUDED.rider_id,
             delivery_status = CASE WHEN deliveries.delivery_status = 'DELIVERED' THEN 'DELIVERED' ELSE 'ASSIGNED' END,
             assigned_at = COALESCE(deliveries.assigned_at, NOW()),
             updated_at = NOW()
         RETURNING id`,
        [order.id, rider.id, order.delivery_location_id, Math.max(1500, Number(order.delivery_fee_paise ?? 1500))],
      );
      const deliveryId = delRes.rows[0]!.id;

      await client.query(
        `INSERT INTO delivery_events (delivery_id, event_type, notes, created_by)
         VALUES ($1, 'RIDER_ASSIGNED', $2, $3)`,
        [
          deliveryId,
          [body.productSku ? `SKU: ${body.productSku}` : '', body.note ? `Note: ${body.note}` : '']
            .filter(Boolean)
            .join(' · ') || `Assigned to ${riderName}`,
          req.principal!.userId,
        ],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
         VALUES ($1, 'ORDER_RIDER_ASSIGNED', 'order', $2, $3, $4::jsonb)`,
        [
          req.principal!.userId,
          order.id,
          (req.headers['x-correlation-id'] as string) ?? 'none',
          JSON.stringify({ riderId: rider.id, riderName, note: body.note ?? '' }),
        ],
      );
      return { assigned: true, orderId: order.id, riderId: rider.id, riderName, deliveryStatus: 'ASSIGNED' };
    });
  }

  @Patch('orders/:orderId/payment')
  @Roles('super_admin', 'operations_manager', 'campus_manager', 'finance_manager')
  async updateOrderPaymentStatus(
    @Req() req: Request,
    @Param('orderId') orderId: string,
    @Body() body: { paymentStatus: 'CAPTURED' | 'AUTHORIZED' | 'REFUNDED' },
  ) {
    const allowed = new Set(['CAPTURED', 'AUTHORIZED', 'REFUNDED']);
    if (!allowed.has(body.paymentStatus)) {
      throw new BadRequestException({ code: 'INVALID_PAYMENT_STATUS', message: 'Unsupported payment status.' });
    }
    const upd = await this.db.query(
      `UPDATE orders SET payment_status = $2, updated_at = NOW() WHERE id = $1 RETURNING id`,
      [orderId, body.paymentStatus],
    );
    if (upd.rowCount === 0) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id, diff_json)
       VALUES ($1, 'ORDER_PAYMENT_UPDATED', 'order', $2, $3, $4::jsonb)`,
      [req.principal!.userId, orderId, (req.headers['x-correlation-id'] as string) ?? 'none', JSON.stringify(body)],
    );
    return { updated: true, orderId, paymentStatus: body.paymentStatus };
  }

  @Patch('orders/:orderId/status')
  @Roles('super_admin', 'operations_manager', 'campus_manager')
  async updateOrderStatus(
    @Req() req: Request,
    @Param('orderId') orderId: string,
    @Body() body: { status: string; reason?: string },
  ) {
    const allowed = new Set([
      'CONFIRMED',
      'IN_PREPARATION',
      'READY_FOR_PICKUP',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
      'CANCELLED',
    ]);
    if (!allowed.has(body.status)) {
      throw new BadRequestException({ code: 'INVALID_STATUS', message: 'Unsupported order status.' });
    }
    const existing = await this.db.query<{ order_status: string }>(
      `SELECT order_status FROM orders WHERE id = $1`,
      [orderId],
    );
    if (existing.rowCount === 0) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    const prevStatus = existing.rows[0]!.order_status;
    await this.db.query(
      `UPDATE orders
       SET order_status = $2,
           delivered_at = CASE WHEN $2 = 'DELIVERED' THEN NOW() ELSE delivered_at END,
           cancelled_at = CASE WHEN $2 = 'CANCELLED' THEN NOW() ELSE cancelled_at END,
           updated_at = NOW()
       WHERE id = $1`,
      [orderId, body.status],
    );
    if (body.status === 'OUT_FOR_DELIVERY' || body.status === 'DELIVERED') {
      await this.db.query(
        `UPDATE deliveries
         SET delivery_status = $2,
             delivered_at = CASE WHEN $2 = 'DELIVERED' THEN NOW() ELSE delivered_at END,
             updated_at = NOW()
         WHERE order_id = $1`,
        [orderId, body.status],
      );
    }
    await this.db.query(
      `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, reason)
       VALUES ($1, $2, $3, $4, $5)`,
      [orderId, prevStatus, body.status, req.principal!.userId, body.reason ?? 'Admin dispatch update'],
    );
    return { updated: true, orderId, status: body.status };
  }

  @Get('support-tickets')
  @Roles('super_admin', 'operations_manager', 'support_agent', 'security_admin')
  async listSupportTickets() {
    const res = await this.db.query(
      `SELECT st.id, st.ticket_number AS "ticketNumber", st.category, st.subject, st.status, st.priority,
              st.created_at AS "createdAt", p.full_name AS "customerName", p.email AS "customerEmail",
              COALESCE(p.email, 'Verified Resident') AS "hostelLabel",
              o.order_number AS "orderNumber",
              COALESCE((SELECT sm.body FROM support_messages sm WHERE sm.ticket_id = st.id ORDER BY sm.created_at ASC LIMIT 1), '') AS message
       FROM support_tickets st
       JOIN profiles p ON p.id = st.user_id
       LEFT JOIN orders o ON o.id = st.order_id
       ORDER BY st.created_at DESC LIMIT 100`,
    );
    return { tickets: res.rows };
  }

  @Patch('support-tickets/:ticketId')
  @Roles('super_admin', 'operations_manager', 'support_agent')
  async updateSupportTicket(
    @Param('ticketId') ticketId: string,
    @Body() body: { status: 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED' },
  ) {
    await this.db.query(`UPDATE support_tickets SET status = $2, updated_at = NOW() WHERE id = $1`, [
      ticketId,
      body.status,
    ]);
    return { updated: true };
  }
}

@Module({ controllers: [AdminController] })
export class AdminModule {}
