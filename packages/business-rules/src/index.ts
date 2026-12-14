import type {
  CartItemInput,
  CatalogProductView,
  CustomerOrderStatus,
  OrderPricingBreakdown,
  Paise,
  PilotAssumptionsConfig,
  StoreAvailabilityMode,
  WeeklyOperatingDay,
} from '@nightbite/domain-types';

export const DEFAULT_PILOT_ASSUMPTIONS: PilotAssumptionsConfig = {
  university: 'LPU',
  hostel: 'BH13',
  maxPartnersPerOrder: 1,
  maxPickupPoints: 2,
  defaultCommissionBps: 1200, // 12% configurable assumption
  defaultDeliveryFeePaise: 1500, // ₹15.00
  defaultProcessingFeePaise: 0, // Configurable from Admin Portal
  operatingHours: '18:30-22:30 IST',
  targetAovPaise: 20000, // ₹200.00
  isSyntheticPlanningAssumption: true,
};

export interface CartValidationResult {
  valid: boolean;
  errorCode?: 'EMPTY_CART' | 'MAX_CANTEEN_PARTNERS_EXCEEDED' | 'MAX_PICKUP_POINTS_EXCEEDED' | 'INVALID_PRICE_OR_QTY';
  message?: string;
  partnerIds: string[];
  pickupPointCount: number;
}

/**
 * Enforces the NIGHTBITE unified cart invariant:
 * One order may combine NIGHTBITE-owned inventory + at most `maxPartnersPerOrder` (1) canteen partner,
 * resulting in at most `maxPickupPoints` (2) physical pickup stops.
 */
export function validateUnifiedCartSources(
  items: readonly CartItemInput[],
  config: Pick<PilotAssumptionsConfig, 'maxPartnersPerOrder' | 'maxPickupPoints'> = DEFAULT_PILOT_ASSUMPTIONS,
): CartValidationResult {
  if (items.length === 0) {
    return { valid: false, errorCode: 'EMPTY_CART', message: 'Cart cannot be empty.', partnerIds: [], pickupPointCount: 0 };
  }

  let usesOwnedStock = false;
  const partnerSet = new Set<string>();

  for (const item of items) {
    if (!Number.isInteger(item.quantity) || item.quantity <= 0 || !Number.isInteger(item.unitPricePaise) || item.unitPricePaise <= 0) {
      return { valid: false, errorCode: 'INVALID_PRICE_OR_QTY', message: 'Invalid item quantity or unit price.', partnerIds: [], pickupPointCount: 0 };
    }
    if (item.fulfillmentSource === 'NIGHTBITE_STOCK') {
      usesOwnedStock = true;
    } else if (item.partnerId) {
      partnerSet.add(item.partnerId);
    }
  }

  const partnerIds = Array.from(partnerSet);
  if (partnerIds.length > config.maxPartnersPerOrder) {
    return {
      valid: false,
      errorCode: 'MAX_CANTEEN_PARTNERS_EXCEEDED',
      message: `Orders can include fresh meals from at most ${config.maxPartnersPerOrder} canteen partner at a time.`,
      partnerIds,
      pickupPointCount: partnerIds.length + (usesOwnedStock ? 1 : 0),
    };
  }

  const pickupPointCount = partnerIds.length + (usesOwnedStock ? 1 : 0);
  if (pickupPointCount > config.maxPickupPoints) {
    return {
      valid: false,
      errorCode: 'MAX_PICKUP_POINTS_EXCEEDED',
      message: `Maximum ${config.maxPickupPoints} pickup points allowed per order.`,
      partnerIds,
      pickupPointCount,
    };
  }

  return { valid: true, partnerIds, pickupPointCount };
}

export interface CouponRuleInput {
  code: string;
  discountType: 'FLAT_PAISE' | 'PERCENT_BPS';
  discountValue: number;
  maxDiscountPaise: Paise | null;
  minOrderPaise: Paise;
  firstOrderOnly: boolean;
  isActive: boolean;
}

/**
 * Evaluates single-coupon discount server-side (prevents coupon stacking & negative totals).
 */
export function evaluateCouponDiscount(params: {
  coupon: CouponRuleInput;
  subtotalPaise: Paise;
  userPriorOrderCount: number;
}): { valid: boolean; discountPaise: Paise; reason?: string } {
  const { coupon, subtotalPaise, userPriorOrderCount } = params;
  if (!coupon.isActive) {
    return { valid: false, discountPaise: 0, reason: 'Coupon is inactive or expired.' };
  }
  if (coupon.firstOrderOnly && userPriorOrderCount > 0) {
    return { valid: false, discountPaise: 0, reason: 'Coupon is valid on first order only.' };
  }
  if (subtotalPaise < coupon.minOrderPaise) {
    return { valid: false, discountPaise: 0, reason: 'Minimum order amount not reached for coupon.' };
  }
  let discountPaise =
    coupon.discountType === 'FLAT_PAISE'
      ? coupon.discountValue
      : Math.round((subtotalPaise * coupon.discountValue) / 10000);
  if (coupon.maxDiscountPaise !== null) {
    discountPaise = Math.min(discountPaise, coupon.maxDiscountPaise);
  }
  discountPaise = Math.min(Math.max(0, discountPaise), subtotalPaise);
  return { valid: true, discountPaise };
}

/**
 * Computes authoritative server-side totals in integer paise.
 */
export function calculateAuthoritativeOrderTotals(params: {
  items: readonly CartItemInput[];
  deliveryFeePaise: Paise;
  processingFeePaise?: Paise;
  discountPaise: Paise;
  config?: Pick<PilotAssumptionsConfig, 'maxPartnersPerOrder' | 'maxPickupPoints'>;
}): OrderPricingBreakdown {
  const sourceCheck = validateUnifiedCartSources(params.items, params.config);
  if (!sourceCheck.valid) {
    throw new Error(sourceCheck.errorCode ?? 'INVALID_CART');
  }

  let subtotalPaise = 0;

  for (const item of params.items) {
    subtotalPaise += item.unitPricePaise * item.quantity;
  }

  const clampedDiscount = Math.min(Math.max(0, Math.trunc(params.discountPaise)), subtotalPaise);
  const deliveryFeePaise = Math.max(0, Math.trunc(params.deliveryFeePaise));
  const processingFeePaise = Math.max(0, Math.trunc(params.processingFeePaise ?? 0));
  const totalPayablePaise = subtotalPaise - clampedDiscount + deliveryFeePaise + processingFeePaise;

  return {
    currency: 'INR',
    subtotalPaise,
    discountPaise: clampedDiscount,
    taxPaise: 0,
    deliveryFeePaise,
    processingFeePaise,
    totalPayablePaise,
    pickupPointCount: sourceCheck.pickupPointCount,
    partnerIds: sourceCheck.partnerIds,
  };
}

export function calculatePartnerCommissionSplit(grossPartnerPaise: Paise, commissionBps: number): {
  grossPartnerPaise: Paise;
  commissionPaise: Paise;
  partnerNetPayablePaise: Paise;
} {
  if (!Number.isInteger(grossPartnerPaise) || grossPartnerPaise < 0) {
    throw new Error('INVALID_GROSS_AMOUNT');
  }
  if (!Number.isInteger(commissionBps) || commissionBps < 0 || commissionBps > 5000) {
    throw new Error('INVALID_COMMISSION_BPS');
  }
  const commissionPaise = Math.round((grossPartnerPaise * commissionBps) / 10000);
  const partnerNetPayablePaise = grossPartnerPaise - commissionPaise;
  return { grossPartnerPaise, commissionPaise, partnerNetPayablePaise };
}

export interface LedgerEntryDraft {
  accountCode: string;
  side: 'DEBIT' | 'CREDIT';
  amountPaise: Paise;
  partnerId?: string | null;
}

/**
 * Generates strictly balanced double-entry ledger lines when an order payment is captured.
 * Guarantees SUM(DEBIT) === SUM(CREDIT) and never classifies partner pass-through as NIGHTBITE revenue.
 */
export function buildOrderCaptureLedgerEntries(params: {
  totalCapturedPaise: Paise;
  ownedStockGrossPaise: Paise;
  ownedStockGstPaise: Paise;
  partnerGrossPaise: Paise;
  partnerCommissionPaise: Paise;
  partnerNetPayablePaise: Paise;
  sec95GstPaise: Paise;
  deliveryFeePaise: Paise;
  discountPaise: Paise;
  partnerId: string | null;
}): LedgerEntryDraft[] {
  const entries: LedgerEntryDraft[] = [];

  if (params.totalCapturedPaise > 0) {
    entries.push({ accountCode: '1010_GATEWAY_CLEARING', side: 'DEBIT', amountPaise: params.totalCapturedPaise });
  }
  if (params.discountPaise > 0) {
    entries.push({ accountCode: '5040_DISCOUNT_EXP', side: 'DEBIT', amountPaise: params.discountPaise });
  }

  const ownedNetRevenue = Math.max(0, params.ownedStockGrossPaise - params.ownedStockGstPaise);
  if (ownedNetRevenue > 0) {
    entries.push({ accountCode: '4010_OWNED_STOCK_REV', side: 'CREDIT', amountPaise: ownedNetRevenue });
  }
  if (params.ownedStockGstPaise > 0) {
    entries.push({ accountCode: '2020_GST_RETAIL_PAYABLE', side: 'CREDIT', amountPaise: params.ownedStockGstPaise });
  }
  if (params.partnerNetPayablePaise > 0) {
    entries.push({
      accountCode: '2010_PARTNER_PAYABLE',
      side: 'CREDIT',
      amountPaise: params.partnerNetPayablePaise,
      partnerId: params.partnerId,
    });
  }
  if (params.partnerCommissionPaise > 0) {
    entries.push({ accountCode: '4020_COMMISSION_REV', side: 'CREDIT', amountPaise: params.partnerCommissionPaise });
  }
  if (params.sec95GstPaise > 0) {
    entries.push({ accountCode: '2030_GST_SEC9_5_PAYABLE', side: 'CREDIT', amountPaise: params.sec95GstPaise });
  }
  if (params.deliveryFeePaise > 0) {
    entries.push({ accountCode: '4030_DELIVERY_FEE_REV', side: 'CREDIT', amountPaise: params.deliveryFeePaise });
  }

  const totalDebit = entries.filter((e) => e.side === 'DEBIT').reduce((s, e) => s + e.amountPaise, 0);
  const totalCredit = entries.filter((e) => e.side === 'CREDIT').reduce((s, e) => s + e.amountPaise, 0);
  if (totalDebit !== totalCredit) {
    throw new Error(`UNBALANCED_LEDGER_TX: debit=${totalDebit} credit=${totalCredit}`);
  }
  return entries;
}

const ORDER_TRANSITIONS: Record<CustomerOrderStatus, CustomerOrderStatus[]> = {
  PAYMENT_PENDING: ['CONFIRMED', 'READY_FOR_PICKUP', 'CANCELLED', 'FAILED_REFUNDED'],
  CONFIRMED: ['IN_PREPARATION', 'READY_FOR_PICKUP', 'CANCELLED', 'FAILED_REFUNDED'],
  IN_PREPARATION: ['READY_FOR_PICKUP', 'CANCELLED', 'FAILED_REFUNDED'],
  READY_FOR_PICKUP: ['OUT_FOR_DELIVERY', 'CANCELLED', 'FAILED_REFUNDED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'CANCELLED', 'FAILED_REFUNDED'],
  DELIVERED: [],
  CANCELLED: [],
  FAILED_REFUNDED: [],
};

export function canTransitionOrderStatus(from: CustomerOrderStatus, to: CustomerOrderStatus): boolean {
  return ORDER_TRANSITIONS[from].includes(to);
}

export function canCancelOrder(status: CustomerOrderStatus, hasFreshCanteenPrepStarted: boolean): boolean {
  if (status === 'PAYMENT_PENDING') return true;
  if (status === 'CONFIRMED' && !hasFreshCanteenPrepStarted) return true;
  return false;
}

export function computeCompliantDiscountBadge(sellingPricePaise: Paise, prior30dLowestPaise: Paise): {
  hasGenuineReduction: boolean;
  referencePriorPricePaise: Paise;
  savingsPaise: Paise;
  percentOff: number;
} {
  if (sellingPricePaise >= prior30dLowestPaise || prior30dLowestPaise <= 0) {
    return { hasGenuineReduction: false, referencePriorPricePaise: prior30dLowestPaise, savingsPaise: 0, percentOff: 0 };
  }
  const savingsPaise = prior30dLowestPaise - sellingPricePaise;
  const percentOff = Math.floor((savingsPaise * 100) / prior30dLowestPaise);
  return { hasGenuineReduction: true, referencePriorPricePaise: prior30dLowestPaise, savingsPaise, percentOff };
}

export function toMinutesFromHHMM(hhmm: string): number {
  const [hStr, mStr] = hhmm.split(':');
  return Number(hStr ?? 0) * 60 + Number(mStr ?? 0);
}

export function format12HourIst(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h24 = Number(hStr ?? 0);
  const m = String(Number(mStr ?? 0)).padStart(2, '0');
  const period = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${m} ${period}`;
}

export function formatOperatingWindowBadge(opensAtHHMM: string, closesAtHHMM: string): string {
  const overnight = toMinutesFromHHMM(closesAtHHMM) < toMinutesFromHHMM(opensAtHHMM);
  return `${format12HourIst(opensAtHHMM)} – ${format12HourIst(closesAtHHMM)}${overnight ? ' (+1d)' : ''}`;
}

const IST_DAY_INDEX: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export function getIstDateParts(now: Date): { dayOfWeek: number; minutesOfDay: number; hhmm: string } {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Kolkata',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = fmt.formatToParts(now);
  const weekday = parts.find((p) => p.type === 'weekday')?.value ?? 'Mon';
  const rawHour = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? '0');
  const dayOfWeek = IST_DAY_INDEX[weekday] ?? 1;
  const hhmm = `${String(rawHour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
  return { dayOfWeek, minutesOfDay: rawHour * 60 + minute, hhmm };
}

export function isWithinIstOperatingWindow(now: Date, opensAtHHMM: string, closesAtHHMM: string): boolean {
  const { minutesOfDay } = getIstDateParts(now);
  const opensMin = toMinutesFromHHMM(opensAtHHMM);
  const closesMin = toMinutesFromHHMM(closesAtHHMM);
  if (closesMin < opensMin) {
    return minutesOfDay >= opensMin || minutesOfDay < closesMin;
  }
  return minutesOfDay >= opensMin && minutesOfDay <= closesMin;
}

export function evaluateWeeklyStoreStatus(params: {
  mode: StoreAvailabilityMode;
  weeklyHours: readonly WeeklyOperatingDay[];
  now?: Date;
  maintenanceMode?: boolean;
  campusSuspended?: boolean;
  manualReason?: string;
}): {
  isOpenNow: boolean;
  statusLabel: string;
  activeWindowLabel: string;
} {
  const now = params.now ?? new Date();
  const { dayOfWeek, minutesOfDay } = getIstDateParts(now);
  const todayRule = params.weeklyHours.find((d) => d.dayOfWeek === dayOfWeek);
  const prevDow = (dayOfWeek + 6) % 7;
  const prevRule = params.weeklyHours.find((d) => d.dayOfWeek === prevDow);

  const defaultWindow = todayRule?.isActive
    ? formatOperatingWindowBadge(todayRule.opensAt, todayRule.closesAt)
    : 'Closed today by schedule';

  if (params.maintenanceMode) {
    return {
      isOpenNow: false,
      statusLabel: 'Maintenance Mode Enabled by Admin',
      activeWindowLabel: defaultWindow,
    };
  }
  if (params.campusSuspended) {
    return {
      isOpenNow: false,
      statusLabel: 'Campus Delivery Temporarily Suspended',
      activeWindowLabel: defaultWindow,
    };
  }
  if (params.mode === 'MANUAL_OPEN') {
    return {
      isOpenNow: true,
      statusLabel: params.manualReason?.trim() || 'Manual OPEN Override · Manually kept LIVE by Admin',
      activeWindowLabel: defaultWindow,
    };
  }
  if (params.mode === 'MANUAL_CLOSED') {
    return {
      isOpenNow: false,
      statusLabel: params.manualReason?.trim() || 'Manual CLOSE Override · Manually paused by Admin',
      activeWindowLabel: defaultWindow,
    };
  }

  // Automatic 7-day IST schedule (supports overnight +1d rollover)
  if (prevRule?.isActive) {
    const prevOpen = toMinutesFromHHMM(prevRule.opensAt);
    const prevClose = toMinutesFromHHMM(prevRule.closesAt);
    if (prevClose < prevOpen && minutesOfDay < prevClose) {
      return {
        isOpenNow: true,
        statusLabel: 'Automatic Schedule · Open (overnight window)',
        activeWindowLabel: formatOperatingWindowBadge(prevRule.opensAt, prevRule.closesAt),
      };
    }
  }

  if (todayRule?.isActive) {
    const openMin = toMinutesFromHHMM(todayRule.opensAt);
    const closeMin = toMinutesFromHHMM(todayRule.closesAt);
    const openToday = closeMin < openMin ? minutesOfDay >= openMin : minutesOfDay >= openMin && minutesOfDay < closeMin;
    if (openToday) {
      return {
        isOpenNow: true,
        statusLabel: 'Automatic Schedule · Open Now (IST)',
        activeWindowLabel: formatOperatingWindowBadge(todayRule.opensAt, todayRule.closesAt),
      };
    }
  }

  return {
    isOpenNow: false,
    statusLabel: 'Automatic Schedule · Outside Operating Hours (IST)',
    activeWindowLabel: defaultWindow,
  };
}

/**
 * Validates file signature magic bytes for safe support/partner document uploads (JPEG, PNG, WEBP, PDF <= 5MB).
 */
export function validateUploadMagicBytes(bytes: Uint8Array, declaredMime: string, maxBytes = 5 * 1024 * 1024): boolean {
  if (bytes.length === 0 || bytes.length > maxBytes) return false;
  if (declaredMime === 'image/png') {
    return bytes.length >= 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47;
  }
  if (declaredMime === 'image/jpeg') {
    return bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (declaredMime === 'image/webp') {
    return (
      bytes.length >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  if (declaredMime === 'application/pdf') {
    return bytes.length >= 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
  }
  return false;
}

const RESTOCK_RECOVERY_WINDOW_MS = 72 * 60 * 60 * 1000;

/**
 * Determines whether a catalogue item can currently be purchased.
 */
export function isCatalogProductAvailable(
  product: Pick<CatalogProductView, 'inStock' | 'availableQty'>,
): boolean {
  return Boolean(product.inStock && (product.availableQty === null || product.availableQty > 0));
}

/**
 * Computes the non-manipulative merchandising score from real demand signals:
 * recent 7d & 30d units sold, customer likes (favorites), verified review quality,
 * restock recovery grace boost for proven bestsellers, and transparent sponsored tie-break.
 */
export function computeMerchandisingScore(
  product: Pick<
    CatalogProductView,
    | 'unitsSold7d'
    | 'unitsSold30d'
    | 'likesCount'
    | 'reviewCount'
    | 'avgRating'
    | 'restockedAt'
    | 'isSponsored'
    | 'inStock'
    | 'availableQty'
  >,
  now: Date = new Date(),
): number {
  const unitsSold7d = Math.max(0, Number(product.unitsSold7d ?? 0) || 0);
  const unitsSold30d = Math.max(0, Number(product.unitsSold30d ?? 0) || 0);
  const likesCount = Math.max(0, Number(product.likesCount ?? 0) || 0);
  const reviewCount = Math.max(0, Number(product.reviewCount ?? 0) || 0);
  const avgRating =
    typeof product.avgRating === 'number' && Number.isFinite(product.avgRating) ? product.avgRating : null;

  const salesScore = Math.log1p(unitsSold7d) * 28 + Math.log1p(unitsSold30d) * 18;
  const likesScore = Math.log1p(likesCount) * 16;
  const ratingScore =
    avgRating !== null && reviewCount > 0 && avgRating > 2.5
      ? (avgRating - 2.5) * Math.min(reviewCount, 12) * 2.5
      : 0;

  let restockBoost = 0;
  if (
    isCatalogProductAvailable(product) &&
    (unitsSold30d > 0 || likesCount > 0) &&
    typeof product.restockedAt === 'string' &&
    product.restockedAt.length > 0
  ) {
    const restockedMs = Date.parse(product.restockedAt);
    if (Number.isFinite(restockedMs)) {
      const ageMs = now.getTime() - restockedMs;
      if (ageMs >= 0 && ageMs <= RESTOCK_RECOVERY_WINDOW_MS) {
        restockBoost = 6;
      }
    }
  }

  const sponsoredTieBreak = product.isSponsored ? 2 : 0;
  return Math.round((salesScore + likesScore + ratingScore + restockBoost + sponsoredTieBreak) * 10000) / 10000;
}

/**
 * Ranks products with available items strictly above out-of-stock items, then by descending
 * merchandising score (high-selling + high-liked items first), so OOS items drop to the
 * bottom and automatically climb back up when restocked.
 */
export function rankProductsByMerchandising<T extends CatalogProductView>(
  products: readonly T[],
  options: { now?: Date } = {},
): T[] {
  const now = options.now ?? new Date();
  return [...products].sort((a, b) => {
    const aAvail = isCatalogProductAvailable(a) ? 1 : 0;
    const bAvail = isCatalogProductAvailable(b) ? 1 : 0;
    if (aAvail !== bAvail) return bAvail - aAvail;

    const scoreDiff = computeMerchandisingScore(b, now) - computeMerchandisingScore(a, now);
    if (Math.abs(scoreDiff) > 0.0001) return scoreDiff;

    const soldDiff = (b.unitsSold30d ?? 0) - (a.unitsSold30d ?? 0);
    if (soldDiff !== 0) return soldDiff;

    const likesDiff = (b.likesCount ?? 0) - (a.likesCount ?? 0);
    if (likesDiff !== 0) return likesDiff;

    return a.name.localeCompare(b.name);
  });
}

function productToCartCandidate(product: CatalogProductView): CartItemInput {
  return {
    variantId: product.variantId,
    sellerId: product.sellerId,
    partnerId: product.fulfillmentSource === 'CANTEEN_FRESH' ? product.sellerId : null,
    fulfillmentSource: product.fulfillmentSource,
    title: product.name,
    quantity: 1,
    unitPricePaise: product.disclosure.sellingPricePaise,
    mrpPaise: product.disclosure.mrpPaise,
    gstRateBps: product.gstRateBps,
    taxClassification: product.taxClassification,
  };
}

/**
 * Selects high-selling, in-stock cross-sell add-ons for Cart Drawer / Checkout Bag:
 * - Excludes items already in cart (any matching variant) and out-of-stock SKUs
 * - Enforces single-canteen-partner + max-2-pickup-points safety rule
 * - Prioritizes complementary categories + highest real merchandising score
 */
export function selectCartCrossSellRecommendations<T extends CatalogProductView>(params: {
  catalog: readonly T[];
  cartItems: readonly CartItemInput[];
  limit?: number;
  now?: Date;
  config?: Pick<PilotAssumptionsConfig, 'maxPartnersPerOrder' | 'maxPickupPoints'>;
}): T[] {
  const { catalog, cartItems, limit = 4, now = new Date(), config = DEFAULT_PILOT_ASSUMPTIONS } = params;
  if (limit <= 0) return [];

  const cartVariantIds = new Set(cartItems.map((c) => c.variantId));
  const cartProductMeta = cartItems
    .map((c) => catalog.find((p) => p.variantId === c.variantId || p.variants?.some((v) => v.variantId === c.variantId)))
    .filter((p): p is T => Boolean(p));
  const cartCategories = new Set(cartProductMeta.map((p) => p.categorySlug));

  const eligible = catalog.filter((product) => {
    if (!isCatalogProductAvailable(product)) return false;
    if (cartVariantIds.has(product.variantId)) return false;
    if (product.variants?.some((v) => cartVariantIds.has(v.variantId))) return false;
    const candidateCart = [...cartItems, productToCartCandidate(product)];
    return validateUnifiedCartSources(candidateCart, config).valid;
  });

  return [...eligible]
    .sort((a, b) => {
      const aCompl = cartCategories.size > 0 && !cartCategories.has(a.categorySlug) ? 12 : 0;
      const bCompl = cartCategories.size > 0 && !cartCategories.has(b.categorySlug) ? 12 : 0;
      const aImpulse = a.disclosure.sellingPricePaise <= 8000 ? 4 : 0;
      const bImpulse = b.disclosure.sellingPricePaise <= 8000 ? 4 : 0;

      const aTotal = computeMerchandisingScore(a, now) + aCompl + aImpulse;
      const bTotal = computeMerchandisingScore(b, now) + bCompl + bImpulse;
      if (Math.abs(bTotal - aTotal) > 0.0001) return bTotal - aTotal;

      return a.name.localeCompare(b.name);
    })
    .slice(0, limit);
}
