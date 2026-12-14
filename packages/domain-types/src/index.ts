export type CurrencyCode = 'INR';
export type Paise = number; // Always safe integer paise (e.g. ₹15.00 = 1500)

export type ThemeMode = 'midnight' | 'modern' | 'system';
export type SupportedLocale = 'en-IN' | 'hi-IN' | 'te-IN' | 'pa-IN';

export const ROLE_CODES = [
  'customer',
  'rider',
  'inventory_operator',
  'canteen_operator',
  'canteen_manager',
  'support_agent',
  'operations_manager',
  'finance_manager',
  'campus_manager',
  'security_admin',
  'super_admin',
] as const;

export type RoleCode = (typeof ROLE_CODES)[number];

export type FulfillmentSource = 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH';
export type DietaryType = 'VEG' | 'VEGAN' | 'NON_VEG' | 'EGG' | 'NA';
export type TaxClassification = 'PACKAGED_GOODS_GST' | 'ECO_SEC_9_5_RESTAURANT' | 'EXEMPT';
export type PublicationStatus = 'DRAFT' | 'PUBLISHED' | 'RECALLED' | 'ARCHIVED';

// 7 Independent State Machines
export type CustomerOrderStatus =
  | 'PAYMENT_PENDING'
  | 'CONFIRMED'
  | 'IN_PREPARATION'
  | 'READY_FOR_PICKUP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'FAILED_REFUNDED';

export type PaymentStatus =
  | 'INITIATED'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'FAILED'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type InventoryReservationStatus = 'RESERVED' | 'COMMITTED' | 'RELEASED' | 'EXPIRED';

export type FulfillmentStatus =
  | 'PENDING'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'PACKING_OR_PREPARING'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'CANCELLED';

export type DeliveryStatus =
  | 'UNASSIGNED'
  | 'ASSIGNED'
  | 'PICKING_UP'
  | 'OUT_FOR_DELIVERY'
  | 'ARRIVED_AT_HANDOVER'
  | 'DELIVERED'
  | 'FAILED';

export type RefundStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED'
  | 'PROCESSING'
  | 'SUCCEEDED'
  | 'FAILED'
  | 'REJECTED';

export type SettlementStatus = 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PAID' | 'FAILED';

export interface CampusLocationSummary {
  countryCode: string;
  stateName: string;
  cityName: string;
  universityId: string;
  universityName: string;
  campusId: string;
  campusCode: string;
  campusName: string;
  timezone: string;
  writtenPermissionStatus: 'PROPOSED_PENDING' | 'APPROVED' | 'SUSPENDED';
  emergencySuspended: boolean;
}

export interface HostelBlockInfo {
  id: string;
  code: string;
  name: string;
  isActive: boolean;
}

export interface HostelDeliveryPoint {
  hostelId: string;
  hostelCode: string;
  hostelName: string;
  isPilot: boolean;
  isServiceable?: boolean;
  roomDeliveryAuthorized: boolean;
  deliveryLocationId: string;
  locationLabel: string;
  handoverInstructions: string;
  deliveryFeePaise: Paise;
  minOrderPaise: Paise;
  estimatedMinutesMin: number;
  estimatedMinutesMax: number;
  blocks?: HostelBlockInfo[];
}

export interface CustomerRoomAddress {
  hostelId: string;
  hostelCode: string;
  hostelName: string;
  blockCode: string;
  roomNumber: string;
  dropPreference: 'ROOM_DOOR' | 'BLOCK_LOBBY' | 'CALL_ON_ARRIVAL';
}

export interface LegalMetrologyDisclosure {
  genericName: string;
  packQuantity: string;
  netWeightValue: number;
  netWeightUnit: 'g' | 'kg' | 'ml' | 'l' | 'pcs';
  unitPriceDisplay: string;
  mrpPaise: Paise;
  sellingPricePaise: Paise;
  prior30dLowestPaise: Paise;
  countryOfOrigin: string;
  manufacturerDetails: string;
  importerDetails: string | null;
  consumerCareEmail: string;
  consumerCarePhone: string;
  storageRequirements: string;
  ingredientsText: string;
  allergens: string[];
  fssaiLicenseNumber: string | null;
}

export interface CatalogProductVariantView {
  variantId: string;
  sku: string;
  label: string;
  packQuantity: string;
  sellingPricePaise: Paise;
  mrpPaise: Paise;
  unitPriceDisplay: string;
  availableQty: number | null;
  inStock: boolean;
}

export interface CatalogProductView {
  id: string;
  variantId: string;
  sku: string;
  slug: string;
  name: string;
  categorySlug: string;
  categoryName: string;
  sellerId: string;
  sellerDisplayName: string;
  fulfillmentSource: FulfillmentSource;
  dietaryType: DietaryType;
  prepTimeMinutes: number;
  isSponsored: boolean;
  taxClassification: TaxClassification;
  gstRateBps: number;
  inStock: boolean;
  availableQty: number | null;
  imageUrl: string;
  avgRating?: number | null;
  reviewCount?: number;
  unitsSold7d?: number;
  unitsSold30d?: number;
  likesCount?: number;
  merchScore?: number;
  restockedAt?: string | null;
  hostelId?: string | null;
  isEnabledForHostel?: boolean;
  hostelSellingPricePaise?: Paise | null;
  variants?: CatalogProductVariantView[];
  disclosure: LegalMetrologyDisclosure;
}

export interface CartItemInput {
  variantId: string;
  sellerId: string;
  partnerId: string | null;
  fulfillmentSource: FulfillmentSource;
  title: string;
  quantity: number;
  unitPricePaise: Paise;
  mrpPaise: Paise;
  gstRateBps: number;
  taxClassification: TaxClassification;
  customizations?: Record<string, string>;
}

export interface OrderPricingBreakdown {
  currency: CurrencyCode;
  subtotalPaise: Paise;
  discountPaise: Paise;
  taxPaise: Paise;
  deliveryFeePaise: Paise;
  processingFeePaise?: Paise;
  totalPayablePaise: Paise;
  pickupPointCount: number;
  partnerIds: string[];
}

export interface PilotAssumptionsConfig {
  university: string;
  hostel: string;
  maxPartnersPerOrder: number;
  maxPickupPoints: number;
  defaultCommissionBps: number;
  defaultDeliveryFeePaise: Paise;
  defaultProcessingFeePaise?: Paise;
  operatingHours: string;
  targetAovPaise: Paise;
  isSyntheticPlanningAssumption: boolean;
}

export type StoreAvailabilityMode = 'AUTO' | 'MANUAL_OPEN' | 'MANUAL_CLOSED';

export interface WeeklyOperatingDay {
  dayOfWeek: number; // 0 = Sunday .. 6 = Saturday
  dayName: string;
  isActive: boolean;
  opensAt: string; // HH:MM (24-hour IST)
  closesAt: string; // HH:MM (24-hour IST; < opensAt means next day +1d)
}

export interface StoreConfigResponse {
  hostelId?: string | null;
  hostelCode?: string | null;
  deliveryFeePaise: Paise;
  processingFeePaise: Paise;
  minOrderPaise?: Paise;
  commissionBps: number;
  maintenanceMode: boolean;
  campusSuspended: boolean;
  canteenAccepting?: boolean;
  canteenCapacity?: number;
  availabilityMode: StoreAvailabilityMode;
  manualReason: string;
  timezone: string;
  isOpenNow: boolean;
  statusLabel: string;
  activeWindowLabel: string;
  weeklyHours: WeeklyOperatingDay[];
}

export interface AdminBannerView {
  id: string;
  hostelId?: string | null;
  hostelCode?: string | null;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
}

export interface AdminCategoryView {
  id: string;
  hostelId?: string | null;
  slug: string;
  name: string;
  iconName: string | null;
  sortOrder: number;
  isActive: boolean;
  productCount?: number;
}

export interface AdminCouponView {
  id: string;
  hostelId?: string | null;
  code: string;
  discountType: 'FLAT_PAISE' | 'PERCENT_BPS';
  discountValue: number;
  maxDiscountPaise: Paise | null;
  minOrderPaise: Paise;
  firstOrderOnly: boolean;
  maxRedemptionsTotal: number | null;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
}

export interface HostelStockAllocationRow {
  productId: string;
  variantId: string;
  sku: string;
  name: string;
  fulfillmentSource: FulfillmentSource;
  byHostel: Record<
    string,
    {
      hostelCode: string;
      warehouseId: string;
      quantityOnHand: number;
      quantityReserved: number;
      quantitySellable: number;
    }
  >;
}

export interface AdminRiderView {
  id: string;
  displayName: string;
  phone: string;
  username?: string | null;
  staffCode?: string | null;
  hasPasscode?: boolean;
  vehicleType: 'ON_FOOT' | 'BICYCLE' | 'SCOOTER';
  assignedHostelCode: string;
  isActive: boolean;
  isOnline: boolean;
  activeDeliveriesCount: number;
}

export interface SiteMediaConfig {
  compactLogoUrl: string;
  horizontalLogoUrl: string;
  snacksPortalImageUrl: string;
  canteenPortalImageUrl: string;
  categoryImages: Record<string, string>;
}
