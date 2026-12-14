import { BadRequestException, Body, Controller, Get, Module, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { validateUploadMagicBytes } from '@nightbite/business-rules';
import { ALLOWED_SUPPORT_MIME_TYPES, createSupportTicketSchema } from '@nightbite/validation';
import { DatabaseService } from '../../common/db/database.module.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

@Controller('support')
@UseGuards(AuthGuard)
export class SupportController {
  constructor(private readonly db: DatabaseService) {}

  @Get('tickets')
  async listMyTickets(@Req() req: Request) {
    const res = await this.db.query(
      `SELECT st.id, st.ticket_number AS "ticketNumber", st.category, st.subject, st.status, st.priority,
              st.ack_due_at AS "ackDueAt", st.resolution_due_at AS "resolutionDueAt", st.created_at AS "createdAt",
              o.order_number AS "orderNumber",
              COALESCE((SELECT sm.body FROM support_messages sm WHERE sm.ticket_id = st.id ORDER BY sm.created_at ASC LIMIT 1), '') AS message
       FROM support_tickets st
       LEFT JOIN orders o ON o.id = st.order_id
       WHERE st.user_id = $1
       ORDER BY st.created_at DESC LIMIT 50`,
      [req.principal!.userId],
    );
    return { tickets: res.rows };
  }

  @Post('tickets')
  async createTicket(
    @Req() req: Request,
    @Body(new ZodValidationPipe(createSupportTicketSchema)) body: ReturnType<typeof createSupportTicketSchema.parse>,
  ) {
    const ticketNumber = `NB-TKT-${Date.now().toString().slice(-6)}`;
    return this.db.withTransaction(async (client) => {
      let resolvedOrderId = body.orderId ?? null;
      if (!resolvedOrderId && body.orderNumber) {
        const ordRes = await client.query<{ id: string }>(
          `SELECT id FROM orders WHERE UPPER(order_number) = UPPER($1) AND customer_id = $2 LIMIT 1`,
          [body.orderNumber.trim(), req.principal!.userId],
        );
        resolvedOrderId = ordRes.rows[0]?.id ?? null;
      }
      const subjectWithOrder =
        !resolvedOrderId && body.orderNumber ? `[${body.orderNumber.trim()}] ${body.subject}` : body.subject;
      const tktRes = await client.query<{ id: string }>(
        `INSERT INTO support_tickets (ticket_number, user_id, order_id, category, subject)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [ticketNumber, req.principal!.userId, resolvedOrderId, body.category, subjectWithOrder],
      );
      const ticketId = tktRes.rows[0]!.id;
      await client.query(
        `INSERT INTO support_messages (ticket_id, sender_id, sender_role, body)
         VALUES ($1, $2, 'CUSTOMER', $3)`,
        [ticketId, req.principal!.userId, body.message],
      );
      return {
        ticketId,
        ticketNumber,
        slaPolicy: { acknowledgementHours: 48, resolutionDays: 30 },
      };
    });
  }

  @Post('tickets/:ticketId/attachment-validate')
  validateAttachment(@Param('ticketId') ticketId: string, @Body() body: { mimeType: string; base64Sample: string }) {
    if (!ALLOWED_SUPPORT_MIME_TYPES.has(body.mimeType)) {
      throw new BadRequestException({ code: 'INVALID_ATTACHMENT_TYPE', message: 'Only JPEG, PNG, WEBP, or PDF files are allowed.' });
    }
    const bytes = Buffer.from(body.base64Sample, 'base64');
    if (!validateUploadMagicBytes(bytes, body.mimeType)) {
      throw new BadRequestException({ code: 'MAGIC_BYTE_MISMATCH', message: 'File content does not match declared MIME type.' });
    }
    return { valid: true, ticketId, storageBucket: process.env.STORAGE_BUCKET_PRIVATE ?? 'nightbite-private-docs' };
  }
}

@Module({ controllers: [SupportController] })
export class SupportModule {}
