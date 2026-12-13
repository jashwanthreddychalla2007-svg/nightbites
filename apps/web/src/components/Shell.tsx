'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isWithinIstOperatingWindow } from '@nightbite/business-rules';
import { MapPin, Search, ShoppingBag, User, Home, Grid, Package, X, Trash2, Clock } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise, t } from '@nightbite/localization';
import { useStore } from './StoreContext';
import { CATEGORIES, PILOT_CAMPUS, PILOT_HOSTELS } from '@/data/catalog';

export function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const {
    locale,
    catalog,
    storeConfig,
    selectedHostel,
    setSelectedHostel,
    cartItems,
    pricing,
    cartOpen,
    setCartOpen,
    decrementFromCart,
    addToCart,
    toast,
    dismissToast,
  } = useStore();

  const [query, setQuery] = useState('');
  const [showSuggestions, setShowSuggestions] = useState(false);

  const totalQty = cartItems.reduce((s, i) => s + i.quantity, 0);
  const isOpenNow = isWithinIstOperatingWindow(new Date(), '18:30', '22:30');

  const suggestions =
    query.trim().length > 0
      ? catalog
          .filter(
            (p) =>
              p.name.toLowerCase().includes(query.toLowerCase()) ||
              p.categoryName.toLowerCase().includes(query.toLowerCase()) ||
              p.sku.toLowerCase().includes(query.toLowerCase()),
          )
          .slice(0, 5)
      : [];

  const impulseItems = catalog
    .filter((p) => p.inStock && p.fulfillmentSource === 'NIGHTBITE_STOCK' && p.disclosure.sellingPricePaise <= 6000)
    .slice(0, 3);

  const minOrderGap = pricing ? Math.max(0, selectedHostel.minOrderPaise - pricing.subtotalPaise) : selectedHostel.minOrderPaise;
  const minOrderProgress = pricing
    ? Math.min(100, Math.round((pricing.subtotalPaise / Math.max(1, selectedHostel.minOrderPaise)) * 100))
    : 0;

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#111827]">
      {(storeConfig.maintenanceMode || storeConfig.campusSuspended) && (
        <div role="alert" className="bg-[#DC2626] px-4 py-2 text-center text-xs font-extrabold text-white">
          {storeConfig.maintenanceMode
            ? 'MAINTENANCE MODE ENABLED BY ADMIN — CHECKOUT TEMPORARILY PAUSED'
            : `LPU ${selectedHostel.hostelCode} ZONE TEMPORARILY SUSPENDED BY OPERATIONS`}
        </div>
      )}

      {/* Signature Daylight White Sticky Header */}
      <header className="sticky top-0 z-40 border-b border-[#E5E7EB] bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Brand + Delivery Location */}
          <div className="flex items-center gap-3.5">
            <Link
              href="/"
              className="flex items-center gap-2.5 rounded-lg focus-visible:outline-2 focus-visible:outline-[#C2410C]"
            >
              <img src="/images/brand/nightbite-logo-compact.svg" alt="NIGHTBITE" className="h-9 w-9 rounded-xl shadow-xs" />
              <div className="leading-none">
                <span className="font-display text-lg font-black tracking-tight text-[#111827]">
                  NIGHT<span className="text-[#C2410C]">BITE</span>
                </span>
                <span className="block text-[9px] font-extrabold uppercase tracking-widest text-[#6B7280]">
                  Campus Pantry &amp; Kitchen
                </span>
              </div>
            </Link>

            <span className="hidden md:inline-block h-7 w-px bg-[#E5E7EB]" aria-hidden="true" />

            <label className="hidden md:flex flex-col text-left leading-tight cursor-pointer">
              <span className="text-[11px] font-extrabold text-[#111827] flex items-center gap-1">
                <Clock className="h-3 w-3 text-[#C2410C]" />
                {isOpenNow ? 'Delivery in 15–25 mins' : 'Pilot: 6:30–10:30 PM IST'}
              </span>
              <span className="flex items-center gap-1 text-[11px] font-medium text-[#4B5563]">
                <MapPin className="h-3 w-3 text-[#C2410C] shrink-0" aria-hidden="true" />
                <select
                  value={selectedHostel.hostelId}
                  onChange={(e) => {
                    const found = PILOT_HOSTELS.find((h) => h.hostelId === e.target.value);
                    if (found) setSelectedHostel(found);
                  }}
                  aria-label="Campus and hostel delivery location"
                  className="bg-transparent font-semibold text-[#4B5563] focus:outline-none cursor-pointer"
                >
                  {PILOT_HOSTELS.map((h) => (
                    <option key={h.hostelId} value={h.hostelId}>
                      LPU {h.hostelCode}
                    </option>
                  ))}
                </select>
              </span>
            </label>
          </div>

          {/* Search Input (Clean White/Soft Gray Pill) */}
          <form onSubmit={handleSearchSubmit} className="relative order-last w-full md:order-none md:max-w-[500px] flex-1">
            <div className="flex h-[42px] items-center rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] focus-within:border-[#111827] focus-within:bg-white transition-colors">
              <Search className="ml-3.5 h-4 w-4 text-[#6B7280] shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(locale, 'searchPlaceholder')}
                aria-label="Search chips, cold brew, Maggi, wraps"
                className="w-full bg-transparent px-3 text-sm text-[#111827] placeholder:text-[#6B7280] focus:outline-none"
              />
              <button
                type="submit"
                className="mr-1.5 min-h-[30px] rounded-lg bg-[#111827] px-3 text-xs font-bold text-white hover:bg-[#1F2937] cursor-pointer"
              >
                {t(locale, 'searchSubmit')}
              </button>
            </div>
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-[#E5E7EB] bg-white p-2 shadow-xl z-50">
                {suggestions.map((s) => (
                  <Link
                    key={s.id}
                    href={`/products/${s.slug}`}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-[#F7F8FA]"
                  >
                    <span className="truncate font-medium text-[#111827]">{s.name}</span>
                    <span className="text-xs font-extrabold text-[#C2410C] shrink-0 ml-2">
                      {formatInrPaise(s.disclosure.sellingPricePaise)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </form>

          {/* Actions: Dashboard, Admin, Login, Signature Obsidian Cart */}
          <div className="flex items-center gap-2">
            <Link
              href="/dashboard"
              className="hidden lg:inline-flex h-[40px] items-center rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-[#111827] hover:bg-[#F7F8FA]"
            >
              Dashboard
            </Link>

            <Link
              href="/owner"
              className="hidden xl:inline-flex h-[40px] items-center rounded-xl border border-[#FDBA74] bg-[#FFF7ED] px-3 text-xs font-extrabold text-[#C2410C] hover:bg-[#FFEDD5]"
            >
              Admin
            </Link>

            <Link
              href="/login"
              className="inline-flex h-[40px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 text-xs font-bold text-[#111827] hover:bg-[#F7F8FA]"
            >
              <User className="h-4 w-4 text-[#4B5563]" aria-hidden="true" />
              <span>Login</span>
            </Link>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`Open cart with ${totalQty} items`}
              className="inline-flex h-[42px] items-center gap-2 rounded-xl bg-[#111827] px-4 text-xs font-extrabold text-white shadow-xs hover:bg-[#1F2937] cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4 text-[#FB923C]" aria-hidden="true" />
              {totalQty === 0 ? (
                <span>Cart (0)</span>
              ) : (
                <span>
                  {totalQty} {totalQty === 1 ? 'item' : 'items'} · {pricing ? formatInrPaise(pricing.totalPayablePaise) : ''}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Location Strip */}
        <div className="flex md:hidden items-center justify-between border-t border-[#E5E7EB] bg-[#FAFAFC] px-4 py-1.5 text-[11px]">
          <span className="flex items-center gap-1 font-semibold truncate text-[#111827]">
            <MapPin className="h-3.5 w-3.5 text-[#C2410C] shrink-0" />
            {PILOT_CAMPUS.campusCode} · {selectedHostel.hostelCode}
          </span>
          <span className="font-bold text-[#C2410C]">{isOpenNow ? '15–25 MINS' : '6:30–10:30 PM'}</span>
        </div>
      </header>

      <main className="flex-1 pb-24 md:pb-8 bg-white">{children}</main>

      {/* Mobile Sticky Bottom Bar + Navigation */}
      <div className="fixed bottom-0 left-0 right-0 z-40 md:hidden border-t border-[#E5E7EB] bg-white">
        {totalQty > 0 && pricing && (
          <div className="flex items-center justify-between bg-[#111827] px-4 py-2.5 text-xs font-extrabold text-white">
            <span>{totalQty} items · {formatInrPaise(pricing.totalPayablePaise)}</span>
            <Link href="/checkout" className="text-[#FB923C] underline">View Cart &amp; Pay →</Link>
          </div>
        )}
        <nav aria-label="Mobile bottom navigation" className="grid grid-cols-5 text-[11px] font-semibold">
          <Link href="/" className="flex flex-col items-center py-2 text-[#4B5563]"><Home className="h-4 w-4 mb-0.5" />Home</Link>
          <Link href="/browse" className="flex flex-col items-center py-2 text-[#4B5563]"><Grid className="h-4 w-4 mb-0.5" />Browse</Link>
          <Link href="/search" className="flex flex-col items-center py-2 text-[#4B5563]"><Search className="h-4 w-4 mb-0.5" />Search</Link>
          <Link href="/orders" className="flex flex-col items-center py-2 text-[#4B5563]"><Package className="h-4 w-4 mb-0.5" />Orders</Link>
          <Link href="/dashboard" className="flex flex-col items-center py-2 text-[#4B5563]"><User className="h-4 w-4 mb-0.5" />Account</Link>
        </nav>
      </div>

      {/* Crisp White Slide-Over Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/45" role="dialog" aria-modal="true" aria-label="My Cart">
          <div className="flex h-full w-full max-w-md flex-col bg-[#F7F8FA] border-l border-[#E5E7EB]">
            <div className="flex items-center justify-between bg-white border-b border-[#E5E7EB] px-5 py-4">
              <div>
                <h2 className="font-display text-base font-black text-[#111827]">Your Unified Cart</h2>
                <p className="text-[11px] text-[#C2410C] font-bold">Handover in 15–25 mins · {selectedHostel.hostelCode}</p>
              </div>
              <button type="button" onClick={() => setCartOpen(false)} aria-label="Close cart" className="p-2 rounded-lg hover:bg-[#F7F8FA] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-white border-b border-[#E5E7EB] px-5 py-2.5 text-xs space-y-1.5">
              <div className="flex justify-between font-semibold text-[#111827]">
                <span>
                  {minOrderGap > 0
                    ? `Add ${formatInrPaise(minOrderGap)} more to meet ${formatInrPaise(selectedHostel.minOrderPaise)} min order`
                    : 'Minimum order met! Ready for campus dispatch.'}
                </span>
                <span className="text-[#C2410C] font-extrabold">{minOrderProgress}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-[#E5E7EB] overflow-hidden">
                <div className="h-full bg-[#C2410C] transition-all" style={{ width: `${minOrderProgress}%` }} />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
              {cartItems.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 text-center space-y-2">
                  <p className="font-bold text-sm text-[#111827]">Your cart is empty</p>
                  <p className="text-xs text-[#6B7280]">Add snacks, beverages &amp; BH-13 canteen meals in one checkout.</p>
                </div>
              ) : (
                <div className="rounded-2xl border border-[#E5E7EB] bg-white divide-y divide-[#F3F4F6]">
                  {cartItems.map((item) => (
                    <div key={item.variantId} className="flex items-center justify-between p-3.5">
                      <div className="pr-3">
                        <p className="text-xs font-bold text-[#111827]">{item.title}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          {item.fulfillmentSource === 'CANTEEN_FRESH' ? 'Fresh Canteen' : 'Ready Stock'} · {formatInrPaise(item.unitPricePaise)}
                        </p>
                      </div>
                      <div className="inline-flex items-center rounded-lg bg-[#111827] text-white">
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
                            const found = catalog.find((p) => p.variantId === item.variantId);
                            if (found) addToCart(found);
                          }}
                          aria-label={`Add one ${item.title}`}
                          className="min-h-[30px] min-w-[28px] text-xs font-bold cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-3.5 space-y-2.5">
                <p className="text-xs font-extrabold text-[#111827]">Pair With Quick Add-Ons</p>
                <div className="grid grid-cols-3 gap-2">
                  {impulseItems.map((p) => (
                    <div key={p.id} className="rounded-xl border border-[#E5E7EB] bg-[#FAFAFC] p-2 text-center space-y-1">
                      <img src={p.imageUrl} alt={p.name} className="mx-auto h-10 w-10 object-contain" />
                      <p className="line-clamp-1 text-[10px] font-bold text-[#111827]">{p.name}</p>
                      <button
                        type="button"
                        onClick={() => addToCart(p)}
                        className="w-full rounded-md border border-[#C2410C]/40 bg-[#FFF7ED] py-1 text-[10px] font-extrabold text-[#C2410C] hover:bg-[#C2410C] hover:text-white cursor-pointer"
                      >
                        + {formatInrPaise(p.disclosure.sellingPricePaise)}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {pricing && (
              <div className="bg-white border-t border-[#E5E7EB] p-4 space-y-2 text-xs">
                <div className="flex justify-between text-[#4B5563]"><span>Items Total</span><span>{formatInrPaise(pricing.subtotalPaise)}</span></div>
                <div className="flex justify-between text-[#4B5563]"><span>Taxes (GST / Sec 9(5))</span><span>{formatInrPaise(pricing.taxPaise)}</span></div>
                <div className="flex justify-between text-[#4B5563]"><span>Delivery Charge ({selectedHostel.hostelCode})</span><span>{formatInrPaise(pricing.deliveryFeePaise)}</span></div>
                <div className="flex justify-between font-black text-sm pt-2 border-t border-[#E5E7EB] text-[#111827]"><span>To Pay</span><span>{formatInrPaise(pricing.totalPayablePaise)}</span></div>
                <Link href="/checkout" onClick={() => setCartOpen(false)} className="block pt-1">
                  <NbButton className="w-full" size="lg">Proceed to Checkout · {formatInrPaise(pricing.totalPayablePaise)}</NbButton>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div role="status" className="fixed bottom-20 right-4 z-50 flex items-center gap-3 rounded-xl bg-[#111827] text-white px-4 py-2.5 text-xs font-bold shadow-lg">
          <span>{toast}</span>
          <button type="button" onClick={dismissToast} aria-label="Dismiss notice" className="text-[#9CA3AF] cursor-pointer">✕</button>
        </div>
      )}

      {/* Clean White Editorial Footer */}
      <footer className="mt-12 border-t border-[#E5E7EB] bg-[#FAFAFC]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-xs text-[#4B5563] md:grid-cols-12">
          <div className="md:col-span-4 space-y-2">
            <div className="flex items-center gap-2">
              <img src="/images/brand/nightbite-logo-compact.svg" alt="NIGHTBITE" className="h-7 w-7 rounded-lg" />
              <span className="font-display text-base font-black text-[#111827]">NIGHT<span className="text-[#C2410C]">BITE</span></span>
            </div>
            <p className="font-bold text-[#C2410C]">EVERY CRAVING. ONE PLACE.</p>
            <p>Serving Lovely Professional University (LPU), Proposed Pilot Hostel BH-13. Subject to written university authorization.</p>
            <p className="text-[11px] text-[#6B7280]">
              [LEGAL_ENTITY_PENDING] · FSSAI: [PENDING] · GSTIN: [PENDING]
            </p>
          </div>
          <div className="md:col-span-3 space-y-1.5">
            <p className="font-bold text-[#111827]">Useful Links</p>
            <Link href="/dashboard" className="block font-semibold text-[#C2410C] hover:underline">Customer Dashboard</Link>
            <Link href="/owner" className="block font-semibold text-[#111827] hover:underline">Owner &amp; Staff Dashboard</Link>
            <Link href="/browse" className="block hover:underline">All Products</Link>
            <Link href="/orders" className="block hover:underline">Track Orders</Link>
            <Link href="/account" className="block hover:underline">My Account &amp; Privacy</Link>
            <Link href="/support" className="block hover:underline">Support &amp; Grievances</Link>
            <Link href="/terms-and-conditions" className="block hover:underline">Terms &amp; Conditions</Link>
            <Link href="/privacy-policy" className="block hover:underline">Privacy Policy</Link>
            <Link href="/account-deletion" className="block hover:underline">Account Deletion</Link>
          </div>
          <div className="md:col-span-5 space-y-2">
            <p className="font-bold text-[#111827]">Categories</p>
            <div className="grid grid-cols-2 gap-1.5">
              <Link href="/browse" className="font-semibold text-[#C2410C] hover:underline">See all products</Link>
              {CATEGORIES.map((c) => (
                <Link key={c.slug} href={`/categories/${c.slug}`} className="hover:underline">
                  {c.name}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
