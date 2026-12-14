import { Controller, Get, Module, Param, Query } from '@nestjs/common';
import { DatabaseService } from '../../common/db/database.module.js';
import { loadStoreConfigSnapshot } from '../../common/db/store-config.helper.js';

@Controller()
export class LocationsController {
  constructor(private readonly db: DatabaseService) {}

  @Get('store-config')
  async getStoreConfig(@Query('campusId') campusId?: string, @Query('hostelId') hostelId?: string) {
    return loadStoreConfigSnapshot(this.db, campusId, hostelId);
  }

  @Get('site-media')
  async getSiteMedia() {
    const res = await this.db.query<{ value_json: Record<string, unknown> }>(
      `SELECT value_json FROM application_settings WHERE key = 'site.media' LIMIT 1`,
    );
    const raw = res.rows[0]?.value_json ?? {};
    return {
      siteMedia: {
        compactLogoUrl: String(raw.compactLogoUrl ?? '/images/brand/nightbite-logo-compact.svg'),
        horizontalLogoUrl: String(raw.horizontalLogoUrl ?? '/images/brand/nightbite-logo-horizontal.svg'),
        snacksPortalImageUrl: String(raw.snacksPortalImageUrl ?? '/images/products/chips.svg'),
        canteenPortalImageUrl: String(raw.canteenPortalImageUrl ?? '/images/products/wrap.svg'),
        categoryImages: (raw.categoryImages as Record<string, string> | undefined) ?? {},
      },
    };
  }

  @Get('campuses')
  async listCampuses() {
    const result = await this.db.query(
      `SELECT c.id AS "campusId", c.code AS "campusCode", c.name AS "campusName", c.timezone,
              c.emergency_suspended AS "emergencySuspended",
              u.id AS "universityId", u.name AS "universityName",
              u.written_permission_status AS "writtenPermissionStatus",
              ci.name AS "cityName", s.name AS "stateName", co.iso_code AS "countryCode"
       FROM campuses c
       JOIN universities u ON u.id = c.university_id
       JOIN cities ci ON ci.id = u.city_id
       JOIN states s ON s.id = ci.state_id
       JOIN countries co ON co.id = s.country_id
       WHERE c.is_active = TRUE
       ORDER BY c.name ASC`,
    );
    return { campuses: result.rows };
  }

  @Get('hostels')
  async listHostels(@Query('campusId') campusId?: string) {
    const result = await this.db.query(
      `SELECT h.id AS "hostelId", h.code AS "hostelCode", h.name AS "hostelName",
              h.is_pilot AS "isPilot", h.is_serviceable AS "isServiceable",
              h.room_delivery_authorized AS "roomDeliveryAuthorized",
              dl.id AS "deliveryLocationId", dl.label AS "locationLabel",
              dl.handover_instructions AS "handoverInstructions",
              sz.estimated_delivery_min_minutes AS "estimatedMinutesMin",
              sz.estimated_delivery_max_minutes AS "estimatedMinutesMax",
              COALESCE(hss.delivery_fee_paise, sz.delivery_fee_paise)::int AS "deliveryFeePaise",
              COALESCE(hss.min_order_paise, sz.min_order_paise)::int AS "minOrderPaise",
              COALESCE((
                SELECT json_agg(json_build_object('id', hb.id, 'code', hb.code, 'name', hb.name, 'isActive', hb.is_active) ORDER BY hb.code)
                FROM hostel_blocks hb
                WHERE hb.hostel_id = h.id AND hb.is_active = TRUE
              ), '[]'::json) AS blocks
       FROM hostels h
       JOIN delivery_locations dl ON dl.hostel_id = h.id AND dl.is_approved = TRUE AND dl.is_active = TRUE
       JOIN service_zones sz ON sz.id = dl.service_zone_id AND sz.is_active = TRUE
       LEFT JOIN hostel_store_settings hss ON hss.hostel_id = h.id
       WHERE h.is_serviceable = TRUE
         AND ($1::uuid IS NULL OR h.campus_id = $1::uuid)
       ORDER BY h.is_pilot DESC, h.code ASC`,
      [campusId ?? null],
    );
    return { hostels: result.rows };
  }

  @Get('serviceability/:campusId/:hostelId')
  async checkServiceability(@Param('campusId') campusId: string, @Param('hostelId') hostelId: string) {
    const campusRes = await this.db.query<{
      emergency_suspended: boolean;
      written_permission_status: string;
    }>(
      `SELECT c.emergency_suspended, u.written_permission_status
       FROM campuses c JOIN universities u ON u.id = c.university_id
       WHERE c.id = $1 AND c.is_active = TRUE`,
      [campusId],
    );
    if (campusRes.rowCount === 0) {
      return { serviceable: false, reason: 'CAMPUS_NOT_FOUND' };
    }
    const campus = campusRes.rows[0]!;
    if (campus.emergency_suspended) {
      return { serviceable: false, reason: 'EMERGENCY_SUSPENDED' };
    }

    const snapshot = await loadStoreConfigSnapshot(this.db, campusId, hostelId);

    const hostelRes = await this.db.query(
      `SELECT id FROM hostels WHERE id = $1 AND campus_id = $2 AND is_serviceable = TRUE`,
      [hostelId, campusId],
    );

    return {
      serviceable: hostelRes.rowCount! > 0 && snapshot.isOpenNow,
      withinOperatingHours: snapshot.isOpenNow,
      availabilityMode: snapshot.availabilityMode,
      statusLabel: snapshot.statusLabel,
      operatingWindowIst: snapshot.activeWindowLabel,
      universityApprovalStatus: campus.written_permission_status,
    };
  }
}

@Module({ controllers: [LocationsController] })
export class LocationsModule {}
