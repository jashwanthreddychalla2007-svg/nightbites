import { describe, expect, it } from 'vitest';
import {
  buildOrderCaptureLedgerEntries,
  calculateAuthoritativeOrderTotals,
  calculatePartnerCommissionSplit,
  canCancelOrder,
  canTransitionOrderStatus,
  computeCompliantDiscountBadge,
  evaluateCouponDiscount,
  evaluateWeeklyStoreStatus,
  formatOperatingWindowBadge,
  isWithinIstOperatingWindow,
  validateUnifiedCartSources,
  validateUploadMagicBytes,
} from '../../packages/business-rules/src/index.js';
import { updateProfileSchema } from '../../packages/validation/src/index.js';
import type { CartItemInput } from '../../packages/domain-types/src/index.js';

const ownedSnack: CartItemInput = {
  variantId: '66666666-6666-4666-8666-666666666601',
  sellerId: '11111111-1111-4111-8111-111111111101',
  partnerId: null,
  fulfillmentSource: 'NIGHTBITE_STOCK',
  title: 'Kettle Masala Chips',
  quantity: 2,
  unitPricePaise: 4500,
  mrpPaise: 5000,
  gstRateBps: 1200,
  taxClassification: 'PACKAGED_GOODS_GST',
};

const canteenA: CartItemInput = {
  variantId: '66666666-6666-4666-8666-666666666605',
  sellerId: '11111111-1111-4111-8111-111111111102',
  partnerId: '22222222-2222-4222-8222-222222222201',
  fulfillmentSource: 'CANTEEN_FRESH',
  title: 'Paneer Wrap',
  quantity: 1,
  unitPricePaise: 11900,
  mrpPaise: 11900,
  gstRateBps: 500,
  taxClassification: 'ECO_SEC_9_5_RESTAURANT',
};

const canteenB: CartItemInput = {
  ...canteenA,
  variantId: '66666666-6666-4666-8666-666666666699',
  sellerId: '11111111-1111-4111-8111-111111111199',
  partnerId: '22222222-4222-4222-8222-222222222299',
};

describe('NIGHTBITE Business Rules & Validation', () => {
  it('allows owned stock + 1 canteen partner (2 pickup points)', () => {
    const res = validateUnifiedCartSources([ownedSnack, canteenA]);
    expect(res.valid).toBe(true);
    expect(res.pickupPointCount).toBe(2);
    expect(res.partnerIds).toHaveLength(1);
  });

  it('rejects mixing 2 different canteen partners in one cart', () => {
    const res = validateUnifiedCartSources([ownedSnack, canteenA, canteenB]);
    expect(res.valid).toBe(false);
    expect(res.errorCode).toBe('MAX_CANTEEN_PARTNERS_EXCEEDED');
  });

  it('calculates authoritative integer paise totals with only delivery and processing fees (no taxes)', () => {
    const pricing = calculateAuthoritativeOrderTotals({
      items: [ownedSnack, canteenA],
      deliveryFeePaise: 1500,
      processingFeePaise: 500,
      discountPaise: 0,
    });
    expect(pricing.subtotalPaise).toBe(9000 + 11900);
    expect(pricing.taxPaise).toBe(0);
    expect(pricing.deliveryFeePaise).toBe(1500);
    expect(pricing.processingFeePaise).toBe(500);
    expect(pricing.totalPayablePaise).toBe(20900 + 1500 + 500);
  });

  it('evaluates first-order coupon rules without negative totals', () => {
    const coupon = {
      code: 'WELCOME20',
      discountType: 'PERCENT_BPS' as const,
      discountValue: 2000,
      maxDiscountPaise: 4000,
      minOrderPaise: 9900,
      firstOrderOnly: true,
      isActive: true,
    };
    expect(evaluateCouponDiscount({ coupon, subtotalPaise: 20000, userPriorOrderCount: 0 }).discountPaise).toBe(4000);
    expect(evaluateCouponDiscount({ coupon, subtotalPaise: 20000, userPriorOrderCount: 1 }).valid).toBe(false);
  });

  it('builds strictly balanced double-entry ledger lines', () => {
    const entries = buildOrderCaptureLedgerEntries({
      totalCapturedPaise: 22995,
      ownedStockGrossPaise: 9000,
      ownedStockGstPaise: 964,
      partnerGrossPaise: 11900,
      partnerCommissionPaise: 1428,
      partnerNetPayablePaise: 10472,
      sec95GstPaise: 595,
      deliveryFeePaise: 1500,
      discountPaise: 0,
      partnerId: '22222222-2222-4222-8222-222222222201',
    });
    const debits = entries.filter((e) => e.side === 'DEBIT').reduce((s, e) => s + e.amountPaise, 0);
    const credits = entries.filter((e) => e.side === 'CREDIT').reduce((s, e) => s + e.amountPaise, 0);
    expect(debits).toBe(credits);
  });

  it('enforces order state machine & fresh-prep cancellation limits', () => {
    expect(canTransitionOrderStatus('CONFIRMED', 'IN_PREPARATION')).toBe(true);
    expect(canTransitionOrderStatus('DELIVERED', 'CANCELLED')).toBe(false);
    expect(canCancelOrder('CONFIRMED', false)).toBe(true);
    expect(canCancelOrder('CONFIRMED', true)).toBe(false);
  });

  it('validates magic bytes for PNG & PDF uploads and blocks spoofed files', () => {
    expect(validateUploadMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d]), 'image/png')).toBe(true);
    expect(validateUploadMagicBytes(new Uint8Array([0x3c, 0x73, 0x63, 0x72]), 'image/png')).toBe(false);
    expect(validateUploadMagicBytes(new Uint8Array([0x25, 0x50, 0x44, 0x46]), 'application/pdf')).toBe(true);
  });

  it('splits partner commission at configurable 12% (1200 bps)', () => {
    const split = calculatePartnerCommissionSplit(10000, 1200);
    expect(split.commissionPaise).toBe(1200);
    expect(split.partnerNetPayablePaise).toBe(8800);
  });

  it('prevents fake discounts above 30-day lowest prior price', () => {
    expect(computeCompliantDiscountBadge(5000, 4500).hasGenuineReduction).toBe(false);
    const genuine = computeCompliantDiscountBadge(4500, 5000);
    expect(genuine.hasGenuineReduction).toBe(true);
    expect(genuine.percentOff).toBe(10);
  });

  it('checks Asia/Kolkata operating hours (18:30-22:30)', () => {
    expect(isWithinIstOperatingWindow(new Date('2026-12-11T14:00:00Z'), '18:30', '22:30')).toBe(true);
    expect(isWithinIstOperatingWindow(new Date('2026-12-11T09:30:00Z'), '18:30', '22:30')).toBe(false);
  });

  it('rejects mass assignment fields on profile update', () => {
    expect(updateProfileSchema.safeParse({ fullName: 'Student', role: 'super_admin' }).success).toBe(false);
  });

  it('supports overnight (+1d) IST operating windows and Manual OPEN/CLOSE overrides', () => {
    expect(formatOperatingWindowBadge('09:00', '02:00')).toBe('9:00 AM – 2:00 AM (+1d)');
    expect(formatOperatingWindowBadge('18:30', '22:30')).toBe('6:30 PM – 10:30 PM');

    const schedule = [
      { dayOfWeek: 0, dayName: 'Sunday', isActive: true, opensAt: '09:00', closesAt: '02:00' },
      { dayOfWeek: 1, dayName: 'Monday', isActive: true, opensAt: '09:00', closesAt: '02:00' },
      { dayOfWeek: 2, dayName: 'Tuesday', isActive: true, opensAt: '09:00', closesAt: '02:00' },
      { dayOfWeek: 3, dayName: 'Wednesday', isActive: true, opensAt: '09:00', closesAt: '02:00' },
      { dayOfWeek: 4, dayName: 'Thursday', isActive: true, opensAt: '09:00', closesAt: '02:00' },
      { dayOfWeek: 5, dayName: 'Friday', isActive: true, opensAt: '09:00', closesAt: '02:00' },
      { dayOfWeek: 6, dayName: 'Saturday', isActive: true, opensAt: '09:00', closesAt: '02:00' },
    ];

    // 2026-12-13T19:30:00Z = 2026-12-14 01:00 AM IST (after midnight, inside previous day's 9AM-2AM (+1d))
    expect(
      evaluateWeeklyStoreStatus({ mode: 'AUTO', weeklyHours: schedule, now: new Date('2026-12-13T19:30:00Z') }).isOpenNow,
    ).toBe(true);
    // 2026-12-13T21:00:00Z = 2026-12-14 02:30 AM IST (outside 2:00 AM close)
    expect(
      evaluateWeeklyStoreStatus({ mode: 'AUTO', weeklyHours: schedule, now: new Date('2026-12-13T21:00:00Z') }).isOpenNow,
    ).toBe(false);
    // Manual override overrides schedule
    expect(
      evaluateWeeklyStoreStatus({ mode: 'MANUAL_OPEN', weeklyHours: schedule, now: new Date('2026-12-13T21:00:00Z') }).isOpenNow,
    ).toBe(true);
    expect(
      evaluateWeeklyStoreStatus({ mode: 'MANUAL_CLOSED', weeklyHours: schedule, now: new Date('2026-12-13T19:30:00Z') }).isOpenNow,
    ).toBe(false);
  });
});
