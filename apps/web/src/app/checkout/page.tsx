'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Banknote, CheckCircle2, Clock, CreditCard, Lock, MapPin, ShieldCheck, Tag, Users } from 'lucide-react';
import { isSessionExpiredError } from '@nightbite/api-client';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

const DELIVERY_SLOTS = [
  'Instant Room Drop (15–22 mins)',
  'Evening Batch · 7:30 PM',
  'Study Break · 8:30 PM',
  'Late Night · 9:30 PM',
] as const;

export default function CheckoutPage() {
  const router = useRouter();
  const {
    hostels,
    customerSession,
    sessionExpired,
    handleSessionExpired,
    signOutCustomer,
    cartItems,
    pricing,
    storeConfig,
    activeCoupons,
    selectedHostel,
    roomAddress,
    setRoomAddress,
    appliedCoupon,
    applyCouponCode,
    removeCouponCode,
    placeOrder,
    createPaymentIntent,
    verifyPaymentSignature,
    syncStore,
  } = useStore();

  const [note, setNote] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'COD' | 'UPI_ONLINE'>('COD');
  const [deliverySlot, setDeliverySlot] = useState<string>(DELIVERY_SLOTS[0]);
  const [splitCount, setSplitCount] = useState(1);
  const [couponInput, setCouponInput] = useState('');
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeHostels = hostels.filter((h) => h.isServiceable !== false);
  const activeBlocks = (selectedHostel.blocks ?? []).filter((b) => b.isActive);

  if (cartItems.length === 0 || !pricing) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-14 text-center space-y-4">
        <h1 className="font-display text-2xl font-black text-[#141D38]">Your Bag is Empty</h1>
        <p className="text-sm text-[#475069]">Pick items from Our Snacks or Order from Canteen before checking out.</p>
        <div className="flex justify-center gap-3">
          <Link href="/snacks"><NbButton>Explore Snacks</NbButton></Link>
          <Link href="/fresh-meals"><NbButton variant="accent">Order from Canteen</NbButton></Link>
        </div>
      </div>
    );
  }

  if (!customerSession.isSignedIn) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14">
        <div className="rounded-3xl border border-[#E2E5F0] bg-white p-7 text-center space-y-5 shadow-sm">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#141D38]">
            <Lock className="h-6 w-6 text-[#F9BA3E]" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-2xl font-black text-[#141D38]">Google Sign-In Required to Order</h1>
            <p className="text-xs text-[#475069]">
              Your {cartItems.reduce((s, i) => s + i.quantity, 0)} cart item(s) ({formatInrPaise(pricing.totalPayablePaise)}) are saved safely. Sign in with Google and confirm your Hostel, Block &amp; Room Number to place your order.
            </p>
          </div>
          <Link href="/login?next=/checkout" className="block">
            <NbButton size="lg" className="w-full">
              Continue with Google &amp; Finish Order →
            </NbButton>
          </Link>
        </div>
      </div>
    );
  }

  const canteenPausedWithCanteenItems =
    !storeConfig.canteenAccepting && cartItems.some((i) => i.fulfillmentSource === 'CANTEEN_FRESH');
  const checkoutBlocked =
    storeConfig.maintenanceMode || storeConfig.campusSuspended || !storeConfig.isOpenNow || canteenPausedWithCanteenItems;
  const isExpiredState = sessionExpired || Boolean(orderError && isSessionExpiredError(orderError));
  const totalMrpPaise = cartItems.reduce((s, i) => s + i.mrpPaise * i.quantity, 0);
  const mrpSavingsPaise = Math.max(0, totalMrpPaise - pricing.subtotalPaise);
  const roomNumberMissing = !roomAddress.roomNumber.trim();

  const handleApplyCoupon = (code?: string) => {
    const res = applyCouponCode(code ?? couponInput);
    setCouponFeedback(res.message);
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || checkoutBlocked || roomNumberMissing) return;
    setOrderError(null);
    setSubmitting(true);
    try {
      const created = await placeOrder({ note, paymentMethod, deliverySlot });
      if (paymentMethod !== 'UPI_ONLINE') {
        router.push(`/payment-status?orderId=${encodeURIComponent(created.orderId)}`);
        return;
      }

      const intent = await createPaymentIntent(created.orderId).catch(() => null);
      if (!intent?.configured || !intent.providerOrderId || !intent.keyId) {
        router.push(`/payment-status?orderId=${encodeURIComponent(created.orderId)}&gatewayPending=1`);
        return;
      }

      await new Promise<void>((resolve, reject) => {
        const scriptId = 'razorpay-checkout-sdk';
        const existing = document.getElementById(scriptId);
        if (existing) {
          resolve();
          return;
        }
        const script = document.createElement('script');
        script.id = scriptId;
        script.src = 'https://checkout.razorpay.com/v1/checkout.js';
        script.onload = () => resolve();
        script.onerror = () => reject(new Error('Razorpay checkout script failed to load.'));
        document.body.appendChild(script);
      });

      const RazorpayCtor = (window as unknown as {
        Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
      }).Razorpay;
      if (!RazorpayCtor) {
        router.push(`/payment-status?orderId=${encodeURIComponent(created.orderId)}&gatewayPending=1`);
        return;
      }

      const rzp = new RazorpayCtor({
        key: intent.keyId,
        amount: intent.amountPaise,
        currency: intent.currency,
        name: 'NIGHTBITE',
        description: `Order ${created.orderNumber}`,
        order_id: intent.providerOrderId,
        handler: async (resp: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          try {
            await verifyPaymentSignature({
              orderId: created.orderId,
              razorpayOrderId: String(resp.razorpay_order_id ?? intent.providerOrderId),
              razorpayPaymentId: String(resp.razorpay_payment_id ?? ''),
              razorpaySignature: String(resp.razorpay_signature ?? ''),
            });
            await syncStore();
            router.push(`/payment-status?orderId=${encodeURIComponent(created.orderId)}`);
          } catch {
            router.push(`/payment-status?orderId=${encodeURIComponent(created.orderId)}&gatewayPending=1`);
          }
        },
        modal: {
          ondismiss: () => {
            router.push(`/payment-status?orderId=${encodeURIComponent(created.orderId)}&gatewayPending=1`);
          },
        },
        theme: { color: '#4B3ED4' },
      });
      rzp.open();
    } catch (err) {
      if (isSessionExpiredError(err)) {
        handleSessionExpired();
        setOrderError(null);
      } else {
        setOrderError(err instanceof Error ? err.message : 'Unable to place order right now.');
      }
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      {isExpiredState && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs">
          <div className="space-y-0.5">
            <p className="font-black text-[#DC2626] uppercase tracking-wider text-[11px]">
              Session Expired — Re-login Required
            </p>
            <p className="font-bold text-[#7F1D1D]">
              Your session expired. Your bag ({cartItems.reduce((s, i) => s + i.quantity, 0)} items) and hostel details are saved — sign in again to place this order.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <NbButton
              type="button"
              size="sm"
              onClick={() => {
                try { sessionStorage.setItem('nb_relogin_preserve', '1'); } catch { /* ignore */ }
                router.push('/login?expired=1&next=/checkout');
              }}
            >
              Sign In Again &amp; Finish Order →
            </NbButton>
            <NbButton
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => {
                signOutCustomer();
                router.push('/login');
              }}
            >
              Log Out
            </NbButton>
          </div>
        </div>
      )}
      {checkoutBlocked && (
        <div role="alert" className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs font-bold text-[#DC2626]">
          {storeConfig.maintenanceMode
            ? 'Ordering is temporarily paused for system maintenance.'
            : storeConfig.campusSuspended
            ? 'Campus delivery is temporarily suspended by operations.'
            : canteenPausedWithCanteenItems
            ? 'Campus Canteen Kitchen is temporarily paused. Remove canteen meal items or check back shortly.'
            : `Store is currently closed: ${storeConfig.statusLabel} (Operating hours: ${storeConfig.activeWindowLabel} IST).`}
        </div>
      )}
      {orderError && !isExpiredState && (
        <div role="alert" className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs font-bold text-[#DC2626]">
          {orderError}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E5F0] pb-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-[#141D38]">Room Delivery Checkout</h1>
          <p className="text-xs text-[#646E88] mt-0.5">Direct handover to your hostel room with 6-digit OTP verification</p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#F0FDF4] px-3 py-1 text-xs font-extrabold text-[#15803D]">
          <ShieldCheck className="h-4 w-4" /> Zero Hidden Fees · Instant Confirmation
        </span>
      </div>

      <form onSubmit={handleConfirmOrder} className="grid gap-6 md:grid-cols-12">
        <div className="md:col-span-7 space-y-4">
          <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-3 shadow-xs">
            <h2 className="font-display text-base font-extrabold flex items-center gap-2 text-[#141D38]">
              <MapPin className="h-4 w-4 text-[#4B3ED4]" /> 1. Hostel, Block &amp; Room Details
            </h2>
            <div className="grid gap-3 sm:grid-cols-3 text-xs">
              <div>
                <label htmlFor="chk-hostel" className="block font-bold mb-1">Hostel *</label>
                <select
                  id="chk-hostel"
                  value={roomAddress.hostelId}
                  onChange={(e) => {
                    const h = activeHostels.find((x) => x.hostelId === e.target.value);
                    if (!h) return;
                    setRoomAddress({
                      ...roomAddress,
                      hostelId: h.hostelId,
                      hostelCode: h.hostelCode,
                      hostelName: h.hostelName,
                      blockCode: h.blocks?.find((b) => b.isActive)?.code ?? 'A',
                    });
                  }}
                  className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
                >
                  {activeHostels.map((h) => <option key={h.hostelId} value={h.hostelId}>{h.hostelCode}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="chk-block" className="block font-bold mb-1">Block *</label>
                <select
                  id="chk-block"
                  value={roomAddress.blockCode}
                  onChange={(e) => setRoomAddress({ ...roomAddress, blockCode: e.target.value })}
                  className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
                >
                  {activeBlocks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="chk-room" className="block font-bold mb-1">Room No *</label>
                <input
                  id="chk-room"
                  required
                  value={roomAddress.roomNumber}
                  onChange={(e) => setRoomAddress({ ...roomAddress, roomNumber: e.target.value })}
                  placeholder="Enter Room (e.g. 408)"
                  className={`w-full rounded-xl border px-3 py-2 font-bold ${
                    roomNumberMissing ? 'border-[#DC2626] bg-[#FEF2F2]' : 'border-[#E2E5F0] bg-[#F4F5FA]'
                  }`}
                />
              </div>
            </div>
            <div>
              <label htmlFor="chk-drop" className="block text-xs font-bold mb-1">Drop Instruction</label>
              <select
                id="chk-drop"
                value={roomAddress.dropPreference}
                onChange={(e) => setRoomAddress({ ...roomAddress, dropPreference: e.target.value as typeof roomAddress.dropPreference })}
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 text-xs font-semibold"
              >
                <option value="ROOM_DOOR">Deliver right to Hostel Room Door (with OTP)</option>
                <option value="CALL_ON_ARRIVAL">Call on Arrival outside Room / Corridor</option>
                <option value="BLOCK_LOBBY">Meet Runner at Block Lobby / Counter</option>
              </select>
            </div>
          </section>
          <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-3 shadow-xs">
            <h2 className="font-display text-base font-extrabold flex items-center gap-2 text-[#141D38]">
              <Clock className="h-4 w-4 text-[#4B3ED4]" /> 2. Delivery Time Window
            </h2>
            <div className="grid gap-2 sm:grid-cols-2 text-xs">
              {DELIVERY_SLOTS.map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setDeliverySlot(slot)}
                  className={`rounded-xl border px-3 py-2.5 text-left font-bold cursor-pointer ${
                    deliverySlot === slot ? 'border-[#141D38] bg-[#141D38] text-white' : 'border-[#E2E5F0] bg-[#F4F5FA] text-[#475069]'
                  }`}
                >
                  {slot}
                </button>
              ))}
            </div>
          </section>
          <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-3 shadow-xs">
            <h2 className="font-display text-base font-extrabold text-[#141D38]">3. Items ({cartItems.length})</h2>
            <ul className="divide-y divide-[#F3F4F6] text-sm">
              {cartItems.map((i, idx) => (
                <li key={`${i.variantId}-${idx}`} className="flex justify-between py-2.5">
                  <div>
                    <p className="font-bold text-[#141D38]">{i.quantity} × {i.title}</p>
                    <p className="text-[11px] font-semibold">
                      <span className={i.fulfillmentSource === 'CANTEEN_FRESH' ? 'text-[#4B3ED4]' : 'text-[#15803D]'}>
                        {i.fulfillmentSource === 'CANTEEN_FRESH' ? 'Campus Canteen Meal' : 'NIGHTBITE Pantry Snack'}
                      </span>
                      {i.customizations && Object.keys(i.customizations).length > 0
                        ? ` · ${Object.entries(i.customizations).map(([k, v]) => `${k}: ${v}`).join(' · ')}`
                        : ''}
                    </p>
                  </div>
                  <span className="font-extrabold text-[#141D38]">{formatInrPaise(i.unitPricePaise * i.quantity)}</span>
                </li>
              ))}
            </ul>
            <div>
              <label className="block text-xs font-bold text-[#475069] mb-1" htmlFor="order-note">
                Runner / Kitchen Note (optional)
              </label>
              <input
                id="order-note"
                maxLength={240}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g., Knock softly, roommates studying"
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 text-sm text-[#141D38]"
              />
            </div>
          </section>
          <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-4 shadow-xs">
            <h2 className="font-display text-sm font-extrabold flex items-center gap-1.5 text-[#141D38]">
              <Tag className="h-4 w-4 text-[#4B3ED4]" /> 4. Payment Method &amp; Coupon
            </h2>
            <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
              <button
                type="button"
                onClick={() => setPaymentMethod('COD')}
                className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-left font-bold cursor-pointer ${
                  paymentMethod === 'COD' ? 'border-[#4B3ED4] bg-[#EEEDFC] text-[#141D38]' : 'border-[#E2E5F0] bg-[#F4F5FA] text-[#475069]'
                }`}
              >
                <Banknote className="h-5 w-5 text-[#4B3ED4] shrink-0" />
                <div>
                  <p className="font-extrabold">Pay on Room Delivery (COD)</p>
                  <p className="text-[11px] font-normal text-[#646E88]">Cash or UPI scan at doorstep</p>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('UPI_ONLINE')}
                className={`flex items-center gap-2.5 rounded-xl border p-3.5 text-left font-bold cursor-pointer ${
                  paymentMethod === 'UPI_ONLINE' ? 'border-[#141D38] bg-[#141D38] text-white' : 'border-[#E2E5F0] bg-[#F4F5FA] text-[#475069]'
                }`}
              >
                <CreditCard className="h-5 w-5 text-[#F9BA3E] shrink-0" />
                <div>
                  <p className="font-extrabold">Pay Online (UPI / Cards)</p>
                  <p className={`text-[11px] font-normal ${paymentMethod === 'UPI_ONLINE' ? 'text-[#D1D5DB]' : 'text-[#646E88]'}`}>
                    GPay, PhonePe, Paytm
                  </p>
                </div>
              </button>
            </div>

            {activeCoupons.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs pt-1">
                {activeCoupons.map((cp) => (
                  <button
                    key={cp.code}
                    type="button"
                    onClick={() => {
                      setCouponInput(cp.code);
                      handleApplyCoupon(cp.code);
                    }}
                    className="rounded-lg border border-dashed border-[#4B3ED4] bg-[#EEEDFC] px-3 py-1 font-extrabold text-[#4B3ED4] cursor-pointer hover:bg-[#E0DEFA]"
                  >
                    {cp.code} (
                    {cp.discountType === 'FLAT_PAISE'
                      ? `₹${(cp.discountValue / 100).toFixed(0)} off`
                      : `${(cp.discountValue / 100).toFixed(0)}% off`}
                    )
                  </button>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input value={couponInput} onChange={(e) => setCouponInput(e.target.value)} placeholder="Enter coupon code" aria-label="Coupon code" className="flex-1 rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 text-sm uppercase" />
              {appliedCoupon ? (
                <NbButton type="button" variant="secondary" onClick={removeCouponCode}>Remove ({appliedCoupon})</NbButton>
              ) : (
                <NbButton type="button" variant="secondary" onClick={() => handleApplyCoupon()}>Apply</NbButton>
              )}
            </div>
            {couponFeedback && <p className="text-xs font-semibold text-[#15803D]">{couponFeedback}</p>}
          </section>
        </div>
        <aside className="md:col-span-5 rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-4 h-fit shadow-xs sticky top-24">
          <h2 className="font-display text-lg font-black text-[#141D38]">Bill Details</h2>
          {mrpSavingsPaise + pricing.discountPaise > 0 && (
            <div className="rounded-xl bg-[#F0FDF4] px-3 py-2 text-xs font-extrabold text-[#15803D]">
              You save {formatInrPaise(mrpSavingsPaise + pricing.discountPaise)} on this order
            </div>
          )}
          <div className="space-y-2.5 text-sm text-[#475069]">
            <div className="flex justify-between"><span>Items Total</span><span className="font-semibold text-[#141D38]">{formatInrPaise(pricing.subtotalPaise)}</span></div>
            {pricing.discountPaise > 0 && (
              <div className="flex justify-between text-[#15803D]"><span>Coupon Discount</span><span className="font-bold">−{formatInrPaise(pricing.discountPaise)}</span></div>
            )}
            <div className="flex justify-between"><span>Delivery Charges</span><span>{formatInrPaise(pricing.deliveryFeePaise)}</span></div>
            <div className="flex justify-between"><span>Processing Fee</span><span>{formatInrPaise(pricing.processingFeePaise ?? 0)}</span></div>
            <div className="flex justify-between border-t border-[#E2E5F0] pt-3 text-lg font-black text-[#141D38]">
              <span>Payable Total</span><span>{formatInrPaise(pricing.totalPayablePaise)}</span>
            </div>
          </div>
          <div className="rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] p-3 text-xs space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-bold text-[#141D38] flex items-center gap-1.5"><Users className="h-3.5 w-3.5 text-[#4B3ED4]" /> Split with Roommates</span>
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSplitCount(n)}
                    className={`rounded px-2 py-0.5 font-extrabold cursor-pointer ${splitCount === n ? 'bg-[#141D38] text-white' : 'bg-white border border-[#E2E5F0]'}`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>
            {splitCount > 1 && (
              <p className="font-bold text-[#4B3ED4]">
                {formatInrPaise(Math.ceil(pricing.totalPayablePaise / splitCount))} per roommate ({splitCount} ways)
              </p>
            )}
          </div>

          {isExpiredState ? (
            <NbButton
              type="button"
              size="lg"
              className="w-full"
              onClick={() => {
                try { sessionStorage.setItem('nb_relogin_preserve', '1'); } catch { /* ignore */ }
                router.push('/login?expired=1&next=/checkout');
              }}
            >
              <Lock className="h-4 w-4 text-[#F9BA3E]" />
              Sign In Again to Place Order →
            </NbButton>
          ) : (
            <NbButton type="submit" size="lg" className="w-full" disabled={submitting || checkoutBlocked || roomNumberMissing}>
              <Lock className="h-4 w-4 text-[#F9BA3E]" />
              {roomNumberMissing
                ? 'Enter Room Number to Order'
                : paymentMethod === 'COD'
                ? `Place Order (${formatInrPaise(pricing.totalPayablePaise)} COD)`
                : `Confirm & Pay ${formatInrPaise(pricing.totalPayablePaise)}`}
            </NbButton>
          )}
          <p className="text-[11px] text-[#646E88] flex items-center gap-1.5">
            <CheckCircle2 className="h-3.5 w-3.5 text-[#15803D] shrink-0" /> Free cancellation before preparation begins.
          </p>
        </aside>
      </form>
    </div>
  );
}
