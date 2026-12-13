import {
  BadRequestException,
  Body,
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
import {
  adminCreateHostelSchema,
  adminCreateProductSchema,
  adminManageBlockSchema,
  adminUpdateProductSchema,
} from '@nightbite/validation';
import { DatabaseService } from '../../common/db/database.module.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { Roles, RolesGuard } from '../../common/guards/roles.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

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
        (body.inStock === false ? 'OUT_OF_STOCK' : body.inStock === true ? 'PUBLISHED' : undefined);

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
        await client.query(
          `UPDATE product_images SET image_url = $2 WHERE catalog_item_id = $1 AND is_primary = TRUE`,
          [productId, body.imageUrl],
        );
      }

      if (typeof body.availableQty === 'number') {
        await client.query(
          `UPDATE inventory_balances SET quantity_on_hand = $2 WHERE variant_id = $1`,
          [row.variant_id, body.availableQty],
        );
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
    const res = await this.db.query(
      `SELECT
         COUNT(*)::int AS "totalOrders",
         COUNT(*) FILTER (WHERE order_status = 'DELIVERED')::int AS "completedOrders",
         COUNT(*) FILTER (WHERE order_status = 'CANCELLED')::int AS "cancelledOrders",
         COALESCE(AVG(total_payable_paise) FILTER (WHERE payment_status = 'CAPTURED'), 0)::bigint AS "avgOrderValuePaise"
       FROM orders`,
    );
    return { analytics: res.rows[0], isTestEnvironment: process.env.PAYMENT_MODE !== 'live' };
  }

  @Get('audit-logs')
  @Roles('security_admin', 'super_admin')
  async getAuditLogs() {
    const res = await this.db.query(
      `SELECT id, actor_id AS "actorId", actor_role AS "actorRole", action, resource_type AS "resourceType",
              resource_id AS "resourceId", correlation_id AS "correlationId", created_at AS "createdAt"
       FROM audit_logs ORDER BY created_at DESC LIMIT 100`,
    );
    return { auditLogs: res.rows };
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
              h.is_serviceable AS "isServiceable", h.room_delivery_authorized AS "roomDeliveryAuthorized",
              COALESCE((
                SELECT json_agg(json_build_object('id', hb.id, 'code', hb.code, 'name', hb.name, 'isActive', hb.is_active) ORDER BY hb.code)
                FROM hostel_blocks hb WHERE hb.hostel_id = h.id
              ), '[]'::json) AS blocks
       FROM hostels h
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
              o.payment_status AS "paymentStatus", o.total_payable_paise AS "totalPayablePaise",
              o.customer_note AS "customerNote", o.created_at AS "createdAt",
              h.code AS "hostelCode", h.name AS "hostelName",
              dl.label AS "deliveryLabel",
              p.full_name AS "customerName", p.email AS "customerEmail",
              COALESCE((
                SELECT json_agg(json_build_object(
                  'title', oi.item_name_snapshot,
                  'quantity', oi.quantity,
                  'unitPricePaise', oi.unit_price_paise,
                  'taxClassification', oi.tax_classification
                ))
                FROM order_items oi WHERE oi.order_id = o.id
              ), '[]'::json) AS items
       FROM orders o
       JOIN hostels h ON h.id = o.hostel_id
       JOIN delivery_locations dl ON dl.id = o.delivery_location_id
       JOIN profiles p ON p.id = o.customer_id
       WHERE ($1::text IS NULL OR h.code = $1)
       ORDER BY h.code ASC, o.created_at DESC
       LIMIT 200`,
      [hostelCode?.trim() || null],
    );
    return { orders: res.rows };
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
    await this.db.query(`UPDATE orders SET order_status = $2, updated_at = NOW() WHERE id = $1`, [orderId, body.status]);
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
              st.created_at AS "createdAt", p.full_name AS "customerName", p.email AS "customerEmail"
       FROM support_tickets st
       JOIN profiles p ON p.id = st.user_id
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
