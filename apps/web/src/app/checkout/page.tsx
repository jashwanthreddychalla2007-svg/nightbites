'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, Lock, MapPin, ShieldCheck, Tag } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

export default function CheckoutPage() {
  const router = useRouter();
  const {
    cartItems,
    pricing,
    storeConfig,
    selectedHostel,
    appliedCoupon,
    applyCouponCode,
    removeCouponCode,
    placeTestOrder,
  } = useStore();
  const [note, setNote] = useState('');
  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (cartItems.length === 0 || !pricing) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 text-center space-y-4">
        <h1 className="font-display text-2xl font-black text-[#181818]">Nothing to Checkout</h1>
        <p className="text-sm text-[#4B5563]">Add snacks or fresh canteen items before proceeding to checkout.</p>
        <Link href="/browse"><NbButton>Return to Campus Store</NbButton></Link>
      </div>
    );
  }

  const checkoutBlocked = storeConfig.maintenanceMode || storeConfig.campusSuspended;
  const totalMrpPaise = cartItems.reduce((s, i) => s + i.mrpPaise * i.quantity, 0);
  const mrpSavingsPaise = Math.max(0, totalMrpPaise - pricing.subtotalPaise);

  const handleApplyCoupon = (code?: string) => {
    const res = applyCouponCode(code ?? couponInput);
    setCouponFeedback(res.message);
  };

  const handleConfirmTestOrder = (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || checkoutBlocked) return;
    setSubmitting(true);
    const created = placeTestOrder(note);
    router.push(`/payment-status?orderId=${encodeURIComponent(created.orderId)}&mode=sandbox`);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex items-start gap-3 rounded-2xl border border-[#F8CB46] bg-[#FEFCE8] p-4 text-xs">
        <AlertTriangle className="h-5 w-5 shrink-0 text-[#B45309]" />
        <div>
          <p className="font-extrabold text-[#181818]">SANDBOX TEST MODE — ZERO REAL CHARGES</p>
          <p className="mt-0.5 text-[#4B5563]">
            UPI/Card settlement via Razorpay/Cashfree activates only after merchant KYC verification and written LPU authorization.
          </p>
        </div>
      </div>

      {checkoutBlocked && (
        <div role="alert" className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs font-bold text-[#DC2626]">
          Checkout is currently paused by Store Administration ({storeConfig.maintenanceMode ? 'Maintenance Mode' : 'Zone Suspended'}).
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-display text-2xl sm:text-3xl font-black text-[#181818]">Transparent Checkout</h1>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#DCFCE7] px-3 py-1 text-xs font-extrabold text-[#0C831F]">
          <ShieldCheck className="h-4 w-4" /> Zero Hidden Fees · OTP Verified Handover
        </span>
      </div>

      <form onSubmit={handleConfirmTestOrder} className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-7 space-y-4">
          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-2 shadow-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-extrabold flex items-center gap-2 text-[#181818]">
                <MapPin className="h-4 w-4 text-[#0C831F]" /> 1. Approved Handover Location
              </h2>
              <Link href="/account/locations" className="text-xs font-bold text-[#0C831F] hover:underline">Change</Link>
            </div>
            <p className="text-sm font-bold text-[#181818]">{selectedHostel.hostelName} — {selectedHostel.locationLabel}</p>
            <p className="text-xs text-[#4B5563]">{selectedHostel.handoverInstructions}</p>
            <p className="text-xs font-extrabold text-[#0C831F]">
              Delivery window: {selectedHostel.estimatedMinutesMin}–{selectedHostel.estimatedMinutesMax} mins
            </p>
          </section>

          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3 shadow-xs">
            <h2 className="font-display text-base font-extrabold text-[#181818]">2. Order Items ({cartItems.length})</h2>
            <ul className="divide-y divide-[#F1F5F9] text-sm">
              {cartItems.map((i, idx) => (
                <li key={`${i.variantId}-${idx}`} className="flex justify-between py-2.5">
                  <div>
                    <p className="font-bold text-[#181818]">{i.quantity} × {i.title}</p>
                    <p className="text-[11px] text-[#6B7280]">
                      {i.fulfillmentSource === 'CANTEEN_FRESH' ? 'Fresh Canteen' : '15-Min Ready Stock'}
                      {i.customizations && Object.keys(i.customizations).length > 0
                        ? ` · ${Object.entries(i.customizations).map(([k, v]) => `${k}: ${v}`).join(' · ')}`
                        : ''}
                    </p>
                  </div>
                  <span className="font-extrabold text-[#181818]">{formatInrPaise(i.unitPricePaise * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <div>
              <label className="block text-xs font-bold text-[#4B5563] mb-1" htmlFor="order-note">
                Handover note for campus runner (optional)
              </label>
              <input
                id="order-note"
                maxLength={240}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Call on arrival at BH13 gate counter"
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm text-[#181818]"
              />
            </div>
          </section>

          <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3 shadow-xs">
            <h2 className="font-display text-sm font-extrabold flex items-center gap-1.5 text-[#181818]">
              <Tag className="h-4 w-4 text-[#0C831F]" /> 3. Apply Coupon
            </h2>
            <div className="flex flex-wrap gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setCouponInput('WELCOME20');
                  handleApplyCoupon('WELCOME20');
                }}
                className="rounded-lg border border-dashed border-[#0C831F] bg-[#F0FDF4] px-3 py-1.5 font-extrabold text-[#0C831F] cursor-pointer"
              >
                Tap: WELCOME20 (20% off first order)
              </button>
              <button
                type="button"
                onClick={() => {
                  setCouponInput('STUDY50');
                  handleApplyCoupon('STUDY50');
                }}
                className="rounded-lg border border-dashed border-[#4C1D95] bg-[#F5F3FF] px-3 py-1.5 font-extrabold text-[#4C1D95] cursor-pointer"
              >
                Tap: STUDY50 (₹25 off ₹149+)
              </button>
            </div>
            <div className="flex gap-2">
              <input
                value={couponInput}
                onChange={(e) => setCouponInput(e.target.value)}
                placeholder="Enter coupon code"
                aria-label="Coupon code"
                className="flex-1 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 text-sm uppercase"
              />
              {appliedCoupon ? (
                <NbButton type="button" variant="secondary" onClick={removeCouponCode}>Remove ({appliedCoupon})</NbButton>
              ) : (
                <NbButton type="button" variant="secondary" onClick={() => handleApplyCoupon()}>Apply</NbButton>
              )}
            </div>
            {couponFeedback && <p className="text-xs font-semibold text-[#0C831F]">{couponFeedback}</p>}
          </section>
        </div>

        {/* Blinkit Bill Details Card */}
        <aside className="md:col-span-5 rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4 h-fit shadow-xs sticky top-24">
          <h2 className="font-display text-lg font-black text-[#181818]">Bill Details</h2>
          {mrpSavingsPaise + pricing.discountPaise > 0 && (
            <div className="rounded-xl bg-[#DCFCE7] px-3 py-2 text-xs font-extrabold text-[#0C831F]">
              Saving {formatInrPaise(mrpSavingsPaise + pricing.discountPaise)} on this order vs MRP
            </div>
          )}
          <div className="space-y-2.5 text-sm text-[#4B5563]">
            <div className="flex justify-between"><span>Items Total</span><span className="font-semibold text-[#181818]">{formatInrPaise(pricing.subtotalPaise)}</span></div>
            <div className="flex justify-between text-[#0C831F]"><span>Coupon Discount</span><span className="font-bold">−{formatInrPaise(pricing.discountPaise)}</span></div>
            <div className="flex justify-between"><span>Taxes (GST / Sec 9(5))</span><span>{formatInrPaise(pricing.taxPaise)}</span></div>
            <div className="flex justify-between"><span>Delivery Fee</span><span>{formatInrPaise(pricing.deliveryFeePaise)}</span></div>
            <div className="flex justify-between border-t border-[#E2E8F0] pt-3 text-lg font-black text-[#181818]">
              <span>Grand Total</span><span>{formatInrPaise(pricing.totalPayablePaise)}</span>
            </div>
          </div>

          <NbButton type="submit" size="lg" className="w-full" disabled={submitting || checkoutBlocked}>
            <Lock className="h-4 w-4" /> Complete Sandbox Test Order
          </NbButton>
          <p className="text-[11px] text-[#6B7280] flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#0C831F] shrink-0" /> Free cancellation before preparation begins.
          </p>
        </aside>
      </form>
    </div>
  );
}
