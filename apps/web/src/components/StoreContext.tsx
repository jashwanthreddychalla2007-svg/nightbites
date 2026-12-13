'use client';

import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  calculateAuthoritativeOrderTotals,
  canCancelOrder,
  evaluateCouponDiscount,
  validateUnifiedCartSources,
  type CouponRuleInput,
} from '@nightbite/business-rules';
import { NightbiteApiClient } from '@nightbite/api-client';
import type {
  CartItemInput,
  CatalogProductView,
  CustomerOrderStatus,
  HostelDeliveryPoint,
  OrderPricingBreakdown,
  SupportedLocale,
  ThemeMode,
} from '@nightbite/domain-types';
import { PILOT_HOSTELS, SYNTHETIC_DEMO_CATALOG } from '@/data/catalog';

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

interface StoreContextValue {
  theme: ThemeMode;
  setTheme: (next: ThemeMode) => void;
  locale: SupportedLocale;
  setLocale: (next: SupportedLocale) => void;
  apiConnected: boolean;
  catalog: CatalogProductView[];
  selectedHostel: HostelDeliveryPoint;
  setSelectedHostel: (h: HostelDeliveryPoint) => void;
  cartItems: CartItemInput[];
  addToCart: (product: CatalogProductView, customizations?: Record<string, string>) => { ok: boolean; error?: string | undefined };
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

function applyThemeToDom(_mode: ThemeMode) {
  document.documentElement.setAttribute('data-theme', 'modern');
}

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = useState<ThemeMode>('modern');
  const [locale, setLocaleState] = useState<SupportedLocale>('en-IN');
  const [apiConnected, setApiConnected] = useState(false);
  const [catalog] = useState<CatalogProductView[]>(SYNTHETIC_DEMO_CATALOG);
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
    setThemeState('modern');
    applyThemeToDom('modern');

    const savedCart = localStorage.getItem('nb_cart_v1');
    if (savedCart) {
      try {
        setCartItems(JSON.parse(savedCart) as CartItemInput[]);
      } catch {
        // Ignore malformed local storage
      }
    }
    const savedOrders = localStorage.getItem('nb_test_orders_v1');
    if (savedOrders) {
      try {
        setOrders(JSON.parse(savedOrders) as LocalOrderRecord[]);
      } catch {
        // Ignore
      }
    }

    // Attempt live API discovery; falls back gracefully to synthetic demo catalogue if API server isn't running
    apiClient
      .getCampuses()
      .then(() => setApiConnected(true))
      .catch(() => setApiConnected(false));
  }, [apiClient]);

  useEffect(() => {
    localStorage.setItem('nb_cart_v1', JSON.stringify(cartItems));
  }, [cartItems]);

  useEffect(() => {
    localStorage.setItem('nb_test_orders_v1', JSON.stringify(orders));
  }, [orders]);

  const setTheme = (next: ThemeMode) => {
    setThemeState(next);
    localStorage.setItem('nb_theme', next);
    document.cookie = `nb_theme=${next}; path=/; max-age=31536000; SameSite=Lax`;
    applyThemeToDom(next);
  };

  const setLocale = (next: SupportedLocale) => {
    setLocaleState(next);
    localStorage.setItem('nb_locale', next);
  };

  const addToCart = (
    product: CatalogProductView,
    customizations: Record<string, string> = {},
  ): { ok: boolean; error?: string | undefined } => {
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
        deliveryFeePaise: selectedHostel.deliveryFeePaise,
        discountPaise,
      });
    } catch {
      return null;
    }
  }, [cartItems, selectedHostel.deliveryFeePaise, discountPaise]);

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
        selectedHostel,
        setSelectedHostel,
        cartItems,
        addToCart,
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
