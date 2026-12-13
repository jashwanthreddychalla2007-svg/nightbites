'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  calculateAuthoritativeOrderTotals,
  canCancelOrder,
  DEFAULT_PILOT_ASSUMPTIONS,
  evaluateCouponDiscount,
  evaluateWeeklyStoreStatus,
  validateUnifiedCartSources,
  type CouponRuleInput,
} from '@nightbite/business-rules';
import { NightbiteApiClient } from '@nightbite/api-client';
import type {
  AdminBannerView,
  AdminCategoryView,
  AdminCouponView,
  CartItemInput,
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
  handoverOtpPreview?: string;
  cancellationReason?: string;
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
  customerSession: CustomerSessionState;
  signInCustomer: (
    session: Omit<CustomerSessionState, 'isSignedIn'>,
    address: CustomerRoomAddress,
  ) => void;
  signOutCustomer: () => void;
  storeConfig: StoreConfigState;
  banners: AdminBannerView[];
  categories: AdminCategoryView[];
  activeCoupons: CouponRuleInput[];
  siteMedia: SiteMediaConfig;
  updateStoreConfig: (patch: Partial<StoreConfigState>, actor?: string) => void;
  adminAuditEvents: AdminAuditEvent[];
  cartItems: CartItemInput[];
  addToCart: (product: CatalogProductView, customizations?: Record<string, string>) => { ok: boolean; error?: string | undefined };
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
  orders: LocalOrderRecord[];
  placeOrder: (opts?: {
    note?: string | undefined;
    paymentMethod?: 'COD' | 'UPI_ONLINE' | undefined;
    deliverySlot?: string | undefined;
  }) => LocalOrderRecord;
  placeTestOrder: (note?: string) => LocalOrderRecord;
  advanceTestOrderStatus: (orderId: string) => void;
  cancelTestOrder: (orderId: string, reason: string) => { ok: boolean; message: string };
  supportTickets: SupportTicketRecord[];
  submitSupportTicket: (input: { category: string; orderNumber?: string | undefined; subject: string; message: string }) => SupportTicketRecord;
  updateSupportTicketStatus: (ticketId: string, status: SupportTicketRecord['status']) => void;
  toast: string | null;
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

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [theme] = useState<ThemeMode>('modern');
  const [locale, setLocaleState] = useState<SupportedLocale>('en-IN');
  const [apiConnected, setApiConnected] = useState(false);
  const [catalog, setCatalog] = useState<CatalogProductView[]>(SYNTHETIC_DEMO_CATALOG);
  const [hostels, setHostels] = useState<HostelDeliveryPoint[]>(PILOT_HOSTELS);
  const [roomAddress, setRoomAddressState] = useState<CustomerRoomAddress>({
    hostelId: PILOT_HOSTELS[0]!.hostelId,
    hostelCode: PILOT_HOSTELS[0]!.hostelCode,
    hostelName: PILOT_HOSTELS[0]!.hostelName,
    blockCode: PILOT_HOSTELS[0]!.blocks?.[0]?.code ?? 'A',
    roomNumber: '',
    dropPreference: 'ROOM_DOOR',
  });
  const [customerSession, setCustomerSession] = useState<CustomerSessionState>(DEFAULT_CUSTOMER_SESSION);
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
  const [favorites, setFavorites] = useState<string[]>([SYNTHETIC_DEMO_CATALOG[0]!.id]);
  const [recentSearches, setRecentSearches] = useState<string[]>(['cold brew', 'paneer wrap']);
  const [orders, setOrders] = useState<LocalOrderRecord[]>([]);
  const [supportTickets, setSupportTickets] = useState<SupportTicketRecord[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  const apiClient = useMemo(
    () =>
      new NightbiteApiClient({
        baseUrl: process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1',
      }),
    [],
  );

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
          if (Array.isArray(parsed) && parsed.length > 0) setCatalog(parsed);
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
        if (savedRoom) setRoomAddressState(JSON.parse(savedRoom) as CustomerRoomAddress);
      } catch { /* ignore */ }
      try {
        const savedSession = localStorage.getItem(SESSION_STORAGE_KEY);
        if (savedSession) setCustomerSession(JSON.parse(savedSession) as CustomerSessionState);
      } catch { /* ignore */ }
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
    };

    loadFromStorage();
    window.addEventListener('storage', loadFromStorage);

    apiClient
      .getCampuses()
      .then(async (cmpRes) => {
        setApiConnected(true);
        const campusId = cmpRes.campuses[0]?.campusId;
        try {
          const [hRes, pRes, cfgRes, bRes, cpRes, catRes, smRes] = await Promise.all([
            apiClient.getHostels(campusId),
            apiClient.getProducts(campusId ? { campusId } : {}),
            apiClient.getStoreConfig().catch(() => null),
            apiClient.getBanners().catch(() => null),
            apiClient.getActiveCoupons().catch(() => null),
            apiClient.getCategories().catch(() => null),
            apiClient.getSiteMedia().catch(() => null),
          ]);
          if (hRes.hostels.length > 0 && !localStorage.getItem(HOSTELS_STORAGE_KEY)) {
            setHostels(hRes.hostels);
          }
          if (pRes.products.length > 0 && !localStorage.getItem(CATALOG_STORAGE_KEY)) {
            setCatalog(pRes.products);
          }
          if (bRes && Array.isArray(bRes.banners) && bRes.banners.length > 0) {
            setBanners(bRes.banners.filter((b) => b.isActive));
          }
          if (catRes && Array.isArray(catRes.categories) && catRes.categories.length > 0) {
            setCategories(catRes.categories.filter((c) => c.isActive));
          }
          if (smRes?.siteMedia) {
            setSiteMedia((prev) => ({
              ...prev,
              ...smRes.siteMedia,
              categoryImages: { ...prev.categoryImages, ...(smRes.siteMedia.categoryImages ?? {}) },
            }));
          }
          if (cpRes && Array.isArray(cpRes.coupons) && cpRes.coupons.length > 0) {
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
          }
          if (cfgRes) {
            setStoreConfig((prev) => ({
              ...prev,
              deliveryFeePaise: cfgRes.deliveryFeePaise,
              processingFeePaise: cfgRes.processingFeePaise,
              commissionBps: cfgRes.commissionBps,
              maintenanceMode: cfgRes.maintenanceMode,
              campusSuspended: cfgRes.campusSuspended,
              availabilityMode: cfgRes.availabilityMode,
              manualReason: cfgRes.manualReason ?? '',
              isOpenNow: cfgRes.isOpenNow,
              statusLabel: cfgRes.statusLabel,
              activeWindowLabel: cfgRes.activeWindowLabel,
              weeklyHours: Array.isArray(cfgRes.weeklyHours) && cfgRes.weeklyHours.length > 0 ? cfgRes.weeklyHours : prev.weeklyHours,
            }));
          }
        } catch {
          /* ignore */
        }
      })
      .catch(() => setApiConnected(false));

    return () => window.removeEventListener('storage', loadFromStorage);
  }, [apiClient]);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
  }, [cartItems]);

  useEffect(() => {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
  }, [orders]);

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
    setRoomAddressState(next);
    localStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify(next));
  };

  const setRoomAddress = (next: CustomerRoomAddress) => {
    setRoomAddressState(next);
    localStorage.setItem(ROOM_STORAGE_KEY, JSON.stringify(next));
  };

  const signInCustomer: StoreContextValue['signInCustomer'] = (session, address) => {
    const fullSession: CustomerSessionState = { ...session, isSignedIn: true };
    setCustomerSession(fullSession);
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(fullSession));
    setRoomAddress(address);
    setToast(`Welcome ${session.fullName || 'back'} · ${address.hostelCode} Block ${address.blockCode} Room ${address.roomNumber}`);
  };

  const signOutCustomer = () => {
    setCustomerSession(DEFAULT_CUSTOMER_SESSION);
    localStorage.removeItem(SESSION_STORAGE_KEY);
    setToast('Signed out');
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
  ): { ok: boolean; error?: string | undefined } => {
    const isOutOfStock = !product.inStock || (product.availableQty !== null && product.availableQty <= 0);
    if (isOutOfStock) {
      setToast(`${product.name} is currently out of stock.`);
      return { ok: false, error: 'Product is out of stock.' };
    }
    const custKey = JSON.stringify(customizations);
    const existing = cartItems.find(
      (i) => i.variantId === product.variantId && JSON.stringify(i.customizations ?? {}) === custKey,
    );
    if (product.availableQty !== null && existing && existing.quantity >= product.availableQty) {
      setToast(`Only ${product.availableQty} unit(s) of ${product.name} available in stock.`);
      return { ok: false, error: 'Stock limit reached.' };
    }
    const nextList: CartItemInput[] = existing
      ? cartItems.map((i) =>
          i.variantId === product.variantId && JSON.stringify(i.customizations ?? {}) === custKey
            ? { ...i, quantity: Math.min(25, i.quantity + 1) }
            : i,
        )
      : [
          ...cartItems,
          {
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
            customizations,
          },
        ];

    const check = validateUnifiedCartSources(nextList);
    if (!check.valid) {
      setToast(check.message ?? 'Cannot add item.');
      return { ok: false, error: check.message };
    }
    setCartItems(nextList);
    setToast(`Added ${product.name}`);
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
    setFavorites((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId],
    );
  };

  const recordSearch = (q: string) => {
    const cleaned = q.trim();
    if (!cleaned) return;
    setRecentSearches((prev) => [cleaned, ...prev.filter((x) => x.toLowerCase() !== cleaned.toLowerCase())].slice(0, 6));
  };

  const clearRecentSearches = () => setRecentSearches([]);

  const placeOrder: StoreContextValue['placeOrder'] = (opts = {}) => {
    if (!storeConfig.isOpenNow) {
      throw new Error(`Store is currently closed (${storeConfig.statusLabel}). Check operating hours.`);
    }
    if (!customerSession.isSignedIn) {
      throw new Error('Please sign in with Google before placing an order.');
    }
    if (!pricing || cartItems.length === 0) {
      throw new Error('Cart is empty');
    }
    const orderId = crypto.randomUUID();
    const orderNumber = `NB-${Date.now().toString().slice(-6)}`;
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const roomStr = roomAddress.roomNumber.trim() || 'Counter';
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
      hostelLabel: `${selectedHostel.hostelCode} · Block ${roomAddress.blockCode} · Room ${roomStr}`,
      customerName: customerSession.fullName || 'Campus Resident',
      customerContact: customerSession.phone || customerSession.email || 'Verified Session',
      paymentMethod: opts.paymentMethod ?? 'COD',
      deliverySlot: opts.deliverySlot ?? 'Instant Room Delivery (15–22 mins)',
      hasSnacks: cartItems.some((i) => i.fulfillmentSource === 'NIGHTBITE_STOCK'),
      hasCanteenFresh: cartItems.some((i) => i.fulfillmentSource === 'CANTEEN_FRESH'),
      handoverOtpPreview: opts.note ? `${otp} (Note: ${opts.note})` : otp,
      isTestOrder: false,
    };

    // Deduct stock automatically from packaged inventory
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

  const placeTestOrder = (note?: string): LocalOrderRecord =>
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

  const cancelTestOrder = (orderId: string, reason: string): { ok: boolean; message: string } => {
    const target = orders.find((o) => o.orderId === orderId);
    if (!target) return { ok: false, message: 'Order not found.' };
    const hasFresh = target.items.some((i) => i.fulfillmentSource === 'CANTEEN_FRESH');
    const prepStarted = target.status === 'IN_PREPARATION' && hasFresh;
    if (!canCancelOrder(target.status, prepStarted)) {
      return { ok: false, message: 'Order cannot be cancelled after preparation or dispatch has begun.' };
    }
    setOrders((prev) =>
      prev.map((o) => (o.orderId === orderId ? { ...o, status: 'CANCELLED', cancellationReason: reason } : o)),
    );
    return { ok: true, message: 'Order cancelled and refund initiated if prepaid.' };
  };

  const submitSupportTicket: StoreContextValue['submitSupportTicket'] = (input) => {
    const ticket: SupportTicketRecord = {
      id: crypto.randomUUID(),
      ticketNumber: `NB-TKT-${Date.now().toString().slice(-6)}`,
      category: input.category,
      orderNumber: input.orderNumber,
      subject: input.subject.trim(),
      message: input.message.trim(),
      customerName: customerSession.fullName || 'Campus Resident',
      hostelLabel: `${roomAddress.hostelCode} · Block ${roomAddress.blockCode}${roomAddress.roomNumber ? ` · Room ${roomAddress.roomNumber}` : ''}`,
      status: 'OPEN',
      createdAt: new Date().toISOString(),
    };
    setSupportTickets((prev) => {
      const next = [ticket, ...prev];
      localStorage.setItem(TICKETS_STORAGE_KEY, JSON.stringify(next));
      return next;
    });
    setToast(`Support ticket ${ticket.ticketNumber} created (48h SLA)`);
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
        customerSession,
        signInCustomer,
        signOutCustomer,
        storeConfig,
        banners,
        categories,
        activeCoupons: Object.values(dynamicCoupons).filter((c) => c.isActive),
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
        orders,
        placeOrder,
        placeTestOrder,
        advanceTestOrderStatus,
        cancelTestOrder,
        supportTickets,
        submitSupportTicket,
        updateSupportTicketStatus,
        toast,
        dismissToast: () => setToast(null),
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
