import { BadRequestException, Body, Controller, ForbiddenException, Headers, HttpCode, Module, NotFoundException, Param, Post, Req, UnauthorizedException, UseGuards } from '@nestjs/common';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { buildOrderCaptureLedgerEntries } from '@nightbite/business-rules';
import { refundRequestSchema } from '@nightbite/validation';
import { DatabaseService } from '../../common/db/database.module.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { Roles, RolesGuard } from '../../common/guards/roles.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

@Controller('payments')
export class PaymentsController {
  constructor(private readonly db: DatabaseService) {}

  @Post('orders/:orderId/create-intent')
  @UseGuards(AuthGuard)
  async createPaymentIntent(@Req() req: Request, @Param('orderId') orderId: string) {
    const userId = req.principal!.userId;
    const ordRes = await this.db.query<{
      id: string;
      order_number: string;
      total_payable_paise: string;
      order_status: string;
      payment_status: string;
    }>(
      `SELECT id, order_number, total_payable_paise, order_status, payment_status
       FROM orders WHERE id = $1 AND customer_id = $2 LIMIT 1`,
      [orderId, userId],
    );
    if (ordRes.rowCount === 0) {
      throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
    }
    const order = ordRes.rows[0]!;
    if (order.order_status === 'CANCELLED') {
      throw new BadRequestException({ code: 'ORDER_CANCELLED', message: 'Cancelled orders cannot be paid.' });
    }
    const amountPaise = Number(order.total_payable_paise);
    if (order.payment_status === 'CAPTURED') {
      return {
        configured: true,
        provider: 'already_captured',
        amountPaise,
        currency: 'INR',
        orderNumber: order.order_number,
      };
    }

    const rzpKeyId = (process.env.RAZORPAY_KEY_ID ?? '').trim();
    const rzpSecret = (process.env.RAZORPAY_KEY_SECRET ?? '').trim();
    if (!rzpKeyId || !rzpSecret) {
      return {
        configured: false,
        provider: 'razorpay_pending_kyc',
        amountPaise,
        currency: 'INR',
        orderNumber: order.order_number,
        message: 'Online UPI gateway keys await merchant KYC activation. Use Switch to Pay on Room Delivery (COD) or retry after activation.',
      };
    }

    const authHeader = Buffer.from(`${rzpKeyId}:${rzpSecret}`, 'utf8').toString('base64');
    const rzpRes = (await globalThis.fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: order.order_number,
        notes: { orderId: order.id },
      }),
    })) as unknown as { ok: boolean; json: () => Promise<unknown> };
    if (!rzpRes.ok) {
      throw new BadRequestException({
        code: 'PAYMENT_GATEWAY_UNAVAILABLE',
        message: 'Unable to initiate Razorpay order. You may switch this order to Pay on Delivery (COD).',
      });
    }
    const rzpData = (await rzpRes.json()) as { id: string };
    await this.db.query(
      `INSERT INTO payments (order_id, provider, provider_order_id, amount_paise, currency, status, idempotency_key, expires_at)
       VALUES ($1, 'razorpay', $2, $3, 'INR', 'CREATED', $4, NOW() + INTERVAL '20 minutes')
       ON CONFLICT (idempotency_key) DO UPDATE SET provider_order_id = EXCLUDED.provider_order_id, updated_at = NOW()`,
      [order.id, rzpData.id, amountPaise, `intent:${order.id}:${rzpData.id}`],
    );

    return {
      configured: true,
      provider: 'razorpay',
      keyId: rzpKeyId,
      providerOrderId: rzpData.id,
      amountPaise,
      currency: 'INR',
      orderNumber: order.order_number,
    };
  }

  @Post('verify-signature')
  @UseGuards(AuthGuard)
  async verifyRazorpaySignature(
    @Req() req: Request,
    @Body()
    body: {
      orderId?: string;
      razorpayOrderId?: string;
      razorpayPaymentId?: string;
      razorpaySignature?: string;
    },
  ) {
    const rzpSecret = (process.env.RAZORPAY_KEY_SECRET ?? '').trim();
    if (!rzpSecret) {
      throw new ForbiddenException({ code: 'GATEWAY_NOT_CONFIGURED', message: 'Razorpay merchant secret is not configured.' });
    }
    const orderId = String(body.orderId ?? '').trim();
    const rzpOrderId = String(body.razorpayOrderId ?? '').trim();
    const rzpPaymentId = String(body.razorpayPaymentId ?? '').trim();
    const rzpSig = String(body.razorpaySignature ?? '').trim();
    if (!orderId || !rzpOrderId || !rzpPaymentId || !rzpSig) {
      throw new BadRequestException({ code: 'MISSING_SIGNATURE_FIELDS', message: 'Incomplete payment verification fields.' });
    }
    if (!this.verifyHmacHex(`${rzpOrderId}|${rzpPaymentId}`, rzpSecret, rzpSig)) {
      throw new UnauthorizedException({ code: 'INVALID_PAYMENT_SIGNATURE', message: 'Payment signature mismatch.' });
    }

    return this.db.withTransaction(async (client) => {
      const payRes = await client.query<{ id: string; status: string }>(
        `SELECT p.id, p.status
         FROM payments p
         JOIN orders o ON o.id = p.order_id
         WHERE p.order_id = $1 AND o.customer_id = $2 AND p.provider_order_id = $3
         LIMIT 1 FOR UPDATE`,
        [orderId, req.principal!.userId, rzpOrderId],
      );
      if (payRes.rowCount === 0) {
        throw new NotFoundException({ code: 'PAYMENT_INTENT_NOT_FOUND', message: 'Matching payment intent not found.' });
      }
      if (payRes.rows[0]!.status !== 'CAPTURED') {
        await client.query(
          `UPDATE payments SET status = 'CAPTURED', provider_payment_id = $2, captured_at = NOW(), updated_at = NOW() WHERE id = $1`,
          [payRes.rows[0]!.id, rzpPaymentId],
        );
        await client.query(
          `UPDATE orders SET payment_status = 'CAPTURED', order_status = 'CONFIRMED', confirmed_at = COALESCE(confirmed_at, NOW()), updated_at = NOW() WHERE id = $1`,
          [orderId],
        );
        await client.query(
          `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, reason)
           VALUES ($1, 'PAYMENT_PENDING', 'CONFIRMED', $2, 'Razorpay signature verified')`,
          [orderId, req.principal!.userId],
        );
      }
      return { verified: true, orderId, status: 'CONFIRMED' };
    });
  }

  @Post('orders/:orderId/switch-to-cod')
  @UseGuards(AuthGuard)
  async switchOrderToCod(@Req() req: Request, @Param('orderId') orderId: string) {
    return this.db.withTransaction(async (client) => {
      const ordRes = await client.query<{ id: string; order_status: string; payment_status: string; customer_note: string | null }>(
        `SELECT id, order_status, payment_status, customer_note
         FROM orders WHERE id = $1 AND customer_id = $2 FOR UPDATE`,
        [orderId, req.principal!.userId],
      );
      if (ordRes.rowCount === 0) {
        throw new NotFoundException({ code: 'ORDER_NOT_FOUND', message: 'Order not found.' });
      }
      const o = ordRes.rows[0]!;
      if (o.order_status === 'CANCELLED' || o.payment_status === 'CAPTURED') {
        throw new BadRequestException({ code: 'SWITCH_COD_INVALID', message: 'This order cannot be switched to COD.' });
      }
      const nextNote = String(o.customer_note ?? '').replace(/Pay:\s*UPI/i, 'Pay: COD');
      await client.query(
        `UPDATE orders
         SET order_status = 'CONFIRMED',
             payment_status = 'AUTHORIZED',
             confirmed_at = COALESCE(confirmed_at, NOW()),
             customer_note = $2,
             updated_at = NOW()
         WHERE id = $1`,
        [orderId, nextNote],
      );
      await client.query(
        `INSERT INTO order_status_history (order_id, from_status, to_status, changed_by, reason)
         VALUES ($1, $2, 'CONFIRMED', $3, 'Customer switched payment method to COD')`,
        [orderId, o.order_status, req.principal!.userId],
      );
      return { switched: true, orderId, paymentMethod: 'COD' as const };
    });
  }

  @Post('webhooks/:provider')
  @HttpCode(200)
  async handleWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-razorpay-signature') rzpSig?: string,
    @Headers('x-webhook-signature') cfSig?: string,
    @Headers('x-webhook-event-id') eventIdHeader?: string,
  ) {
    const provider = req.params.provider;
    const rawBody = req.rawBody?.toString('utf8') ?? JSON.stringify(req.body);

    if (provider === 'razorpay') {
      const secret = process.env.RAZORPAY_WEBHOOK_SECRET ?? '';
      if (!secret || !rzpSig || !this.verifyHmacHex(rawBody, secret, rzpSig)) {
        throw new UnauthorizedException({ code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Webhook signature invalid.' });
      }
    } else if (provider === 'cashfree') {
      const secret = process.env.CASHFREE_WEBHOOK_SECRET ?? '';
      if (!secret || !cfSig || !this.verifyHmacBase64(rawBody, secret, cfSig)) {
        throw new UnauthorizedException({ code: 'INVALID_WEBHOOK_SIGNATURE', message: 'Webhook signature invalid.' });
      }
    } else if (provider === 'sandbox_mock') {
      if (process.env.NODE_ENV === 'production' || process.env.ALLOW_TEST_PAYMENT_SIMULATION !== 'true') {
        throw new UnauthorizedException({ code: 'SANDBOX_DISABLED', message: 'Sandbox simulation disabled.' });
      }
    } else {
      throw new BadRequestException({ code: 'UNSUPPORTED_PROVIDER', message: 'Unsupported payment provider.' });
    }

    const payload = req.body as {
      eventId?: string;
      event?: string;
      providerOrderId?: string;
      providerPaymentId?: string;
      amountPaise?: number;
      currency?: string;
    };

    const providerEventId = eventIdHeader ?? payload.eventId ?? `${provider}:${payload.providerPaymentId ?? Date.now()}`;

    return this.db.withTransaction(async (client) => {
      const dupCheck = await client.query(
        `INSERT INTO webhook_events (provider, provider_event_id, event_type, signature_valid, payload_json)
         VALUES ($1, $2, $3, TRUE, $4::jsonb)
         ON CONFLICT (provider, provider_event_id) DO NOTHING
         RETURNING id`,
        [provider, providerEventId, payload.event ?? 'payment.captured', JSON.stringify(payload)],
      );
      if (dupCheck.rowCount === 0) {
        return { ok: true, deduplicated: true };
      }

      if (payload.event === 'payment.captured' && payload.providerOrderId) {
        const payRes = await client.query<{ id: string; order_id: string; amount_paise: string; status: string }>(
          `SELECT id, order_id, amount_paise, status FROM payments WHERE provider_order_id = $1 FOR UPDATE`,
          [payload.providerOrderId],
        );
        if (payRes.rowCount! > 0) {
          const payment = payRes.rows[0]!;
          if (payload.amountPaise !== undefined && Number(payment.amount_paise) !== payload.amountPaise) {
            throw new BadRequestException({ code: 'AMOUNT_MISMATCH', message: 'Captured amount does not match order amount.' });
          }

          if (payment.status !== 'CAPTURED') {
            await client.query(
              `UPDATE payments SET status = 'CAPTURED', provider_payment_id = COALESCE($2, provider_payment_id), captured_at = NOW() WHERE id = $1`,
              [payment.id, payload.providerPaymentId ?? null],
            );
            await client.query(
              `UPDATE orders SET payment_status = 'CAPTURED', order_status = 'CONFIRMED', confirmed_at = NOW() WHERE id = $1`,
              [payment.order_id],
            );
            await client.query(
              `UPDATE inventory_reservations SET status = 'COMMITTED', updated_at = NOW() WHERE order_id = $1 AND status = 'RESERVED'`,
              [payment.order_id],
            );
            await client.query(
              `UPDATE carts c SET status = 'CONVERTED' FROM orders o WHERE o.id = $1 AND c.user_id = o.customer_id AND c.status = 'ACTIVE'`,
              [payment.order_id],
            );
            await client.query(
              `INSERT INTO order_status_history (order_id, from_status, to_status, reason)
               VALUES ($1, 'PAYMENT_PENDING', 'CONFIRMED', 'Verified payment webhook received')`,
              [payment.order_id],
            );

            // Post balanced double-entry ledger transaction
            const orderInfo = await client.query<{
              order_number: string;
              discount_paise: string;
              delivery_fee_paise: string;
            }>(`SELECT order_number, discount_paise, delivery_fee_paise FROM orders WHERE id = $1`, [payment.order_id]);
            const fgInfo = await client.query<{
              source_type: string;
              partner_id: string | null;
              subtotal_paise: string;
              commission_paise: string;
              partner_net_paise: string;
            }>(`SELECT source_type, partner_id, subtotal_paise, commission_paise, partner_net_paise FROM fulfillment_groups WHERE order_id = $1`, [
              payment.order_id,
            ]);
            const taxItems = await client.query<{ tax_classification: string; gst_rate_bps: number; line_total_paise: string }>(
              `SELECT tax_classification, gst_rate_bps, line_total_paise FROM order_items WHERE order_id = $1`,
              [payment.order_id],
            );

            const ownedStockGross = fgInfo.rows
              .filter((g) => g.source_type === 'NIGHTBITE_STOCK')
              .reduce((s, g) => s + Number(g.subtotal_paise), 0);
            const partnerRow = fgInfo.rows.find((g) => g.source_type === 'CANTEEN_FRESH');
            const ownedStockGst = taxItems.rows
              .filter((t) => t.tax_classification === 'PACKAGED_GOODS_GST')
              .reduce((s, t) => s + Math.round((Number(t.line_total_paise) * t.gst_rate_bps) / (10000 + t.gst_rate_bps)), 0);
            const sec95Gst = taxItems.rows
              .filter((t) => t.tax_classification === 'ECO_SEC_9_5_RESTAURANT')
              .reduce((s, t) => s + Math.round((Number(t.line_total_paise) * t.gst_rate_bps) / 10000), 0);

            const drafts = buildOrderCaptureLedgerEntries({
              totalCapturedPaise: Number(payment.amount_paise),
              ownedStockGrossPaise: ownedStockGross,
              ownedStockGstPaise: ownedStockGst,
              partnerGrossPaise: partnerRow ? Number(partnerRow.subtotal_paise) : 0,
              partnerCommissionPaise: partnerRow ? Number(partnerRow.commission_paise) : 0,
              partnerNetPayablePaise: partnerRow ? Number(partnerRow.partner_net_paise) : 0,
              sec95GstPaise: sec95Gst,
              deliveryFeePaise: Number(orderInfo.rows[0]!.delivery_fee_paise),
              discountPaise: Number(orderInfo.rows[0]!.discount_paise),
              partnerId: partnerRow?.partner_id ?? null,
            });

            const txRes = await client.query<{ id: string }>(
              `INSERT INTO ledger_transactions (reference_type, reference_id, description)
               VALUES ('payment_capture', $1, $2) ON CONFLICT DO NOTHING RETURNING id`,
              [payment.id, `Payment captured for ${orderInfo.rows[0]!.order_number}`],
            );
            if (txRes.rowCount! > 0) {
              const txId = txRes.rows[0]!.id;
              for (const d of drafts) {
                await client.query(
                  `INSERT INTO ledger_entries (transaction_id, account_id, entry_side, amount_paise, partner_id)
                   SELECT $1, id, $3, $4, $5 FROM ledger_accounts WHERE code = $2`,
                  [txId, d.accountCode, d.side, d.amountPaise, d.partnerId ?? null],
                );
              }
            }

            await client.query(
              `INSERT INTO outbox_events (aggregate_type, aggregate_id, event_type, payload_json)
               VALUES ('order', $1, 'ORDER_CONFIRMED', $2::jsonb)`,
              [payment.order_id, JSON.stringify({ orderId: payment.order_id, paymentId: payment.id })],
            );
          }
        }
      }

      await client.query(`UPDATE webhook_events SET processed = TRUE WHERE provider = $1 AND provider_event_id = $2`, [
        provider, providerEventId,
      ]);

      return { ok: true, processed: true };
    });
  }

  @Post('refunds')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('support_agent', 'operations_manager', 'finance_manager', 'super_admin')
  async requestRefund(
    @Req() req: Request,
    @Body(new ZodValidationPipe(refundRequestSchema)) body: ReturnType<typeof refundRequestSchema.parse>,
  ) {
    const res = await this.db.query<{ id: string }>(
      `INSERT INTO refunds (order_id, payment_id, refund_type, amount_paise, reason, requested_by, idempotency_key)
       SELECT o.id, p.id, $2, $3, $4, $5, $6
       FROM orders o JOIN payments p ON p.order_id = o.id AND p.status = 'CAPTURED'
       WHERE o.id = $1 AND $3 <= p.amount_paise
       ON CONFLICT (idempotency_key) DO NOTHING
       RETURNING id`,
      [body.orderId, body.refundType, body.amountPaise, body.reason, req.principal!.userId, body.idempotencyKey],
    );
    if (res.rowCount === 0) {
      throw new BadRequestException({ code: 'REFUND_INVALID', message: 'No eligible captured payment found or amount exceeds limit.' });
    }
    return { refundId: res.rows[0]!.id, status: 'PENDING_APPROVAL' };
  }

  @Post('refunds/:refundId/approve')
  @UseGuards(AuthGuard, RolesGuard)
  @Roles('finance_manager', 'super_admin')
  async approveRefund(@Req() req: Request, @Param('refundId') refundId: string) {
    return this.db.withTransaction(async (client) => {
      const refRes = await client.query<{ id: string; requested_by: string | null; status: string }>(
        `SELECT id, requested_by, status FROM refunds WHERE id = $1 FOR UPDATE`,
        [refundId],
      );
      if (refRes.rowCount === 0) {
        throw new NotFoundException({ code: 'REFUND_NOT_FOUND', message: 'Refund not found.' });
      }
      const ref = refRes.rows[0]!;
      if (ref.requested_by === req.principal!.userId) {
        throw new ForbiddenException({ code: 'DUAL_CONTROL_REQUIRED', message: 'Refund approver cannot be the same user who requested it.' });
      }
      if (ref.status !== 'PENDING_APPROVAL') {
        throw new BadRequestException({ code: 'INVALID_REFUND_STATE', message: 'Refund is not pending approval.' });
      }
      await client.query(
        `UPDATE refunds SET status = 'APPROVED', approved_by = $2 WHERE id = $1`,
        [refundId, req.principal!.userId],
      );
      await client.query(
        `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id)
         VALUES ($1, 'REFUND_APPROVED', 'refund', $2, $3)`,
        [req.principal!.userId, refundId, (req.headers['x-correlation-id'] as string) ?? 'none'],
      );
      return { approved: true, refundId };
    });
  }

  private verifyHmacHex(payload: string, secret: string, signatureHex: string): boolean {
    const expected = createHmac('sha256', secret).update(payload).digest('hex');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureHex, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }

  private verifyHmacBase64(payload: string, secret: string, signatureB64: string): boolean {
    const expected = createHmac('sha256', secret).update(payload).digest('base64');
    const a = Buffer.from(expected, 'utf8');
    const b = Buffer.from(signatureB64, 'utf8');
    return a.length === b.length && timingSafeEqual(a, b);
  }
}

@Module({ controllers: [PaymentsController] })
export class PaymentsModule {}
