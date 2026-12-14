import { BadRequestException, Body, Controller, Get, Module, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { randomUUID } from 'node:crypto';
import { cancelOrderSchema, checkoutCreateOrderSchema, orderReviewSchema } from '@nightbite/validation';
import {
  calculateAuthoritativeOrderTotals,
  calculatePartnerCommissionSplit,
  canCancelOrder,
  evaluateCouponDiscount,
} from '@nightbite/business-rules';
import type { CartItemInput, CustomerOrderStatus } from '@nightbite/domain-types';
import { DatabaseService } from '../../common/db/database.module.js';
import { loadStoreConfigSnapshot } from '../../common/db/store-config.helper.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { RateLimitGuard } from '../../common/guards/rate-limit.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

@Controller('orders')
@UseGuards(AuthGuard)
export class OrdersController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async listMyOrders(@Req() req: Request) {
    const res = await this.db.query(
      `SELECT o.id AS "orderId", o.order_number AS "orderNumber", o.order_status AS "status",
              o.payment_status AS "paymentStatus", o.subtotal_paise AS "subtotalPaise",
              o.discount_paise AS "discountPaise", o.tax_paise AS "taxPaise",
              o.delivery_fee_paise AS "deliveryFeePaise", o.total_payable_paise AS "totalPayablePaise",
              GREATEST(0, o.total_payable_paise - (o.subtotal_paise - o.discount_paise + o.delivery_fee_paise)) AS "processingFeePaise",
              o.coupon_code AS "couponCode", o.customer_note AS "customerNote",
              o.hostel_id AS "hostelId", h.code AS "hostelCode", h.name AS "hostelName",
              o.estimated_delivery_start AS "estimatedDeliveryStart",
              o.estimated_delivery_end AS "estimatedDeliveryEnd",
              o.created_at AS "createdAt",
              o.updated_at AS "updatedAt",
              o.delivered_at AS "deliveredAt",
              o.cancelled_at AS "cancelledAt",
              o.cancellation_reason AS "cancellationReason",
              d.delivery_status AS "deliveryStatus",
              d.assigned_at AS "assignedAt",
              d.picked_up_at AS "pickedUpAt",
              COALESCE(r.display_name, rp.full_name) AS "assignedRiderName",
              COALESCE(r.phone, rp.phone_e164) AS "assignedRiderPhone",
              COALESCE((
                SELECT json_agg(json_build_object(
                  'fromStatus', osh.from_status,
                  'toStatus', osh.to_status,
                  'reason', osh.reason,
                  'createdAt', osh.created_at
                ) ORDER BY osh.created_at ASC)
                FROM order_status_history osh
                WHERE osh.order_id = o.id
              ), '[]'::json) AS timeline,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'variantId', oi.variant_id,
                  'sellerId', ci.seller_id,
                  'partnerId', fg.partner_id,
                  'fulfillmentSource', COALESCE(ci.fulfillment_source, fg.source_type, 'NIGHTBITE_STOCK'),
                  'title', oi.item_name_snapshot,
                  'quantity', oi.quantity,
                  'unitPricePaise', oi.unit_price_paise,
                  'mrpPaise', oi.mrp_paise,
                  'gstRateBps', oi.gst_rate_bps,
                  'taxClassification', oi.tax_classification
                ))
                FROM order_items oi
                LEFT JOIN product_variants pv ON pv.id = oi.variant_id
                LEFT JOIN catalog_items ci ON ci.id = pv.catalog_item_id
                LEFT JOIN fulfillment_groups fg ON fg.id = oi.fulfillment_group_id
                WHERE oi.order_id = o.id
              ), '[]'::json) AS items
       FROM orders o
       JOIN hostels h ON h.id = o.hostel_id
       LEFT JOIN deliveries d ON d.order_id = o.id
       LEFT JOIN riders r ON r.id = d.rider_id
       LEFT JOIN profiles rp ON rp.id = r.user_id
       WHERE o.customer_id = $1
       ORDER BY o.created_at DESC
       LIMIT 50`,
      [req.principal!.userId],
    );
    return { orders: res.rows };
  }

  @Post('submit')
  @UseGuards(RateLimitGuard)
  async submitDirectOrder(
    @Req() req: Request,
    @Body()
    body: {
      items?: Array<{ variantId: string; sku?: string; quantity: number }>;
      hostelId?: string;
      hostelCode?: string;
      blockCode?: string;
      roomNumber?: string;
      dropPreference?: string;
      couponCode?: string | null;
      paymentMethod?: 'COD' | 'UPI';
      deliverySlot?: string;
      note?: string;
    },
  ) {
    const userId = req.principal!.userId;
    const requestedItems = Array.isArray(body.items) ? body.items.filter((i) => Number(i.quantity) > 0) : [];
    if (requestedItems.length === 0) {
      throw new BadRequestException({ code: 'EMPTY_CART', message: 'Your cart is empty.' });
    }

    return this.db.withTransaction(async (client) => {
      const hostelRes = await client.query<{
        id: string;
        campus_id: string;
        code: string;
        name: string;
        delivery_location_id: string;
        delivery_label: string;
        delivery_fee_paise: string;
        min_order_paise: string;
        estimated_delivery_min_minutes: number;
        estimated_delivery_max_minutes: number;
      }>(
        `SELECT h.id, h.campus_id, h.code, h.name,
                dl.id AS delivery_location_id, dl.label AS delivery_label,
                sz.delivery_fee_paise, sz.min_order_paise,
                sz.estimated_delivery_min_minutes, sz.estimated_delivery_max_minutes
         FROM hostels h
         JOIN campuses c ON c.id = h.campus_id AND c.is_active = TRUE AND c.emergency_suspended = FALSE
         JOIN delivery_locations dl ON dl.hostel_id = h.id AND dl.is_approved = TRUE AND dl.is_active = TRUE
         JOIN service_zones sz ON sz.id = dl.service_zone_id
         WHERE h.is_serviceable = TRUE
           AND (($1::text IS NOT NULL AND h.id::text = $1) OR ($2::text IS NOT NULL AND UPPER(h.code) = UPPER($2)))
         ORDER BY dl.created_at ASC
         LIMIT 1`,
        [body.hostelId ?? null, body.hostelCode ?? null],
      );
      if (hostelRes.rowCount === 0) {
        throw new BadRequestException({
          code: 'LOCATION_NOT_SERVICEABLE',
          message: 'Selected hostel is not currently serviceable.',
        });
      }
      const hostel = hostelRes.rows[0]!;

      const storeCfg = await loadStoreConfigSnapshot(client, hostel.campus_id, hostel.id);
      if (storeCfg.maintenanceMode || storeCfg.campusSuspended || !storeCfg.isOpenNow) {
        throw new BadRequestException({
          code: 'STORE_CLOSED',
          message: `${hostel.code} orders are currently paused: ${storeCfg.statusLabel}`,
        });
      }

      const resolvedRows: Array<{
        variant_id: string;
        seller_id: string;
        partner_id: string | null;
        fulfillment_source: 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH';
        name: string;
        variant_label: string;
        quantity: number;
        selling_price_paise: string;
        mrp_paise: string;
        gst_rate_bps: number;
        tax_classification: 'PACKAGED_GOODS_GST' | 'ECO_SEC_9_5_RESTAURANT' | 'EXEMPT';
      }> = [];

      for (const reqItem of requestedItems) {
        const qty = Math.max(1, Math.min(25, Math.trunc(Number(reqItem.quantity))));
        const prodRes = await client.query<{
          variant_id: string;
          seller_id: string;
          partner_id: string | null;
          fulfillment_source: 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH';
          name: string;
          variant_label: string;
          selling_price_paise: string;
          mrp_paise: string;
          gst_rate_bps: number;
          tax_classification: 'PACKAGED_GOODS_GST' | 'ECO_SEC_9_5_RESTAURANT' | 'EXEMPT';
          publication_status: string;
        }>(
          `SELECT pv.id AS variant_id, ci.seller_id, p.id AS partner_id, ci.fulfillment_source, ci.name,
                  pv.label AS variant_label,
                  COALESCE(hps.selling_price_paise, pv.selling_price_paise) AS selling_price_paise,
                  pv.mrp_paise,
                  ci.gst_rate_bps, ci.tax_classification,
                  CASE
                    WHEN ci.hostel_id IS NOT NULL AND ci.hostel_id <> $3::uuid THEN 'OUT_OF_STOCK'
                    WHEN hps.is_enabled = FALSE OR hps.is_in_stock_override = FALSE THEN 'OUT_OF_STOCK'
                    WHEN hps.is_in_stock_override = TRUE AND ci.publication_status IN ('PUBLISHED', 'OUT_OF_STOCK') THEN 'PUBLISHED'
                    ELSE ci.publication_status
                  END AS publication_status
           FROM product_variants pv
           JOIN catalog_items ci ON ci.id = pv.catalog_item_id
           LEFT JOIN hostel_product_settings hps ON hps.hostel_id = $3::uuid AND hps.catalog_item_id = ci.id
           LEFT JOIN partners p ON p.seller_id = ci.seller_id
           WHERE pv.is_active = TRUE
             AND (pv.id::text = $1 OR ($2::text IS NOT NULL AND UPPER(ci.sku) = UPPER($2)))
           LIMIT 1`,
          [reqItem.variantId, reqItem.sku ?? null, hostel.id],
        );
        if (prodRes.rowCount === 0) {
          throw new BadRequestException({
            code: 'PRODUCT_NOT_FOUND',
            message: 'One or more products in your cart are no longer available in the catalogue.',
          });
        }
        const pr = prodRes.rows[0]!;
        if (pr.publication_status !== 'PUBLISHED') {
          throw new BadRequestException({
            code: 'OUT_OF_STOCK',
            message: `${pr.name} is currently out of stock for ${hostel.code}.`,
          });
        }
        if (pr.fulfillment_source === 'CANTEEN_FRESH' && storeCfg.canteenAccepting === false) {
          throw new BadRequestException({
            code: 'CANTEEN_PAUSED',
            message: `Canteen kitchen is currently paused for ${hostel.code}.`,
          });
        }
        if (pr.fulfillment_source === 'NIGHTBITE_STOCK') {
          const decRes = await client.query<{ variant_id: string }>(
            `UPDATE inventory_balances ib
             SET quantity_on_hand = ib.quantity_on_hand - $2,
                 updated_at = NOW()
             FROM warehouses w
             WHERE ib.warehouse_id = w.id
               AND w.hostel_id = $3::uuid
               AND ib.variant_id = $1
               AND (ib.quantity_on_hand - ib.quantity_reserved) >= $2
             RETURNING ib.variant_id`,
            [pr.variant_id, qty, hostel.id],
          );
          if (decRes.rowCount === 0) {
            throw new BadRequestException({
              code: 'INSUFFICIENT_STOCK',
              message: `Insufficient stock remaining in ${hostel.code} for ${pr.name}.`,
            });
          }
        }
        resolvedRows.push({ ...pr, quantity: qty });
      }

      const items: CartItemInput[] = resolvedRows.map((r) => ({
        variantId: r.variant_id,
        sellerId: r.seller_id,
        partnerId: r.partner_id,
        fulfillmentSource: r.fulfillment_source,
        title: r.name,
        quantity: r.quantity,
        unitPricePaise: Number(r.selling_price_paise),
        mrpPaise: Number(r.mrp_paise),
        gstRateBps: r.gst_rate_bps,
        taxClassification: r.tax_classification,
      }));

      let discountPaise = 0;
      let appliedCouponId: string | null = null;
      const couponCodeToUse = body.couponCode?.trim().toUpperCase() || null;
      if (couponCodeToUse) {
        const couponRes = await client.query<{
          id: string;
          code: string;
          discount_type: 'FLAT_PAISE' | 'PERCENT_BPS';
          discount_value: number;
          max_discount_paise: string | null;
          min_order_paise: string;
          first_order_only: boolean;
          is_active: boolean;
        }>(
          `SELECT id, code, discount_type, discount_value, max_discount_paise, min_order_paise, first_order_only, is_active
           FROM coupons
           WHERE UPPER(code) = $1
             AND (hostel_id IS NULL OR hostel_id = $2::uuid)
             AND NOW() BETWEEN starts_at AND ends_at
           LIMIT 1 FOR UPDATE`,
          [couponCodeToUse, hostel.id],
        );
        if (couponRes.rowCount! > 0) {
          const c = couponRes.rows[0]!;
          const rawSubtotal = items.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
          const priorRes = await client.query<{ cnt: string }>(
            `SELECT COUNT(*) AS cnt FROM orders WHERE customer_id = $1 AND order_status <> 'CANCELLED'`,
            [userId],
          );
          const evalRes = evaluateCouponDiscount({
            coupon: {
              code: c.code,
              discountType: c.discount_type,
              discountValue: c.discount_value,
              maxDiscountPaise: c.max_discount_paise ? Number(c.max_discount_paise) : null,
              minOrderPaise: Number(c.min_order_paise),
              firstOrderOnly: c.first_order_only,
              isActive: c.is_active,
            },
            subtotalPaise: rawSubtotal,
            userPriorOrderCount: Number(priorRes.rows[0]?.cnt ?? 0),
          });
          if (evalRes.valid) {
            discountPaise = evalRes.discountPaise;
            appliedCouponId = c.id;
          }
        }
      }

      const effectiveDeliveryFeePaise = storeCfg.deliveryFeePaise;
      const pricing = calculateAuthoritativeOrderTotals({
        items,
        deliveryFeePaise: effectiveDeliveryFeePaise,
        processingFeePaise: storeCfg.processingFeePaise,
        discountPaise,
      });

      const orderId = randomUUID();
      const orderNumber = `NB-${Date.now().toString().slice(-6)}`;
      const handoverOtp = String(Math.floor(100000 + Math.random() * 900000));
      const blockStr = body.blockCode?.trim() || 'A';
      const roomStr = body.roomNumber?.trim() || 'Gate';
      const dropStr = body.dropPreference?.trim() || 'ROOM_DOOR';
      const payMethod: 'COD' | 'UPI' = body.paymentMethod === 'UPI' ? 'UPI' : 'COD';
      const orderStatus = payMethod === 'UPI' ? 'PAYMENT_PENDING' : 'CONFIRMED';
      const paymentStatus = payMethod === 'UPI' ? 'INITIATED' : 'AUTHORIZED';
      const formattedNote = [
        `Block ${blockStr} · Room ${roomStr} · ${dropStr}`,
        `Pay: ${payMethod}`,
        `OTP: ${handoverOtp}`,
        body.note?.trim() ? `Note: ${body.note.trim()}` : '',
      ]
        .filter(Boolean)
        .join(' | ');

      await client.query(
        `INSERT INTO orders (
           id, order_number, customer_id, campus_id, hostel_id, delivery_location_id,
           order_status, payment_status, subtotal_paise, discount_paise, tax_paise,
           delivery_fee_paise, total_payable_paise, coupon_code, customer_note,
           confirmed_at, estimated_delivery_start, estimated_delivery_end
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           $7, $8, $9, $10, 0,
           $11, $12, $13, $14,
           CASE WHEN $7 = 'CONFIRMED' THEN NOW() ELSE NULL END,
           NOW() + make_interval(mins => $15), NOW() + make_interval(mins => $16)
         )`,
        [
          orderId,
          orderNumber,
          userId,
          hostel.campus_id,
          hostel.id,
          hostel.delivery_location_id,
          orderStatus,
          paymentStatus,
          pricing.subtotalPaise,
          pricing.discountPaise,
          pricing.deliveryFeePaise,
          pricing.totalPayablePaise,
          couponCodeToUse,
          formattedNote,
          hostel.estimated_delivery_min_minutes,
          hostel.estimated_delivery_max_minutes,
        ],
      );

      if (appliedCouponId && discountPaise > 0) {
        await client.query(
          `INSERT INTO coupon_redemptions (coupon_id, user_id, order_id, discount_applied_paise) VALUES ($1, $2, $3, $4)`,
          [appliedCouponId, userId, orderId, discountPaise],
        );
      }

      const whRes = await client.query<{ id: string }>(
        `SELECT id FROM warehouses WHERE campus_id = $1 AND is_active = TRUE LIMIT 1`,
        [hostel.campus_id],
      );
      const warehouseId = whRes.rows[0]?.id ?? null;

      const groupsBySeller = new Map<string, typeof resolvedRows>();
      for (const row of resolvedRows) {
        const list = groupsBySeller.get(row.seller_id) ?? [];
        list.push(row);
        groupsBySeller.set(row.seller_id, list);
      }

      for (const [sellerId, groupRows] of groupsBySeller.entries()) {
        const first = groupRows[0]!;
        const groupSubtotal = groupRows.reduce((s, r) => s + Number(r.selling_price_paise) * r.quantity, 0);
        let commissionBps = 0;
        let commissionPaise = 0;
        let partnerNetPaise = 0;

        if (first.fulfillment_source === 'CANTEEN_FRESH' && first.partner_id) {
          commissionBps = storeCfg.commissionBps;
          const split = calculatePartnerCommissionSplit(groupSubtotal, commissionBps);
          commissionPaise = split.commissionPaise;
          partnerNetPaise = split.partnerNetPayablePaise;
        }

        const fgRes = await client.query<{ id: string }>(
          `INSERT INTO fulfillment_groups (
             order_id, seller_id, partner_id, warehouse_id, source_type,
             fulfillment_status, subtotal_paise, commission_bps, commission_paise, partner_net_paise
           ) VALUES ($1, $2, $3, $4, $5, 'PENDING', $6, $7, $8, $9) RETURNING id`,
          [
            orderId,
            sellerId,
            first.partner_id,
            first.fulfillment_source === 'NIGHTBITE_STOCK' ? warehouseId : null,
            first.fulfillment_source,
            groupSubtotal,
            commissionBps,
            commissionPaise,
            partnerNetPaise,
          ],
        );
        const fgId = fgRes.rows[0]!.id;

        for (const r of groupRows) {
          const lineTotal = Number(r.selling_price_paise) * r.quantity;
          await client.query(
            `INSERT INTO order_items (
               order_id, fulfillment_group_id, variant_id, item_name_snapshot, variant_label_snapshot,
               unit_price_paise, mrp_paise, gst_rate_bps, tax_classification, quantity, line_total_paise
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
              orderId,
              fgId,
              r.variant_id,
              r.name,
              r.variant_label,
              Number(r.selling_price_paise),
              Number(r.mrp_paise),
              r.gst_rate_bps,
              r.tax_classification,
              r.quantity,
              lineTotal,
            ],
          );
        }
      }

      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, reason)
         VALUES ($1, 'PAYMENT_PENDING', $2, $3, $4)`,
        [orderId, orderStatus, userId, `Order placed via ${payMethod} (${blockStr} / Room ${roomStr})`],
      );

      return {
        orderId,
        orderNumber,
        status: orderStatus,
        createdAt: new Date().toISOString(),
        handoverOtp,
        hostelId: hostel.id,
        hostelCode: hostel.code,
        hostelName: hostel.name,
        blockCode: blockStr,
        roomNumber: roomStr,
        dropPreference: dropStr,
        deliveryLocationLabel: hostel.delivery_label,
        paymentMethod: payMethod,
        pricing,
        items,
      };
    });
  }

  @Get(':orderId')
  async getOrder(@Req() req: Request, @Param('orderId') orderId: string) {
    const orderRes = await this.db.query(
      `SELECT o.*, dl.label AS "deliveryLocationLabel", dl.handover_instructions AS "handoverInstructions"
       FROM orders o
       JOIN delivery_locations dl ON dl.id = o.delivery_location_id
       WHERE o.id = $1 AND o.customer_id = $2`,
      [orderId, req.principal!.userId],
    );
    if (orderRes.rowCount === 0) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    const itemsRes = await this.db.query(`SELECT * FROM order_items WHERE order_id = $1`, [orderId]);
    const historyRes = await this.db.query(
      `SELECT from_status AS "fromStatus", to_status AS "toStatus", reason, created_at AS "createdAt"
       FROM order_status_history WHERE order_id = $1 ORDER BY created_at ASC`,
      [orderId],
    );
    return {
      order: orderRes.rows[0],
      items: itemsRes.rows,
      timeline: historyRes.rows,
    };
  }

  @Get(':orderId/invoice')
  async getOrderInvoice(@Req() req: Request, @Param('orderId') orderId: string) {
    const orderRes = await this.db.query(
      `SELECT o.id, o.order_number AS "orderNumber", o.order_status AS "orderStatus", o.payment_status AS "paymentStatus",
              o.subtotal_paise AS "subtotalPaise", o.discount_paise AS "discountPaise",
              o.tax_paise AS "taxPaise", o.delivery_fee_paise AS "deliveryFeePaise",
              o.total_payable_paise AS "totalPayablePaise",
              GREATEST(0, o.total_payable_paise - (o.subtotal_paise - o.discount_paise + o.delivery_fee_paise)) AS "processingFeePaise",
              o.coupon_code AS "couponCode", o.customer_note AS "customerNote", o.created_at AS "createdAt",
              h.code AS "hostelCode", h.name AS "hostelName", dl.label AS "deliveryLocationLabel"
       FROM orders o
       JOIN hostels h ON h.id = o.hostel_id
       JOIN delivery_locations dl ON dl.id = o.delivery_location_id
       WHERE o.id = $1 AND o.customer_id = $2`,
      [orderId, req.principal!.userId],
    );
    if (orderRes.rowCount === 0) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    const itemsRes = await this.db.query(
      `SELECT oi.item_name_snapshot AS title, oi.variant_label_snapshot AS "variantLabel",
              oi.quantity, oi.unit_price_paise AS "unitPricePaise", oi.line_total_paise AS "lineTotalPaise",
              oi.tax_classification AS "taxClassification", oi.gst_rate_bps AS "gstRateBps",
              ci.sku, s.display_name AS "sellerName", s.legal_name AS "sellerLegalName",
              s.fssai_license_number AS "fssaiLicenseNumber", s.gstin, s.registered_address AS "sellerAddress"
       FROM order_items oi
       JOIN product_variants pv ON pv.id = oi.variant_id
       JOIN catalog_items ci ON ci.id = pv.catalog_item_id
       JOIN sellers s ON s.id = ci.seller_id
       WHERE oi.order_id = $1`,
      [orderId],
    );
    const invRes = await this.db.query(
      `SELECT invoice_number AS "invoiceNumber", invoice_type AS "invoiceType", subtotal_paise AS "subtotalPaise",
              tax_paise AS "taxPaise", total_paise AS "totalPaise", issued_at AS "issuedAt"
       FROM invoices WHERE order_id = $1 ORDER BY invoice_type ASC`,
      [orderId],
    );
    const sellersMap = new Map<string, Record<string, unknown>>();
    for (const row of itemsRes.rows) {
      const key = String(row.sellerLegalName ?? row.sellerName);
      if (!sellersMap.has(key)) {
        sellersMap.set(key, {
          sellerName: row.sellerName,
          legalName: row.sellerLegalName,
          fssaiLicenseNumber: row.fssaiLicenseNumber,
          gstin: row.gstin,
          registeredAddress: row.sellerAddress,
        });
      }
    }
    return {
      order: orderRes.rows[0],
      items: itemsRes.rows,
      sellers: Array.from(sellersMap.values()),
      invoices: invRes.rows,
    };
  }

  @Post(':orderId/review')
  async submitOrderReview(
    @Req() req: Request,
    @Param('orderId') orderId: string,
    @Body(new ZodValidationPipe(orderReviewSchema)) body: ReturnType<typeof orderReviewSchema.parse>,
  ) {
    const userId = req.principal!.userId;
    const ordRes = await this.db.query<{ order_status: CustomerOrderStatus }>(
      `SELECT order_status FROM orders WHERE id = $1 AND customer_id = $2 LIMIT 1`,
      [orderId, userId],
    );
    if (ordRes.rowCount === 0) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    if (ordRes.rows[0]!.order_status !== 'DELIVERED') {
      throw new BadRequestException({ code: 'ORDER_NOT_DELIVERED', message: 'Ratings unlock once your order is delivered.' });
    }
    const itemsRes = await this.db.query<{ catalog_item_id: string }>(
      `SELECT DISTINCT pv.catalog_item_id
       FROM order_items oi
       JOIN product_variants pv ON pv.id = oi.variant_id
       WHERE oi.order_id = $1`,
      [orderId],
    );
    for (const row of itemsRes.rows) {
      await this.db.query(
        `INSERT INTO reviews (order_id, user_id, catalog_item_id, rating, comment, is_verified_purchase)
         VALUES ($1, $2, $3, $4, $5, TRUE)
         ON CONFLICT (order_id, catalog_item_id) DO UPDATE
         SET rating = EXCLUDED.rating, comment = EXCLUDED.comment`,
        [orderId, userId, row.catalog_item_id, body.rating, body.comment ?? null],
      );
    }
    return { submitted: true, reviewCount: itemsRes.rowCount ?? 0 };
  }

  @Post(':orderId/cancel')
  async cancelOrder(
    @Req() req: Request,
    @Param('orderId') orderId: string,
    @Body(new ZodValidationPipe(cancelOrderSchema)) body: ReturnType<typeof cancelOrderSchema.parse>,
  ) {
    return this.db.withTransaction(async (client) => {
      const orderRes = await client.query<{ order_status: CustomerOrderStatus; payment_status: string }>(
        `SELECT order_status, payment_status FROM orders WHERE id = $1 AND customer_id = $2 FOR UPDATE`,
        [orderId, req.principal!.userId],
      );
      if (orderRes.rowCount === 0) {
        throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
      }
      const order = orderRes.rows[0]!;
      const prepRes = await client.query<{ cnt: string }>(
        `SELECT COUNT(*) AS cnt FROM fulfillment_groups
         WHERE order_id = $1 AND source_type = 'CANTEEN_FRESH' AND fulfillment_status NOT IN ('PENDING', 'CANCELLED')`,
        [orderId],
      );
      const hasFreshPrep = Number(prepRes.rows[0]?.cnt ?? 0) > 0;
      if (!canCancelOrder(order.order_status, hasFreshPrep)) {
        throw new BadRequestException({
          code: 'CANCELLATION_NOT_ALLOWED',
          message: 'Order cannot be cancelled once fresh meal preparation or dispatch has begun.',
        });
      }

      // Release reserved/committed stock back to active batches
      const reservations = await client.query<{ id: string; warehouse_id: string; batch_id: string; variant_id: string; quantity: number }>(
        `SELECT id, warehouse_id, batch_id, variant_id, quantity FROM inventory_reservations
         WHERE order_id = $1 AND status IN ('RESERVED', 'COMMITTED') FOR UPDATE`,
        [orderId],
      );
      for (const r of reservations.rows) {
        await client.query(
          `UPDATE inventory_batches SET quantity_available = quantity_available + $2, quantity_reserved = GREATEST(0, quantity_reserved - $2) WHERE id = $1`,
          [r.batch_id, r.quantity],
        );
        await client.query(
          `UPDATE inventory_balances SET quantity_reserved = GREATEST(0, quantity_reserved - $3) WHERE warehouse_id = $1 AND variant_id = $2`,
          [r.warehouse_id, r.variant_id, r.quantity],
        );
        await client.query(`UPDATE inventory_reservations SET status = 'RELEASED', updated_at = NOW() WHERE id = $1`, [r.id]);
      }

      await client.query(
        `UPDATE orders SET order_status = 'CANCELLED', cancelled_at = NOW(), cancellation_reason = $2 WHERE id = $1`,
        [orderId, body.reason],
      );
      await client.query(`UPDATE fulfillment_groups SET fulfillment_status = 'CANCELLED' WHERE order_id = $1`, [orderId]);
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, reason)
         VALUES ($1, $2, 'CANCELLED', $3, $4)`,
        [orderId, order.order_status, req.principal!.userId, body.reason],
      );

      return { cancelled: true, refundRequired: order.payment_status === 'CAPTURED' };
    });
  }

  @Post('checkout')
  @UseGuards(RateLimitGuard)
  async checkout(
    @Req() req: Request,
    @Body(new ZodValidationPipe(checkoutCreateOrderSchema)) body: ReturnType<typeof checkoutCreateOrderSchema.parse>,
  ) {
    const userId = req.principal!.userId;
    return this.db.withTransaction(async (client) => {
      const existingIdem = await client.query<{ response_body: unknown }>(
        `SELECT response_body FROM idempotency_keys WHERE key = $1 AND scope = $2`,
        [body.idempotencyKey, `checkout:${userId}`],
      );
      if (existingIdem.rowCount! > 0 && existingIdem.rows[0]?.response_body) {
        return existingIdem.rows[0].response_body;
      }

      const locRes = await client.query<{
        delivery_fee_paise: string;
        min_order_paise: string;
        estimated_delivery_min_minutes: number;
        estimated_delivery_max_minutes: number;
        emergency_suspended: boolean;
      }>(
        `SELECT sz.delivery_fee_paise, sz.min_order_paise, sz.estimated_delivery_min_minutes,
                sz.estimated_delivery_max_minutes, c.emergency_suspended
         FROM delivery_locations dl
         JOIN service_zones sz ON sz.id = dl.service_zone_id
         JOIN campuses c ON c.id = dl.campus_id
         JOIN hostels h ON h.id = dl.hostel_id
         WHERE dl.id = $1 AND dl.campus_id = $2 AND dl.hostel_id = $3
           AND dl.is_approved = TRUE AND dl.is_active = TRUE AND h.is_serviceable = TRUE AND c.is_active = TRUE`,
        [body.deliveryLocationId, body.campusId, body.hostelId],
      );
      if (locRes.rowCount === 0 || locRes.rows[0]!.emergency_suspended) {
        throw new BadRequestException({ code: 'LOCATION_NOT_SERVICEABLE', message: 'Selected hostel delivery point is currently unavailable.' });
      }
      const loc = locRes.rows[0]!;

      const storeCfg = await loadStoreConfigSnapshot(client, body.campusId);
      if (!storeCfg.isOpenNow) {
        throw new BadRequestException({
          code: 'STORE_CLOSED',
          message: `Orders are currently paused: ${storeCfg.statusLabel}`,
        });
      }

      const cartRes = await client.query<{ id: string; coupon_code: string | null }>(
        `SELECT id, coupon_code FROM carts WHERE user_id = $1 AND status = 'ACTIVE' LIMIT 1 FOR UPDATE`,
        [userId],
      );
      if (cartRes.rowCount === 0) {
        throw new BadRequestException({ code: 'EMPTY_CART', message: 'Your cart is empty.' });
      }
      const cartId = cartRes.rows[0]!.id;
      const couponCodeToUse = body.couponCode ?? cartRes.rows[0]!.coupon_code ?? null;

      const itemsRes = await client.query<{
        variant_id: string;
        seller_id: string;
        partner_id: string | null;
        fulfillment_source: 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH';
        name: string;
        variant_label: string;
        quantity: number;
        selling_price_paise: string;
        mrp_paise: string;
        gst_rate_bps: number;
        tax_classification: 'PACKAGED_GOODS_GST' | 'ECO_SEC_9_5_RESTAURANT' | 'EXEMPT';
      }>(
        `SELECT ci.variant_id, cat.seller_id, p.id AS partner_id, cat.fulfillment_source, cat.name,
                pv.label AS variant_label, ci.quantity, pv.selling_price_paise, pv.mrp_paise,
                cat.gst_rate_bps, cat.tax_classification
         FROM cart_items ci
         JOIN product_variants pv ON pv.id = ci.variant_id AND pv.is_active = TRUE
         JOIN catalog_items cat ON cat.id = pv.catalog_item_id AND cat.publication_status = 'PUBLISHED'
         LEFT JOIN partners p ON p.seller_id = cat.seller_id
         WHERE ci.cart_id = $1`,
        [cartId],
      );

      const items: CartItemInput[] = itemsRes.rows.map((r) => ({
        variantId: r.variant_id,
        sellerId: r.seller_id,
        partnerId: r.partner_id,
        fulfillmentSource: r.fulfillment_source,
        title: r.name,
        quantity: r.quantity,
        unitPricePaise: Number(r.selling_price_paise),
        mrpPaise: Number(r.mrp_paise),
        gstRateBps: r.gst_rate_bps,
        taxClassification: r.tax_classification,
      }));

      let discountPaise = 0;
      let appliedCouponId: string | null = null;
      if (couponCodeToUse) {
        const couponRes = await client.query<{
          id: string;
          code: string;
          discount_type: 'FLAT_PAISE' | 'PERCENT_BPS';
          discount_value: number;
          max_discount_paise: string | null;
          min_order_paise: string;
          first_order_only: boolean;
          is_active: boolean;
        }>(
          `SELECT id, code, discount_type, discount_value, max_discount_paise, min_order_paise, first_order_only, is_active
           FROM coupons WHERE code = $1 AND NOW() BETWEEN starts_at AND ends_at LIMIT 1 FOR UPDATE`,
          [couponCodeToUse],
        );
        if (couponRes.rowCount! > 0) {
          const c = couponRes.rows[0]!;
          const rawSubtotal = items.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
          const priorRes = await client.query<{ cnt: string }>(
            `SELECT COUNT(*) AS cnt FROM orders WHERE customer_id = $1 AND payment_status = 'CAPTURED'`,
            [userId],
          );
          const evalRes = evaluateCouponDiscount({
            coupon: {
              code: c.code,
              discountType: c.discount_type,
              discountValue: c.discount_value,
              maxDiscountPaise: c.max_discount_paise ? Number(c.max_discount_paise) : null,
              minOrderPaise: Number(c.min_order_paise),
              firstOrderOnly: c.first_order_only,
              isActive: c.is_active,
            },
            subtotalPaise: rawSubtotal,
            userPriorOrderCount: Number(priorRes.rows[0]?.cnt ?? 0),
          });
          if (evalRes.valid) {
            discountPaise = evalRes.discountPaise;
            appliedCouponId = c.id;
          }
        }
      }

      const cfgRes = await client.query<{ value_json: Record<string, unknown> }>(
        `SELECT value_json FROM application_settings WHERE key = 'pilot.assumptions' LIMIT 1`,
      );
      const cfg = cfgRes.rows[0]?.value_json ?? {};
      const processingFeePaise = Math.max(0, Number(cfg.defaultProcessingFeePaise ?? 0));
      const configuredDeliveryFee = cfg.defaultDeliveryFeePaise !== undefined
        ? Number(cfg.defaultDeliveryFeePaise)
        : Number(loc.delivery_fee_paise);

      const pricing = calculateAuthoritativeOrderTotals({
        items,
        deliveryFeePaise: Number(loc.delivery_fee_paise ?? configuredDeliveryFee),
        processingFeePaise,
        discountPaise,
      });

      if (pricing.subtotalPaise < Number(loc.min_order_paise)) {
        throw new BadRequestException({ code: 'MIN_ORDER_NOT_MET', message: 'Minimum order value not met for selected zone.' });
      }

      const orderId = randomUUID();
      const orderNumber = `NB-${Date.now().toString().slice(-8)}-${Math.floor(100 + Math.random() * 900)}`;

      await client.query(
        `INSERT INTO orders (
           id, order_number, customer_id, campus_id, hostel_id, delivery_location_id,
           order_status, payment_status, subtotal_paise, discount_paise, tax_paise,
           delivery_fee_paise, total_payable_paise, coupon_code, customer_note,
           estimated_delivery_start, estimated_delivery_end
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           'PAYMENT_PENDING', 'INITIATED', $7, $8, $9,
           $10, $11, $12, $13,
           NOW() + make_interval(mins => $14), NOW() + make_interval(mins => $15)
         )`,
        [
          orderId, orderNumber, userId, body.campusId, body.hostelId, body.deliveryLocationId,
          pricing.subtotalPaise, pricing.discountPaise, pricing.taxPaise,
          pricing.deliveryFeePaise, pricing.totalPayablePaise, couponCodeToUse, body.customerNote ?? null,
          loc.estimated_delivery_min_minutes, loc.estimated_delivery_max_minutes,
        ],
      );

      if (appliedCouponId && discountPaise > 0) {
        await client.query(
          `INSERT INTO coupon_redemptions (coupon_id, user_id, order_id, discount_applied_paise) VALUES ($1, $2, $3, $4)`,
          [appliedCouponId, userId, orderId, discountPaise],
        );
      }

      const whRes = await client.query<{ id: string }>(
        `SELECT id FROM warehouses WHERE campus_id = $1 AND is_active = TRUE LIMIT 1`,
        [body.campusId],
      );
      const warehouseId = whRes.rows[0]?.id ?? null;

      const groupsBySeller = new Map<string, typeof itemsRes.rows>();
      for (const row of itemsRes.rows) {
        const list = groupsBySeller.get(row.seller_id) ?? [];
        list.push(row);
        groupsBySeller.set(row.seller_id, list);
      }

      for (const [sellerId, groupRows] of groupsBySeller.entries()) {
        const first = groupRows[0]!;
        const groupSubtotal = groupRows.reduce((s, r) => s + Number(r.selling_price_paise) * r.quantity, 0);
        let commissionBps = 0;
        let commissionPaise = 0;
        let partnerNetPaise = 0;

        if (first.fulfillment_source === 'CANTEEN_FRESH' && first.partner_id) {
          const ruleRes = await client.query<{ commission_bps: number }>(
            `SELECT commission_bps FROM commission_rules WHERE partner_id = $1 ORDER BY effective_from DESC LIMIT 1`,
            [first.partner_id],
          );
          commissionBps = ruleRes.rows[0]?.commission_bps ?? 1200;
          const split = calculatePartnerCommissionSplit(groupSubtotal, commissionBps);
          commissionPaise = split.commissionPaise;
          partnerNetPaise = split.partnerNetPayablePaise;
        }

        const fgRes = await client.query<{ id: string }>(
          `INSERT INTO fulfillment_groups (
             order_id, seller_id, partner_id, warehouse_id, source_type,
             subtotal_paise, commission_bps, commission_paise, partner_net_paise
           ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
          [
            orderId, sellerId, first.partner_id,
            first.fulfillment_source === 'NIGHTBITE_STOCK' ? warehouseId : null,
            first.fulfillment_source, groupSubtotal, commissionBps, commissionPaise, partnerNetPaise,
          ],
        );
        const fgId = fgRes.rows[0]!.id;

        for (const r of groupRows) {
          if (r.fulfillment_source === 'NIGHTBITE_STOCK' && warehouseId) {
            await client.query(`SELECT * FROM fn_reserve_inventory_fefo($1, $2, $3, $4, 15)`, [
              orderId, warehouseId, r.variant_id, r.quantity,
            ]);
          }
          const lineTotal = Number(r.selling_price_paise) * r.quantity;
          await client.query(
            `INSERT INTO order_items (
               order_id, fulfillment_group_id, variant_id, item_name_snapshot, variant_label_snapshot,
               unit_price_paise, mrp_paise, gst_rate_bps, tax_classification, quantity, line_total_paise
             ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
            [
              orderId, fgId, r.variant_id, r.name, r.variant_label,
              Number(r.selling_price_paise), Number(r.mrp_paise), r.gst_rate_bps, r.tax_classification,
              r.quantity, lineTotal,
            ],
          );
        }
      }

      const providerOrderId = `${body.paymentProvider}_${orderNumber}`;
      const paymentRes = await client.query<{ id: string }>(
        `INSERT INTO payments (order_id, provider, provider_order_id, amount_paise, status, idempotency_key, expires_at)
         VALUES ($1, $2, $3, $4, 'CREATED', $5, NOW() + INTERVAL '15 minutes')
         RETURNING id`,
        [orderId, body.paymentProvider, providerOrderId, pricing.totalPayablePaise, body.idempotencyKey],
      );

      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, reason)
         VALUES ($1, NULL, 'PAYMENT_PENDING', $2, 'Order created; awaiting payment verification')`,
        [orderId, userId],
      );

      const responsePayload = {
        orderId,
        orderNumber,
        paymentId: paymentRes.rows[0]!.id,
        providerOrderId,
        provider: body.paymentProvider,
        amountPaise: pricing.totalPayablePaise,
        currency: 'INR',
        pricing,
        testMode: process.env.PAYMENT_MODE !== 'live',
      };

      await client.query(
        `INSERT INTO idempotency_keys (key, scope, request_hash, response_status, response_body, locked_until)
         VALUES ($1, $2, $3, 201, $4::jsonb, NOW() + INTERVAL '24 hours')`,
        [body.idempotencyKey, `checkout:${userId}`, orderNumber, JSON.stringify(responsePayload)],
      );

      return responsePayload;
    });
  }
}

@Module({ controllers: [OrdersController] })
export class OrdersModule {}
