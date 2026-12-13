import type {
  CartItemInput,
  CustomerOrderStatus,
  OrderPricingBreakdown,
  Paise,
  PilotAssumptionsConfig,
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
  PAYMENT_PENDING: ['CONFIRMED', 'CANCELLED', 'FAILED_REFUNDED'],
  CONFIRMED: ['IN_PREPARATION', 'CANCELLED', 'FAILED_REFUNDED'],
  IN_PREPARATION: ['READY_FOR_PICKUP', 'FAILED_REFUNDED'],
  READY_FOR_PICKUP: ['OUT_FOR_DELIVERY', 'FAILED_REFUNDED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'FAILED_REFUNDED'],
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

export function isWithinIstOperatingWindow(now: Date, opensAtHHMM: string, closesAtHHMM: string): boolean {
  const istFormatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const currentHHMM = istFormatter.format(now);
  return currentHHMM >= opensAtHHMM && currentHHMM <= closesAtHHMM;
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
