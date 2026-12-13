'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  calculateAuthoritativeOrderTotals,
  canCancelOrder,
  DEFAULT_PILOT_ASSUMPTIONS,
  evaluateCouponDiscount,
  validateUnifiedCartSources,
  type CouponRuleInput,
} from '@nightbite/business-rules';
import { NightbiteApiClient } from '@nightbite/api-client';
import type {
  CartItemInput,
  CatalogProductView,
  CustomerOrderStatus,
  DietaryType,
  FulfillmentSource,
  HostelDeliveryPoint,
  OrderPricingBreakdown,
  SupportedLocale,
  ThemeMode,
} from '@nightbite/domain-types';
import { CATEGORIES, PILOT_HOSTELS, SYNTHETIC_DEMO_CATALOG } from '@/data/catalog';

const SANDBOX_COUPONS: Record<string, CouponRuleInput> = {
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

export interface LocalOrderRecord {
  orderId: string;
  orderNumber: string;
  createdAt: string;
  status: CustomerOrderStatus;
  items: CartItemInput[];
  pricing: OrderPricingBreakdown;
  couponCode: string | null;
  hostelLabel: string;
  handoverOtpPreview?: string;
  cancellationReason?: string;
  isTestOrder: boolean;
}

export interface StoreConfigState {
  maintenanceMode: boolean;
  campusSuspended: boolean;
  commissionBps: number;
  deliveryFeePaise: number;
  canteenAccepting: boolean;
  canteenCapacity: number;
}

export interface AdminAuditEvent {
  id: string;
  timestamp: string;
  action: string;
  actor: string;
  detail: string;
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

const DEFAULT_STORE_CONFIG: StoreConfigState = {
  maintenanceMode: false,
  campusSuspended: false,
  commissionBps: DEFAULT_PILOT_ASSUMPTIONS.defaultCommissionBps,
  deliveryFeePaise: DEFAULT_PILOT_ASSUMPTIONS.defaultDeliveryFeePaise,
  canteenAccepting: true,
  canteenCapacity: 15,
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
  storeConfig: StoreConfigState;
  updateStoreConfig: (patch: Partial<StoreConfigState>, actor?: string) => void;
  adminAuditEvents: AdminAuditEvent[];
  selectedHostel: HostelDeliveryPoint;
  setSelectedHostel: (h: HostelDeliveryPoint) => void;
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
  placeTestOrder: (note?: string) => LocalOrderRecord;
  advanceTestOrderStatus: (orderId: string) => void;
  cancelTestOrder: (orderId: string, reason: string) => { ok: boolean; message: string };
  toast: string | null;
  dismissToast: () => void;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = 'nb_cart_v1';
const ORDERS_STORAGE_KEY = 'nb_test_orders_v1';
const CATALOG_STORAGE_KEY = 'nb_catalog_v2';
const CONFIG_STORAGE_KEY = 'nb_store_config_v1';
const AUDIT_STORAGE_KEY = 'nb_admin_audit_v1';

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [theme] = useState<ThemeMode>('modern');
  const [locale, setLocaleState] = useState<SupportedLocale>('en-IN');
  const [apiConnected, setApiConnected] = useState(false);
  const [catalog, setCatalog] = useState<CatalogProductView[]>(SYNTHETIC_DEMO_CATALOG);
  const [storeConfig, setStoreConfig] = useState<StoreConfigState>(DEFAULT_STORE_CONFIG);
  const [adminAuditEvents, setAdminAuditEvents] = useState<AdminAuditEvent[]>([]);
  const [selectedHostel, setSelectedHostel] = useState<HostelDeliveryPoint>(PILOT_HOSTELS[0]!);
  const [cartItems, setCartItems] = useState<CartItemInput[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const [favorites, setFavorites] = useState<string[]>([SYNTHETIC_DEMO_CATALOG[0]!.id]);
  const [recentSearches, setRecentSearches] = useState<string[]>(['cold brew', 'paneer wrap']);
  const [orders, setOrders] = useState<LocalOrderRecord[]>([]);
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
        const savedOrders = localStorage.getItem(ORDERS_STORAGE_KEY);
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
        const savedConfig = localStorage.getItem(CONFIG_STORAGE_KEY);
        if (savedConfig) setStoreConfig({ ...DEFAULT_STORE_CONFIG, ...(JSON.parse(savedConfig) as Partial<StoreConfigState>) });
      } catch { /* ignore */ }
      try {
        const savedAudit = localStorage.getItem(AUDIT_STORAGE_KEY);
        if (savedAudit) setAdminAuditEvents(JSON.parse(savedAudit) as AdminAuditEvent[]);
      } catch { /* ignore */ }
    };

    loadFromStorage();
    window.addEventListener('storage', loadFromStorage);

    apiClient
      .getCampuses()
      .then(() => setApiConnected(true))
      .catch(() => setApiConnected(false));

    return () => window.removeEventListener('storage', loadFromStorage);
  }, [apiClient]);

  useEffect(() => {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cartItems));
  }, [cartItems]);

  useEffect(() => {
    localStorage.setItem(ORDERS_STORAGE_KEY, JSON.stringify(orders));
  }, [orders]);

  const persistCatalog = (next: CatalogProductView[]) => {
    setCatalog(next);
    localStorage.setItem(CATALOG_STORAGE_KEY, JSON.stringify(next));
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
      sellerDisplayName: isFresh ? 'Hostel Courtyard Kitchen (Demo)' : 'NIGHTBITE Campus Store',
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
        storageRequirements: isFresh ? 'Consume fresh upon handover.' : 'Store in a cool, dry hygienic place.',
        ingredientsText: input.ingredientsText.trim(),
        allergens: [],
        fssaiLicenseNumber: isFresh ? '22126063000001 (Demo)' : '10026063000000 (Demo)',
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
    pushAudit('CATALOG_RESET', `Restored ${SYNTHETIC_DEMO_CATALOG.length} default pilot SKUs`);
    setToast('Catalogue restored to default pilot products');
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
    if (!product.inStock) {
      setToast(`${product.name} is currently paused / out of stock.`);
      return { ok: false, error: 'Product currently unavailable.' };
    }
    const custKey = JSON.stringify(customizations);
    const existing = cartItems.find(
      (i) => i.variantId === product.variantId && JSON.stringify(i.customizations ?? {}) === custKey,
    );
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
    const rule = SANDBOX_COUPONS[appliedCoupon];
    if (!rule) return 0;
    const subtotalPaise = cartItems.reduce((s, i) => s + i.unitPricePaise * i.quantity, 0);
    const res = evaluateCouponDiscount({
      coupon: rule,
      subtotalPaise,
      userPriorOrderCount: orders.filter((o) => o.status !== 'CANCELLED').length,
    });
    return res.valid ? res.discountPaise : 0;
  }, [appliedCoupon, cartItems, orders]);

  const applyCouponCode = (rawCode: string): { ok: boolean; message: string } => {
    const code = rawCode.trim().toUpperCase();
    const rule = SANDBOX_COUPONS[code];
    if (!rule) {
      return { ok: false, message: 'Invalid coupon. Try WELCOME20 or STUDY50.' };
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
        deliveryFeePaise: storeConfig.deliveryFeePaise,
        discountPaise,
      });
    } catch {
      return null;
    }
  }, [cartItems, storeConfig.deliveryFeePaise, discountPaise]);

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

  const placeTestOrder = (note?: string): LocalOrderRecord => {
    if (!pricing || cartItems.length === 0) {
      throw new Error('Cart is empty');
    }
    const orderId = crypto.randomUUID();
    const orderNumber = `NB-TEST-${Date.now().toString().slice(-6)}`;
    const otp = String(Math.floor(100000 + Math.random() * 900000));
    const record: LocalOrderRecord = {
      orderId,
      orderNumber,
      createdAt: new Date().toISOString(),
      status: 'CONFIRMED',
      items: cartItems,
      pricing,
      couponCode: appliedCoupon,
      hostelLabel: `${selectedHostel.hostelCode} · ${selectedHostel.locationLabel}`,
      handoverOtpPreview: note ? `${otp} (Note saved)` : otp,
      isTestOrder: true,
    };
    setOrders((prev) => [record, ...prev]);
    setCartItems([]);
    setAppliedCoupon(null);
    setCartOpen(false);
    return record;
  };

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
    return { ok: true, message: 'Order cancelled and sandbox refund queued.' };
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
        storeConfig,
        updateStoreConfig,
        adminAuditEvents,
        selectedHostel,
        setSelectedHostel,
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
        placeTestOrder,
        advanceTestOrderStatus,
        cancelTestOrder,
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
