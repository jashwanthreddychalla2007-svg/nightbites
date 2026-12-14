import type { QueryResult, QueryResultRow } from 'pg';
import { evaluateWeeklyStoreStatus } from '@nightbite/business-rules';
import type { StoreAvailabilityMode, StoreConfigResponse, WeeklyOperatingDay } from '@nightbite/domain-types';

export interface QueryRunner {
  query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export async function loadStoreConfigSnapshot(
  runner: QueryRunner,
  campusId?: string,
  hostelId?: string,
): Promise<StoreConfigResponse> {
  const settingsRes = await runner.query<{ key: string; value_json: Record<string, unknown> }>(
    `SELECT key, value_json FROM application_settings WHERE key IN ('pilot.assumptions', 'store.operations')`,
  );
  const pilotVal = settingsRes.rows.find((r) => r.key === 'pilot.assumptions')?.value_json ?? {};
  const opsVal = settingsRes.rows.find((r) => r.key === 'store.operations')?.value_json ?? {};

  let hostelRow: {
    code: string;
    availability_mode: string;
    manual_reason: string;
    delivery_fee_paise: string;
    processing_fee_paise: string;
    min_order_paise: string;
    commission_bps: number;
    canteen_accepting: boolean;
    canteen_capacity: number;
    maintenance_mode: boolean;
  } | null = null;

  if (hostelId) {
    const hRes = await runner.query<{
      code: string;
      availability_mode: string;
      manual_reason: string;
      delivery_fee_paise: string;
      processing_fee_paise: string;
      min_order_paise: string;
      commission_bps: number;
      canteen_accepting: boolean;
      canteen_capacity: number;
      maintenance_mode: boolean;
    }>(
      `SELECT h.code,
              COALESCE(hss.availability_mode, 'AUTO') AS availability_mode,
              COALESCE(hss.manual_reason, '') AS manual_reason,
              COALESCE(hss.delivery_fee_paise, 1500)::text AS delivery_fee_paise,
              COALESCE(hss.processing_fee_paise, 0)::text AS processing_fee_paise,
              COALESCE(hss.min_order_paise, 0)::text AS min_order_paise,
              COALESCE(hss.commission_bps, 1200)::int AS commission_bps,
              COALESCE(hss.canteen_accepting, TRUE) AS canteen_accepting,
              COALESCE(hss.canteen_capacity, 15)::int AS canteen_capacity,
              COALESCE(hss.maintenance_mode, FALSE) AS maintenance_mode
       FROM hostels h
       LEFT JOIN hostel_store_settings hss ON hss.hostel_id = h.id
       WHERE h.id = $1::uuid
       LIMIT 1`,
      [hostelId],
    );
    hostelRow = hRes.rows[0] ?? null;
  }

  let hoursRes = hostelId
    ? await runner.query<{
        day_of_week: number;
        is_active: boolean;
        opens_at: string;
        closes_at: string;
      }>(
        `SELECT day_of_week, is_active,
                to_char(opens_at, 'HH24:MI') AS opens_at,
                to_char(closes_at, 'HH24:MI') AS closes_at
         FROM hostel_operating_hours
         WHERE hostel_id = $1::uuid`,
        [hostelId],
      )
    : { rows: [] };

  if (!hoursRes.rows.length) {
    hoursRes = await runner.query<{
      day_of_week: number;
      is_active: boolean;
      opens_at: string;
      closes_at: string;
    }>(
      `SELECT oh.day_of_week, oh.is_active,
              to_char(oh.opens_at, 'HH24:MI') AS opens_at,
              to_char(oh.closes_at, 'HH24:MI') AS closes_at
       FROM operating_hours oh
       JOIN campuses c ON c.id = oh.campus_id
       WHERE ($1::uuid IS NOT NULL AND oh.campus_id = $1::uuid)
          OR ($1::uuid IS NULL AND c.is_active = TRUE)`,
      [campusId ?? null],
    );
  }

  const hourMap = new Map<number, { isActive: boolean; opensAt: string; closesAt: string }>();
  for (const row of hoursRes.rows) {
    if (!hourMap.has(row.day_of_week)) {
      hourMap.set(row.day_of_week, {
        isActive: Boolean(row.is_active),
        opensAt: row.opens_at || '18:30',
        closesAt: row.closes_at || '22:30',
      });
    }
  }

  const weeklyHours: WeeklyOperatingDay[] = DISPLAY_ORDER.map((dow) => {
    const existing = hourMap.get(dow);
    return {
      dayOfWeek: dow,
      dayName: DAY_NAMES[dow]!,
      isActive: existing?.isActive ?? true,
      opensAt: existing?.opensAt ?? '18:30',
      closesAt: existing?.closesAt ?? '22:30',
    };
  });

  const rawMode = hostelRow ? hostelRow.availability_mode : String(opsVal.availabilityMode ?? 'AUTO');
  const availabilityMode: StoreAvailabilityMode =
    rawMode === 'MANUAL_OPEN' || rawMode === 'MANUAL_CLOSED' ? rawMode : 'AUTO';
  const manualReason = hostelRow ? hostelRow.manual_reason : String(opsVal.manualReason ?? '');
  const maintenanceMode = hostelRow ? hostelRow.maintenance_mode : Boolean(pilotVal.maintenanceMode ?? false);
  const campusSuspended = Boolean(pilotVal.campusSuspended ?? false);
  const canteenAccepting = hostelRow
    ? hostelRow.canteen_accepting
    : pilotVal.canteenAccepting !== undefined
      ? Boolean(pilotVal.canteenAccepting)
      : true;
  const canteenCapacity = hostelRow ? hostelRow.canteen_capacity : Number(pilotVal.canteenCapacity ?? 15);

  const status = evaluateWeeklyStoreStatus({
    mode: availabilityMode,
    weeklyHours,
    maintenanceMode,
    campusSuspended,
    manualReason,
  });

  return {
    hostelId: hostelId ?? null,
    hostelCode: hostelRow?.code ?? null,
    deliveryFeePaise: hostelRow ? Number(hostelRow.delivery_fee_paise) : Number(pilotVal.defaultDeliveryFeePaise ?? 1500),
    processingFeePaise: hostelRow ? Number(hostelRow.processing_fee_paise) : Number(pilotVal.defaultProcessingFeePaise ?? 0),
    minOrderPaise: hostelRow ? Number(hostelRow.min_order_paise) : 0,
    commissionBps: hostelRow ? hostelRow.commission_bps : Number(pilotVal.defaultCommissionBps ?? 1200),
    maintenanceMode,
    campusSuspended,
    canteenAccepting,
    canteenCapacity,
    availabilityMode,
    manualReason,
    timezone: String(opsVal.timezone ?? 'Asia/Kolkata'),
    isOpenNow: status.isOpenNow,
    statusLabel: status.statusLabel,
    activeWindowLabel: status.activeWindowLabel,
    weeklyHours,
  };
}
