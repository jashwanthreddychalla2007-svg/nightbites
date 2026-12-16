'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  ChefHat,
  Clock,
  Heart,
  LogOut,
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
import { formatHostelRoomAddress, formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';
import { getCustomerOrderStatusMeta } from '@/lib/orderStatus';
import { PILOT_CAMPUS } from '@/data/catalog';

export default function CustomerDashboardPage() {
  const router = useRouter();
  const {
    catalog,
    roomAddress,
    customerSession,
    signOutCustomer,
    cartItems,
    pricing,
    orders,
    favorites,
    activeCoupons,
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
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#E2E5F0] pb-5">
        <div>
          <span className="inline-flex items-center gap-1 rounded-md bg-[#EEEDFC] border border-[#C7C3F6] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#4B3ED4]">
            Customer Hub · {customerSession.isSignedIn ? `Signed in (${customerSession.provider})` : 'Campus Resident'}
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-[#141D38] mt-1">
            {customerSession.isSignedIn ? `Welcome back, ${customerSession.fullName}` : 'Your Nightbite Dashboard'}
          </h1>
          <p className="text-xs text-[#646E88] mt-0.5">
            {PILOT_CAMPUS.campusName} · {formatHostelRoomAddress(roomAddress)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/snacks"><NbButton size="sm"><Package className="h-3.5 w-3.5" /> Our Snacks</NbButton></Link>
          <Link href="/fresh-meals"><NbButton size="sm" variant="accent"><ChefHat className="h-3.5 w-3.5" /> Canteen Meals</NbButton></Link>
          <Link href="/account"><NbButton size="sm" variant="secondary"><User className="h-3.5 w-3.5" /> Account</NbButton></Link>
          <NbButton
            size="sm"
            variant="danger"
            onClick={() => {
              signOutCustomer();
              router.push('/login');
            }}
          >
            <LogOut className="h-3.5 w-3.5" /> Log Out
          </NbButton>
        </div>
      </header>
      {activeOrder && (() => {
        const activeMeta = getCustomerOrderStatusMeta(activeOrder.status, activeOrder.assignedRiderName);
        return (
          <section className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#C7C3F6] bg-[#EEEDFC] p-5">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#4B3ED4]">
                <Clock className="h-4 w-4" /> LIVE ORDER IN PROGRESS · {activeMeta.label.toUpperCase()}
              </span>
              <p className="font-display text-lg font-black text-[#141D38]">
                {activeOrder.orderNumber} · {formatInrPaise(activeOrder.pricing.totalPayablePaise)} ({activeOrder.hostelLabel})
              </p>
              <p className="text-xs font-semibold text-[#475069]">{activeMeta.shortNote}</p>
              {activeOrder.handoverOtpPreview && (
                <p className="text-xs font-bold text-[#141D38]">
                  Room Handover OTP: <span className="rounded bg-[#141D38] px-2 py-0.5 font-mono text-white">{activeOrder.handoverOtpPreview}</span>
                </p>
              )}
            </div>
            <Link href={`/orders/${activeOrder.orderId}/track`}>
              <NbButton size="md">Track Live Status →</NbButton>
            </Link>
          </section>
        );
      })()}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-1.5 shadow-xs">
          <p className="flex items-center gap-1.5 font-bold text-[#646E88]"><Package className="h-4 w-4 text-[#4B3ED4]" /> Total Orders</p>
          <p className="text-2xl font-black text-[#141D38]">{orders.length}</p>
          <Link href="/orders" className="text-[#4B3ED4] font-extrabold hover:underline inline-block">View Order History →</Link>
        </div>

        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-1.5 shadow-xs">
          <p className="flex items-center gap-1.5 font-bold text-[#646E88]"><ShoppingBag className="h-4 w-4 text-[#141D38]" /> Active Bag</p>
          <p className="text-2xl font-black text-[#141D38]">{cartItems.reduce((s, i) => s + i.quantity, 0)} items</p>
          <button
            type="button"
            onClick={() => setCartOpen(true)}
            className="text-[#4B3ED4] font-extrabold hover:underline cursor-pointer"
          >
            {pricing ? `${formatInrPaise(pricing.totalPayablePaise)} · Open Cart →` : 'Browse items →'}
          </button>
        </div>

        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-1.5 shadow-xs">
          <p className="flex items-center gap-1.5 font-bold text-[#646E88]"><MapPin className="h-4 w-4 text-[#4B3ED4]" /> Hostel Room</p>
          <p className="text-sm font-black text-[#141D38]">
            {formatHostelRoomAddress(roomAddress)}
          </p>
          <Link href="/account/locations" className="text-[#4B3ED4] font-extrabold hover:underline inline-block">Edit Room / Block →</Link>
        </div>

        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-1.5 shadow-xs">
          <p className="flex items-center gap-1.5 font-bold text-[#646E88]"><ShieldCheck className="h-4 w-4 text-[#15803D]" /> DPDP Privacy &amp; Care</p>
          <p className="text-sm font-black text-[#141D38]">48h Ticket SLA</p>
          <div className="flex gap-3">
            <Link href="/account/privacy" className="text-[#4B3ED4] font-extrabold hover:underline">Privacy</Link>
            <Link href="/support/tickets" className="text-[#4B3ED4] font-extrabold hover:underline">Support</Link>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        <section className="lg:col-span-7 rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-4 shadow-xs">
          <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-3">
            <h2 className="font-display text-lg font-black text-[#141D38]">Recent Orders &amp; Quick Reorder</h2>
            <Link href="/orders" className="text-xs font-extrabold text-[#4B3ED4] hover:underline">See All</Link>
          </div>

          {orders.length === 0 ? (
            <div className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-8 text-center space-y-3">
              <p className="text-sm font-bold text-[#141D38]">No orders placed yet</p>
              <p className="text-xs text-[#646E88]">Order snacks from NIGHTBITE Pantry or fresh meals from Canteen.</p>
              <div className="flex justify-center gap-2">
                <Link href="/snacks"><NbButton size="sm">Our Snacks</NbButton></Link>
                <Link href="/fresh-meals"><NbButton size="sm" variant="accent">Canteen Menu</NbButton></Link>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.slice(0, 5).map((o) => {
                const statusMeta = getCustomerOrderStatusMeta(o.status, o.assignedRiderName);
                return (
                  <div key={o.orderId} className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-sm font-extrabold text-[#141D38]">{o.orderNumber} · {formatHostelRoomAddress(o)}</p>
                      <p className="text-xs text-[#646E88]">
                        {o.paymentMethod} · {formatInrPaise(o.pricing.totalPayablePaise)}
                        {o.assignedRiderName ? ` · Runner: ${o.assignedRiderName}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`rounded-lg px-2.5 py-1 text-[11px] font-extrabold ${statusMeta.badgeClass}`}>
                        {statusMeta.label}
                      </span>
                      <NbButton size="sm" variant="secondary" onClick={() => reorderItems(o.items)}>
                        <RefreshCw className="h-3 w-3" /> Reorder
                      </NbButton>
                      <Link href={`/orders/${o.orderId}/track`}><NbButton size="sm">Track</NbButton></Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-3 shadow-xs">
            <h2 className="font-display text-lg font-black text-[#141D38] flex items-center gap-2">
              <Heart className="h-4 w-4 text-[#DC2626]" /> Saved Favorites
            </h2>
            {favProducts.length === 0 ? (
              <p className="text-xs text-[#646E88]">Tap Save on any product card to pin snacks here for 1-tap reorder.</p>
            ) : (
              <div className="space-y-2">
                {favProducts.map((p) => {
                  const qty = cartItems.find((i) => i.variantId === p.variantId)?.quantity ?? 0;
                  return (
                    <div key={p.id} className="flex items-center justify-between rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-3 text-xs">
                      <Link href={`/products/${p.slug}`} className="font-bold text-[#141D38] hover:text-[#4B3ED4] truncate pr-2">
                        {p.name}
                      </Link>
                      {qty === 0 ? (
                        <NbButton size="sm" onClick={() => addToCart(p)}>
                          Add · {formatInrPaise(p.disclosure.sellingPricePaise)}
                        </NbButton>
                      ) : (
                        <div className="inline-flex items-center rounded-lg bg-[#141D38] text-white">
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

          <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-2.5 text-xs shadow-xs">
            <h2 className="font-display text-sm font-black text-[#141D38] flex items-center gap-2">
              <Tag className="h-4 w-4 text-[#4B3ED4]" /> Campus Promo Vault
            </h2>
            {activeCoupons.length === 0 ? (
              <p className="text-[#646E88]">No active promo codes at the moment.</p>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {activeCoupons.map((cp) => (
                  <button
                    key={cp.code}
                    type="button"
                    onClick={() => applyCouponCode(cp.code)}
                    className="rounded-xl border border-dashed border-[#4B3ED4] bg-[#EEEDFC] p-2.5 text-left cursor-pointer hover:bg-[#E0DEFA]"
                  >
                    <p className="font-black text-[#4B3ED4]">{cp.code}</p>
                    <p className="text-[11px] text-[#475069]">
                      {cp.discountType === 'FLAT_PAISE'
                        ? `Flat ₹${(cp.discountValue / 100).toFixed(0)} off`
                        : `${(cp.discountValue / 100).toFixed(0)}% off`}{' '}
                      ₹{Math.round(cp.minOrderPaise / 100)}+
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-2 text-xs shadow-xs">
            <h2 className="font-display text-sm font-black text-[#141D38] flex items-center gap-2">
              <Ticket className="h-4 w-4 text-[#4B3ED4]" /> Account &amp; Privacy Controls
            </h2>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link href="/support/tickets" className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-3 font-bold hover:border-[#141D38]">Support Ticket</Link>
              <Link href="/account/locations" className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-3 font-bold hover:border-[#141D38]">Hostel &amp; Room</Link>
              <Link href="/account/privacy" className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-3 font-bold hover:border-[#141D38]">Export DPDP Data</Link>
              <Link href="/account/delete" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 font-bold text-[#DC2626]">Delete Account</Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
