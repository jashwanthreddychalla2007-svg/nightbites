'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  calculateAuthoritativeOrderTotals,
  canCancelOrder,
  DEFAULT_PILOT_ASSUMPTIONS,
  evaluateCouponDiscount,
  evaluateWeeklyStoreStatus,
  rankProductsByMerchandising,
  validateUnifiedCartSources,
  type CouponRuleInput,
} from '@nightbite/business-rules';
import { isJwtTokenExpired, isSessionExpiredError, NightbiteApiClient } from '@nightbite/api-client';
import { formatHostelRoomAddress } from '@nightbite/localization';
import type {
  AdminBannerView,
  AdminCategoryView,
  AdminCouponView,
  CartItemInput,
  CatalogProductVariantView,
  CatalogProductView,
  CustomerOrderStatus,
  CustomerRoomAddress,
  DietaryType,
  FulfillmentSource,
  HostelDeliveryPoint,
  OrderPricingBreakdown,
  SiteMediaConfig,
  StoreAvailabilityMode,
  SupportedLocale,
  ThemeMode,
  WeeklyOperatingDay,
} from '@nightbite/domain-types';
import { CATEGORIES, PILOT_HOSTELS, SYNTHETIC_DEMO_CATALOG } from '@/data/catalog';

const LIVE_COUPONS: Record<string, CouponRuleInput> = {
  WELCOME20: {
    code: 'WELCOME20',
    discountType: 'PERCENT_BPS',
    discountValue: 2000,
    maxDiscountPaise: 4000,
    minOrderPaise: 9900,
    firstOrderOnly: true,
    isActive: true,
  },
  STUDY50: {
    code: 'STUDY50',
    discountType: 'FLAT_PAISE',
    discountValue: 2500,
    maxDiscountPaise: 2500,
    minOrderPaise: 14900,
    firstOrderOnly: false,
    isActive: true,
  },
};

export interface CustomerSessionState {
  isSignedIn: boolean;
  provider: 'google' | 'phone' | 'email';
  fullName: string;
  email: string;
  phone: string;
  accessToken?: string | undefined;
}

export interface OrderTimelineEntry {
  fromStatus?: string | null;
  toStatus: string;
  reason?: string | null;
  createdAt: string;
}

export interface LocalOrderRecord {
  orderId: string;
  orderNumber: string;
  createdAt: string;
  status: CustomerOrderStatus;
  items: CartItemInput[];
  pricing: OrderPricingBreakdown;
  couponCode: string | null;
  hostelId: string;
  hostelCode: string;
  hostelName: string;
  blockCode: string;
  roomNumber: string;
  dropPreference: CustomerRoomAddress['dropPreference'];
  hostelLabel: string;
  customerName: string;
  customerContact: string;
  paymentMethod: 'COD' | 'UPI_ONLINE';
  deliverySlot: string;
  hasSnacks: boolean;
  hasCanteenFresh: boolean;
  handoverOtpPreview?: string | undefined;
  deliveryStatus?: string | undefined;
  assignedRiderName?: string | undefined;
  assignedRiderPhone?: string | undefined;
  assignedAt?: string | undefined;
  pickedUpAt?: string | undefined;
  deliveredAt?: string | undefined;
  cancelledAt?: string | undefined;
  cancellationReason?: string | undefined;
  timeline?: OrderTimelineEntry[] | undefined;
  isTestOrder: boolean;
}

export interface StoreConfigState {
  maintenanceMode: boolean;
  campusSuspended: boolean;
  commissionBps: number;
  deliveryFeePaise: number;
  processingFeePaise: number;
  canteenAccepting: boolean;
  canteenCapacity: number;
  availabilityMode: StoreAvailabilityMode;
  manualReason: string;
  isOpenNow: boolean;
  statusLabel: string;
  activeWindowLabel: string;
  weeklyHours: WeeklyOperatingDay[];
}

export interface AdminAuditEvent {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  detail: string;
}

export interface SupportTicketRecord {
  id: string;
  ticketNumber: string;
  category: string;
  orderNumber?: string | undefined;
  subject: string;
  message: string;
  customerName: string;
  hostelLabel: string;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  createdAt: string;
}

export interface NewProductInput {
  sku: string;
  name: string;
  categorySlug: string;
  fulfillmentSource: FulfillmentSource;
  dietaryType: DietaryType;
  packQuantity: string;
  netWeightValue: number;
  netWeightUnit: 'g' | 'kg' | 'ml' | 'l' | 'pcs';
  mrpPaise: number;
  sellingPricePaise: number;
  prepTimeMinutes: number;
  availableQty: number;
  imageUrl: string;
  ingredientsText: string;
  countryOfOrigin?: string;
}

export interface NewHostelInput {
  hostelCode: string;
  hostelName: string;
  blocks: string[];
  deliveryFeePaise: number;
  minOrderPaise: number;
  estimatedMinutesMin: number;
  estimatedMinutesMax: number;
  roomDeliveryAuthorized: boolean;
}

const DEFAULT_WEEKLY_HOURS: WeeklyOperatingDay[] = [
  { dayOfWeek: 1, dayName: 'Monday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 2, dayName: 'Tuesday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 3, dayName: 'Wednesday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 4, dayName: 'Thursday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 5, dayName: 'Friday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 6, dayName: 'Saturday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 0, dayName: 'Sunday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
];

const DEFAULT_SITE_MEDIA: SiteMediaConfig = {
  compactLogoUrl: '/images/brand/nightbite-logo-compact.svg',
  horizontalLogoUrl: '/images/brand/nightbite-logo-horizontal.svg',
  snacksPortalImageUrl: '/images/products/chips.svg',
  canteenPortalImageUrl: '/images/products/wrap.svg',
  categoryImages: {
    'chips-crisps': '/images/products/chips.svg',
    'cold-beverages': '/images/products/coldbrew.svg',
    'instant-meals': '/images/products/noodles.svg',
    'chocolates-sweets': '/images/products/chocolate.svg',
    'fresh-meals': '/images/products/wrap.svg',
    'study-combos': '/images/products/combo.svg',
  },
};

const DEFAULT_STORE_CONFIG: StoreConfigState = {
  maintenanceMode: false,
  campusSuspended: false,
  commissionBps: DEFAULT_PILOT_ASSUMPTIONS.defaultCommissionBps,
  deliveryFeePaise: DEFAULT_PILOT_ASSUMPTIONS.defaultDeliveryFeePaise,
  processingFeePaise: DEFAULT_PILOT_ASSUMPTIONS.defaultProcessingFeePaise ?? 0,
  canteenAccepting: true,
  canteenCapacity: 15,
  availabilityMode: 'AUTO',
  manualReason: '',
  isOpenNow: true,
  statusLabel: 'Store Online',
  activeWindowLabel: '6:30 PM – 10:30 PM',
  weeklyHours: DEFAULT_WEEKLY_HOURS,
};

const DEFAULT_CUSTOMER_SESSION: CustomerSessionState = {
  isSignedIn: false,
  provider: 'google',
  fullName: '',
  email: '',
  phone: '',
};

interface StoreContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  locale: SupportedLocale;
  setLocale: (next: SupportedLocale) => void;
  apiConnected: boolean;
  catalog: CatalogProductView[];
  addCatalogProduct: (input: NewProductInput) => { ok: boolean; product?: CatalogProductView; error?: string };
  updateCatalogProduct: (
    productId: string,
    patch: {
      name?: string;
      sellingPricePaise?: number;
      mrpPaise?: number;
      availableQty?: number | null;
      inStock?: boolean;
      categorySlug?: string;
    },
  ) => void;
  removeCatalogProduct: (productId: string) => void;
  resetCatalogToDefault: () => void;
  hostels: HostelDeliveryPoint[];
  addHostel: (input: NewHostelInput) => { ok: boolean; hostel?: HostelDeliveryPoint; error?: string };
  updateHostel: (
    hostelId: string,
    patch: {
      isServiceable?: boolean;
      roomDeliveryAuthorized?: boolean;
      deliveryFeePaise?: number;
      minOrderPaise?: number;
    },
  ) => void;
  removeHostel: (hostelId: string) => void;
  addHostelBlock: (hostelId: string, blockCode: string) => { ok: boolean; error?: string };
  toggleHostelBlock: (hostelId: string, blockCode: string) => void;
  removeHostelBlock: (hostelId: string, blockCode: string) => void;
  selectedHostel: HostelDeliveryPoint;
  setSelectedHostel: (h: HostelDeliveryPoint) => void;
  roomAddress: CustomerRoomAddress;
  setRoomAddress: (next: CustomerRoomAddress) => void;
  isHydrated: boolean;
  isProfileComplete: boolean;
  sessionExpired: boolean;
  handleSessionExpired: () => void;
  customerSession: CustomerSessionState;
  signInCustomer: (
    session: Omit<CustomerSessionState, 'isSignedIn'>,
    address: CustomerRoomAddress,
  ) => void;
  signOutCustomer: (opts?: { revokeAll?: boolean }) => void;
  storeConfig: StoreConfigState;
  banners: AdminBannerView[];
  categories: AdminCategoryView[];
  activeCoupons: CouponRuleInput[];
  trendingIds: string[];
  siteMedia: SiteMediaConfig;
  updateStoreConfig: (patch: Partial<StoreConfigState>, actor?: string) => void;
  adminAuditEvents: AdminAuditEvent[];
  cartItems: CartItemInput[];
  addToCart: (
    product: CatalogProductView,
    customizations?: Record<string, string>,
    variantOverride?: CatalogProductVariantView,
  ) => { ok: boolean; error?: string | undefined };
  reorderItems: (items: CartItemInput[]) => void;
  decrementFromCart: (variantId: string) => void;
  clearCart: () => void;
  appliedCoupon: string | null;
  applyCouponCode: (code: string) => { ok: boolean; message: string };
  removeCouponCode: () => void;
  cartOpen: boolean;
  setCartOpen: (open: boolean) => void;
  pricing: OrderPricingBreakdown | null;
  favorites: string[];
  toggleFavorite: (productId: string) => void;
  recentSearches: string[];
  recordSearch: (q: string) => void;
  clearRecentSearches: () => void;
  searchCatalogApi: (q: string) => Promise<string[]>;
  syncStore: () => Promise<void>;
  createPaymentIntent: (orderId: string) => ReturnType<NightbiteApiClient['createPaymentIntent']>;
  verifyPaymentSignature: (body: {
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) => Promise<{ verified: boolean; orderId: string; status: string }>;
  switchOrderToCod: (orderId: string) => Promise<{ switched: boolean; orderId: string; paymentMethod: 'COD' }>;
  submitOrderReview: (orderId: string, rating: number, comment?: string) => Promise<{ submitted: boolean; reviewCount: number }>;
  getOrderInvoice: (orderId: string) => ReturnType<NightbiteApiClient['getOrderInvoice']>;
  getProductReviews: (slug: string) => ReturnType<NightbiteApiClient['getProductReviews']>;
  orders: LocalOrderRecord[];
  placeOrder: (opts?: {
    note?: string | undefined;
    paymentMethod?: 'COD' | 'UPI_ONLINE' | undefined;
    deliverySlot?: string | undefined;
  }) => Promise<LocalOrderRecord>;
  placeTestOrder: (note?: string) => Promise<LocalOrderRecord>;
  advanceTestOrderStatus: (orderId: string) => void;
  cancelTestOrder: (orderId: string, reason: string) => Promise<{ ok: boolean; message: string }>;
  supportTickets: SupportTicketRecord[];
  submitSupportTicket: (input: { category: string; orderNumber?: string | undefined; subject: string; message: string }) => Promise<SupportTicketRecord>;
  updateSupportTicketStatus: (ticketId: string, status: SupportTicketRecord['status']) => void;
  toast: string | null;
  toastSeq: number;
  toastDurationMs: number;
  dismissToast: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = 'nb_cart_v1';
const ORDERS_STORAGE_KEY = 'nb_orders_v2';
const CATALOG_STORAGE_KEY = 'nb_catalog_v2';
const HOSTELS_STORAGE_KEY = 'nb_hostels_v2';
const ROOM_STORAGE_KEY = 'nb_room_address_v2';
const SESSION_STORAGE_KEY = 'nb_customer_session_v1';
const CONFIG_STORAGE_KEY = 'nb_store_config_v1';
const AUDIT_STORAGE_KEY = 'nb_admin_audit_v1';
const TICKETS_STORAGE_KEY = 'nb_support_tickets_v1';

const DEFAULT_ROOM_ADDRESS: CustomerRoomAddress = {
  hostelId: PILOT_HOSTELS[0]!.hostelId,
  hostelCode: PILOT_HOSTELS[0]!.hostelCode,
  hostelName: PILOT_HOSTELS[0]!.hostelName,
  blockCode: PILOT_HOSTELS[0]!.blocks?.[0]?.code ?? 'A',
  roomNumber: '',
  dropPreference: 'ROOM_DOOR',
};

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [theme] = useState<ThemeMode>('modern');
  const [locale, setLocaleState] = useState<SupportedLocale>('en-IN');
  const [isHydrated, setIsHydrated] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [catalog, setCatalog] = useState<CatalogProductView[]>(SYNTHETIC_DEMO_CATALOG);
  const [hostels, setHostels] = useState<HostelDeliveryPoint[]>(PILOT_HOSTELS);
  const [roomAddress, setRoomAddressState] = useState<CustomerRoomAddress>(DEFAULT_ROOM_ADDRESS);
  const [customerSession, setCustomerSession] = useState<CustomerSessionState>(DEFAULT_CUSTOMER_SESSION);
  const [sessionExpired, setSessionExpired] = useState(false);
  const sessionExpiredRef = useRef(false);
  const [storeConfig, setStoreConfig] = useState<StoreConfigState>(DEFAULT_STORE_CONFIG);
  const [banners, setBanners] = useState<AdminBannerView[]>([]);
  const [categories, setCategories] = useState<AdminCategoryView[]>(
    CATEGORIES.map((c, idx) => ({ id: c.slug, slug: c.slug, name: c.name, iconName: 'tag', sortOrder: idx + 1, isActive: true })),
  );
  const [dynamicCoupons, setDynamicCoupons] = useState<Record<string, CouponRuleInput>>(LIVE_COUPONS);
  const [siteMedia, setSiteMedia] = useState<SiteMediaConfig>(DEFAULT_SITE_MEDIA);
  const [adminAuditEvents, setAdminAuditEvents] = useState<AdminAuditEvent[]>([]);
  const [cartItems, setCartItems] = useState<CartItemInput[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [trendingIds, setTrendingIds] = useState<string[]>([]);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [orders, setOrders] = useState<LocalOrderRecord[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketRecord[]>([]);
  const [toast, setToastState] = useState<string | null>(null);
  const [toastSeq, setToastSeq] = useState(0);
  const [toastDurationMs, setToastDurationMs] = useState(2400);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastState(null);
  }, []);

  const setToast = useCallback((msg: string | null) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    if (!msg) {
      setToastState(null);
      return;
    }
    const isQuickFeedback =
      msg.startsWith('Added ') ||
      msg.startsWith('Removed ') ||
      msg.startsWith('Saved ') ||
      msg === 'Signed out';
    const duration = isQuickFeedback ? 2400 : 3800;
    setToastDurationMs(duration);
    setToastSeq((s) => s + 1);
    setToastState(msg);
    toastTimerRef.current = setTimeout(() => {
      setToastState(null);
      toastTimerRef.current = null;
    }, duration);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const customerTokenRef = useRef<string>('');
  const campusIdRef = useRef<string | undefined>(undefined);
  const roomAddressRef = useRef<CustomerRoomAddress>(roomAddress);
  roomAddressRef.current = roomAddress;
  const seenOrderStatesRef = useRef<Map<string, { status: CustomerOrderStatus; rider?: string | undefined }> | null>(null);

  const handleSessionExpired = useCallback(() => {
    customerTokenRef.current = '';
    try {
      localStorage.removeItem('nb_customer_token_v1');
      const rawSess = localStorage.getItem(SESSION_STORAGE_KEY);
      if (rawSess) {
        const parsed = JSON.parse(rawSess) as CustomerSessionState;
        if (parsed.accessToken) {
          const { accessToken: _removed, ...rest } = parsed;
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(rest));
        }
      }
    } catch { /* ignore */ }
    setCustomerSession((prev) => {
      if (!prev.accessToken) return prev;
      const { accessToken: _removed, ...rest } = prev;
      return rest;
    });
    if (!sessionExpiredRef.current) {
      sessionExpiredRef.current = true;
      setSessionExpired(true);
      setToast('Your session has expired. Please sign in again to continue.');
    }
  }, [setToast]);

  const apiClient = useMemo(
    () =>
      new NightbiteApiClient({
        baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1',
        getToken: () => customerTokenRef.current || null,
      }),
    [],
  );

  const mapBackendOrder = useCallback((raw: Record<string, unknown>, fallbackName: string, fallbackContact: string): LocalOrderRecord => {
    const note = typeof raw.customerNote === 'string' ? raw.customerNote : '';
    const blkMatch = note.match(/Block\s+([A-Za-z0-9-]+)/i);
    const rmMatch = note.match(/Room\s+([^·|]+)/i);
    const payMatch = note.match(/Pay:\s*([A-Z_]+)/i);
    const otpMatch = note.match(/OTP:\s*(\d{4,6})/i);
    const dropMatch = note.match(/(ROOM_DOOR|CALL_ON_ARRIVAL|BLOCK_LOBBY)/i);
    const rawItems = Array.isArray(raw.items) ? raw.items : [];
    const mappedItems: CartItemInput[] = rawItems.map((it) => {
      const obj = (it ?? {}) as Record<string, unknown>;
      return {
        variantId: String(obj.variantId ?? ''),
        sellerId: String(obj.sellerId ?? ''),
        partnerId: typeof obj.partnerId === 'string' ? obj.partnerId : null,
        fulfillmentSource: obj.fulfillmentSource === 'CANTEEN_FRESH' ? 'CANTEEN_FRESH' : 'NIGHTBITE_STOCK',
        title: String(obj.title ?? 'Item'),
        quantity: Number(obj.quantity ?? 1),
        unitPricePaise: Number(obj.unitPricePaise ?? 0),
        mrpPaise: Number(obj.mrpPaise ?? obj.unitPricePaise ?? 0),
        gstRateBps: Number(obj.gstRateBps ?? 0),
        taxClassification:
          obj.taxClassification === 'ECO_SEC_9_5_RESTAURANT'
            ? 'ECO_SEC_9_5_RESTAURANT'
            : obj.taxClassification === 'EXEMPT'
            ? 'EXEMPT'
            : 'PACKAGED_GOODS_GST',
      };
    });
    const subtotalPaise = Number(raw.subtotalPaise ?? 0);
    const discountPaise = Number(raw.discountPaise ?? 0);
    const deliveryFeePaise = Number(raw.deliveryFeePaise ?? 0);
    const processingFeePaise = Number(raw.processingFeePaise ?? 0);
    const totalPayablePaise = Number(raw.totalPayablePaise ?? 0);
    const hostelCode = String(raw.hostelCode ?? 'BH13');
    const blockCode = blkMatch?.[1]?.trim() ?? 'A';
    const roomNumber = rmMatch?.[1]?.trim() ?? 'Gate';
    const partnerIds = Array.from(new Set(mappedItems.map((i) => i.partnerId).filter((x): x is string => Boolean(x))));
    const paymentStatus = String(raw.paymentStatus ?? '');
    const payMethod: 'COD' | 'UPI_ONLINE' =
      payMatch?.[1] === 'UPI' || (!payMatch?.[1] && paymentStatus === 'CAPTURED') ? 'UPI_ONLINE' : 'COD';

    return {
      orderId: String(raw.orderId ?? raw.id ?? ''),
      orderNumber: String(raw.orderNumber ?? ''),
      createdAt: String(raw.createdAt ?? new Date().toISOString()),
      status: String(raw.status ?? raw.orderStatus ?? 'CONFIRMED') as CustomerOrderStatus,
      items: mappedItems,
      pricing: {
        currency: 'INR',
        subtotalPaise,
        discountPaise,
        taxPaise: 0,
        deliveryFeePaise,
        processingFeePaise,
        totalPayablePaise,
        pickupPointCount: Math.max(1, (mappedItems.some((i) => i.fulfillmentSource === 'NIGHTBITE_STOCK') ? 1 : 0) + partnerIds.length),
        partnerIds,
      },
      couponCode: typeof raw.couponCode === 'string' ? raw.couponCode : null,
      hostelId: String(raw.hostelId ?? ''),
      hostelCode,
      hostelName: String(raw.hostelName ?? hostelCode),
      blockCode,
      roomNumber,
      dropPreference: (dropMatch?.[1] as CustomerRoomAddress['dropPreference']) ?? 'ROOM_DOOR',
      hostelLabel: formatHostelRoomAddress({ hostelCode, blockCode, roomNumber }),
      customerName: fallbackName || 'Campus Resident',
      customerContact: fallbackContact || 'Verified Session',
      paymentMethod: payMethod,
      deliverySlot: 'Instant Room Delivery (15–22 mins)',
      hasSnacks: mappedItems.some((i) => i.fulfillmentSource === 'NIGHTBITE_STOCK'),
      hasCanteenFresh: mappedItems.some((i) => i.fulfillmentSource === 'CANTEEN_FRESH'),
      handoverOtpPreview: otpMatch?.[1],
      deliveryStatus: typeof raw.deliveryStatus === 'string' ? raw.deliveryStatus : undefined,
      assignedRiderName: typeof raw.assignedRiderName === 'string' ? raw.assignedRiderName : undefined,
      assignedRiderPhone: typeof raw.assignedRiderPhone === 'string' ? raw.assignedRiderPhone : undefined,
      assignedAt: typeof raw.assignedAt === 'string' ? raw.assignedAt : undefined,
      pickedUpAt: typeof raw.pickedUpAt === 'string' ? raw.pickedUpAt : undefined,
      deliveredAt: typeof raw.deliveredAt === 'string' ? raw.deliveredAt : undefined,
      cancelledAt: typeof raw.cancelledAt === 'string' ? raw.cancelledAt : undefined,
      cancellationReason: typeof raw.cancellationReason === 'string' ? raw.cancellationReason : undefined,
      timeline: Array.isArray(raw.timeline)
        ? raw.timeline.map((t) => {
            const entry = (t ?? {}) as Record<string, unknown>;
            return {
              fromStatus: typeof entry.fromStatus === 'string' ? entry.fromStatus : null,
              toStatus: String(entry.toStatus ?? ''),
              reason: typeof entry.reason === 'string' ? entry.reason : null,
              createdAt: String(entry.createdAt ?? new Date().toISOString()),
            };
          })
        : undefined,
      isTestOrder: false,
    };
  }, []);

  const applyOrdersSnapshot = useCallback(
    (mapped: LocalOrderRecord[]) => {
      const prevMap = seenOrderStatesRef.current;
      if (prevMap !== null) {
        for (const o of mapped) {
          const prev = prevMap.get(o.orderId);
          if (!prev) continue;
          if (prev.status !== o.status) {
            if (o.status === 'READY_FOR_PICKUP') {
              setToast(`Order #${o.orderNumber} is Ready for Pickup!`);
            } else if (o.status === 'OUT_FOR_DELIVERY') {
              setToast(
                o.assignedRiderName
                  ? `Order #${o.orderNumber} picked up by ${o.assignedRiderName} — Out for Delivery!`
                  : `Order #${o.orderNumber} is Out for Delivery to your room!`,
              );
            } else if (o.status === 'DELIVERED') {
              setToast(`Order #${o.orderNumber} Delivered! Enjoy your Nightbite order.`);
            } else if (o.status === 'CANCELLED') {
              setToast(`Order #${o.orderNumber} was Cancelled.`);
            } else if (o.status === 'FAILED_REFUNDED') {
              setToast(`Order #${o.orderNumber} could not be completed.`);
            }
          } else if (!prev.rider && o.assignedRiderName) {
            setToast(`Runner ${o.assignedRiderName} assigned to #${o.orderNumber}.`);
          }
        }
      }
      const nextMap = new Map<string, { status: CustomerOrderStatus; rider?: string | undefined }>();
      for (const o of mapped) {
        nextMap.set(o.orderId, { status: o.status, rider: o.assignedRiderName });
      }
      seenOrderStatesRef.current = nextMap;
      setOrders(mapped);
    },
    [setToast],
  );

  const syncFromBackend = useCallback(async () => {
    try {
      const cmpRes = await apiClient.getCampuses();
      setApiConnected(true);
      const campusId = cmpRes.campuses[0]?.campusId;
      campusIdRef.current = campusId;
      const hRes = await apiClient.getHostels(campusId);
      let activeHostelId = roomAddressRef.current.hostelId || undefined;
      if (hRes.hostels.length > 0) {
        setHostels(hRes.hostels);
        try { localStorage.setItem(HOSTELS_STORAGE_KEY, JSON.stringify(hRes.hostels)); } catch { /* ignore */ }
        const matched =
          hRes.hostels.find((h) => h.hostelId === roomAddressRef.current.hostelId) ??
          hRes.hostels.find((h) => h.hostelCode === roomAddressRef.current.hostelCode) ??
          hRes.hostels.find((h) => h.isServiceable !== false) ??
          hRes.hostels[0]!;
        activeHostelId = matched.hostelId;
        if (matched.hostelId !== roomAddressRef.current.hostelId || matched.hostelName !== roomAddressRef.current.hostelName) {
          const validBlock = matched.blocks?.some((b) => b.code === roomAddressRef.current.blockCode)
            ? roomAddressRef.current.blockCode
            : matched.blocks?.find((b) => b.isActive)?.code ?? matched.blocks?.[0]?.code ?? 'A';
          const syncedRoom: CustomerRoomAddress = {
            ...roomAddressRef.current,
            hostelId: matched.hostelId,
            hostelCode: matched.hostelCode,
            hostelName: matched.hostelName,
            blockCode: validBlock,
          };
          roomAddressRef.current = syncedRoom;
          setRoomAddressState(syncedRoom);
          try { localStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify(syncedRoom)); } catch { /* ignore */ }
        }
      }
      const [pRes, cfgRes, bRes, cpRes, catRes, smRes, hlRes] = await Promise.all([
        apiClient.getProducts({ ...(campusId ? { campusId } : {}), ...(activeHostelId ? { hostelId: activeHostelId } : {}) }),
        apiClient.getStoreConfig(activeHostelId).catch(() => null),
        apiClient.getBanners(activeHostelId).catch(() => null),
        apiClient.getActiveCoupons(activeHostelId).catch(() => null),
        apiClient.getCategories(activeHostelId).catch(() => null),
        apiClient.getSiteMedia().catch(() => null),
        apiClient.getHighlights(activeHostelId).catch(() => null),
      ]);
      if (hlRes && Array.isArray(hlRes.trendingIds)) {
        setTrendingIds(hlRes.trendingIds);
      }

      if (Array.isArray(pRes.products)) {
        const rankedProducts = rankProductsByMerchandising(pRes.products);
        setCatalog(rankedProducts);
        try { localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(rankedProducts)); } catch { /* ignore */ }
      }
      if (bRes && Array.isArray(bRes.banners)) {
        const activeBanners = bRes.banners.filter((b) => b.isActive);
        setBanners(activeBanners);
        try { localStorage.setItem('nb_banners_v1', JSON.stringify(activeBanners)); } catch { /* ignore */ }
      }
      if (catRes && Array.isArray(catRes.categories)) {
        setCategories(catRes.categories.filter((c) => c.isActive));
      }
      if (smRes?.siteMedia) {
        setSiteMedia((prev) => {
          const next = {
            ...prev,
            ...smRes.siteMedia,
            categoryImages: { ...prev.categoryImages, ...(smRes.siteMedia.categoryImages ?? {}) },
          };
          try { localStorage.setItem('nb_site_media_v1', JSON.stringify(next)); } catch { /* ignore */ }
          return next;
        });
      }
      if (cpRes && Array.isArray(cpRes.coupons)) {
        const map: Record<string, CouponRuleInput> = {};
        for (const c of cpRes.coupons) {
          map[c.code] = {
            code: c.code,
            discountType: c.discountType,
            discountValue: c.discountValue,
            maxDiscountPaise: c.maxDiscountPaise,
            minOrderPaise: c.minOrderPaise,
            firstOrderOnly: c.firstOrderOnly,
            isActive: c.isActive,
          };
        }
        setDynamicCoupons(map);
        try { localStorage.setItem('nb_coupons_v1', JSON.stringify(cpRes.coupons)); } catch { /* ignore */ }
      }
      if (cfgRes) {
        setStoreConfig((prev) => ({
          ...prev,
          deliveryFeePaise: cfgRes.deliveryFeePaise,
          processingFeePaise: cfgRes.processingFeePaise,
          commissionBps: cfgRes.commissionBps,
          maintenanceMode: cfgRes.maintenanceMode,
          campusSuspended: cfgRes.campusSuspended,
          canteenAccepting: cfgRes.canteenAccepting ?? prev.canteenAccepting,
          canteenCapacity: cfgRes.canteenCapacity ?? prev.canteenCapacity,
          availabilityMode: cfgRes.availabilityMode,
          manualReason: cfgRes.manualReason ?? '',
          isOpenNow: cfgRes.isOpenNow,
          statusLabel: cfgRes.statusLabel,
          activeWindowLabel: cfgRes.activeWindowLabel,
          weeklyHours: Array.isArray(cfgRes.weeklyHours) && cfgRes.weeklyHours.length > 0 ? cfgRes.weeklyHours : prev.weeklyHours,
        }));
      }

      if (customerTokenRef.current && isJwtTokenExpired(customerTokenRef.current)) {
        handleSessionExpired();
        return;
      }

      if (customerTokenRef.current) {
        const handlePollErr = (err: unknown) => {
          if (isSessionExpiredError(err)) handleSessionExpired();
          return null;
        };
        const [ordRes, tktRes, favRes] = await Promise.all([
          apiClient.getMyOrders().catch(handlePollErr),
          apiClient.getMySupportTickets().catch(handlePollErr),
          apiClient.getFavorites().catch(handlePollErr),
        ]);
        if (favRes && Array.isArray(favRes.favorites)) {
          setFavorites(favRes.favorites.map((f) => String(f.id)));
        }
        if (ordRes && Array.isArray(ordRes.orders)) {
          let storedSess: Partial<CustomerSessionState> = {};
          try {
            const rawSess = localStorage.getItem(SESSION_STORAGE_KEY);
            if (rawSess) storedSess = JSON.parse(rawSess) as Partial<CustomerSessionState>;
          } catch { /* ignore */ }
          const mapped = ordRes.orders.map((o) =>
            mapBackendOrder(o, storedSess.fullName || 'Campus Resident', storedSess.email || storedSess.phone || 'Verified Session'),
          );
          applyOrdersSnapshot(mapped);
        }
        if (tktRes && Array.isArray(tktRes.tickets)) {
          const mappedTkts: SupportTicketRecord[] = tktRes.tickets.map((t) => ({
            id: String(t.id ?? ''),
            ticketNumber: String(t.ticketNumber ?? ''),
            category: String(t.category ?? 'DELIVERY'),
            orderNumber: typeof t.orderNumber === 'string' ? t.orderNumber : undefined,
            subject: String(t.subject ?? ''),
            message: String(t.message ?? ''),
            customerName: 'You',
            hostelLabel: 'Verified Resident',
            status: (String(t.status ?? 'OPEN') === 'RESOLVED' || String(t.status ?? 'OPEN') === 'CLOSED'
              ? 'RESOLVED'
              : String(t.status ?? 'OPEN') === 'ACKNOWLEDGED' || String(t.status ?? 'OPEN') === 'IN_PROGRESS'
              ? 'ACKNOWLEDGED'
              : 'OPEN'),
            createdAt: String(t.createdAt ?? new Date().toISOString()),
          }));
          setSupportTickets(mappedTkts);
        }
      }
    } catch {
      setApiConnected(false);
    }
  }, [apiClient, mapBackendOrder, applyOrdersSnapshot, handleSessionExpired]);

  useEffect(() => {
    const loadFromStorage = () => {
      try {
        const savedCart = localStorage.getItem(CART_STORAGE_KEY);
        if (savedCart) setCartItems(JSON.parse(savedCart) as CartItemInput[]);
      } catch { /* ignore */ }
      try {
        const savedOrders = localStorage.getItem(ORDERS_STORAGE_KEY) ?? localStorage.getItem('nb_test_orders_v1');
        if (savedOrders) setOrders(JSON.parse(savedOrders) as LocalOrderRecord[]);
      } catch { /* ignore */ }
      try {
        const savedCatalog = localStorage.getItem(CATALOG_STORAGE_KEY);
        if (savedCatalog) {
          const parsed = JSON.parse(savedCatalog) as CatalogProductView[];
          if (Array.isArray(parsed) && parsed.length > 0) setCatalog(rankProductsByMerchandising(parsed));
        }
      } catch { /* ignore */ }
      try {
        const savedHostels = localStorage.getItem(HOSTELS_STORAGE_KEY);
        if (savedHostels) {
          const parsed = JSON.parse(savedHostels) as HostelDeliveryPoint[];
          if (Array.isArray(parsed) && parsed.length > 0) setHostels(parsed);
        }
      } catch { /* ignore */ }
      try {
        const savedRoom = localStorage.getItem(ROOM_STORAGE_KEY);
        if (savedRoom) {
          const parsedRoom = JSON.parse(savedRoom) as CustomerRoomAddress;
          roomAddressRef.current = parsedRoom;
          setRoomAddressState(parsedRoom);
        }
      } catch { /* ignore */ }
      let restoredSession: CustomerSessionState | null = null;
      let restoredToken = '';
      try {
        const savedSession = localStorage.getItem(SESSION_STORAGE_KEY);
        if (savedSession) {
          const parsedSess = JSON.parse(savedSession) as CustomerSessionState;
          restoredSession = parsedSess;
          if (parsedSess.accessToken) restoredToken = parsedSess.accessToken;
        }
      } catch { /* ignore */ }
      try {
        const savedToken = localStorage.getItem('nb_customer_token_v1');
        if (savedToken && !restoredToken) restoredToken = savedToken;
      } catch { /* ignore */ }
      if (restoredToken && isJwtTokenExpired(restoredToken)) {
        customerTokenRef.current = '';
        try {
          localStorage.removeItem('nb_customer_token_v1');
          if (restoredSession?.accessToken) {
            const { accessToken: _removed, ...rest } = restoredSession;
            restoredSession = rest;
            localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(rest));
          }
        } catch { /* ignore */ }
        if (restoredSession) setCustomerSession(restoredSession);
        if (restoredSession?.isSignedIn) {
          sessionExpiredRef.current = true;
          setSessionExpired(true);
        }
      } else {
        if (restoredSession) setCustomerSession(restoredSession);
        if (restoredToken) customerTokenRef.current = restoredToken;
      }
      try {
        const savedConfig = localStorage.getItem(CONFIG_STORAGE_KEY);
        if (savedConfig) {
          const parsedCfg = JSON.parse(savedConfig) as Partial<StoreConfigState>;
          const merged = { ...DEFAULT_STORE_CONFIG, ...parsedCfg };
          const evalRes = evaluateWeeklyStoreStatus({
            mode: merged.availabilityMode,
            weeklyHours: merged.weeklyHours,
            maintenanceMode: merged.maintenanceMode,
            campusSuspended: merged.campusSuspended,
            manualReason: merged.manualReason,
          });
          setStoreConfig({ ...merged, ...evalRes });
        }
      } catch { /* ignore */ }
      try {
        const savedBanners = localStorage.getItem('nb_banners_v1');
        if (savedBanners) {
          const pb = JSON.parse(savedBanners) as AdminBannerView[];
          if (Array.isArray(pb)) setBanners(pb.filter((b) => b.isActive));
        }
      } catch { /* ignore */ }
      try {
        const savedCoupons = localStorage.getItem('nb_coupons_v1');
        if (savedCoupons) {
          const pc = JSON.parse(savedCoupons) as AdminCouponView[];
          if (Array.isArray(pc) && pc.length > 0) {
            const map: Record<string, CouponRuleInput> = {};
            for (const c of pc) {
              map[c.code] = {
                code: c.code,
                discountType: c.discountType,
                discountValue: c.discountValue,
                maxDiscountPaise: c.maxDiscountPaise,
                minOrderPaise: c.minOrderPaise,
                firstOrderOnly: c.firstOrderOnly,
                isActive: c.isActive,
              };
            }
            setDynamicCoupons(map);
          }
        }
      } catch { /* ignore */ }
      try {
        const savedMedia = localStorage.getItem('nb_site_media_v1');
        if (savedMedia) {
          const pm = JSON.parse(savedMedia) as Partial<SiteMediaConfig>;
          setSiteMedia((prev) => ({
            ...prev,
            ...pm,
            categoryImages: { ...prev.categoryImages, ...(pm.categoryImages ?? {}) },
          }));
        }
      } catch { /* ignore */ }
      try {
        const savedAudit = localStorage.getItem(AUDIT_STORAGE_KEY);
        if (savedAudit) setAdminAuditEvents(JSON.parse(savedAudit) as AdminAuditEvent[]);
      } catch { /* ignore */ }
      try {
        const savedTickets = localStorage.getItem(TICKETS_STORAGE_KEY);
        if (savedTickets) setSupportTickets(JSON.parse(savedTickets) as SupportTicketRecord[]);
      } catch { /* ignore */ }
      setIsHydrated(true);
    };

    loadFromStorage();
    void syncFromBackend();

    const handleFocus = () => {
      loadFromStorage();
      void syncFromBackend();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncFromBackend();
      }
    };
    window.addEventListener('storage', loadFromStorage);
    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    const pollTimer = setInterval(() => {
      void syncFromBackend();
    }, 25000);

    return () => {
      window.removeEventListener('storage', loadFromStorage);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
      clearInterval(pollTimer);
    };
  }, [syncFromBackend]);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
  }, [cartItems]);

  useEffect(() => {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
  }, [orders]);

  const hasActiveOrders = orders.some((o) => !['DELIVERED', 'CANCELLED', 'FAILED_REFUNDED'].includes(o.status));

  useEffect(() => {
    if (!hasActiveOrders || !customerTokenRef.current) return;
    let cancelled = false;
    const pollOrders = async () => {
      if (customerTokenRef.current && isJwtTokenExpired(customerTokenRef.current)) {
        handleSessionExpired();
        return;
      }
      try {
        const ordRes = await apiClient.getMyOrders();
        if (cancelled || !ordRes || !Array.isArray(ordRes.orders)) return;
        let storedSess: Partial<CustomerSessionState> = {};
        try {
          const rawSess = localStorage.getItem(SESSION_STORAGE_KEY);
          if (rawSess) storedSess = JSON.parse(rawSess) as Partial<CustomerSessionState>;
        } catch { /* ignore */ }
        const mapped = ordRes.orders.map((o) =>
          mapBackendOrder(o, storedSess.fullName || 'Campus Resident', storedSess.email || storedSess.phone || 'Verified Session'),
        );
        applyOrdersSnapshot(mapped);
      } catch (err) {
        if (isSessionExpiredError(err)) handleSessionExpired();
      }
    };
    const fastTimer = setInterval(() => {
      void pollOrders();
    }, 4000);
    return () => {
      cancelled = true;
      clearInterval(fastTimer);
    };
  }, [hasActiveOrders, apiClient, mapBackendOrder, applyOrdersSnapshot, handleSessionExpired]);

  const selectedHostel = useMemo(() => {
    return (
      hostels.find((h) => h.hostelId === roomAddress.hostelId) ??
      hostels.find((h) => h.isServiceable !== false) ??
      hostels[0] ??
      PILOT_HOSTELS[0]!
    );
  }, [hostels, roomAddress.hostelId]);

  const setSelectedHostel = (h: HostelDeliveryPoint) => {
    const firstActiveBlock = h.blocks?.find((b) => b.isActive)?.code ?? h.blocks?.[0]?.code ?? 'A';
    const next: CustomerRoomAddress = {
      ...roomAddress,
      hostelId: h.hostelId,
      hostelCode: h.hostelCode,
      hostelName: h.hostelName,
      blockCode: firstActiveBlock,
    };
    roomAddressRef.current = next;
    setRoomAddressState(next);
    localStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify(next));
    void syncFromBackend();
  };

  const setRoomAddress = (next: CustomerRoomAddress) => {
    roomAddressRef.current = next;
    setRoomAddressState(next);
    localStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify(next));
    void syncFromBackend();
  };

  const signInCustomer: StoreContextValue['signInCustomer'] = (session, address) => {
    const cleanPhoneDigits = session.phone.replace(/\D/g, '').slice(-10);
    const normalizedPhone = /^[6-9]\d{9}$/.test(cleanPhoneDigits)
      ? `+91${cleanPhoneDigits}`
      : session.phone.trim();
    const fullSession: CustomerSessionState = {
      ...session,
      fullName: session.fullName.trim(),
      phone: normalizedPhone,
      isSignedIn: true,
    };
    if (session.accessToken) {
      customerTokenRef.current = session.accessToken;
      try { localStorage.setItem('nb_customer_token_v1', session.accessToken); } catch { /* ignore */ }
    }
    sessionExpiredRef.current = false;
    setSessionExpired(false);
    setCustomerSession(fullSession);
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(fullSession));
    setRoomAddress(address);
    if (customerTokenRef.current && apiConnected) {
      const profilePayload: { fullName?: string; phoneE164?: string } = {};
      if (fullSession.fullName.length >= 2) profilePayload.fullName = fullSession.fullName;
      if (/^\+91[6-9]\d{9}$/.test(normalizedPhone)) profilePayload.phoneE164 = normalizedPhone;
      if (profilePayload.fullName || profilePayload.phoneE164) {
        apiClient.updateMyProfile(profilePayload).catch(() => { /* optional sync */ });
      }
    }
    void syncFromBackend();
    setToast(`Welcome ${fullSession.fullName || 'back'} · ${formatHostelRoomAddress(address)}`);
  };

  const isProfileComplete = useMemo(() => {
    const cleanDigits = customerSession.phone.replace(/\D/g, '').slice(-10);
    return Boolean(
      customerSession.isSignedIn &&
        customerSession.fullName.trim().length >= 2 &&
        /^[6-9]\d{9}$/.test(cleanDigits) &&
        roomAddress.hostelId.trim() &&
        roomAddress.blockCode.trim() &&
        roomAddress.roomNumber.trim(),
    );
  }, [customerSession.isSignedIn, customerSession.fullName, customerSession.phone, roomAddress]);

  const signOutCustomer: StoreContextValue['signOutCustomer'] = (opts) => {
    const hadToken = Boolean(customerTokenRef.current);
    if (opts?.revokeAll && hadToken) {
      void apiClient.logoutAll().catch(() => { /* ignore */ });
    } else {
      void apiClient.logout().catch(() => { /* ignore */ });
    }
    customerTokenRef.current = '';
    sessionExpiredRef.current = false;
    setSessionExpired(false);
    seenOrderStatesRef.current = null;
    setCustomerSession(DEFAULT_CUSTOMER_SESSION);
    setOrders([]);
    setFavorites([]);
    setAppliedCoupon(null);
    roomAddressRef.current = DEFAULT_ROOM_ADDRESS;
    setRoomAddressState(DEFAULT_ROOM_ADDRESS);
    try {
      localStorage.removeItem(SESSION_STORAGE_KEY);
      localStorage.removeItem('nb_customer_token_v1');
      localStorage.removeItem(ORDERS_STORAGE_KEY);
      localStorage.removeItem('nb_test_orders_v1');
      localStorage.removeItem(ROOM_STORAGE_KEY);
      sessionStorage.removeItem('nb_post_login_next');
      sessionStorage.removeItem('nb_relogin_preserve');
    } catch { /* ignore */ }
    setToast(opts?.revokeAll ? 'Logged out from all devices safely.' : 'Logged out safely.');
  };

  const persistCatalog = (next: CatalogProductView[]) => {
    setCatalog(next);
    localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(next));
  };

  const persistHostels = (next: HostelDeliveryPoint[]) => {
    setHostels(next);
    localStorage.setItem(HOSTELS_STORAGE_KEY, JSON.stringify(next));
  };

  const pushAudit = (action: string, detail: string, actor = 'owner@nightbite.local') => {
    setAdminAuditEvents((prev) => {
      const next: AdminAuditEvent[] = [
        { id: crypto.randomUUID(), timestamp: new Date().toISOString(), action, actor, detail },
        ...prev,
      ].slice(0, 50);
      localStorage.setItem(AUDIT_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  };

  const addHostel = (input: NewHostelInput): { ok: boolean; hostel?: HostelDeliveryPoint; error?: string } => {
    const cleanCode = input.hostelCode.trim().toUpperCase();
    if (!cleanCode || !input.hostelName.trim()) {
      return { ok: false, error: 'Hostel code and name are required.' };
    }
    if (hostels.some((h) => h.hostelCode.toUpperCase() === cleanCode)) {
      return { ok: false, error: `Hostel ${cleanCode} already exists.` };
    }
    const cleanBlocks = input.blocks
      .map((b) => b.trim().toUpperCase())
      .filter(Boolean)
      .filter((v, idx, arr) => arr.indexOf(v) === idx);
    if (cleanBlocks.length === 0) {
      return { ok: false, error: 'Specify at least one block (e.g., A, B).' };
    }

    const hostelId = crypto.randomUUID();
    const created: HostelDeliveryPoint = {
      hostelId,
      hostelCode: cleanCode,
      hostelName: input.hostelName.trim(),
      isPilot: false,
      isServiceable: true,
      roomDeliveryAuthorized: input.roomDeliveryAuthorized,
      deliveryLocationId: crypto.randomUUID(),
      locationLabel: input.roomDeliveryAuthorized ? 'Hostel Room & Block Delivery' : 'Hostel Gate Counter',
      handoverInstructions: input.roomDeliveryAuthorized
        ? `Delivered to ${cleanCode} room/block with 6-digit OTP verification.`
        : `Collect at ${cleanCode} main gate with 6-digit OTP.`,
      deliveryFeePaise: input.deliveryFeePaise,
      minOrderPaise: input.minOrderPaise,
      estimatedMinutesMin: input.estimatedMinutesMin,
      estimatedMinutesMax: input.estimatedMinutesMax,
      blocks: cleanBlocks.map((code) => ({
        id: `${hostelId}-${code}`,
        code,
        name: `Block ${code}`,
        isActive: true,
      })),
    };

    persistHostels([...hostels, created]);
    pushAudit('HOSTEL_ADDED', `Added hostel ${created.hostelCode} (${created.hostelName}) with blocks: ${cleanBlocks.join(', ')}`);
    setToast(`Added ${created.hostelCode} to active service zones`);
    return { ok: true, hostel: created };
  };

  const updateHostel: StoreContextValue['updateHostel'] = (hostelId, patch) => {
    const next = hostels.map((h) => (h.hostelId === hostelId ? { ...h, ...patch } : h));
    persistHostels(next);
    const updated = next.find((h) => h.hostelId === hostelId);
    if (updated) {
      pushAudit('HOSTEL_UPDATED', `Updated ${updated.hostelCode}: serviceable=${updated.isServiceable}, roomDelivery=${updated.roomDeliveryAuthorized}`);
    }
  };

  const removeHostel = (hostelId: string) => {
    if (hostels.length <= 1) {
      setToast('At least one hostel must remain configured.');
      return;
    }
    const target = hostels.find((h) => h.hostelId === hostelId);
    const remaining = hostels.filter((h) => h.hostelId !== hostelId);
    persistHostels(remaining);
    if (roomAddress.hostelId === hostelId && remaining[0]) {
      setSelectedHostel(remaining[0]);
    }
    if (target) pushAudit('HOSTEL_REMOVED', `Removed hostel ${target.hostelCode}`);
  };

  const addHostelBlock = (hostelId: string, rawCode: string): { ok: boolean; error?: string } => {
    const code = rawCode.trim().toUpperCase();
    if (!code) return { ok: false, error: 'Block code required.' };
    const target = hostels.find((h) => h.hostelId === hostelId);
    if (!target) return { ok: false, error: 'Hostel not found.' };
    if (target.blocks?.some((b) => b.code.toUpperCase() === code)) {
      return { ok: false, error: `Block ${code} already exists in ${target.hostelCode}.` };
    }
    const next = hostels.map((h) =>
      h.hostelId !== hostelId
        ? h
        : {
            ...h,
            blocks: [...(h.blocks ?? []), { id: `${h.hostelId}-${code}`, code, name: `Block ${code}`, isActive: true }],
          },
    );
    persistHostels(next);
    pushAudit('BLOCK_ADDED', `Added Block ${code} to ${target.hostelCode}`);
    setToast(`Added Block ${code} to ${target.hostelCode}`);
    return { ok: true };
  };

  const toggleHostelBlock = (hostelId: string, blockCode: string) => {
    const next = hostels.map((h) =>
      h.hostelId !== hostelId
        ? h
        : {
            ...h,
            blocks: (h.blocks ?? []).map((b) => (b.code === blockCode ? { ...b, isActive: !b.isActive } : b)),
          },
    );
    persistHostels(next);
    const target = next.find((h) => h.hostelId === hostelId);
    if (target) pushAudit('BLOCK_TOGGLED', `Toggled Block ${blockCode} on ${target.hostelCode}`);
  };

  const removeHostelBlock = (hostelId: string, blockCode: string) => {
    const target = hostels.find((h) => h.hostelId === hostelId);
    if (!target || (target.blocks?.length ?? 0) <= 1) {
      setToast('A hostel must have at least one block.');
      return;
    }
    const next = hostels.map((h) =>
      h.hostelId !== hostelId ? h : { ...h, blocks: (h.blocks ?? []).filter((b) => b.code !== blockCode) },
    );
    persistHostels(next);
    pushAudit('BLOCK_REMOVED', `Removed Block ${blockCode} from ${target.hostelCode}`);
  };

  const addCatalogProduct = (input: NewProductInput): { ok: boolean; product?: CatalogProductView; error?: string } => {
    const cleanSku = input.sku.trim().toUpperCase();
    if (!cleanSku || !input.name.trim()) {
      return { ok: false, error: 'SKU and product name are required.' };
    }
    if (catalog.some((p) => p.sku.toUpperCase() === cleanSku)) {
      return { ok: false, error: `SKU ${cleanSku} already exists in the catalogue.` };
    }
    if (input.sellingPricePaise > input.mrpPaise) {
      return { ok: false, error: 'Selling price cannot exceed MRP (Legal Metrology rule).' };
    }

    const category = CATEGORIES.find((c) => c.slug === input.categorySlug);
    const id = crypto.randomUUID();
    const variantId = crypto.randomUUID();
    const slug = `${input.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${cleanSku.toLowerCase()}`;
    const isFresh = input.fulfillmentSource === 'CANTEEN_FRESH';

    const created: CatalogProductView = {
      id,
      variantId,
      sku: cleanSku,
      slug,
      name: input.name.trim(),
      categorySlug: input.categorySlug,
      categoryName: category?.name ?? 'Snacks & Cravings',
      sellerId: isFresh ? '11111111-1111-4111-8111-111111111102' : '11111111-1111-4111-8111-111111111101',
      sellerDisplayName: isFresh ? 'Hostel Courtyard Canteen' : 'NIGHTBITE Pantry Store',
      fulfillmentSource: input.fulfillmentSource,
      dietaryType: input.dietaryType,
      prepTimeMinutes: isFresh ? Math.max(5, input.prepTimeMinutes) : 0,
      isSponsored: false,
      taxClassification: isFresh ? 'ECO_SEC_9_5_RESTAURANT' : 'PACKAGED_GOODS_GST',
      gstRateBps: isFresh ? 500 : 1200,
      inStock: isFresh ? true : input.availableQty > 0,
      availableQty: isFresh ? null : Math.max(0, input.availableQty),
      imageUrl: input.imageUrl.trim() || '/images/products/chips.svg',
      disclosure: {
        genericName: input.name.trim(),
        packQuantity: input.packQuantity.trim(),
        netWeightValue: input.netWeightValue,
        netWeightUnit: input.netWeightUnit,
        unitPriceDisplay: `₹${(input.sellingPricePaise / 100).toFixed(2)} / ${input.packQuantity.trim()}`,
        mrpPaise: input.mrpPaise,
        sellingPricePaise: input.sellingPricePaise,
        prior30dLowestPaise: input.mrpPaise,
        countryOfOrigin: input.countryOfOrigin?.trim() || 'India',
        manufacturerDetails: isFresh ? 'Campus Partner Kitchen, LPU' : 'NIGHTBITE Approved Supplier, Punjab',
        importerDetails: null,
        consumerCareEmail: 'support@nightbite.example',
        consumerCarePhone: '+91-0000000000',
        storageRequirements: isFresh ? 'Consume fresh upon delivery.' : 'Store in a cool, dry hygienic place.',
        ingredientsText: input.ingredientsText.trim(),
        allergens: [],
        fssaiLicenseNumber: isFresh ? '22126063000001' : '10026063000000',
      },
    };

    persistCatalog([created, ...catalog]);
    pushAudit('PRODUCT_ADDED', `Added ${created.sku} · ${created.name} (₹${(created.disclosure.sellingPricePaise / 100).toFixed(0)})`);
    setToast(`Published ${created.name} to live storefront`);
    return { ok: true, product: created };
  };

  const updateCatalogProduct: StoreContextValue['updateCatalogProduct'] = (productId, patch) => {
    const next = catalog.map((p) => {
      if (p.id !== productId) return p;
      const nextMrp = patch.mrpPaise ?? p.disclosure.mrpPaise;
      const nextPrice = Math.min(nextMrp, patch.sellingPricePaise ?? p.disclosure.sellingPricePaise);
      const nextAvail = patch.availableQty !== undefined ? patch.availableQty : p.availableQty;
      const nextInStock = patch.inStock !== undefined ? patch.inStock : nextAvail === null ? p.inStock : nextAvail > 0;
      const cat = patch.categorySlug ? CATEGORIES.find((c) => c.slug === patch.categorySlug) : null;
      return {
        ...p,
        name: patch.name?.trim() || p.name,
        categorySlug: patch.categorySlug ?? p.categorySlug,
        categoryName: cat?.name ?? p.categoryName,
        availableQty: nextAvail,
        inStock: nextInStock,
        disclosure: {
          ...p.disclosure,
          mrpPaise: nextMrp,
          sellingPricePaise: nextPrice,
        },
      };
    });
    persistCatalog(next);
    const updated = next.find((x) => x.id === productId);
    if (updated) {
      pushAudit('PRODUCT_UPDATED', `Updated ${updated.sku} (₹${(updated.disclosure.sellingPricePaise / 100).toFixed(0)}, Stock: ${updated.availableQty ?? 'Fresh'}, Active: ${updated.inStock})`);
      setToast(`Saved changes to ${updated.name}`);
    }
  };

  const removeCatalogProduct = (productId: string) => {
    const target = catalog.find((p) => p.id === productId);
    if (!target) return;
    persistCatalog(catalog.filter((p) => p.id !== productId));
    setCartItems((prev) => prev.filter((item) => item.variantId !== target.variantId));
    pushAudit('PRODUCT_REMOVED', `Removed ${target.sku} · ${target.name} from live catalogue`);
    setToast(`Removed ${target.name} from storefront`);
  };

  const resetCatalogToDefault = () => {
    persistCatalog(SYNTHETIC_DEMO_CATALOG);
    pushAudit('CATALOG_RESET', `Restored ${SYNTHETIC_DEMO_CATALOG.length} default SKUs`);
    setToast('Catalogue restored to default items');
  };

  const updateStoreConfig = (patch: Partial<StoreConfigState>, actor = 'owner@nightbite.local') => {
    setStoreConfig((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    pushAudit('CONFIG_UPDATED', `Updated store controls: ${Object.keys(patch).join(', ')}`, actor);
  };

  const setTheme = (_next: ThemeMode) => {
    document.documentElement.removeAttribute('data-theme');
  };

  const setLocale = (next: SupportedLocale) => {
    setLocaleState(next);
    localStorage.setItem('nb_locale', next);
  };

  const addToCart = (
    product: CatalogProductView,
    customizations: Record<string, string> = {},
    variantOverride?: CatalogProductVariantView,
  ): { ok: boolean; error?: string | undefined } => {
    const activeVariantId = variantOverride?.variantId ?? product.variantId;
    const activePrice = variantOverride?.sellingPricePaise ?? product.disclosure.sellingPricePaise;
    const activeMrp = variantOverride?.mrpPaise ?? product.disclosure.mrpPaise;
    const activeStockQty = variantOverride !== undefined ? variantOverride.availableQty : product.availableQty;
    const activeInStock = variantOverride !== undefined ? variantOverride.inStock : product.inStock;
    const itemTitle = variantOverride ? `${product.name} (${variantOverride.packQuantity})` : product.name;

    const isOutOfStock = !activeInStock || (activeStockQty !== null && activeStockQty <= 0);
    if (isOutOfStock) {
      setToast(`${itemTitle} is currently out of stock.`);
      return { ok: false, error: 'Product is out of stock.' };
    }
    const custKey = JSON.stringify(customizations);
    const existing = cartItems.find(
      (i) => i.variantId === activeVariantId && JSON.stringify(i.customizations ?? {}) === custKey,
    );
    if (activeStockQty !== null && existing && existing.quantity >= activeStockQty) {
      setToast(`Only ${activeStockQty} unit(s) of ${itemTitle} available in stock.`);
      return { ok: false, error: 'Stock limit reached.' };
    }
    const nextList: CartItemInput[] = existing
      ? cartItems.map((i) =>
          i.variantId === activeVariantId && JSON.stringify(i.customizations ?? {}) === custKey
            ? { ...i, quantity: Math.min(25, i.quantity + 1) }
            : i,
        )
      : [
          ...cartItems,
          {
            variantId: activeVariantId,
            sellerId: product.sellerId,
            partnerId: product.fulfillmentSource === 'CANTEEN_FRESH' ? product.sellerId : null,
            fulfillmentSource: product.fulfillmentSource,
            title: itemTitle,
            quantity: 1,
            unitPricePaise: activePrice,
            mrpPaise: activeMrp,
            gstRateBps: product.gstRateBps,
            taxClassification: product.taxClassification,
            customizations,
          },
        ];

    const check = validateUnifiedCartSources(nextList);
    if (!check.valid) {
      setToast(check.message ?? 'Cannot add item.');
      return { ok: false, error: check.message };
    }
    setCartItems(nextList);
    setToast(`Added ${itemTitle}`);
    return { ok: true };
  };

  const reorderItems = (items: CartItemInput[]) => {
    if (items.length === 0) return;
    setCartItems(items);
    setCartOpen(true);
    setToast(`Loaded ${items.length} item(s) into cart`);
  };

  const decrementFromCart = (variantId: string) => {
    setCartItems((prev) =>
      prev
        .map((i) => (i.variantId === variantId ? { ...i, quantity: i.quantity - 1 } : i))
        .filter((i) => i.quantity > 0),
    );
  };

  const clearCart = () => {
    setCartItems([]);
    setAppliedCoupon(null);
  };

  const discountPaise = useMemo(() => {
    if (!appliedCoupon || cartItems.length === 0) return 0;
    const rule = dynamicCoupons[appliedCoupon];
    if (!rule) return 0;
    const subtotalPaise = cartItems.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
    const res = evaluateCouponDiscount({
      coupon: rule,
      subtotalPaise,
      userPriorOrderCount: orders.filter((o) => o.status !== 'CANCELLED').length,
    });
    return res.valid ? res.discountPaise : 0;
  }, [appliedCoupon, dynamicCoupons, cartItems, orders]);

  const applyCouponCode = (rawCode: string): { ok: boolean; message: string } => {
    const code = rawCode.trim().toUpperCase();
    const rule = dynamicCoupons[code];
    if (!rule) {
      const sampleCodes = Object.keys(dynamicCoupons).slice(0, 3).join(', ') || 'WELCOME20';
      return { ok: false, message: `Invalid coupon. Try ${sampleCodes}.` };
    }
    const subtotalPaise = cartItems.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
    const res = evaluateCouponDiscount({
      coupon: rule,
      subtotalPaise,
      userPriorOrderCount: orders.filter((o) => o.status !== 'CANCELLED').length,
    });
    if (!res.valid) {
      return { ok: false, message: res.reason ?? 'Coupon not eligible.' };
    }
    setAppliedCoupon(code);
    setToast(`Coupon ${code} applied`);
    return { ok: true, message: `Coupon ${code} applied!` };
  };

  const removeCouponCode = () => setAppliedCoupon(null);

  const pricing = useMemo(() => {
    if (cartItems.length === 0) return null;
    try {
      return calculateAuthoritativeOrderTotals({
        items: cartItems,
        deliveryFeePaise: selectedHostel.deliveryFeePaise ?? storeConfig.deliveryFeePaise,
        processingFeePaise: storeConfig.processingFeePaise,
        discountPaise,
      });
    } catch {
      return null;
    }
  }, [cartItems, selectedHostel.deliveryFeePaise, storeConfig.deliveryFeePaise, storeConfig.processingFeePaise, discountPaise]);

  const toggleFavorite = (productId: string) => {
    const exists = favorites.includes(productId);
    setFavorites((prev) => (exists ? prev.filter((id) => id !== productId) : [...prev, productId]));
    setCatalog((prev) =>
      rankProductsByMerchandising(
        prev.map((item) =>
          item.id === productId
            ? { ...item, likesCount: Math.max(0, (item.likesCount ?? 0) + (exists ? -1 : 1)) }
            : item,
        ),
      ),
    );
    setToast(exists ? 'Removed from favorites' : 'Saved to favorites');
    if (apiConnected && customerTokenRef.current) {
      const req = exists ? apiClient.removeFavorite(productId) : apiClient.addFavorite(productId);
      void req.catch((err) => {
        if (isSessionExpiredError(err)) handleSessionExpired();
      });
    }
  };

  const searchCatalogApi = useCallback(
    async (q: string): Promise<string[]> => {
      if (!apiConnected || !q.trim()) return [];
      try {
        const res = await apiClient.searchCatalog(campusIdRef.current, q.trim());
        return res.results.map((r) => String(r.catalog_item_id));
      } catch {
        return [];
      }
    },
    [apiClient, apiConnected],
  );

  const submitOrderReview = async (orderId: string, rating: number, comment?: string) => {
    try {
      const res = await apiClient.submitOrderReview(orderId, { rating, ...(comment?.trim() ? { comment: comment.trim() } : {}) });
      setToast('Thank you for rating your order!');
      void syncFromBackend();
      return res;
    } catch (err) {
      if (isSessionExpiredError(err)) handleSessionExpired();
      throw err;
    }
  };

  const createPaymentIntent = useCallback(
    async (orderId: string) => {
      try {
        return await apiClient.createPaymentIntent(orderId);
      } catch (err) {
        if (isSessionExpiredError(err)) handleSessionExpired();
        throw err;
      }
    },
    [apiClient, handleSessionExpired],
  );
  const verifyPaymentSignature = useCallback(
    async (body: { orderId: string; razorpayOrderId: string; razorpayPaymentId: string; razorpaySignature: string }) => {
      try {
        return await apiClient.verifyPaymentSignature(body);
      } catch (err) {
        if (isSessionExpiredError(err)) handleSessionExpired();
        throw err;
      }
    },
    [apiClient, handleSessionExpired],
  );
  const switchOrderToCod = useCallback(
    async (orderId: string) => {
      try {
        const res = await apiClient.switchOrderToCod(orderId);
        setOrders((prev) =>
          prev.map((o) => (o.orderId === orderId ? { ...o, status: 'CONFIRMED', paymentMethod: 'COD' } : o)),
        );
        void syncFromBackend();
        return res;
      } catch (err) {
        if (isSessionExpiredError(err)) handleSessionExpired();
        throw err;
      }
    },
    [apiClient, syncFromBackend, handleSessionExpired],
  );
  const getOrderInvoice = useCallback(
    async (orderId: string) => {
      try {
        return await apiClient.getOrderInvoice(orderId);
      } catch (err) {
        if (isSessionExpiredError(err)) handleSessionExpired();
        throw err;
      }
    },
    [apiClient, handleSessionExpired],
  );
  const getProductReviews = useCallback((slug: string) => apiClient.getProductReviews(slug), [apiClient]);

  const recordSearch = (q: string) => {
    const cleaned = q.trim();
    if (!cleaned) return;
    setRecentSearches((prev) => [cleaned, ...prev.filter((x) => x.toLowerCase() !== cleaned.toLowerCase())].slice(0, 6));
  };

  const clearRecentSearches = () => setRecentSearches([]);

  const placeOrder: StoreContextValue['placeOrder'] = async (opts = {}) => {
    if (!storeConfig.isOpenNow) {
      throw new Error(`Store is currently closed (${storeConfig.statusLabel}). Check operating hours.`);
    }
    if (!customerSession.isSignedIn) {
      throw new Error('Please sign in with Google before placing an order.');
    }
    if (!pricing || cartItems.length === 0) {
      throw new Error('Cart is empty');
    }

    const roomStr = roomAddress.roomNumber.trim() || 'Counter';
    if (apiConnected && customerTokenRef.current) {
      if (isJwtTokenExpired(customerTokenRef.current)) {
        handleSessionExpired();
        throw new Error('Your session has expired. Please sign in again to continue.');
      }
      const apiPayMethod: 'COD' | 'UPI' = opts.paymentMethod === 'UPI_ONLINE' ? 'UPI' : 'COD';
      let created: Awaited<ReturnType<NightbiteApiClient['submitCustomerOrder']>>;
      try {
        created = await apiClient.submitCustomerOrder({
          items: cartItems.map((i) => {
            const foundSku = catalog.find((p) => p.variantId === i.variantId)?.sku;
            return {
              variantId: i.variantId,
              ...(foundSku ? { sku: foundSku } : {}),
              quantity: i.quantity,
            };
          }),
          hostelId: selectedHostel.hostelId,
          hostelCode: selectedHostel.hostelCode,
          blockCode: roomAddress.blockCode,
          roomNumber: roomStr,
          dropPreference: roomAddress.dropPreference,
          couponCode: appliedCoupon,
          paymentMethod: apiPayMethod,
          deliverySlot: opts.deliverySlot ?? 'Instant Room Delivery (15–22 mins)',
          ...(opts.note ? { note: opts.note } : {}),
        });
      } catch (err) {
        if (isSessionExpiredError(err)) {
          handleSessionExpired();
        }
        throw err;
      }

      const syncedRecord: LocalOrderRecord = {
        orderId: created.orderId,
        orderNumber: created.orderNumber,
        createdAt: created.createdAt,
        status: created.status as CustomerOrderStatus,
        items: cartItems,
        pricing: created.pricing,
        couponCode: appliedCoupon,
        hostelId: created.hostelId,
        hostelCode: created.hostelCode,
        hostelName: created.hostelName,
        blockCode: created.blockCode,
        roomNumber: created.roomNumber,
        dropPreference: roomAddress.dropPreference,
        hostelLabel: formatHostelRoomAddress({
          hostelCode: created.hostelCode,
          blockCode: created.blockCode,
          roomNumber: created.roomNumber,
        }),
        customerName: customerSession.fullName || 'Campus Resident',
        customerContact: customerSession.phone || customerSession.email || 'Verified Session',
        paymentMethod: created.paymentMethod === 'UPI' ? 'UPI_ONLINE' : 'COD',
        deliverySlot: opts.deliverySlot ?? 'Instant Room Delivery (15–22 mins)',
        hasSnacks: cartItems.some((i) => i.fulfillmentSource === 'NIGHTBITE_STOCK'),
        hasCanteenFresh: cartItems.some((i) => i.fulfillmentSource === 'CANTEEN_FRESH'),
        handoverOtpPreview: opts.note ? `${created.handoverOtp} (Note: ${opts.note})` : created.handoverOtp,
        isTestOrder: false,
      };

      setOrders((prev) => [syncedRecord, ...prev]);
      setCartItems([]);
      setAppliedCoupon(null);
      setCartOpen(false);
      void syncFromBackend();
      return syncedRecord;
    }

    if (apiConnected && !customerTokenRef.current) {
      handleSessionExpired();
      throw new Error('Your session has expired. Please sign in again to place a live order.');
    }

    const orderId = crypto.randomUUID();
    const orderNumber = `NB-${Date.now().toString().slice(-6)}`;
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const record: LocalOrderRecord = {
      orderId,
      orderNumber,
      createdAt: new Date().toISOString(),
      status: 'CONFIRMED',
      items: cartItems,
      pricing,
      couponCode: appliedCoupon,
      hostelId: selectedHostel.hostelId,
      hostelCode: selectedHostel.hostelCode,
      hostelName: selectedHostel.hostelName,
      blockCode: roomAddress.blockCode,
      roomNumber: roomStr,
      dropPreference: roomAddress.dropPreference,
      hostelLabel: formatHostelRoomAddress({
        hostelCode: selectedHostel.hostelCode,
        blockCode: roomAddress.blockCode,
        roomNumber: roomStr,
      }),
      customerName: customerSession.fullName || 'Campus Resident',
      customerContact: customerSession.phone || customerSession.email || 'Verified Session',
      paymentMethod: opts.paymentMethod ?? 'COD',
      deliverySlot: opts.deliverySlot ?? 'Instant Room Delivery (15–22 mins)',
      hasSnacks: cartItems.some((i) => i.fulfillmentSource === 'NIGHTBITE_STOCK'),
      hasCanteenFresh: cartItems.some((i) => i.fulfillmentSource === 'CANTEEN_FRESH'),
      handoverOtpPreview: opts.note ? `${otp} (Note: ${opts.note})` : otp,
      isTestOrder: false,
    };

    const updatedCatalog = catalog.map((p) => {
      const bought = cartItems.filter((c) => c.variantId === p.variantId).reduce((s, c) => s + c.quantity, 0);
      if (bought === 0 || p.availableQty === null) return p;
      const remaining = Math.max(0, p.availableQty - bought);
      return { ...p, availableQty: remaining, inStock: remaining > 0 };
    });
    persistCatalog(updatedCatalog);

    setOrders((prev) => [record, ...prev]);
    setCartItems([]);
    setAppliedCoupon(null);
    setCartOpen(false);
    return record;
  };

  const placeTestOrder = (note?: string): Promise<LocalOrderRecord> =>
    placeOrder(note !== undefined ? { note, paymentMethod: 'COD' } : { paymentMethod: 'COD' });

  const advanceTestOrderStatus = (orderId: string) => {
    const flow: CustomerOrderStatus[] = [
      'PAYMENT_PENDING',
      'CONFIRMED',
      'IN_PREPARATION',
      'READY_FOR_PICKUP',
      'OUT_FOR_DELIVERY',
      'DELIVERED',
    ];
    setOrders((prev) =>
      prev.map((o) => {
        if (o.orderId !== orderId) return o;
        const idx = flow.indexOf(o.status);
        const next = flow[Math.min(flow.length - 1, idx + 1)]!;
        return { ...o, status: next };
      }),
    );
  };

  const cancelTestOrder = async (orderId: string, reason: string): Promise<{ ok: boolean; message: string }> => {
    const target = orders.find((o) => o.orderId === orderId);
    if (!target) return { ok: false, message: 'Order not found.' };
    const hasFresh = target.items.some((i) => i.fulfillmentSource === 'CANTEEN_FRESH');
    const prepStarted = target.status === 'IN_PREPARATION' && hasFresh;
    if (!canCancelOrder(target.status, prepStarted)) {
      return { ok: false, message: 'Order cannot be cancelled after preparation or dispatch has begun.' };
    }
    if (apiConnected && customerTokenRef.current) {
      try {
        await apiClient.cancelOrder(orderId, reason);
        void syncFromBackend();
      } catch (err) {
        if (isSessionExpiredError(err)) handleSessionExpired();
        return { ok: false, message: err instanceof Error ? err.message : 'Unable to cancel order.' };
      }
    }
    setOrders((prev) =>
      prev.map((o) => (o.orderId === orderId ? { ...o, status: 'CANCELLED', cancellationReason: reason } : o)),
    );
    return { ok: true, message: 'Order cancelled and refund initiated if prepaid.' };
  };

  const submitSupportTicket: StoreContextValue['submitSupportTicket'] = async (input) => {
    let createdId = crypto.randomUUID();
    let createdNumber = `NB-TKT-${Date.now().toString().slice(-6)}`;

    if (apiConnected && customerTokenRef.current) {
      try {
        const apiTicket = await apiClient.createSupportTicket({
          category: input.category,
          ...(input.orderNumber ? { orderNumber: input.orderNumber } : {}),
          subject: input.subject.trim(),
          message: input.message.trim(),
        });
        createdId = apiTicket.ticketId;
        createdNumber = apiTicket.ticketNumber;
        void syncFromBackend();
      } catch (err) {
        if (isSessionExpiredError(err)) handleSessionExpired();
        throw err;
      }
    }

    const ticket: SupportTicketRecord = {
      id: createdId,
      ticketNumber: createdNumber,
      category: input.category,
      orderNumber: input.orderNumber,
      subject: input.subject.trim(),
      message: input.message.trim(),
      customerName: customerSession.fullName || 'Campus Resident',
      hostelLabel: formatHostelRoomAddress(roomAddress),
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };
    setSupportTickets((prev) => {
      const next = [ticket, ...prev];
      localStorage.setItem(TICKETS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    setToast(`Support ticket ${ticket.ticketNumber} submitted to Operations Desk`);
    return ticket;
  };

  const updateSupportTicketStatus: StoreContextValue['updateSupportTicketStatus'] = (ticketId, status) => {
    setSupportTickets((prev) => {
      const next = prev.map((t) => (t.id === ticketId ? { ...t, status } : t));
      localStorage.setItem(TICKETS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    pushAudit('SUPPORT_TICKET_UPDATED', `Updated ticket status to ${status}`);
  };

  return (
    <StoreContext.Provider
      value={{
        theme,
        setTheme,
        locale,
        setLocale,
        apiConnected,
        catalog,
        addCatalogProduct,
        updateCatalogProduct,
        removeCatalogProduct,
        resetCatalogToDefault,
        hostels,
        addHostel,
        updateHostel,
        removeHostel,
        addHostelBlock,
        toggleHostelBlock,
        removeHostelBlock,
        selectedHostel,
        setSelectedHostel,
        roomAddress,
        setRoomAddress,
        isHydrated,
        isProfileComplete,
        sessionExpired,
        handleSessionExpired,
        customerSession,
        signInCustomer,
        signOutCustomer,
        storeConfig,
        banners,
        categories,
        activeCoupons: Object.values(dynamicCoupons).filter((c) => c.isActive),
        trendingIds,
        siteMedia,
        updateStoreConfig,
        adminAuditEvents,
        cartItems,
        addToCart,
        reorderItems,
        decrementFromCart,
        clearCart,
        appliedCoupon,
        applyCouponCode,
        removeCouponCode,
        cartOpen,
        setCartOpen,
        pricing,
        favorites,
        toggleFavorite,
        recentSearches,
        recordSearch,
        clearRecentSearches,
        searchCatalogApi,
        syncStore: syncFromBackend,
        createPaymentIntent,
        verifyPaymentSignature,
        switchOrderToCod,
        submitOrderReview,
        getOrderInvoice,
        getProductReviews,
        orders,
        placeOrder,
        placeTestOrder,
        advanceTestOrderStatus,
        cancelTestOrder,
        supportTickets,
        submitSupportTicket,
        updateSupportTicketStatus,
        toast,
        toastSeq,
        toastDurationMs,
        dismissToast,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
