'use client';

import React from 'react';
import Link from 'next/link';
import { Heart, MapPin, Package, ShieldCheck, ShoppingBag, Ticket, User } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';
import { PILOT_CAMPUS, SYNTHETIC_DEMO_CATALOG } from '@/data/catalog';

export default function CustomerDashboardPage() {
  const { selectedHostel, cartItems, pricing, orders, favorites, addToCart } = useStore();
  const favProducts = SYNTHETIC_DEMO_CATALOG.filter((p) => favorites.includes(p.id));

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--nb-border)] pb-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-[var(--nb-primary-link)]">
            Customer Dashboard
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Your NIGHTBITE Activity</h1>
          <p className="text-xs text-[var(--nb-text-muted)]">
            {PILOT_CAMPUS.campusName} · {selectedHostel.hostelName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/browse"><NbButton size="sm">Shop Catalogue</NbButton></Link>
          <Link href="/account"><NbButton size="sm" variant="secondary"><User className="h-3.5 w-3.5" /> Account Settings</NbButton></Link>
        </div>
      </header>

      {/* Summary KPI Row */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 space-y-1">
          <p className="flex items-center gap-1.5 font-bold text-[var(--nb-text-muted)]"><Package className="h-4 w-4 text-[var(--nb-primary)]" /> Total Sandbox Orders</p>
          <p className="text-2xl font-black">{orders.length}</p>
          <Link href="/orders" className="text-[var(--nb-primary-link)] font-semibold hover:underline">View Order History →</Link>
        </div>
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 space-y-1">
          <p className="flex items-center gap-1.5 font-bold text-[var(--nb-text-muted)]"><ShoppingBag className="h-4 w-4 text-[var(--nb-primary)]" /> Active Cart</p>
          <p className="text-2xl font-black">{cartItems.reduce((s, i) => s + i.quantity, 0)} items</p>
          <p className="text-[var(--nb-text-muted)]">{pricing ? formatInrPaise(pricing.totalPayablePaise) : '₹0 payable'}</p>
        </div>
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 space-y-1">
          <p className="flex items-center gap-1.5 font-bold text-[var(--nb-text-muted)]"><MapPin className="h-4 w-4 text-[var(--nb-primary)]" /> Handover Point</p>
          <p className="text-sm font-extrabold">{selectedHostel.hostelCode}</p>
          <Link href="/account/locations" className="text-[var(--nb-primary-link)] font-semibold hover:underline">Change Handover Gate →</Link>
        </div>
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 space-y-1">
          <p className="flex items-center gap-1.5 font-bold text-[var(--nb-text-muted)]"><ShieldCheck className="h-4 w-4 text-[var(--nb-success)]" /> DPDP Privacy &amp; Support</p>
          <p className="text-sm font-extrabold">48h Ticket SLA</p>
          <div className="flex gap-3">
            <Link href="/account/privacy" className="text-[var(--nb-primary-link)] font-semibold hover:underline">Privacy</Link>
            <Link href="/support/tickets" className="text-[var(--nb-primary-link)] font-semibold hover:underline">Support</Link>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Recent Orders & Live OTP */}
        <section className="lg:col-span-7 rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold">Recent Orders &amp; Handover OTPs</h2>
            <Link href="/orders" className="text-xs font-bold text-[var(--nb-primary-link)] hover:underline">All Orders</Link>
          </div>
          {orders.length === 0 ? (
            <div className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-6 text-center space-y-3">
              <p className="text-sm font-bold">No orders placed in this browser yet.</p>
              <p className="text-xs text-[var(--nb-text-muted)]">Add snacks or fresh canteen meals and complete a sandbox checkout to track live stages and OTP handover here.</p>
              <Link href="/browse"><NbButton size="sm">Browse Snacks &amp; Meals</NbButton></Link>
            </div>
          ) : (
            <div className="space-y-3">
              {orders.slice(0, 5).map((o) => (
                <div key={o.orderId} className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-extrabold">{o.orderNumber}</p>
                    <p className="text-xs text-[var(--nb-text-muted)]">{o.hostelLabel} · {formatInrPaise(o.pricing.totalPayablePaise)}</p>
                    {o.handoverOtpPreview && (
                      <p className="mt-1 text-xs font-bold text-[var(--nb-primary)]">Handover OTP: {o.handoverOtpPreview}</p>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[var(--nb-accent)] px-2.5 py-1 text-[11px] font-bold text-[var(--nb-on-accent)]">
                      {o.status}
                    </span>
                    <Link href={`/orders/${o.orderId}/track`}><NbButton size="sm">Track</NbButton></Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Favorites & Quick Actions */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 space-y-3">
            <h2 className="font-display text-lg font-extrabold flex items-center gap-2">
              <Heart className="h-4 w-4 text-[var(--nb-primary)]" /> Saved Favorites
            </h2>
            {favProducts.length === 0 ? (
              <p className="text-xs text-[var(--nb-text-muted)]">Save items from any product page for one-tap reorder.</p>
            ) : (
              <div className="space-y-2">
                {favProducts.map((p) => (
                  <div key={p.id} className="flex items-center justify-between rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-3 text-xs">
                    <Link href={`/products/${p.slug}`} className="font-bold hover:underline truncate pr-2">{p.name}</Link>
                    <NbButton size="sm" onClick={() => addToCart(p)}>
                      Add · {formatInrPaise(p.disclosure.sellingPricePaise)}
                    </NbButton>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 space-y-2 text-xs">
            <h2 className="font-display text-sm font-extrabold flex items-center gap-2">
              <Ticket className="h-4 w-4 text-[var(--nb-primary)]" /> Quick Customer Actions
            </h2>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Link href="/support/tickets" className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-3 font-bold hover:border-[var(--nb-primary)]">Raise Support Ticket</Link>
              <Link href="/account/appearance" className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-3 font-bold hover:border-[var(--nb-primary)]">Theme &amp; Language</Link>
              <Link href="/account/privacy" className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-3 font-bold hover:border-[var(--nb-primary)]">Export DPDP Data</Link>
              <Link href="/account/delete" className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-3 font-bold text-[var(--nb-danger)] hover:border-[var(--nb-danger)]">Delete Account</Link>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
