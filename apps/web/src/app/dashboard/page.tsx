'use client';

import React from 'react';
import Link from 'next/link';
import {
  Clock,
  Heart,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Ticket,
  User,
} from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';
import { PILOT_CAMPUS } from '@/data/catalog';

export default function CustomerDashboardPage() {
  const {
    catalog,
    selectedHostel,
    cartItems,
    pricing,
    orders,
    favorites,
    addToCart,
    decrementFromCart,
    reorderItems,
    applyCouponCode,
    setCartOpen,
  } = useStore();

  const favProducts = catalog.filter((p) => favorites.includes(p.id));
  const activeOrder = orders.find((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-7">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E8F0] pb-5">
        <div>
          <span className="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#0C831F]">
            Customer Hub · Member Experience
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-[#181818] mt-1">
            Your NIGHTBITE Dashboard
          </h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            {PILOT_CAMPUS.campusName} · {selectedHostel.hostelName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/browse"><NbButton size="sm">Shop Storefront</NbButton></Link>
          <Link href="/account"><NbButton size="sm" variant="secondary"><User className="h-3.5 w-3.5" /> Account &amp; Privacy</NbButton></Link>
        </div>
      </header>

      {/* Active Order Live Banner */}
      {activeOrder && (
        <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#0C831F]/40 bg-[#F0FDF4] p-5">
          <div className="space-y-1">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#0C831F]">
              <Clock className="h-4 w-4" /> LIVE ORDER IN PROGRESS · {activeOrder.status}
            </span>
            <p className="font-display text-lg font-black text-[#181818]">
              {activeOrder.orderNumber} · {formatInrPaise(activeOrder.pricing.totalPayablePaise)}
            </p>
            {activeOrder.handoverOtpPreview && (
              <p className="text-xs font-bold text-[#181818]">
                Handover OTP: <span className="rounded bg-[#181818] px-2 py-0.5 font-mono text-[#F8CB46]">{activeOrder.handoverOtpPreview}</span>
              </p>
            )}
          </div>
          <Link href={`/orders/${activeOrder.orderId}/track`}>
            <NbButton size="md">Track Live Status →</NbButton>
          </Link>
        </section>
      )}

      {/* Blinkit/Zepto KPI Grid */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-1.5 shadow-xs">
          <p className="flex items-center gap-1.5 font-bold text-[#6B7280]"><Package className="h-4 w-4 text-[#0C831F]" /> Total Orders</p>
          <p className="text-2xl font-black text-[#181818]">{orders.length}</p>
          <Link href="/orders" className="text-[#0C831F] font-extrabold hover:underline inline-block">View Order History →</Link>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-1.5 shadow-xs">
          <p className="flex items-center gap-1.5 font-bold text-[#6B7280]"><ShoppingBag className="h-4 w-4 text-[#0C831F]" /> Current Cart</p>
          <p className="text-2xl font-black text-[#181818]">{cartItems.reduce((s, i) => s + i.quantity, 0)} items</p>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="text-[#0C831F] font-extrabold hover:underline cursor-pointer"
          >
            {pricing ? `${formatInrPaise(pricing.totalPayablePaise)} · Open Cart →` : 'Browse items →'}
          </button>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-1.5 shadow-xs">
          <p className="flex items-center gap-1.5 font-bold text-[#6B7280]"><MapPin className="h-4 w-4 text-[#0C831F]" /> Delivery Gate</p>
          <p className="text-sm font-black text-[#181818]">{selectedHostel.hostelCode}</p>
          <Link href="/account/locations" className="text-[#0C831F] font-extrabold hover:underline inline-block">Change Gate →</Link>
        </div>

        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-1.5 shadow-xs">
          <p className="flex items-center gap-1.5 font-bold text-[#6B7280]"><ShieldCheck className="h-4 w-4 text-[#4C1D95]" /> DPDP Privacy &amp; Care</p>
          <p className="text-sm font-black text-[#181818]">48h Ticket SLA</p>
          <div className="flex gap-3">
            <Link href="/account/privacy" className="text-[#0C831F] font-extrabold hover:underline">Privacy</Link>
            <Link href="/support/tickets" className="text-[#0C831F] font-extrabold hover:underline">Support</Link>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Orders + Quick Reorder */}
        <section className="lg:col-span-7 rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-3">
            <h2 className="font-display text-lg font-black text-[#181818]">Recent Orders &amp; Instant Reorder</h2>
            <Link href="/orders" className="text-xs font-extrabold text-[#0C831F] hover:underline">See All</Link>
          </div>

          {orders.length === 0 ? (
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-8 text-center space-y-3">
              <p className="text-sm font-bold text-[#181818]">No orders placed yet</p>
              <p className="text-xs text-[#6B7280]">Order snacks or fresh BH-13 canteen wraps to track stages &amp; OTPs here.</p>
              <Link href="/browse"><NbButton size="sm">Explore Menu</NbButton></Link>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.slice(0, 5).map((o) => (
                <div key={o.orderId} className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold text-[#181818]">{o.orderNumber}</p>
                    <p className="text-xs text-[#6B7280]">{o.hostelLabel} · {formatInrPaise(o.pricing.totalPayablePaise)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-extrabold text-[#0C831F]">
                      {o.status}
                    </span>
                    <NbButton size="sm" variant="secondary" onClick={() => reorderItems(o.items)}>
                      <RefreshCw className="h-3 w-3" /> Reorder
                    </NbButton>
                    <Link href={`/orders/${o.orderId}/track`}><NbButton size="sm">Track</NbButton></Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Favorites, Coupons & Quick Controls */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3 shadow-xs">
            <h2 className="font-display text-lg font-black text-[#181818] flex items-center gap-2">
              <Heart className="h-4 w-4 text-[#DC2626]" /> Saved Favorites
            </h2>
            {favProducts.length === 0 ? (
              <p className="text-xs text-[#6B7280]">Tap Save on any product card to pin snacks here for 1-tap reorder.</p>
            ) : (
              <div className="space-y-2">
                {favProducts.map((p) => {
                  const qty = cartItems.find((i) => i.variantId === p.variantId)?.quantity ?? 0;
                  return (
                    <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
                      <Link href={`/products/${p.slug}`} className="font-bold text-[#181818] hover:text-[#0C831F] truncate pr-2">
                        {p.name}
                      </Link>
                      {qty === 0 ? (
                        <NbButton size="sm" onClick={() => addToCart(p)}>
                          Add · {formatInrPaise(p.disclosure.sellingPricePaise)}
                        </NbButton>
                      ) : (
                        <div className="inline-flex items-center rounded-lg bg-[#0C831F] text-white">
                          <button type="button" onClick={() => decrementFromCart(p.variantId)} className="px-2 py-1 font-black cursor-pointer">−</button>
                          <span className="px-1.5 font-black">{qty}</span>
                          <button type="button" onClick={() => addToCart(p)} className="px-2 py-1 font-black cursor-pointer">+</button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Available Offers Vault */}
          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2.5 text-xs shadow-xs">
            <h2 className="font-display text-sm font-black text-[#181818] flex items-center gap-2">
              <Tag className="h-4 w-4 text-[#0C831F]" /> Campus Promo Vault
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => applyCouponCode('WELCOME20')}
                className="rounded-xl border border-dashed border-[#0C831F] bg-[#F0FDF4] p-2.5 text-left cursor-pointer hover:bg-[#DCFCE7]"
              >
                <p className="font-black text-[#0C831F]">WELCOME20</p>
                <p className="text-[11px] text-[#4B5563]">20% off ₹99+ (1st order)</p>
              </button>
              <button
                type="button"
                onClick={() => applyCouponCode('STUDY50')}
                className="rounded-xl border border-dashed border-[#4C1D95] bg-[#F5F3FF] p-2.5 text-left cursor-pointer hover:bg-[#EDE9FE]"
              >
                <p className="font-black text-[#4C1D95]">STUDY50</p>
                <p className="text-[11px] text-[#4B5563]">Flat ₹25 off ₹149+</p>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2 text-xs shadow-xs">
            <h2 className="font-display text-sm font-black text-[#181818] flex items-center gap-2">
              <Ticket className="h-4 w-4 text-[#0C831F]" /> Account &amp; Privacy Controls
            </h2>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link href="/support/tickets" className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-bold hover:border-[#0C831F]">Support Ticket</Link>
              <Link href="/account/appearance" className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-bold hover:border-[#0C831F]">Language Settings</Link>
              <Link href="/account/privacy" className="rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 font-bold hover:border-[#0C831F]">Export DPDP Data</Link>
              <Link href="/account/delete" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 font-bold text-[#DC2626]">Delete Account</Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
