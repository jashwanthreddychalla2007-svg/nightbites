import { describe, expect, it } from 'vitest';
import {
  buildOrderCaptureLedgerEntries,
  calculateAuthoritativeOrderTotals,
  calculatePartnerCommissionSplit,
  canCancelOrder,
  canTransitionOrderStatus,
  computeCompliantDiscountBadge,
  computeMerchandisingScore,
  evaluateCouponDiscount,
  evaluateWeeklyStoreStatus,
  formatOperatingWindowBadge,
  isCatalogProductAvailable,
  isWithinIstOperatingWindow,
  rankProductsByMerchandising,
  selectCartCrossSellRecommendations,
  validateUnifiedCartSources,
  validateUploadMagicBytes,
} from '../../packages/business-rules/src/index.js';
import { formatHostelRoomAddress, formatRoomLabel } from '../../packages/localization/src/index.js';
import { updateProfileSchema } from '../../packages/validation/src/index.js';
import { isJwtTokenExpired, isSessionExpiredError, NightbiteApiError } from '../../packages/api-client/src/index.js';
import type { CartItemInput, CatalogProductView } from '../../packages/domain-types/src/index.js';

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
    expect(canTransitionOrderStatus('CONFIRMED', 'READY_FOR_PICKUP')).toBe(true);
    expect(canTransitionOrderStatus('READY_FOR_PICKUP', 'READY_FOR_PICKUP')).toBe(false);
    expect(canTransitionOrderStatus('READY_FOR_PICKUP', 'OUT_FOR_DELIVERY')).toBe(true);
    expect(canTransitionOrderStatus('READY_FOR_PICKUP', 'CANCELLED')).toBe(true);
    expect(canTransitionOrderStatus('OUT_FOR_DELIVERY', 'DELIVERED')).toBe(true);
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

  const makeMockCatalogProduct = (overrides: Partial<CatalogProductView> & Pick<CatalogProductView, 'id' | 'name'>): CatalogProductView => ({
    variantId: `${overrides.id}-var`,
    sku: `SKU-${overrides.id}`,
    slug: overrides.id,
    categorySlug: 'chips-snacks',
    categoryName: 'Chips & Packaged Snacks',
    sellerId: '11111111-1111-4111-8111-111111111101',
    sellerDisplayName: 'Nightbite Pantry',
    fulfillmentSource: 'NIGHTBITE_STOCK',
    dietaryType: 'VEG',
    prepTimeMinutes: 3,
    isSponsored: false,
    taxClassification: 'PACKAGED_GOODS_GST',
    gstRateBps: 1200,
    inStock: true,
    availableQty: 25,
    imageUrl: '/images/products/chips.svg',
    avgRating: null,
    reviewCount: 0,
    unitsSold7d: 0,
    unitsSold30d: 0,
    likesCount: 0,
    restockedAt: null,
    disclosure: {
      genericName: overrides.name,
      packQuantity: '1 Unit',
      netWeightValue: 90,
      netWeightUnit: 'g',
      unitPriceDisplay: '₹50/100g',
      mrpPaise: 5000,
      sellingPricePaise: 4500,
      prior30dLowestPaise: 4500,
      countryOfOrigin: 'India',
      manufacturerDetails: 'Nightbite Pantry',
      importerDetails: null,
      consumerCareEmail: 'support@nightbite.example',
      consumerCarePhone: '+91-9876543210',
      storageRequirements: 'Store in a cool dry place.',
      ingredientsText: 'Approved ingredients.',
      allergens: [],
      fssaiLicenseNumber: null,
    },
    ...overrides,
  });

  it('ranks high-selling & high-liked items first, drops OOS to bottom, and restores rank on restock', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    const topSeller = makeMockCatalogProduct({
      id: 'noodles-1',
      name: 'Hot Cup Masala Noodles',
      unitsSold7d: 18,
      unitsSold30d: 45,
      likesCount: 12,
      avgRating: 4.8,
      reviewCount: 8,
      availableQty: 20,
      inStock: true,
    });
    const secondSeller = makeMockCatalogProduct({
      id: 'chips-2',
      name: 'Kettle Masala Crunch Chips',
      unitsSold7d: 9,
      unitsSold30d: 22,
      likesCount: 7,
      avgRating: 4.5,
      reviewCount: 4,
      availableQty: 15,
      inStock: true,
    });
    const lowDemand = makeMockCatalogProduct({
      id: 'biscuits-3',
      name: 'Butter Crunch Cookies',
      unitsSold7d: 1,
      unitsSold30d: 2,
      likesCount: 1,
      availableQty: 30,
      inStock: true,
    });

    // Step 1: High-selling / liked item leads #1
    const initial = rankProductsByMerchandising([lowDemand, secondSeller, topSeller], { now });
    expect(initial.map((p) => p.id)).toEqual(['noodles-1', 'chips-2', 'biscuits-3']);

    // Step 2: Top seller hits OOS -> automatically drops to bottom, #2 becomes #1
    const oosTop = { ...topSeller, availableQty: 0, inStock: false };
    expect(isCatalogProductAvailable(oosTop)).toBe(false);
    const afterOos = rankProductsByMerchandising([oosTop, secondSeller, lowDemand], { now });
    expect(afterOos.map((p) => p.id)).toEqual(['chips-2', 'biscuits-3', 'noodles-1']);

    // Step 3: Restocked -> preserved historical demand + likes (+ recovery grace) brings it right back to #1
    const restockedTop = {
      ...oosTop,
      availableQty: 40,
      inStock: true,
      restockedAt: '2026-12-14T11:55:00Z',
    };
    expect(computeMerchandisingScore(restockedTop, now)).toBeGreaterThan(computeMerchandisingScore(secondSeller, now));
    const afterRestock = rankProductsByMerchandising([lowDemand, secondSeller, restockedTop], { now });
    expect(afterRestock.map((p) => p.id)).toEqual(['noodles-1', 'chips-2', 'biscuits-3']);
  });

  it('selects high-selling in-stock cross-sell items for Cart while respecting unified canteen limit', () => {
    const now = new Date('2026-12-14T12:00:00Z');
    const inCartWrap = makeMockCatalogProduct({
      id: 'wrap-canteen-a',
      variantId: '66666666-6666-4666-8666-666666666605',
      name: 'Paneer Tikka Wrap',
      categorySlug: 'fresh-meals',
      sellerId: '22222222-2222-4222-8222-222222222201',
      fulfillmentSource: 'CANTEEN_FRESH',
      unitsSold7d: 25,
      unitsSold30d: 60,
      availableQty: null,
      inStock: true,
    });
    const conflictingCanteenB = makeMockCatalogProduct({
      id: 'momos-canteen-b',
      name: 'Steamed Veg Momos',
      categorySlug: 'fresh-meals',
      sellerId: '22222222-2222-4222-8222-222222222299',
      fulfillmentSource: 'CANTEEN_FRESH',
      unitsSold7d: 40,
      unitsSold30d: 90,
      availableQty: null,
      inStock: true,
    });
    const topDrink = makeMockCatalogProduct({
      id: 'cold-brew',
      name: 'Cold Brew Iced Coffee',
      categorySlug: 'cold-beverages',
      unitsSold7d: 14,
      unitsSold30d: 35,
      likesCount: 9,
      availableQty: 18,
      inStock: true,
    });
    const oosHighSeller = makeMockCatalogProduct({
      id: 'oos-chocolate',
      name: 'Dark Roast Chocolate Bar',
      categorySlug: 'chocolates-sweets',
      unitsSold7d: 50,
      unitsSold30d: 100,
      availableQty: 0,
      inStock: false,
    });

    const suggestions = selectCartCrossSellRecommendations({
      catalog: [inCartWrap, conflictingCanteenB, topDrink, oosHighSeller],
      cartItems: [canteenA],
      limit: 3,
      now,
    });

    // Excludes item already in cart, OOS item, and conflicting second canteen partner
    expect(suggestions.map((s) => s.id)).toEqual(['cold-brew']);
  });

  it('formats hostel, block and room cleanly without duplication', () => {
    expect(formatRoomLabel({ blockCode: 'A', roomNumber: '202' })).toBe('Room A 202');
    expect(formatRoomLabel({ blockCode: 'a', roomNumber: 'A-202' })).toBe('Room A 202');
    expect(formatRoomLabel({ blockCode: 'A', roomNumber: 'Room 202' })).toBe('Room A 202');
    expect(
      formatHostelRoomAddress({ hostelCode: 'BH13', blockCode: 'A', roomNumber: '202' }),
    ).toBe('BH13 · Room A 202');
    expect(
      formatHostelRoomAddress({ hostelCode: 'BH13', blockCode: 'A', roomNumber: '', emptyRoomLabel: 'Add Room' }),
    ).toBe('BH13 · Block A · Add Room');
    expect(
      formatHostelRoomAddress({ hostelCode: 'BH13', blockCode: 'A', roomNumber: 'Gate' }),
    ).toBe('BH13 · Block A · Gate');
  });

  it('detects expired JWT tokens and 401 session-expired API errors cleanly', () => {
    const expiredExp = Math.floor(Date.now() / 1000) - 60;
    const activeExp = Math.floor(Date.now() / 1000) + 3600;
    const makeJwt = (exp: number) => {
      const header = Buffer.from(JSON.stringify({ alg: 'HS256' })).toString('base64url');
      const payload = Buffer.from(JSON.stringify({ sub: 'u1', exp })).toString('base64url');
      return `${header}.${payload}.sig`;
    };

    expect(isJwtTokenExpired(makeJwt(expiredExp))).toBe(true);
    expect(isJwtTokenExpired(makeJwt(activeExp))).toBe(false);
    expect(isJwtTokenExpired('malformed')).toBe(true);

    expect(isSessionExpiredError(new NightbiteApiError('Session has expired.', 401, 'TOKEN_EXPIRED'))).toBe(true);
    expect(isSessionExpiredError(new Error('Session has expired.'))).toBe(true);
    expect(isSessionExpiredError(new NightbiteApiError('Bad request', 400, 'INVALID_COUPON'))).toBe(false);
  });
});
