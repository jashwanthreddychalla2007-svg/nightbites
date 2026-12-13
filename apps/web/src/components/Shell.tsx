'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { isWithinIstOperatingWindow } from '@nightbite/business-rules';
import { MapPin, Search, ShoppingBag, User, Home, Grid, Package, X, Trash2 } from 'lucide-react';
import { NbButton, NbThemeSwitcher } from '@nightbite/web-ui';
import { formatInrPaise, t } from '@nightbite/localization';
import { useStore } from './StoreContext';
import { CATEGORIES, PILOT_CAMPUS, PILOT_HOSTELS, SYNTHETIC_DEMO_CATALOG } from '@/data/catalog';

export function Shell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const {
    theme,
    setTheme,
    locale,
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
      ? SYNTHETIC_DEMO_CATALOG.filter(
          (p) =>
            p.name.toLowerCase().includes(query.toLowerCase()) ||
            p.categoryName.toLowerCase().includes(query.toLowerCase()),
        ).slice(0, 5)
      : [];

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setShowSuggestions(false);
    router.push(`/search?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[var(--nb-bg)] text-[var(--nb-text)]">
      {/* Sticky Single-Row Desktop / Clean Responsive Header */}
      <header className="sticky top-0 z-40 border-b border-[var(--nb-border)] bg-[var(--nb-bg)]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          {/* Brand + Location Selector */}
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="flex items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--nb-focus-ring)]"
            >
              <img src="/images/brand/nightbite-logo-compact.svg" alt="NIGHTBITE" className="h-8 w-8 rounded-lg" />
              <span className="font-display text-lg font-extrabold tracking-tight">
                NIGHT<span className="text-[var(--nb-primary)]">BITE</span>
              </span>
            </Link>

            <span className="hidden md:inline-block h-6 w-px bg-[var(--nb-border)]" aria-hidden="true" />

            <label className="hidden md:flex flex-col text-left leading-tight cursor-pointer">
              <span className="text-[10px] font-bold uppercase tracking-wide text-[var(--nb-text-muted)]">
                {isOpenNow ? 'Open · 15–25 mins' : 'Pilot · 6:30–10:30 PM IST'}
              </span>
              <span className="flex items-center gap-1 text-xs font-bold text-[var(--nb-text)]">
                <MapPin className="h-3.5 w-3.5 text-[var(--nb-primary)] shrink-0" aria-hidden="true" />
                <select
                  value={selectedHostel.hostelId}
                  onChange={(e) => {
                    const found = PILOT_HOSTELS.find((h) => h.hostelId === e.target.value);
                    if (found) setSelectedHostel(found);
                  }}
                  aria-label="Campus and hostel delivery location"
                  className="bg-transparent font-bold focus:outline-none cursor-pointer"
                >
                  {PILOT_HOSTELS.map((h) => (
                    <option key={h.hostelId} value={h.hostelId} className="bg-[var(--nb-bg)] text-[var(--nb-text)]">
                      LPU {h.hostelCode}
                    </option>
                  ))}
                </select>
              </span>
            </label>
          </div>

          {/* Search Bar (512px max on desktop) */}
          <form onSubmit={handleSearchSubmit} className="relative order-last w-full md:order-none md:max-w-[512px] flex-1">
            <div className="flex h-[42px] items-center rounded-xl border border-[var(--nb-border)] bg-[var(--nb-surface)] focus-within:border-[var(--nb-primary)]">
              <Search className="ml-3 h-4 w-4 text-[var(--nb-text-muted)] shrink-0" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t(locale, 'searchPlaceholder')}
                aria-label="Search chips, cold brew, Maggi, wraps"
                className="w-full bg-transparent px-3 text-sm text-[var(--nb-text)] placeholder:text-[var(--nb-text-muted)] focus:outline-none"
              />
              <button
                type="submit"
                className="mr-1.5 min-h-[30px] rounded-lg bg-[var(--nb-primary)] px-3 text-xs font-bold text-[var(--nb-on-primary)] cursor-pointer"
              >
                {t(locale, 'searchSubmit')}
              </button>
            </div>
            {showSuggestions && suggestions.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1.5 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-2 shadow-xl z-50">
                {suggestions.map((s) => (
                  <Link
                    key={s.id}
                    href={`/products/${s.slug}`}
                    className="flex items-center justify-between rounded-lg px-3 py-2 text-sm hover:bg-[var(--nb-surface)]"
                  >
                    <span className="truncate">{s.name}</span>
                    <span className="text-xs font-bold text-[var(--nb-primary-link)] shrink-0 ml-2">
                      {formatInrPaise(s.disclosure.sellingPricePaise)}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </form>

          {/* Status Pill, Theme Toggle, Login & My Cart */}
          <div className="flex items-center gap-2">
            <span
              role="status"
              title={isOpenNow ? 'Open for LPU BH-13 pilot orders' : 'Proposed hours: 6:30 PM – 10:30 PM IST (Sandbox active)'}
              className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-[var(--nb-border)] bg-[var(--nb-surface)] px-2.5 py-1 text-[11px] font-bold"
            >
              <span className={`h-2 w-2 rounded-full ${isOpenNow ? 'bg-[var(--nb-success)]' : 'bg-[var(--nb-warning)]'}`} />
              {isOpenNow ? 'OPEN' : 'PILOT SANDBOX'}
            </span>

            <div className="hidden sm:block">
              <NbThemeSwitcher theme={theme} onChange={setTheme} />
            </div>

            <Link
              href="/dashboard"
              className="hidden lg:inline-flex h-[40px] items-center gap-1.5 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 text-xs font-bold hover:bg-[var(--nb-surface)]"
            >
              Dashboard
            </Link>

            <Link
              href="/login"
              className="inline-flex h-[40px] items-center gap-1.5 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3.5 text-xs font-bold hover:bg-[var(--nb-surface)]"
            >
              <User className="h-4 w-4" aria-hidden="true" />
              <span>Login</span>
            </Link>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              aria-label={`My Cart (${totalQty} items)`}
              className="inline-flex h-[40px] items-center gap-2 rounded-xl bg-[var(--nb-primary)] px-3.5 text-xs font-extrabold text-[var(--nb-on-primary)] shadow-xs cursor-pointer"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>My Cart{totalQty > 0 ? ` (${totalQty})` : ''}</span>
            </button>
          </div>
        </div>

        {/* Mobile Location Strip */}
        <div className="flex md:hidden items-center justify-between border-t border-[var(--nb-border)] bg-[var(--nb-surface)] px-4 py-1.5 text-[11px]">
          <span className="flex items-center gap-1 font-semibold truncate">
            <MapPin className="h-3.5 w-3.5 text-[var(--nb-primary)] shrink-0" />
            {PILOT_CAMPUS.campusCode} · {selectedHostel.hostelCode}
          </span>
          <span className="font-bold text-[var(--nb-primary-link)]">{isOpenNow ? 'OPEN' : '6:30–10:30 PM IST'}</span>
        </div>
      </header>

      <main className="flex-1 pb-24 md:pb-8">{children}</main>

      {/* Mobile Sticky Cart Summary & Bottom Nav */}
      <div className="fixed bottom-0 left-0 right-0 z-40 md:hidden border-t border-[var(--nb-border)] bg-[var(--nb-bg)]/95 backdrop-blur-md">
        {totalQty > 0 && pricing && (
          <div className="flex items-center justify-between bg-[var(--nb-primary)] px-4 py-2 text-xs font-extrabold text-[var(--nb-on-primary)]">
            <span>{totalQty} items · {formatInrPaise(pricing.totalPayablePaise)}</span>
            <Link href="/checkout" className="underline">Proceed to Checkout →</Link>
          </div>
        )}
        <nav aria-label="Mobile bottom navigation" className="grid grid-cols-5 text-[11px] font-semibold">
          <Link href="/" className="flex flex-col items-center py-2 text-[var(--nb-text-secondary)]"><Home className="h-4 w-4 mb-0.5" />Home</Link>
          <Link href="/browse" className="flex flex-col items-center py-2 text-[var(--nb-text-secondary)]"><Grid className="h-4 w-4 mb-0.5" />Browse</Link>
          <Link href="/search" className="flex flex-col items-center py-2 text-[var(--nb-text-secondary)]"><Search className="h-4 w-4 mb-0.5" />Search</Link>
          <Link href="/orders" className="flex flex-col items-center py-2 text-[var(--nb-text-secondary)]"><Package className="h-4 w-4 mb-0.5" />Orders</Link>
          <Link href="/account" className="flex flex-col items-center py-2 text-[var(--nb-text-secondary)]"><User className="h-4 w-4 mb-0.5" />Account</Link>
        </nav>
      </div>

      {/* Cart Drawer */}
      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/60" role="dialog" aria-modal="true" aria-label="My Cart">
          <div className="flex h-full w-full max-w-md flex-col bg-[var(--nb-bg)] border-l border-[var(--nb-border)] p-5">
            <div className="flex items-center justify-between border-b border-[var(--nb-border)] pb-3">
              <h2 className="font-display text-lg font-extrabold">Your Unified Cart</h2>
              <button type="button" onClick={() => setCartOpen(false)} aria-label="Close cart" className="p-2 rounded-lg hover:bg-[var(--nb-surface)] cursor-pointer">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {cartItems.length === 0 ? (
                <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 text-center space-y-2">
                  <p className="font-bold text-sm">Your cart is empty</p>
                  <p className="text-xs text-[var(--nb-text-muted)]">Add snacks, cold drinks, &amp; BH-13 canteen meals in one cart.</p>
                </div>
              ) : (
                cartItems.map((item) => (
                  <div key={item.variantId} className="flex items-center justify-between rounded-xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-3">
                    <div className="pr-3">
                      <p className="text-sm font-bold">{item.title}</p>
                      <p className="text-xs text-[var(--nb-text-muted)]">
                        {item.fulfillmentSource === 'CANTEEN_FRESH' ? 'Fresh Canteen' : 'NIGHTBITE Stock'} · {formatInrPaise(item.unitPricePaise)} × {item.quantity}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => decrementFromCart(item.variantId)}
                        aria-label={`Remove one ${item.title}`}
                        className="rounded-lg border border-[var(--nb-border)] px-2.5 py-1 text-xs font-bold cursor-pointer"
                      >
                        {item.quantity === 1 ? <Trash2 className="h-3.5 w-3.5" /> : '−'}
                      </button>
                      <span className="text-xs font-bold">{item.quantity}</span>
                      <button
                        type="button"
                        onClick={() => {
                          const found = SYNTHETIC_DEMO_CATALOG.find((p) => p.variantId === item.variantId);
                          if (found) addToCart(found);
                        }}
                        aria-label={`Add one ${item.title}`}
                        className="rounded-lg border border-[var(--nb-border)] px-2.5 py-1 text-xs font-bold cursor-pointer"
                      >
                        +
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
            {pricing && (
              <div className="border-t border-[var(--nb-border)] pt-4 space-y-2 text-sm">
                <div className="flex justify-between text-[var(--nb-text-secondary)]"><span>Subtotal</span><span>{formatInrPaise(pricing.subtotalPaise)}</span></div>
                <div className="flex justify-between text-[var(--nb-text-secondary)]"><span>GST (Extracted / Sec 9(5))</span><span>{formatInrPaise(pricing.taxPaise)}</span></div>
                <div className="flex justify-between text-[var(--nb-text-secondary)]"><span>Delivery Fee ({selectedHostel.hostelCode})</span><span>{formatInrPaise(pricing.deliveryFeePaise)}</span></div>
                <div className="flex justify-between font-extrabold text-base pt-2 border-t border-[var(--nb-border)]"><span>Total Payable</span><span>{formatInrPaise(pricing.totalPayablePaise)}</span></div>
                <Link href="/checkout" onClick={() => setCartOpen(false)} className="block pt-2">
                  <NbButton className="w-full" size="lg">Proceed to Checkout</NbButton>
                </Link>
              </div>
            )}
          </div>
        </div>
      )}

      {toast && (
        <div role="status" className="fixed bottom-20 right-4 z-50 flex items-center gap-3 rounded-xl border border-[var(--nb-primary)] bg-[var(--nb-surface)] px-4 py-2.5 text-xs font-semibold shadow-lg">
          <span>{toast}</span>
          <button type="button" onClick={dismissToast} aria-label="Dismiss notice" className="text-[var(--nb-text-muted)] cursor-pointer">✕</button>
        </div>
      )}

      {/* Clean 12-Column Footer */}
      <footer className="mt-16 border-t border-[var(--nb-border)] bg-[var(--nb-surface)]">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 text-xs text-[var(--nb-text-secondary)] md:grid-cols-12">
          <div className="md:col-span-4 space-y-2">
            <div className="flex items-center gap-2">
              <img src="/images/brand/nightbite-logo-compact.svg" alt="NIGHTBITE" className="h-7 w-7 rounded-md" />
              <span className="font-display text-base font-extrabold text-[var(--nb-text)]">NIGHTBITE</span>
            </div>
            <p className="font-bold text-[var(--nb-primary-link)]">EVERY CRAVING. ONE PLACE.</p>
            <p>Serving Lovely Professional University (LPU), Proposed Pilot Hostel BH-13. Subject to written university authorization.</p>
            <p className="text-[11px] text-[var(--nb-text-muted)]">
              [LEGAL_ENTITY_PENDING] · FSSAI: [PENDING] · GSTIN: [PENDING]
            </p>
          </div>
          <div className="md:col-span-3 space-y-1.5">
            <p className="font-bold text-[var(--nb-text)]">Useful Links</p>
            <Link href="/dashboard" className="block font-semibold text-[var(--nb-primary-link)] hover:underline">Customer Dashboard</Link>
            <Link href="/owner" className="block font-semibold hover:underline">Owner &amp; Staff Dashboard</Link>
            <Link href="/browse" className="block hover:underline">All Products</Link>
            <Link href="/orders" className="block hover:underline">Track Orders</Link>
            <Link href="/account" className="block hover:underline">My Account &amp; Privacy</Link>
            <Link href="/support" className="block hover:underline">Support &amp; Grievances</Link>
            <Link href="/terms-and-conditions" className="block hover:underline">Terms &amp; Conditions</Link>
            <Link href="/privacy-policy" className="block hover:underline">Privacy Policy</Link>
            <Link href="/account-deletion" className="block hover:underline">Account Deletion</Link>
          </div>
          <div className="md:col-span-5 space-y-2">
            <p className="font-bold text-[var(--nb-text)]">Categories</p>
            <div className="grid grid-cols-2 gap-1.5">
              <Link href="/browse" className="font-semibold text-[var(--nb-primary-link)] hover:underline">See all products</Link>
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
