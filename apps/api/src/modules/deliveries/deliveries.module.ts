import { BadRequestException, Body, Controller, Get, Module, NotFoundException, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { verifyDeliveryOtpSchema } from '@nightbite/validation';
import { DatabaseService } from '../../common/db/database.module.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { Roles, RolesGuard } from '../../common/guards/roles.guard.js';
import { RateLimitGuard } from '../../common/guards/rate-limit.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

@Controller('deliveries')
@UseGuards(AuthGuard, RolesGuard)
export class DeliveriesController {
  constructor(private readonly db: DatabaseService) {}

  @Post('orders/:orderId/assign')
  @Roles('operations_manager', 'super_admin')
  async assignRider(@Param('orderId') orderId: string, @Body() body: { riderId: string }) {
    return this.db.withTransaction(async (client) => {
      const orderRes = await client.query<{ delivery_location_id: string }>(
        `SELECT delivery_location_id FROM orders WHERE id = $1 AND payment_status = 'CAPTURED'`,
        [orderId],
      );
      if (orderRes.rowCount === 0) {
        throw new NotFoundException({ code: 'ORDER_NOT_ELIGIBLE', message: 'Paid order not found.' });
      }
      const delRes = await client.query<{ id: string }>(
        `INSERT INTO deliveries (order_id, rider_id, delivery_location_id, delivery_status, assigned_at, pii_access_expires_at)
         VALUES ($1, $2, $3, 'ASSIGNED', NOW(), NOW() + INTERVAL '2 hours')
         ON CONFLICT (order_id) DO UPDATE SET rider_id = EXCLUDED.rider_id, delivery_status = 'ASSIGNED', assigned_at = NOW()
         RETURNING id`,
        [orderId, body.riderId, orderRes.rows[0]!.delivery_location_id],
      );
      await client.query(`INSERT INTO delivery_events (delivery_id, event_type, notes) VALUES ($1, 'RIDER_ASSIGNED', 'Assigned by operations')`, [
        delRes.rows[0]!.id,
      ]);
      return { deliveryId: delRes.rows[0]!.id, assigned: true };
    });
  }

  @Get('rider/portal')
  @Roles('rider', 'operations_manager', 'super_admin')
  async getRiderPortal(@Req() req: Request) {
    const riderKey = req.principal!.riderScopeId ?? req.principal!.userId;
    const riderRes = await this.db.query<{
      id: string;
      displayName: string;
      phone: string;
      vehicleType: string;
      assignedHostelCode: string;
      isOnline: boolean;
    }>(
      `SELECT r.id,
              COALESCE(r.display_name, p.full_name, 'Campus Rider') AS "displayName",
              COALESCE(r.phone, p.phone_e164, '') AS phone,
              r.username,
              r.staff_code AS "staffCode",
              r.vehicle_type AS "vehicleType",
              COALESCE(r.assigned_hostel_code, 'ALL') AS "assignedHostelCode",
              COALESCE(ra.is_online, TRUE) AS "isOnline"
       FROM riders r
       LEFT JOIN profiles p ON p.id = r.user_id
       LEFT JOIN rider_availability ra ON ra.rider_id = r.id
       WHERE r.id::text = $1 OR r.user_id::text = $1
       LIMIT 1`,
      [riderKey],
    );
    const rider = riderRes.rows[0];
    if (!rider) {
      throw new NotFoundException({ code: 'RIDER_PROFILE_NOT_FOUND', message: 'Rider record not found.' });
    }

    const delRes = await this.db.query(
      `SELECT d.id, d.order_id AS "orderId", o.order_number AS "orderNumber",
              d.delivery_status AS "deliveryStatus", o.order_status AS "orderStatus",
              o.payment_status AS "paymentStatus", o.total_payable_paise AS "totalPayablePaise",
              o.subtotal_paise AS "subtotalPaise", o.delivery_fee_paise AS "deliveryFeePaise",
              d.rider_payout_paise AS "riderPayoutPaise",
              o.customer_note AS "customerNote",
              h.code AS "hostelCode", h.name AS "hostelName",
              dl.label AS "handoverLabel", dl.handover_instructions AS "handoverInstructions",
              o.created_at AS "createdAt",
              d.assigned_at AS "assignedAt", d.delivered_at AS "deliveredAt",
              CASE
                WHEN d.delivery_status IN ('DELIVERED', 'FAILED')
                THEN 'Customer Verified'
                ELSE COALESCE(p.full_name, 'Campus Resident')
              END AS "customerName",
              CASE
                WHEN d.delivery_status IN ('DELIVERED', 'FAILED')
                  OR (d.pii_access_expires_at IS NOT NULL AND d.pii_access_expires_at < NOW())
                THEN NULL
                ELSE p.phone_e164
              END AS "customerPhone",
              COALESCE((
                SELECT de.notes FROM delivery_events de
                WHERE de.delivery_id = d.id ORDER BY de.created_at DESC LIMIT 1
              ), '') AS "assignmentNote",
              COALESCE((
                SELECT json_agg(json_build_object(
                  'eventType', de.event_type,
                  'notes', de.notes,
                  'createdAt', de.created_at
                ) ORDER BY de.created_at ASC)
                FROM delivery_events de
                WHERE de.delivery_id = d.id
              ), '[]'::json) AS events,
              COALESCE((
                SELECT json_agg(json_build_object(
                  'title', oi.item_name_snapshot,
                  'quantity', oi.quantity,
                  'unitPricePaise', oi.unit_price_paise,
                  'lineTotalPaise', oi.line_total_paise,
                  'fulfillmentSource', COALESCE(ci.fulfillment_source, 'NIGHTBITE_STOCK')
                ))
                FROM order_items oi
                LEFT JOIN product_variants pv ON pv.id = oi.variant_id
                LEFT JOIN catalog_items ci ON ci.id = pv.catalog_item_id
                WHERE oi.order_id = o.id
              ), '[]'::json) AS items
       FROM deliveries d
       JOIN orders o ON o.id = d.order_id
       JOIN hostels h ON h.id = o.hostel_id
       JOIN profiles p ON p.id = o.customer_id
       JOIN delivery_locations dl ON dl.id = d.delivery_location_id
       WHERE d.rider_id = $1
       ORDER BY
         CASE WHEN d.delivery_status IN ('DELIVERED', 'FAILED') THEN 1 ELSE 0 END ASC,
         d.created_at DESC
       LIMIT 50`,
      [rider.id],
    );

    const earnRes = await this.db.query<{ completedCount: number; totalEarningsPaise: string }>(
      `SELECT COUNT(*) FILTER (WHERE delivery_status = 'DELIVERED')::int AS "completedCount",
              COALESCE(SUM(rider_payout_paise) FILTER (WHERE delivery_status = 'DELIVERED'), 0)::bigint AS "totalEarningsPaise"
       FROM deliveries WHERE rider_id = $1`,
      [rider.id],
    );

    return {
      rider,
      deliveries: delRes.rows,
      earnings: {
        completedCount: Number(earnRes.rows[0]?.completedCount ?? 0),
        totalEarningsPaise: Number(earnRes.rows[0]?.totalEarningsPaise ?? 0),
      },
    };
  }

  @Post('rider/availability')
  @Roles('rider', 'operations_manager', 'super_admin')
  async setRiderAvailability(@Req() req: Request, @Body() body: { isOnline: boolean }) {
    const riderKey = req.principal!.riderScopeId ?? req.principal!.userId;
    const riderRes = await this.db.query<{ id: string }>(
      `SELECT id FROM riders WHERE id::text = $1 OR user_id::text = $1 LIMIT 1`,
      [riderKey],
    );
    if (riderRes.rowCount === 0) {
      throw new NotFoundException({ code: 'RIDER_NOT_FOUND', message: 'Rider record not found.' });
    }
    const riderId = riderRes.rows[0]!.id;
    await this.db.query(
      `INSERT INTO rider_availability (rider_id, is_online, active_deliveries_count, updated_at)
       VALUES ($1, $2, 0, NOW())
       ON CONFLICT (rider_id) DO UPDATE SET is_online = EXCLUDED.is_online, updated_at = NOW()`,
      [riderId, Boolean(body.isOnline)],
    );
    return { updated: true, isOnline: Boolean(body.isOnline) };
  }

  @Post(':deliveryId/complete')
  @Roles('rider', 'operations_manager', 'super_admin')
  @UseGuards(RateLimitGuard)
  async completeDeliveryWithOtp(
    @Req() req: Request,
    @Param('deliveryId') deliveryId: string,
    @Body() body: { otp?: string; collectCod?: boolean },
  ) {
    const otpInput = String(body.otp ?? '').trim();
    if (!/^\d{6}$/.test(otpInput)) {
      throw new BadRequestException({ code: 'INVALID_OTP_FORMAT', message: 'Enter the 6-digit handover OTP from the customer.' });
    }

    return this.db.withTransaction(async (client) => {
      const delRow = await client.query<{
        order_id: string;
        order_status: string;
        delivery_status: string;
        customer_note: string | null;
        rider_user_id: string | null;
      }>(
        `SELECT d.order_id, o.order_status, d.delivery_status, o.customer_note, r.user_id AS rider_user_id
         FROM deliveries d
         JOIN orders o ON o.id = d.order_id
         LEFT JOIN riders r ON r.id = d.rider_id
         WHERE d.id = $1 FOR UPDATE`,
        [deliveryId],
      );
      if (delRow.rowCount === 0) {
        throw new NotFoundException({ code: 'DELIVERY_NOT_FOUND', message: 'Delivery task not found.' });
      }
      const d = delRow.rows[0]!;
      if (['CANCELLED', 'FAILED_REFUNDED'].includes(d.order_status)) {
        throw new BadRequestException({ code: 'ORDER_CANCELLED', message: 'This order was cancelled and cannot be delivered.' });
      }
      if (d.delivery_status === 'DELIVERED' || d.order_status === 'DELIVERED') {
        throw new BadRequestException({ code: 'ALREADY_DELIVERED', message: 'Delivery is already marked complete.' });
      }

      const verRes = await client.query<{
        otp_hmac_sha256: string;
        attempts_count: number;
        max_attempts: number;
        expires_at: Date;
      }>(
        `SELECT otp_hmac_sha256, attempts_count, max_attempts, expires_at
         FROM delivery_verifications WHERE delivery_id = $1 FOR UPDATE`,
        [deliveryId],
      );

      let otpVerified = false;
      if (verRes.rowCount! > 0) {
        const ver = verRes.rows[0]!;
        if (ver.attempts_count >= ver.max_attempts) {
          throw new BadRequestException({ code: 'OTP_ATTEMPTS_EXCEEDED', message: 'Maximum OTP attempts exceeded.' });
        }
        const secret = process.env.DELIVERY_OTP_HMAC_SECRET ?? 'dev-only-otp-hmac-secret-change-me';
        const candidateHash = createHmac('sha256', secret).update(`${deliveryId}:${otpInput}`).digest('hex');
        otpVerified = timingSafeEqual(Buffer.from(candidateHash, 'utf8'), Buffer.from(ver.otp_hmac_sha256, 'utf8'));
        if (!otpVerified) {
          await client.query(`UPDATE delivery_verifications SET attempts_count = attempts_count + 1 WHERE delivery_id = $1`, [deliveryId]);
        }
      } else {
        const noteMatch = String(d.customer_note ?? '').match(/OTP:\s*(\d{6})/i);
        if (!noteMatch?.[1]) {
          otpVerified = false;
        } else {
          otpVerified = noteMatch[1] === otpInput;
        }
      }

      if (!otpVerified) {
        throw new BadRequestException({ code: 'INVALID_OTP', message: 'Incorrect 6-digit handover OTP.' });
      }

      await client.query(
        `UPDATE deliveries
         SET delivery_status = 'DELIVERED', delivered_at = NOW(), pii_access_expires_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [deliveryId],
      );
      await client.query(
        `UPDATE orders
         SET order_status = 'DELIVERED',
             delivered_at = NOW(),
             payment_status = CASE WHEN $2 = TRUE THEN 'CAPTURED' ELSE payment_status END,
             updated_at = NOW()
         WHERE id = $1`,
        [d.order_id, Boolean(body.collectCod)],
      );
      const actorProfileId = req.principal!.riderScopeId ? d.rider_user_id : req.principal!.userId;
      await client.query(
        `INSERT INTO delivery_events (delivery_id, event_type, notes, created_by)
         VALUES ($1, 'DELIVERED', $2, $3)`,
        [deliveryId, body.collectCod ? 'Delivered & COD collected by rider' : 'Delivered with OTP verification', actorProfileId ?? null],
      );
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, reason)
         VALUES ($1, $2, 'DELIVERED', $3, $4)`,
        [
          d.order_id,
          d.order_status,
          actorProfileId ?? null,
          body.collectCod ? 'Delivered & COD collected by rider' : 'Delivered with handover OTP verification',
        ],
      );
      return { delivered: true, orderId: d.order_id };
    });
  }

  @Get('rider/assigned')
  @Roles('rider', 'operations_manager', 'super_admin')
  async getAssignedDeliveries(@Req() req: Request) {
    const res = await this.db.query(
      `SELECT d.id, d.order_id AS "orderId", o.order_number AS "orderNumber",
              d.delivery_status AS "deliveryStatus", dl.label AS "handoverLabel",
              dl.handover_instructions AS "handoverInstructions",
              CASE
                WHEN d.delivery_status IN ('DELIVERED', 'FAILED') OR d.pii_access_expires_at < NOW()
                THEN 'REDACTED'
                ELSE left(p.full_name, 1) || '***'
              END AS "maskedCustomerName"
       FROM deliveries d
       JOIN riders r ON r.id = d.rider_id
       JOIN orders o ON o.id = d.order_id
       JOIN profiles p ON p.id = o.customer_id
       JOIN delivery_locations dl ON dl.id = d.delivery_location_id
       WHERE r.user_id = $1
         AND d.delivery_status NOT IN ('DELIVERED', 'FAILED')
       ORDER BY d.created_at ASC`,
      [req.principal!.userId],
    );
    return { deliveries: res.rows };
  }

  @Get('rider/earnings')
  @Roles('rider', 'operations_manager', 'super_admin')
  async getRiderEarnings(@Req() req: Request) {
    const res = await this.db.query(
      `SELECT COUNT(*) FILTER (WHERE d.delivery_status = 'DELIVERED')::int AS "completedCount",
              COALESCE(SUM(d.rider_payout_paise) FILTER (WHERE d.delivery_status = 'DELIVERED'), 0)::bigint AS "totalEarningsPaise"
       FROM deliveries d
       JOIN riders r ON r.id = d.rider_id
       WHERE r.user_id = $1`,
      [req.principal!.userId],
    );
    return { earnings: res.rows[0] };
  }

  @Post(':deliveryId/pickup')
  @Roles('rider', 'operations_manager', 'super_admin')
  async confirmPickup(@Req() req: Request, @Param('deliveryId') deliveryId: string) {
    return this.db.withTransaction(async (client) => {
      const checkRes = await client.query<{
        order_id: string;
        order_status: string;
        delivery_status: string;
        rider_user_id: string | null;
      }>(
        `SELECT d.order_id, o.order_status, d.delivery_status, r.user_id AS rider_user_id
         FROM deliveries d
         JOIN orders o ON o.id = d.order_id
         JOIN riders r ON r.id = d.rider_id
         WHERE d.id = $1 FOR UPDATE`,
        [deliveryId],
      );
      if (checkRes.rowCount === 0) {
        throw new NotFoundException({ code: 'DELIVERY_NOT_FOUND', message: 'Delivery task not found.' });
      }
      const row = checkRes.rows[0]!;
      if (['CANCELLED', 'DELIVERED', 'FAILED_REFUNDED'].includes(row.order_status)) {
        throw new BadRequestException({
          code: 'ORDER_NOT_PICKABLE',
          message: `Cannot pick up order in ${row.order_status} state.`,
        });
      }
      if (!['ASSIGNED', 'PICKING_UP'].includes(row.delivery_status)) {
        throw new BadRequestException({
          code: 'ALREADY_PICKED_UP',
          message: `Pickup already recorded (${row.delivery_status}).`,
        });
      }

      await client.query(
        `UPDATE deliveries
         SET delivery_status = 'OUT_FOR_DELIVERY', picked_up_at = NOW(), updated_at = NOW()
         WHERE id = $1`,
        [deliveryId],
      );
      await client.query(
        `UPDATE orders SET order_status = 'OUT_FOR_DELIVERY', updated_at = NOW() WHERE id = $1`,
        [row.order_id],
      );
      const actorProfileId = req.principal!.riderScopeId ? row.rider_user_id : req.principal!.userId;
      await client.query(
        `INSERT INTO delivery_events (delivery_id, event_type, notes, created_by)
         VALUES ($1, 'PICKUP_CONFIRMED', 'Picked up by delivery runner', $2)`,
        [deliveryId, actorProfileId ?? null],
      );
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, reason)
         VALUES ($1, $2, 'OUT_FOR_DELIVERY', $3, 'Picked up by assigned delivery runner')`,
        [row.order_id, row.order_status, actorProfileId ?? null],
      );
      return { outForDelivery: true };
    });
  }

  @Post(':deliveryId/fail')
  @Roles('rider', 'operations_manager', 'super_admin')
  async reportFailure(@Req() req: Request, @Param('deliveryId') deliveryId: string, @Body() body: { reason: string }) {
    const reasonText = String(body.reason ?? 'Customer unreachable at handover').slice(0, 200);
    await this.db.query(
      `UPDATE deliveries SET delivery_status = 'FAILED', failure_reason = $2, pii_access_expires_at = NOW(), updated_at = NOW() WHERE id = $1`,
      [deliveryId, reasonText],
    );
    const rRes = await this.db.query<{ user_id: string | null }>(
      `SELECT r.user_id FROM deliveries d LEFT JOIN riders r ON r.id = d.rider_id WHERE d.id = $1 LIMIT 1`,
      [deliveryId],
    );
    const actorProfileId = req.principal!.riderScopeId ? (rRes.rows[0]?.user_id ?? null) : req.principal!.userId;
    await this.db.query(
      `INSERT INTO delivery_events (delivery_id, event_type, notes, created_by) VALUES ($1, 'DELIVERY_FAILED', $2, $3)`,
      [deliveryId, reasonText, actorProfileId],
    );
    return { failed: true };
  }

  @Post(':deliveryId/issue-otp')
  @Roles('rider', 'operations_manager', 'super_admin')
  async issueHandoverOtp(@Param('deliveryId') deliveryId: string) {
    const otp = String(randomInt(100000, 999999));
    const secret = process.env.DELIVERY_OTP_HMAC_SECRET ?? 'dev-only-otp-hmac-secret-change-me';
    const otpHash = createHmac('sha256', secret).update(`${deliveryId}:${otp}`).digest('hex');

    await this.db.query(
      `INSERT INTO delivery_verifications (delivery_id, otp_hmac_sha256, attempts_count, expires_at)
       VALUES ($1, $2, 0, NOW() + INTERVAL '15 minutes')
       ON CONFLICT (delivery_id) DO UPDATE
       SET otp_hmac_sha256 = EXCLUDED.otp_hmac_sha256, attempts_count = 0, expires_at = EXCLUDED.expires_at, verified_at = NULL`,
      [deliveryId, otpHash],
    );

    await this.db.query(
      `INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload_json)
       VALUES ('delivery', $1, 'DELIVERY_OTP_ISSUED', $2::jsonb)`,
      [deliveryId, JSON.stringify({ deliveryId, expiresInMinutes: 15 })],
    );

    return { issued: true, expiresInMinutes: 15 };
  }

  @Post(':deliveryId/verify-otp')
  @Roles('rider', 'operations_manager', 'super_admin')
  @UseGuards(RateLimitGuard)
  async verifyHandoverOtp(
    @Req() req: Request,
    @Param('deliveryId') deliveryId: string,
    @Body(new ZodValidationPipe(verifyDeliveryOtpSchema)) body: ReturnType<typeof verifyDeliveryOtpSchema.parse>,
  ) {
    return this.db.withTransaction(async (client) => {
      const verRes = await client.query<{
        otp_hmac_sha256: string;
        attempts_count: number;
        max_attempts: number;
        expires_at: Date;
        verified_at: Date | null;
      }>(
        `SELECT otp_hmac_sha256, attempts_count, max_attempts, expires_at, verified_at
         FROM delivery_verifications WHERE delivery_id = $1 FOR UPDATE`,
        [deliveryId],
      );
      if (verRes.rowCount === 0) {
        throw new NotFoundException({ code: 'OTP_NOT_ISSUED', message: 'Handover OTP has not been issued.' });
      }
      const ver = verRes.rows[0]!;
      if (ver.verified_at) {
        throw new BadRequestException({ code: 'ALREADY_DELIVERED', message: 'Delivery already verified.' });
      }
      if (ver.attempts_count >= ver.max_attempts) {
        throw new BadRequestException({ code: 'OTP_ATTEMPTS_EXCEEDED', message: 'Maximum OTP attempts exceeded.' });
      }
      if (new Date(ver.expires_at).getTime() < Date.now()) {
        throw new BadRequestException({ code: 'OTP_EXPIRED', message: 'Handover OTP has expired.' });
      }

      const secret = process.env.DELIVERY_OTP_HMAC_SECRET ?? 'dev-only-otp-hmac-secret-change-me';
      const candidateHash = createHmac('sha256', secret).update(`${deliveryId}:${body.otp}`).digest('hex');
      const valid = timingSafeEqual(Buffer.from(candidateHash, 'utf8'), Buffer.from(ver.otp_hmac_sha256, 'utf8'));

      if (!valid) {
        await client.query(`UPDATE delivery_verifications SET attempts_count = attempts_count + 1 WHERE delivery_id = $1`, [deliveryId]);
        throw new BadRequestException({ code: 'INVALID_OTP', message: 'Incorrect handover OTP.' });
      }

      await client.query(`UPDATE delivery_verifications SET verified_at = NOW() WHERE delivery_id = $1`, [deliveryId]);
      const delRes = await client.query<{ order_id: string }>(
        `UPDATE deliveries
         SET delivery_status = 'DELIVERED', delivered_at = NOW(), pii_access_expires_at = NOW()
         WHERE id = $1
         RETURNING order_id`,
        [deliveryId],
      );
      if (delRes.rowCount! > 0) {
        const orderId = delRes.rows[0]!.order_id;
        await client.query(`UPDATE orders SET order_status = 'DELIVERED', delivered_at = NOW() WHERE id = $1`, [orderId]);
        await client.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, reason)
           VALUES ($1, 'OUT_FOR_DELIVERY', 'DELIVERED', $2, 'Handover OTP verified')`,
          [orderId, req.principal!.userId],
        );
      }

      return { delivered: true };
    });
  }
}

@Module({ controllers: [DeliveriesController] })
export class DeliveriesModule {}
