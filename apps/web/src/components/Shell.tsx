'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  MapPin,
  Search,
  ShoppingBag,
  User,
  Home,
  Package,
  X,
  Trash2,
  Clock,
  Utensils,
  ChevronDown,
  Check,
  Heart,
  AlertTriangle,
  LogOut,
  ShieldAlert,
} from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { rankProductsByMerchandising, selectCartCrossSellRecommendations } from '@nightbite/business-rules';
import { formatHostelRoomAddress, formatInrPaise, t } from '@nightbite/localization';
import { useStore } from './StoreContext';
import { getCustomerOrderStatusMeta } from '@/lib/orderStatus';
import { CATEGORIES, PILOT_HOSTELS } from '@/data/catalog';

export function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isAuthMinimal = pathname === '/login' || pathname === '/register' || pathname === '/forgot-password';
  const isChooserHome = pathname === '/';
  const hideMobileDock = isAuthMinimal || isChooserHome || pathname === '/checkout';
  const PUBLIC_PASSTHROUGH_PREFIXES = [
    '/login',
    '/register',
    '/forgot-password',
    '/legal',
    '/privacy-policy',
    '/terms-and-conditions',
    '/refund-policy',
    '/cancellation-policy',
    '/delivery-policy',
    '/cookie-policy',
    '/about',
    '/faq',
    '/contact',
    '/accessibility',
    '/account-deletion',
    '/offline',
    '/partner-registration',
    '/service-areas',
  ];
  const isPublicRoute = PUBLIC_PASSTHROUGH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );

  const {
    locale,
    catalog,
    hostels,
    storeConfig,
    activeCoupons,
    categories,
    siteMedia,
    selectedHostel,
    roomAddress,
    setRoomAddress,
    isHydrated,
    isProfileComplete,
    sessionExpired,
    customerSession,
    signOutCustomer,
    orders,
    cartItems,
    pricing,
    cartOpen,
    setCartOpen,
    decrementFromCart,
    addToCart,
    toast,
    toastSeq,
    toastDurationMs,
    dismissToast,
    searchCatalogApi,
    recordSearch,
  } = useStore();

  const needsOnboardingGate = !isPublicRoute && (!isHydrated || !isProfileComplete);

  React.useEffect(() => {
    if (!isHydrated || isPublicRoute || isProfileComplete) return;
    const nextQ = pathname && pathname !== '/' ? `?next=${encodeURIComponent(pathname)}` : '';
    router.replace(`/login${nextQ}`);
  }, [isHydrated, isPublicRoute, isProfileComplete, pathname, router]);

  const [query, setQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [apiSearchIds, setApiSearchIds] = useState<string[]>([]);
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [draftHostelId, setDraftHostelId] = useState(selectedHostel.hostelId);
  const [draftBlockCode, setDraftBlockCode] = useState(roomAddress.blockCode);
  const [draftRoomNo, setDraftRoomNo] = useState(roomAddress.roomNumber);
  const [draftPref, setDraftPref] = useState(roomAddress.dropPreference);

  React.useEffect(() => {
    if (!accountMenuOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-nb-account-menu="true"]')) return;
      setAccountMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setAccountMenuOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [accountMenuOpen]);

  const activeLiveOrder = orders.find(
    (o) => !['DELIVERED', 'CANCELLED', 'FAILED_REFUNDED'].includes(o.status),
  );

  const activeHostels = hostels.filter((h) => h.isServiceable !== false);
  const draftHostel = hostels.find((h) => h.hostelId === draftHostelId) ?? selectedHostel ?? PILOT_HOSTELS[0]!;
  const draftBlocks = (draftHostel.blocks ?? []).filter((b) => b.isActive);

  const openLocationModal = () => {
    setDraftHostelId(selectedHostel.hostelId);
    setDraftBlockCode(roomAddress.blockCode);
    setDraftRoomNo(roomAddress.roomNumber);
    setDraftPref(roomAddress.dropPreference);
    setLocationModalOpen(true);
  };

  const saveLocationModal = (e: React.FormEvent) => {
    e.preventDefault();
    setRoomAddress({
      hostelId: draftHostel.hostelId,
      hostelCode: draftHostel.hostelCode,
      hostelName: draftHostel.hostelName,
      blockCode: draftBlockCode || draftBlocks[0]?.code || 'A',
      roomNumber: draftRoomNo.trim(),
      dropPreference: draftPref,
    });
    setLocationModalOpen(false);
  };

  React.useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setApiSearchIds([]);
      return;
    }
    let active = true;
    const tmr = setTimeout(() => {
      void searchCatalogApi(trimmed).then((ids) => {
        if (active) setApiSearchIds(ids);
      });
    }, 180);
    return () => {
      active = false;
      clearTimeout(tmr);
    };
  }, [query, searchCatalogApi]);

  const totalQty = cartItems.reduce((s, i) => s + i.quantity, 0);

  const suggestions =
    query.trim().length > 0
      ? catalog
          .filter(
            (p) =>
              apiSearchIds.includes(p.id) ||
              p.name.toLowerCase().includes(query.toLowerCase()) ||
              p.categoryName.toLowerCase().includes(query.toLowerCase()) ||
              p.sku.toLowerCase().includes(query.toLowerCase()),
          )
          .slice(0, 5)
      : [];

  const cartCrossSellItems = React.useMemo(
    () => selectCartCrossSellRecommendations({ catalog, cartItems, limit: 3 }),
    [catalog, cartItems],
  );

  const minOrderGap = pricing ? Math.max(0, selectedHostel.minOrderPaise - pricing.subtotalPaise) : selectedHostel.minOrderPaise;
  const minOrderProgress = pricing
    ? Math.min(100, Math.round((pricing.subtotalPaise / Math.max(1, selectedHostel.minOrderPaise)) * 100))
    : 0;
  const currentSubtotal = pricing?.subtotalPaise ?? 0;
  const nextCouponNudge = activeCoupons
    .filter((c) => c.minOrderPaise > currentSubtotal)
    .sort((a, b) => a.minOrderPaise - b.minOrderPaise)[0];
  const unlockedCoupon = activeCoupons
    .filter((c) => c.minOrderPaise <= currentSubtotal)
    .sort((a, b) => b.minOrderPaise - a.minOrderPaise)[0];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    recordSearch(query);
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#141D38]">
      {isProfileComplete && (storeConfig.maintenanceMode || storeConfig.campusSuspended || !storeConfig.isOpenNow) && (
        <div role="alert" className="bg-[#DC2626] px-4 py-2 text-center text-xs font-extrabold text-white">
          {storeConfig.maintenanceMode
            ? 'MAINTENANCE MODE ENABLED BY ADMIN — CHECKOUT TEMPORARILY PAUSED'
            : storeConfig.campusSuspended
            ? 'CAMPUS DELIVERY TEMPORARILY SUSPENDED BY OPERATIONS'
            : `STORE CURRENTLY CLOSED · ${storeConfig.statusLabel} (Hours: ${storeConfig.activeWindowLabel} IST)`}
        </div>
      )}

      <header className="sticky top-0 z-40 border-b border-[#E2E5F0] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-3.5">
            <Link
              href={isProfileComplete ? '/' : '/login'}
              className="flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-[#4B3ED4]"
            >
              <img src={siteMedia.compactLogoUrl} alt="Nightbite" className="h-10 w-10 object-contain shrink-0" />
              <div className="flex flex-col">
                <span className="block font-display text-[22px] italic font-black leading-none tracking-tight text-[#141D38]">
                  Night<span className="text-[#4B3ED4]">bite</span>
                </span>
                <span className="mt-1.5 block text-[9px] font-extrabold uppercase leading-none tracking-widest text-[#646E88]">
                  Hostel Room Delivery
                </span>
              </div>
            </Link>

            {isProfileComplete && !isAuthMinimal && (
              <>
                <span className="hidden md:inline-block h-7 w-px bg-[#E2E5F0]" aria-hidden="true" />

                <button
                  type="button"
                  onClick={openLocationModal}
                  className="hidden md:flex flex-col text-left leading-tight rounded-xl px-2.5 py-1 hover:bg-[#F4F5FA] cursor-pointer"
                >
                  <span className="text-[11px] font-extrabold text-[#141D38] flex items-center gap-1">
                    <Clock className="h-3 w-3 text-[#4B3ED4]" />
                    {selectedHostel.estimatedMinutesMin}–{selectedHostel.estimatedMinutesMax} mins to Room
                  </span>
                  <span className="flex items-center gap-1 text-[11px] font-bold text-[#475069]">
                    <MapPin className="h-3 w-3 text-[#4B3ED4] shrink-0" aria-hidden="true" />
                    {formatHostelRoomAddress({
                      hostelCode: roomAddress.hostelCode,
                      blockCode: roomAddress.blockCode,
                      roomNumber: roomAddress.roomNumber,
                      emptyRoomLabel: 'Add Room',
                    })}
                    <ChevronDown className="h-3 w-3" />
                  </span>
                </button>
              </>
            )}
          </div>
          {isProfileComplete && !isAuthMinimal && !isChooserHome && (
          <form onSubmit={handleSearchSubmit} className="relative order-last w-full min-w-0 lg:order-none lg:max-w-[440px] lg:flex-1">
            <div className="flex h-[42px] items-center rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] focus-within:border-[#4B3ED4] focus-within:bg-white transition-colors">
              <Search className="ml-3.5 h-4 w-4 text-[#646E88] shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(locale, 'searchPlaceholder')}
                aria-label="Search chips, cold brew, Maggi, wraps"
                className="w-full bg-transparent px-3 text-sm text-[#141D38] placeholder:text-[#646E88] focus:outline-none"
              />
              <button
                type="submit"
                className="mr-1.5 min-h-[30px] rounded-lg bg-[#141D38] px-3 text-xs font-bold text-white hover:bg-[#4B3ED4] transition-colors cursor-pointer"
              >
                {t(locale, 'searchSubmit')}
              </button>
            </div>
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-[#E2E5F0] bg-white p-2 shadow-xl z-50">
                {suggestions.map((s) => (
                  <Link
                    key={s.id}
                    href={`/products/${s.slug}`}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-[#F4F5FA]"
                  >
                    <span className="truncate font-medium text-[#141D38]">{s.name}</span>
                    <span className="text-xs font-extrabold text-[#4B3ED4] shrink-0 ml-2">
                      {formatInrPaise(s.disclosure.sellingPricePaise)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </form>
          )}
          {isProfileComplete && !isAuthMinimal ? (
          <div className="flex items-center gap-1.5">
            {!isChooserHome && (
              <>
                <Link
                  href="/snacks"
                  className="hidden xl:inline-flex h-[38px] items-center gap-1.5 rounded-xl border border-[#E2E5F0] bg-white px-3 text-xs font-bold text-[#141D38] hover:bg-[#F4F5FA]"
                >
                  Snacks
                </Link>
                <Link
                  href="/fresh-meals"
                  className="hidden xl:inline-flex h-[38px] items-center gap-1.5 rounded-xl border border-[#C7C3F6] bg-[#EEEDFC] px-3 text-xs font-bold text-[#4B3ED4] hover:bg-[#4B3ED4] hover:text-white transition-colors"
                >
                  Canteen
                </Link>
                <Link
                  href="/dashboard"
                  className="hidden lg:inline-flex h-[38px] items-center rounded-xl border border-[#E2E5F0] bg-white px-3 text-xs font-bold text-[#141D38] hover:bg-[#F4F5FA]"
                >
                  Dashboard
                </Link>
              </>
            )}

            <div className="relative" data-nb-account-menu="true">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={accountMenuOpen}
                onClick={() => setAccountMenuOpen((o) => !o)}
                className="inline-flex h-[38px] items-center gap-1.5 rounded-xl border border-[#E2E5F0] bg-white px-3 text-xs font-bold text-[#141D38] hover:bg-[#F4F5FA] cursor-pointer"
              >
                <User className="h-3.5 w-3.5 text-[#475069]" aria-hidden="true" />
                <span className="max-w-[80px] truncate">
                  {customerSession.fullName.split(' ')[0] || 'Account'}
                </span>
                <ChevronDown className={`h-3.5 w-3.5 text-[#646E88] transition-transform ${accountMenuOpen ? 'rotate-180' : ''}`} />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  aria-label="Account menu"
                  className="absolute right-0 top-full mt-1.5 w-60 rounded-2xl border border-[#E2E5F0] bg-white p-2 shadow-xl z-50 text-xs space-y-1"
                >
                  <div className="rounded-xl bg-[#F8F9FC] px-3 py-2 border border-[#E2E5F0]/70">
                    <p className="font-extrabold text-[#141D38] truncate">{customerSession.fullName || 'Campus Resident'}</p>
                    <p className="text-[11px] text-[#646E88] truncate">{customerSession.email || customerSession.phone}</p>
                  </div>
                  <Link
                    href="/dashboard"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 font-bold text-[#141D38] hover:bg-[#F4F5FA]"
                  >
                    <Home className="h-3.5 w-3.5 text-[#4B3ED4]" /> Customer Dashboard
                  </Link>
                  <Link
                    href="/orders"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 font-bold text-[#141D38] hover:bg-[#F4F5FA]"
                  >
                    <Package className="h-3.5 w-3.5 text-[#4B3ED4]" /> Orders &amp; Tracking
                  </Link>
                  <Link
                    href="/account"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-2 rounded-xl px-3 py-2 font-bold text-[#141D38] hover:bg-[#F4F5FA]"
                  >
                    <User className="h-3.5 w-3.5 text-[#4B3ED4]" /> Account &amp; Privacy
                  </Link>
                  <div className="border-t border-[#F3F4F6] pt-1">
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        signOutCustomer();
                        router.push('/login');
                      }}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-left font-extrabold text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer"
                    >
                      <LogOut className="h-3.5 w-3.5" /> Log Out Account
                    </button>
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Open cart with ${totalQty} items`}
              className="inline-flex h-[40px] items-center gap-2 rounded-xl bg-[#141D38] px-3.5 text-xs font-extrabold text-white shadow-xs hover:bg-[#4B3ED4] transition-colors cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4 text-[#F9BA3E]" aria-hidden="true" />
              {totalQty === 0 ? (
                <span>Cart (0)</span>
              ) : (
                <span>
                  {totalQty} · {pricing ? formatInrPaise(pricing.totalPayablePaise) : ''}
                </span>
              )}
            </button>
          </div>
          ) : (
          <div className="flex items-center gap-2 text-xs font-bold text-[#4B3ED4]">
            <span>{customerSession.isSignedIn ? 'Step 2: Profile & Hostel Details' : 'Student Sign In'}</span>
          </div>
          )}
        </div>
        {isProfileComplete && !isAuthMinimal && (
        <button
          type="button"
          onClick={openLocationModal}
          className="flex w-full md:hidden items-center justify-between border-t border-[#E2E5F0] bg-[#F8F9FC] px-4 py-1.5 text-[11px] cursor-pointer"
        >
          <span className="flex items-center gap-1 font-semibold truncate text-[#141D38]">
            <MapPin className="h-3.5 w-3.5 text-[#4B3ED4] shrink-0" />
            {formatHostelRoomAddress({
              hostelCode: roomAddress.hostelCode,
              blockCode: roomAddress.blockCode,
              roomNumber: roomAddress.roomNumber,
              emptyRoomLabel: 'Tap to set Room',
            })}
          </span>
          <span className="font-bold text-[#4B3ED4]">Change</span>
        </button>
        )}
      </header>

      <main className={`flex-1 bg-white ${hideMobileDock ? 'pb-8' : 'pb-24 md:pb-8'}`}>
        {needsOnboardingGate ? (
          <div className="mx-auto max-w-md px-4 py-20 text-center space-y-4">
            <img src={siteMedia.compactLogoUrl} alt="Nightbite" className="mx-auto h-12 w-12 object-contain" />
            <h1 className="font-display text-xl font-black text-[#141D38]">
              {!isHydrated ? 'Loading Nightbite...' : 'Sign In Required'}
            </h1>
            <p className="text-xs font-semibold text-[#646E88]">
              {!isHydrated
                ? 'Checking your hostel session...'
                : 'Sign in and complete your name, phone number & hostel room details to start ordering.'}
            </p>
            {isHydrated && (
              <Link href="/login" className="inline-block">
                <NbButton size="md">Continue to Login →</NbButton>
              </Link>
            )}
          </div>
        ) : (
          children
        )}
      </main>
      {!hideMobileDock && isProfileComplete && (
      <div className="fixed bottom-0 left-0 right-0 z-40 md:hidden border-t border-[#E2E5F0] bg-white">
        {totalQty > 0 && pricing && (
          <div className="flex items-center justify-between bg-[#141D38] px-4 py-2.5 text-xs font-extrabold text-white">
            <span>{totalQty} items · {formatInrPaise(pricing.totalPayablePaise)}</span>
            <Link href="/checkout" className="text-[#F9BA3E] underline">View Cart &amp; Pay →</Link>
          </div>
        )}
        <nav aria-label="Mobile bottom navigation" className="grid grid-cols-5 text-[11px] font-semibold">
          <Link href="/" className="flex flex-col items-center py-2 text-[#475069]"><Home className="h-4 w-4 mb-0.5" />Home</Link>
          <Link href="/snacks" className="flex flex-col items-center py-2 text-[#475069]"><Package className="h-4 w-4 mb-0.5" />Snacks</Link>
          <Link href="/fresh-meals" className="flex flex-col items-center py-2 text-[#4B3ED4] font-bold"><Utensils className="h-4 w-4 mb-0.5" />Canteen</Link>
          <Link href="/orders" className="flex flex-col items-center py-2 text-[#475069]"><Clock className="h-4 w-4 mb-0.5" />Orders</Link>
          <Link href="/dashboard" className="flex flex-col items-center py-2 text-[#475069]"><User className="h-4 w-4 mb-0.5" />Account</Link>
        </nav>
      </div>
      )}
      {locationModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-label="Select Hostel Room">
          <form onSubmit={saveLocationModal} className="w-full max-w-md rounded-3xl border border-[#E2E5F0] bg-white p-6 space-y-4 shadow-xl text-sm">
            <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-3">
              <div>
                <h2 className="font-display text-lg font-black text-[#141D38]">Select Delivery Hostel &amp; Room</h2>
                <p className="text-xs text-[#646E88]">Hostels and blocks are managed live by NIGHTBITE Admin.</p>
              </div>
              <button type="button" onClick={() => setLocationModalOpen(false)} aria-label="Close modal" className="p-1.5 rounded-lg hover:bg-[#F4F5FA] cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label htmlFor="hdr-hostel" className="block text-xs font-bold text-[#141D38] mb-1">Hostel</label>
              <select
                id="hdr-hostel"
                value={draftHostelId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setDraftHostelId(nextId);
                  const found = hostels.find((h) => h.hostelId === nextId);
                  const firstBlk = found?.blocks?.find((b) => b.isActive)?.code ?? 'A';
                  setDraftBlockCode(firstBlk);
                }}
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2.5 font-semibold"
              >
                {activeHostels.map((h) => (
                  <option key={h.hostelId} value={h.hostelId}>
                    {h.hostelCode} — {h.hostelName}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="hdr-block" className="block text-xs font-bold text-[#141D38] mb-1">Block</label>
                <select
                  id="hdr-block"
                  value={draftBlockCode}
                  onChange={(e) => setDraftBlockCode(e.target.value)}
                  className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2.5 font-semibold"
                >
                  {draftBlocks.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="hdr-room" className="block text-xs font-bold text-[#141D38] mb-1">Room Number *</label>
                <input
                  id="hdr-room"
                  required
                  maxLength={12}
                  value={draftRoomNo}
                  onChange={(e) => setDraftRoomNo(e.target.value)}
                  placeholder="e.g. 408"
                  className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2.5 font-semibold"
                />
              </div>
            </div>

            <div>
              <label htmlFor="hdr-pref" className="block text-xs font-bold text-[#141D38] mb-1">Delivery Drop Preference</label>
              <select
                id="hdr-pref"
                value={draftPref}
                onChange={(e) => setDraftPref(e.target.value as typeof draftPref)}
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2.5 text-xs font-semibold"
              >
                <option value="ROOM_DOOR">Deliver to Hostel Room Door (with OTP)</option>
                <option value="CALL_ON_ARRIVAL">Call on Arrival outside Room / Wing</option>
                <option value="BLOCK_LOBBY">Meet Runner at Block Lobby / Gate</option>
              </select>
            </div>

            <NbButton type="submit" size="lg" className="w-full">Save Room Delivery Address</NbButton>
          </form>
        </div>
      )}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#141D38]/45" role="dialog" aria-modal="true" aria-label="My Cart">
          <div className="flex h-full w-full max-w-md flex-col bg-[#F4F5FA] border-l border-[#E2E5F0]">
            <div className="flex items-center justify-between bg-white border-b border-[#E2E5F0] px-5 py-4">
              <div>
                <h2 className="font-display text-base font-black text-[#141D38]">Your Bag</h2>
                <p className="text-[11px] text-[#4B3ED4] font-bold">
                  {formatHostelRoomAddress(roomAddress)}
                </p>
              </div>
              <button type="button" onClick={() => setCartOpen(false)} aria-label="Close cart" className="p-2 rounded-lg hover:bg-[#F4F5FA] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-white border-b border-[#E2E5F0] px-5 py-2.5 text-xs space-y-1.5">
              <div className="flex justify-between font-semibold text-[#141D38]">
                <span>
                  {minOrderGap > 0
                    ? `Add ${formatInrPaise(minOrderGap)} more to meet ${formatInrPaise(selectedHostel.minOrderPaise)} min order`
                    : nextCouponNudge
                    ? `Add ${formatInrPaise(nextCouponNudge.minOrderPaise - currentSubtotal)} more to unlock ${nextCouponNudge.code}`
                    : unlockedCoupon
                    ? `Coupon ${unlockedCoupon.code} unlocked for checkout!`
                    : 'Minimum order met! Ready for hostel room dispatch.'}
                </span>
                <span className="text-[#4B3ED4] font-extrabold">{minOrderProgress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E2E5F0] overflow-hidden">
                <div className="h-full bg-[#4B3ED4] transition-all" style={{ width: `${minOrderProgress}%` }} />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {cartItems.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-6 text-center space-y-3">
                  <p className="font-bold text-sm text-[#141D38]">Your cart is empty</p>
                  <div className="flex justify-center gap-2">
                    <Link href="/snacks" onClick={() => setCartOpen(false)}><NbButton size="sm">Browse Snacks</NbButton></Link>
                    <Link href="/fresh-meals" onClick={() => setCartOpen(false)}><NbButton size="sm" variant="accent">Canteen Menu</NbButton></Link>
                  </div>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E2E5F0] bg-white divide-y divide-[#ECEEF6]">
                  {cartItems.map((item) => {
                    const liveProd = catalog.find(
                      (p) => p.variantId === item.variantId || p.variants?.some((v) => v.variantId === item.variantId),
                    );
                    const liveVar = liveProd?.variants?.find((v) => v.variantId === item.variantId);
                    const itemStock = liveVar !== undefined ? liveVar.availableQty : liveProd?.availableQty ?? null;
                    const itemInStock = liveVar !== undefined ? liveVar.inStock : liveProd?.inStock ?? true;
                    const stockShortage = !itemInStock || (itemStock !== null && itemStock < item.quantity);
                    const swapCandidate = stockShortage
                      ? rankProductsByMerchandising(
                          catalog.filter(
                            (p) =>
                              p.id !== liveProd?.id &&
                              p.inStock &&
                              (p.availableQty === null || p.availableQty > 0) &&
                              p.categorySlug === (liveProd?.categorySlug ?? p.categorySlug),
                          ),
                        )[0]
                      : undefined;
                    return (
                    <div key={item.variantId} className="p-3.5 space-y-2">
                      <div className="flex items-center justify-between">
                        <div className="pr-3">
                          <p className="text-xs font-bold text-[#141D38]">{item.title}</p>
                          <p className="text-[11px] text-[#646E88]">
                            {item.fulfillmentSource === 'CANTEEN_FRESH' ? 'Campus Canteen' : 'Nightbite Snacks'} · {formatInrPaise(item.unitPricePaise)}
                          </p>
                        </div>
                        <div className="inline-flex items-center rounded-lg bg-[#141D38] text-white">
                          <button
                            type="button"
                            onClick={() => decrementFromCart(item.variantId)}
                            aria-label={`Remove one ${item.title}`}
                            className="min-h-[30px] min-w-[28px] text-xs font-bold cursor-pointer flex items-center justify-center"
                          >
                            {item.quantity === 1 ? <Trash2 className="h-3 w-3" /> : '−'}
                          </button>
                          <span className="px-2 text-xs font-extrabold">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (liveProd) addToCart(liveProd, item.customizations ?? {}, liveVar);
                            }}
                            aria-label={`Add one ${item.title}`}
                            className="min-h-[30px] min-w-[28px] text-xs font-bold cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </div>
                      {stockShortage && (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 text-[11px] font-bold text-[#DC2626]">
                          <span>{itemStock === 0 || !itemInStock ? 'Just went out of stock' : `Only ${itemStock} left`}</span>
                          {swapCandidate && (
                            <button
                              type="button"
                              onClick={() => {
                                for (let k = 0; k < item.quantity; k += 1) decrementFromCart(item.variantId);
                                addToCart(swapCandidate);
                              }}
                              className="rounded bg-[#141D38] px-2 py-0.5 text-[10px] font-extrabold text-white cursor-pointer"
                            >
                              Swap with {swapCandidate.name}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                  })}
                </div>
              )}

              {cartCrossSellItems.length > 0 && (
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-extrabold text-[#141D38]">Popular Add-Ons for Your Cart</p>
                    <span className="text-[10px] font-bold text-[#4B3ED4]">Top Selling</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {cartCrossSellItems.map((p) => {
                      const sold = p.unitsSold30d ?? 0;
                      const likes = p.likesCount ?? 0;
                      const tag = sold > 0 ? `${sold} sold` : likes > 0 ? `${likes} liked` : 'Quick pick';
                      return (
                        <div key={p.id} className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-2 text-center space-y-1">
                          <img src={p.imageUrl} alt={p.name} className="mx-auto h-10 w-10 object-contain" />
                          <p className="line-clamp-1 text-[10px] font-bold text-[#141D38]">{p.name}</p>
                          <p className="text-[9px] font-bold text-[#646E88]">{tag}</p>
                          <button
                            type="button"
                            onClick={() => addToCart(p)}
                            className="w-full rounded-md border border-[#4B3ED4]/35 bg-[#EEEDFC] py-1 text-[10px] font-extrabold text-[#4B3ED4] hover:bg-[#4B3ED4] hover:text-white cursor-pointer"
                          >
                            + {formatInrPaise(p.disclosure.sellingPricePaise)}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {pricing && (
              <div className="bg-white border-t border-[#E2E5F0] p-4 space-y-2 text-xs">
                <div className="flex justify-between text-[#475069]"><span>Items Total</span><span>{formatInrPaise(pricing.subtotalPaise)}</span></div>
                <div className="flex justify-between text-[#475069]"><span>Delivery Charges ({selectedHostel.hostelCode})</span><span>{formatInrPaise(pricing.deliveryFeePaise)}</span></div>
                <div className="flex justify-between text-[#475069]"><span>Processing Fee</span><span>{formatInrPaise(pricing.processingFeePaise ?? 0)}</span></div>
                <div className="flex justify-between font-black text-sm pt-2 border-t border-[#E2E5F0] text-[#141D38]"><span>To Pay</span><span>{formatInrPaise(pricing.totalPayablePaise)}</span></div>
                <Link
                  href={customerSession.isSignedIn ? '/checkout' : '/login?next=/checkout'}
                  onClick={() => setCartOpen(false)}
                  className="block pt-1"
                >
                  <NbButton variant="accent" className="w-full" size="lg">
                    {customerSession.isSignedIn
                      ? `Proceed to Checkout · ${formatInrPaise(pricing.totalPayablePaise)}`
                      : 'Sign in with Google to Order →'}
                  </NbButton>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {isProfileComplete &&
        activeLiveOrder &&
        !isAuthMinimal &&
        pathname !== '/checkout' &&
        !pathname.startsWith('/orders/') &&
        (() => {
          const liveMeta = getCustomerOrderStatusMeta(activeLiveOrder.status, activeLiveOrder.assignedRiderName);
          return (
            <Link
              href={`/orders/${encodeURIComponent(activeLiveOrder.orderId)}/track`}
              className="fixed bottom-16 left-4 right-4 md:bottom-5 md:left-5 md:right-auto md:max-w-sm z-40 flex items-center justify-between gap-3 rounded-2xl border border-[#C7C3F6] bg-[#141D38] px-4 py-2.5 text-xs text-white shadow-xl hover:bg-[#1E2A50] transition-colors"
            >
              <div className="min-w-0">
                <p className="font-extrabold text-[#F9BA3E] flex items-center gap-1.5 text-[10px] uppercase tracking-wider">
                  <span className="h-2 w-2 rounded-full bg-[#22C55E] animate-pulse" />
                  Live Order #{activeLiveOrder.orderNumber}
                </p>
                <p className="font-bold truncate">
                  {liveMeta.label}
                  {activeLiveOrder.assignedRiderName ? ` · Runner: ${activeLiveOrder.assignedRiderName}` : ''}
                  {activeLiveOrder.handoverOtpPreview ? ` · OTP ${activeLiveOrder.handoverOtpPreview}` : ''}
                </p>
              </div>
              <span className="shrink-0 rounded-lg bg-[#4B3ED4] px-2.5 py-1 font-extrabold text-[11px]">
                Track →
              </span>
            </Link>
          );
        })()}

      {sessionExpired && !isAuthMinimal && isHydrated && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Session Expired"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-[#141D38]/60 backdrop-blur-xs p-4"
        >
          <div className="w-full max-w-md rounded-3xl border border-[#E2E5F0] bg-white p-6 sm:p-7 space-y-5 shadow-2xl text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FEF2F2] border border-[#FECACA]">
              <ShieldAlert className="h-6 w-6 text-[#DC2626]" />
            </div>
            <div className="space-y-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#92400E]">
                Session Timed Out
              </span>
              <h2 className="font-display text-xl font-black text-[#141D38]">Session Expired — Please Re-login</h2>
              <p className="text-xs text-[#475069] leading-relaxed">
                Your login session expired for security. Your bag ({totalQty} item{totalQty === 1 ? '' : 's'}) and hostel delivery details are safely saved.
              </p>
            </div>
            <div className="space-y-2.5">
              <NbButton
                type="button"
                size="lg"
                className="w-full"
                onClick={() => {
                  try {
                    sessionStorage.setItem('nb_relogin_preserve', '1');
                  } catch { /* ignore */ }
                  const targetNext = pathname && pathname !== '/login' ? pathname : '/';
                  router.push(`/login?expired=1&next=${encodeURIComponent(targetNext)}`);
                }}
              >
                Re-login with Google →
              </NbButton>
              <button
                type="button"
                onClick={() => {
                  signOutCustomer();
                  router.push('/login');
                }}
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] py-2.5 text-xs font-bold text-[#646E88] hover:text-[#DC2626] hover:border-[#FECACA] cursor-pointer transition-colors"
              >
                Log Out Completely &amp; Switch Account
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (() => {
        const isWarn =
          toast.startsWith('Only ') ||
          toast.startsWith('Cannot ') ||
          toast.startsWith('At least ') ||
          toast.startsWith('A hostel ') ||
          toast.toLowerCase().includes('cancelled') ||
          toast.toLowerCase().includes('fail') ||
          toast.toLowerCase().includes('error');
        const isHeart = toast.toLowerCase().includes('favorite');
        const isCartAdd = toast.startsWith('Added ') || toast.startsWith('Loaded ');
        return (
          <div
            key={toastSeq}
            role="status"
            aria-live="polite"
            style={{ animation: 'nb-toast-in 220ms cubic-bezier(0.16, 1, 0.3, 1) forwards' }}
            className="fixed top-[72px] left-1/2 -translate-x-1/2 z-[60] w-[calc(100%-2rem)] max-w-md overflow-hidden rounded-2xl border border-white/15 bg-[#141D38]/95 text-white shadow-[0_14px_34px_-8px_rgba(20,29,56,0.45)] backdrop-blur-md"
          >
            <div className="flex items-center gap-3 px-3.5 py-2.5 text-xs">
              <span
                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                  isWarn
                    ? 'bg-[#F9BA3E]/20 text-[#F9BA3E]'
                    : isHeart
                    ? 'bg-[#FB7185]/20 text-[#FDA4AF]'
                    : 'bg-[#22C55E]/20 text-[#4ADE80]'
                }`}
                aria-hidden="true"
              >
                {isWarn ? (
                  <AlertTriangle className="h-3.5 w-3.5" />
                ) : isHeart ? (
                  <Heart className="h-3.5 w-3.5 fill-current" />
                ) : (
                  <Check className="h-3.5 w-3.5 stroke-[2.75]" />
                )}
              </span>

              <span className="flex-1 font-bold leading-snug text-white/95 line-clamp-2">{toast}</span>

              {isCartAdd && !cartOpen && (
                <button
                  type="button"
                  onClick={() => {
                    dismissToast();
                    setCartOpen(true);
                  }}
                  className="shrink-0 rounded-lg bg-[#4B3ED4] px-2.5 py-1 text-[11px] font-extrabold text-white hover:bg-[#5E50EA] transition-colors cursor-pointer"
                >
                  View Bag
                </button>
              )}

              <button
                type="button"
                onClick={dismissToast}
                aria-label="Dismiss notice"
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-white/60 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="h-[2.5px] w-full bg-white/10 overflow-hidden">
              <div
                style={{
                  transformOrigin: 'left center',
                  animation: `nb-toast-progress ${toastDurationMs}ms linear forwards`,
                }}
                className={`h-full w-full ${
                  isWarn ? 'bg-[#F9BA3E]' : isHeart ? 'bg-[#FB7185]' : 'bg-[#4ADE80]'
                }`}
              />
            </div>
          </div>
        );
      })()}

      {isProfileComplete && (
      <footer className="mt-12 border-t border-[#E2E5F0] bg-[#F8F9FC]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-xs text-[#475069] md:grid-cols-12">
          <div className="md:col-span-4 space-y-2">
            <div className="flex items-center gap-2">
              <img src={siteMedia.compactLogoUrl} alt="Nightbite" className="h-8 w-8 object-contain" />
              <span className="font-display text-lg italic font-black text-[#141D38]">Night<span className="text-[#4B3ED4]">bite</span></span>
            </div>
            <p className="font-extrabold text-[#4B3ED4]">EVERY CRAVING. ONE PLACE.</p>
            <p>Serving approved Lovely Professional University campus hostels &amp; blocks with direct room delivery.</p>
          </div>
          <div className="md:col-span-3 space-y-1.5">
            <p className="font-bold text-[#141D38]">Store &amp; Account</p>
            <Link href="/snacks" className="block font-semibold text-[#141D38] hover:text-[#4B3ED4] hover:underline">Our Snacks &amp; Pantry</Link>
            <Link href="/fresh-meals" className="block font-semibold text-[#4B3ED4] hover:underline">Order from Canteen</Link>
            <Link href="/offers" className="block hover:underline">Campus Offers</Link>
            <Link href="/combos" className="block hover:underline">Study Combos</Link>
            <Link href="/favorites" className="block hover:underline">Favorites</Link>
            <Link href="/cart" className="block hover:underline">Shopping Bag</Link>
            <Link href="/dashboard" className="block hover:underline">Customer Dashboard</Link>
            <Link href="/orders" className="block hover:underline">Track Orders</Link>
            <Link href="/account" className="block hover:underline">Account &amp; Privacy</Link>
            <Link href="/service-areas" className="block hover:underline">Service Areas</Link>
          </div>
          <div className="md:col-span-5 space-y-2">
            <p className="font-bold text-[#141D38]">Categories, Help &amp; Policies</p>
            <div className="grid grid-cols-2 gap-1.5">
              {(categories.length > 0 ? categories : CATEGORIES).map((c) => (
                <Link key={c.slug} href={`/categories/${c.slug}`} className="hover:underline">
                  {c.name}
                </Link>
              ))}
              <Link href="/about" className="hover:underline">About Nightbite</Link>
              <Link href="/faq" className="hover:underline">FAQ</Link>
              <Link href="/contact" className="hover:underline">Contact Us</Link>
              <Link href="/support" className="hover:underline">Support &amp; Grievances</Link>
              <Link href="/partner-registration" className="hover:underline">Canteen Partners</Link>
              <Link href="/privacy-policy" className="hover:underline">Privacy Policy</Link>
              <Link href="/terms-and-conditions" className="hover:underline">Terms &amp; Conditions</Link>
              <Link href="/refund-policy" className="hover:underline">Refund Policy</Link>
              <Link href="/cancellation-policy" className="hover:underline">Cancellation Policy</Link>
              <Link href="/delivery-policy" className="hover:underline">Delivery Policy</Link>
              <Link href="/cookie-policy" className="hover:underline">Cookie Policy</Link>
              <Link href="/account-deletion" className="hover:underline">Account Deletion</Link>
              <Link href="/accessibility" className="hover:underline">Accessibility</Link>
            </div>
          </div>
        </div>
      </footer>
      )}
    </div>
  );
}
