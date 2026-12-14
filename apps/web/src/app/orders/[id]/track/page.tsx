'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { Check, CheckCircle2, Circle, Copy, KeyRound, PackageCheck, Phone, RefreshCw, RotateCcw, Star, Truck } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

const STAGES = [
  { key: 'PAYMENT_PENDING', label: 'Order Placed & Payment Pending' },
  { key: 'CONFIRMED', label: 'Order Confirmed by Hostel Desk' },
  { key: 'IN_PREPARATION', label: 'Packing Stock / Preparing Fresh Food' },
  { key: 'READY_FOR_PICKUP', label: 'Consolidated & Ready for Runner' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery to Your Hostel Room' },
  { key: 'DELIVERED', label: 'Delivered (OTP Verified)' },
] as const;

function formatElapsedMins(createdIso: string): string {
  const diffMins = Math.max(0, Math.round((Date.now() - new Date(createdIso).getTime()) / 60000));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const hrs = Math.floor(diffMins / 60);
  return `${hrs}h ${diffMins % 60}m ago`;
}

export default function OrderTrackingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { orders, syncStore, advanceTestOrderStatus, submitOrderReview, reorderItems } = useStore();
  const order = orders.find((o) => o.orderId === id);
  const [lastSyncedAt, setLastSyncedAt] = useState<string>('');
  const [copiedOtp, setCopiedOtp] = useState(false);
  const [rating, setRating] = useState<number>(5);
  const [comment, setComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  const isTerminal = order?.status === 'DELIVERED' || order?.status === 'CANCELLED';

  useEffect(() => {
    setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    if (isTerminal) return;
    const timer = setInterval(() => {
      void syncStore().then(() => {
        setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      });
    }, 10000);
    return () => clearInterval(timer);
  }, [isTerminal, syncStore]);

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-3">
        <h1 className="font-display text-2xl font-black text-[#141D38]">Order Not Found</h1>
        <Link href="/orders"><NbButton>Back to Orders</NbButton></Link>
      </div>
    );
  }

  const currentIdx = Math.max(0, STAGES.findIndex((s) => s.key === order.status));
  const progressPct = Math.round(((currentIdx + 1) / STAGES.length) * 100);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E5F0] pb-4">
        <div>
          <span className="inline-flex items-center gap-1 rounded-md bg-[#EEEDFC] px-2.5 py-0.5 text-[11px] font-extrabold text-[#4B3ED4]">
            <PackageCheck className="h-3.5 w-3.5" /> {order.status}
          </span>
          <h1 className="font-display text-2xl font-black text-[#141D38] mt-1">Track {order.orderNumber}</h1>
          <p className="text-xs text-[#646E88]">
            {order.hostelLabel} · {formatInrPaise(order.pricing.totalPayablePaise)} · Placed {formatElapsedMins(order.createdAt)}
            {!isTerminal && lastSyncedAt ? ` · Live sync ${lastSyncedAt}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <NbButton
            size="sm"
            variant="secondary"
            onClick={() => {
              void syncStore().then(() => {
                setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
              });
            }}
          >
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </NbButton>
          {order.status === 'DELIVERED' && order.items.length > 0 && (
            <NbButton size="sm" variant="accent" onClick={() => reorderItems(order.items)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reorder Items
            </NbButton>
          )}
          {order.status === 'PAYMENT_PENDING' && (
            <Link href={`/payment-status?orderId=${encodeURIComponent(order.orderId)}&gatewayPending=1`}>
              <NbButton size="sm" variant="accent">Complete Payment / Switch COD</NbButton>
            </Link>
          )}
          {order.isTestOrder && order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && (
            <NbButton size="sm" variant="secondary" onClick={() => advanceTestOrderStatus(order.orderId)}>
              Advance Stage (Test)
            </NbButton>
          )}
        </div>
      </div>

      {order.assignedRiderName && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-xs">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#15803D] text-white">
              <Truck className="h-5 w-5" />
            </span>
            <div>
              <p className="font-extrabold text-[#15803D] uppercase tracking-wider text-[10px]">
                Hostel Runner Assigned ({order.deliveryStatus ?? 'ASSIGNED'})
              </p>
              <p className="font-display text-sm font-black text-[#141D38]">{order.assignedRiderName}</p>
            </div>
          </div>
          {order.assignedRiderPhone && (
            <a
              href={`tel:${order.assignedRiderPhone}`}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#141D38] px-3.5 py-2 font-extrabold text-white hover:bg-[#4B3ED4] transition-colors"
            >
              <Phone className="h-3.5 w-3.5" /> Call Runner
            </a>
          )}
        </div>
      )}

      {order.handoverOtpPreview && order.status !== 'PAYMENT_PENDING' && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#C7C3F6] bg-[#EEEDFC] p-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#141D38]">
            <KeyRound className="h-4 w-4 text-[#4B3ED4]" />
            <span>Share this Handover OTP with your hostel runner</span>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-lg bg-[#141D38] px-3 py-1 font-mono text-sm font-black text-white">
              {order.handoverOtpPreview}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(order.handoverOtpPreview ?? '');
                setCopiedOtp(true);
                setTimeout(() => setCopiedOtp(false), 1800);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#C7C3F6] bg-white px-2.5 py-1.5 font-extrabold text-[#4B3ED4] hover:bg-[#F8F9FC] cursor-pointer"
            >
              {copiedOtp ? <><Check className="h-3 w-3" /> Copied</> : <><Copy className="h-3 w-3" /> Copy</>}
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-[#E2E5F0] bg-white p-6 space-y-5 shadow-xs">
        <div className="h-2 w-full rounded-full bg-[#F4F5FA] overflow-hidden">
          <div className="h-full bg-[#4B3ED4] transition-all" style={{ width: `${progressPct}%` }} />
        </div>
        <ol className="space-y-4">
          {STAGES.map((stage, idx) => {
            const done = idx <= currentIdx;
            return (
              <li key={stage.key} className="flex items-center gap-3 text-sm">
                {done ? (
                  <CheckCircle2 className="h-5 w-5 text-[#15803D] shrink-0" />
                ) : (
                  <Circle className="h-5 w-5 text-[#CBD5E1] shrink-0" />
                )}
                <span className={done ? 'font-extrabold text-[#141D38]' : 'text-[#646E88]'}>
                  {stage.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>

      {order.status === 'DELIVERED' && (
        <section className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-6 space-y-4">
          <div>
            <h2 className="font-display text-base font-black text-[#141D38]">Rate Your Delivery &amp; Items</h2>
            <p className="text-xs text-[#646E88]">Verified buyer ratings help improve campus snacks and canteen prep times.</p>
          </div>
          {reviewSubmitted ? (
            <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs font-bold text-[#15803D]">
              Rating submitted ({rating} ★). Thank you for helping LPU hostel residents!
            </div>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (reviewBusy) return;
                setReviewBusy(true);
                setReviewError(null);
                try {
                  await submitOrderReview(order.orderId, rating, comment);
                  setReviewSubmitted(true);
                } catch (err) {
                  setReviewError(err instanceof Error ? err.message : 'Unable to save rating.');
                } finally {
                  setReviewBusy(false);
                }
              }}
              className="space-y-3 text-xs"
            >
              <div className="flex items-center gap-1.5" role="radiogroup" aria-label="Order star rating">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`${star} star${star > 1 ? 's' : ''}`}
                    onClick={() => setRating(star)}
                    className={`rounded-xl border p-2 cursor-pointer transition-colors ${
                      rating >= star
                        ? 'border-[#F9BA3E] bg-[#FEF3C7] text-[#B45309]'
                        : 'border-[#E2E5F0] bg-white text-[#9CA3AF]'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${rating >= star ? 'fill-[#F59E0B] text-[#F59E0B]' : ''}`} />
                  </button>
                ))}
                <span className="ml-2 font-extrabold text-[#141D38]">{rating} / 5</span>
              </div>
              <textarea
                rows={2}
                maxLength={500}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Optional feedback on packaging, freshness, or delivery speed..."
                className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2 text-xs text-[#141D38]"
              />
              {reviewError && <p className="font-bold text-[#DC2626]">{reviewError}</p>}
              <NbButton type="submit" size="sm" disabled={reviewBusy}>
                {reviewBusy ? 'Submitting...' : 'Submit Verified Rating'}
              </NbButton>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
