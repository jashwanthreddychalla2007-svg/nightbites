import { Body, Controller, Get, Module, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { receiveInventoryBatchSchema } from '@nightbite/validation';
import { DatabaseService } from '../../common/db/database.module.js';
import { AuthGuard } from '../../common/guards/auth.guard.js';
import { Roles, RolesGuard } from '../../common/guards/roles.guard.js';
import { ZodValidationPipe } from '../../common/pipes/zod-validation.pipe.js';

@Controller('inventory')
@UseGuards(AuthGuard, RolesGuard)
@Roles('inventory_operator', 'operations_manager', 'super_admin')
export class InventoryController {
  constructor(private readonly db: DatabaseService) {}

  @Get('balances')
  async listBalances(@Query('warehouseId') warehouseId?: string) {
    const res = await this.db.query(
      `SELECT ib.warehouse_id AS "warehouseId", ib.variant_id AS "variantId",
              ci.sku, ci.name, pv.label AS "variantLabel",
              ib.quantity_on_hand AS "quantityOnHand",
              ib.quantity_reserved AS "quantityReserved",
              ib.quantity_sellable AS "quantitySellable",
              ib.reorder_threshold AS "reorderThreshold"
       FROM inventory_balances ib
       JOIN product_variants pv ON pv.id = ib.variant_id
       JOIN catalog_items ci ON ci.id = pv.catalog_item_id
       WHERE ($1::uuid IS NULL OR ib.warehouse_id = $1::uuid)
       ORDER BY ib.quantity_sellable ASC`,
      [warehouseId ?? null],
    );
    return { balances: res.rows };
  }

  @Get('batches/expiring')
  async listExpiringBatches() {
    const res = await this.db.query(
      `SELECT b.id, b.batch_code AS "batchCode", ci.name, b.expiry_date AS "expiryDate",
              b.quantity_available AS "quantityAvailable", b.status
       FROM inventory_batches b
       JOIN product_variants pv ON pv.id = b.variant_id
       JOIN catalog_items ci ON ci.id = pv.catalog_item_id
       WHERE b.status = 'ACTIVE' AND b.quantity_available > 0
       ORDER BY b.expiry_date ASC LIMIT 50`,
    );
    return { batches: res.rows };
  }

  @Post('receive')
  async receiveGoods(
    @Req() req: Request,
    @Body(new ZodValidationPipe(receiveInventoryBatchSchema)) body: ReturnType<typeof receiveInventoryBatchSchema.parse>,
  ) {
    return this.db.withTransaction(async (client) => {
      const batchRes = await client.query<{ id: string }>(
        `INSERT INTO inventory_batches (
           warehouse_id, variant_id, supplier_id, batch_code, manufactured_on, expiry_date,
           unit_cost_paise, quantity_received, quantity_available, status
         ) VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8, $8, 'ACTIVE')
         RETURNING id`,
        [
          body.warehouseId,
          body.variantId,
          body.supplierId ?? null,
          body.batchCode,
          body.manufacturedOn ?? null,
          body.expiryDate,
          body.unitCostPaise,
          body.quantityReceived,
        ],
      );
      const batchId = batchRes.rows[0]!.id;

      await client.query(
        `INSERT INTO inventory_balances (warehouse_id, variant_id, quantity_on_hand, quantity_reserved)
         VALUES ($1, $2, $3, 0)
         ON CONFLICT (warehouse_id, variant_id)
         DO UPDATE SET quantity_on_hand = inventory_balances.quantity_on_hand + EXCLUDED.quantity_on_hand, updated_at = NOW()`,
        [body.warehouseId, body.variantId, body.quantityReceived],
      );

      await client.query(
        `INSERT INTO inventory_movements (warehouse_id, batch_id, variant_id, movement_type, quantity_delta, reference_type, reference_id, reason, performed_by)
         VALUES ($1, $2, $3, 'GRN_RECEIVE', $4, 'batch', $2, 'Goods received', $5)`,
        [body.warehouseId, batchId, body.variantId, body.quantityReceived, req.principal!.userId],
      );

      return { received: true, batchId };
    });
  }

  @Post('wastage')
  async recordWastage(
    @Req() req: Request,
    @Body() body: { warehouseId: string; batchId: string; quantity: number; reason: 'EXPIRED' | 'DAMAGED_IN_STORAGE' | 'QUALITY_FAILURE' | 'RECALLED' },
  ) {
    return this.db.withTransaction(async (client) => {
      const bRes = await client.query<{ variant_id: string; unit_cost_paise: string }>(
        `UPDATE inventory_batches
         SET quantity_available = quantity_available - $2
         WHERE id = $1 AND quantity_available >= $2
         RETURNING variant_id, unit_cost_paise`,
        [body.batchId, body.quantity],
      );
      if (bRes.rowCount === 0) {
        return { recorded: false, reason: 'INSUFFICIENT_BATCH_QTY' };
      }
      const b = bRes.rows[0]!;
      const lossPaise = Number(b.unit_cost_paise) * body.quantity;
      await client.query(
        `INSERT INTO wastage_records (warehouse_id, batch_id, quantity, reason, cost_loss_paise, recorded_by)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [body.warehouseId, body.batchId, body.quantity, body.reason, lossPaise, req.principal!.userId],
      );
      await client.query(
        `UPDATE inventory_balances SET quantity_on_hand = GREATEST(quantity_reserved, quantity_on_hand - $3), updated_at = NOW() WHERE warehouse_id = $1 AND variant_id = $2`,
        [body.warehouseId, b.variant_id, body.quantity],
      );
      return { recorded: true, costLossPaise: lossPaise };
    });
  }

  @Post('batches/:batchId/quarantine')
  async quarantineBatch(@Req() req: Request, @Param('batchId') batchId: string) {
    await this.db.query(`UPDATE inventory_batches SET status = 'QUARANTINED' WHERE id = $1`, [batchId]);
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id)
       VALUES ($1, 'BATCH_QUARANTINED', 'inventory_batch', $2, $3)`,
      [req.principal!.userId, batchId, (req.headers['x-correlation-id'] as string) ?? 'none'],
    );
    return { quarantined: true };
  }

  @Post('items/:catalogItemId/recall')
  async recallProduct(@Req() req: Request, @Param('catalogItemId') catalogItemId: string) {
    await this.db.query(`UPDATE catalog_items SET publication_status = 'RECALLED' WHERE id = $1`, [catalogItemId]);
    await this.db.query(
      `UPDATE inventory_batches b SET status = 'RECALLED'
       FROM product_variants pv WHERE pv.id = b.variant_id AND pv.catalog_item_id = $1`,
      [catalogItemId],
    );
    await this.db.query(
      `INSERT INTO audit_logs (actor_id, action, resource_type, resource_id, correlation_id)
       VALUES ($1, 'PRODUCT_RECALLED', 'catalog_item', $2, $3)`,
      [req.principal!.userId, catalogItemId, (req.headers['x-correlation-id'] as string) ?? 'none'],
    );
    return { recalled: true };
  }
}

@Module({ controllers: [InventoryController] })
export class InventoryModule {}
