import type { QueryResult, QueryResultRow } from 'pg';
import { evaluateWeeklyStoreStatus } from '@nightbite/business-rules';
import type { StoreAvailabilityMode, StoreConfigResponse, WeeklyOperatingDay } from '@nightbite/domain-types';

export interface QueryRunner {
  query<T extends QueryResultRow = QueryResultRow>(text: string, params?: unknown[]): Promise<QueryResult<T>>;
}

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;
const DISPLAY_ORDER = [1, 2, 3, 4, 5, 6, 0] as const;

export async function loadStoreConfigSnapshot(runner: QueryRunner, campusId?: string): Promise<StoreConfigResponse> {
  const settingsRes = await runner.query<{ key: string; value_json: Record<string, unknown> }>(
    `SELECT key, value_json FROM application_settings WHERE key IN ('pilot.assumptions', 'store.operations')`,
  );
  const pilotVal = settingsRes.rows.find((r) => r.key === 'pilot.assumptions')?.value_json ?? {};
  const opsVal = settingsRes.rows.find((r) => r.key === 'store.operations')?.value_json ?? {};

  const hoursRes = await runner.query<{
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

  const rawMode = String(opsVal.availabilityMode ?? 'AUTO');
  const availabilityMode: StoreAvailabilityMode =
    rawMode === 'MANUAL_OPEN' || rawMode === 'MANUAL_CLOSED' ? rawMode : 'AUTO';
  const manualReason = String(opsVal.manualReason ?? '');
  const maintenanceMode = Boolean(pilotVal.maintenanceMode ?? false);
  const campusSuspended = Boolean(pilotVal.campusSuspended ?? false);
  const canteenAccepting = pilotVal.canteenAccepting !== undefined ? Boolean(pilotVal.canteenAccepting) : true;
  const canteenCapacity = Number(pilotVal.canteenCapacity ?? 15);

  const status = evaluateWeeklyStoreStatus({
    mode: availabilityMode,
    weeklyHours,
    maintenanceMode,
    campusSuspended,
    manualReason,
  });

  return {
    deliveryFeePaise: Number(pilotVal.defaultDeliveryFeePaise ?? 1500),
    processingFeePaise: Number(pilotVal.defaultProcessingFeePaise ?? 0),
    commissionBps: Number(pilotVal.defaultCommissionBps ?? 1200),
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
