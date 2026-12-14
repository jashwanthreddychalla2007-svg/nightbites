'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  KeyRound,
  PackageCheck,
  Phone,
  RefreshCw,
  RotateCcw,
  Star,
  Truck,
  XCircle,
} from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';
import { getCustomerOrderStatusMeta } from '@/lib/orderStatus';

function formatElapsedMins(createdIso: string): string {
  const diffMins = Math.max(0, Math.round((Date.now() - new Date(createdIso).getTime()) / 60000));
  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const hrs = Math.floor(diffMins / 60);
  return `${hrs}h ${diffMins % 60}m ago`;
}

function formatIstShort(iso?: string | null): string | null {
  if (!iso) return null;
  try {
    return new Date(iso).toLocaleTimeString('en-IN', {
      timeZone: 'Asia/Kolkata',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return null;
  }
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

  const isTerminal =
    order?.status === 'DELIVERED' ||
    order?.status === 'CANCELLED' ||
    order?.status === 'FAILED_REFUNDED';

  useEffect(() => {
    setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    if (isTerminal) return;
    const timer = setInterval(() => {
      void syncStore().then(() => {
        setLastSyncedAt(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      });
    }, 4000);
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

  const statusMeta = getCustomerOrderStatusMeta(order.status, order.assignedRiderName);
  const isCancelled = order.status === 'CANCELLED' || order.status === 'FAILED_REFUNDED';

  const findStageTime = (statuses: string[]): string | null => {
    const match = order.timeline?.find((t) => statuses.includes(t.toStatus));
    return formatIstShort(match?.createdAt);
  };

  const stages = [
    ...(order.status === 'PAYMENT_PENDING'
      ? [
          {
            key: 'PAYMENT_PENDING',
            label: 'Payment Pending Confirmation',
            sublabel: 'Complete UPI checkout or switch to Cash on Delivery',
            time: formatIstShort(order.createdAt),
          },
        ]
      : []),
    {
      key: 'CONFIRMED',
      label: 'Order Placed & Confirmed',
      sublabel: 'Received by Nightbite hostel operations desk',
      time: findStageTime(['CONFIRMED', 'IN_PREPARATION']) ?? formatIstShort(order.createdAt),
    },
    {
      key: 'READY_FOR_PICKUP',
      label: 'Ready for Pickup',
      sublabel: order.assignedRiderName
        ? `Packed & queued for runner ${order.assignedRiderName}`
        : 'Packed at hostel desk and waiting for pickup',
      time: findStageTime(['READY_FOR_PICKUP']),
    },
    {
      key: 'OUT_FOR_DELIVERY',
      label: 'Out for Delivery to Hostel Room',
      sublabel: order.assignedRiderName
        ? `${order.assignedRiderName} picked up your parcel and is on the way`
        : 'Picked up by delivery runner',
      time: formatIstShort(order.pickedUpAt) ?? findStageTime(['OUT_FOR_DELIVERY']),
    },
    {
      key: 'DELIVERED',
      label: 'Delivered (OTP Verified)',
      sublabel: 'Handover OTP verified at your hostel room',
      time: formatIstShort(order.deliveredAt) ?? findStageTime(['DELIVERED']),
    },
  ];

  const normalizedStageKey = order.status === 'IN_PREPARATION' ? 'CONFIRMED' : order.status;
  const currentIdx = Math.max(0, stages.findIndex((s) => s.key === normalizedStageKey));
  const progressPct = isCancelled ? 100 : Math.round(((currentIdx + 1) / stages.length) * 100);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E5F0] pb-4">
        <div>
          <span className={`inline-flex items-center gap-1 rounded-md px-2.5 py-0.5 text-[11px] font-extrabold ${statusMeta.badgeClass}`}>
            {isCancelled ? <XCircle className="h-3.5 w-3.5" /> : <PackageCheck className="h-3.5 w-3.5" />}
            {statusMeta.label}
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
          {(order.status === 'DELIVERED' || isCancelled) && order.items.length > 0 && (
            <NbButton size="sm" variant="accent" onClick={() => reorderItems(order.items)}>
              <RotateCcw className="h-3.5 w-3.5" /> Reorder Items
            </NbButton>
          )}
          {order.status === 'PAYMENT_PENDING' && (
            <Link href={`/payment-status?orderId=${encodeURIComponent(order.orderId)}&gatewayPending=1`}>
              <NbButton size="sm" variant="accent">Complete Payment / Switch COD</NbButton>
            </Link>
          )}
          {order.isTestOrder && !isTerminal && (
            <NbButton size="sm" variant="secondary" onClick={() => advanceTestOrderStatus(order.orderId)}>
              Advance Stage (Test)
            </NbButton>
          )}
        </div>
      </div>

      {isCancelled ? (
        <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-6 space-y-2 text-xs">
          <div className="flex items-center gap-2 text-[#DC2626]">
            <XCircle className="h-5 w-5 shrink-0" />
            <h2 className="font-display text-base font-black">Order Cancelled</h2>
          </div>
          <p className="font-bold text-[#7F1D1D]">
            {order.cancellationReason || 'This order was cancelled before delivery.'}
          </p>
          {order.cancelledAt && (
            <p className="text-[#991B1B] font-semibold">
              Cancelled at {formatIstShort(order.cancelledAt) ?? order.cancelledAt} IST
            </p>
          )}
          <p className="text-[#991B1B]">
            {order.paymentMethod === 'UPI_ONLINE'
              ? 'Any captured online payment will be refunded automatically to your original payment method.'
              : 'No Cash on Delivery payment is due for this cancelled order.'}
          </p>
        </div>
      ) : (
        <>
          {order.assignedRiderName && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#F0FDF4] p-4 text-xs">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-[#15803D] text-white">
                  <Truck className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-extrabold text-[#15803D] uppercase tracking-wider text-[10px]">
                    Hostel Runner Assigned ({order.status === 'DELIVERED' ? 'Delivered' : order.deliveryStatus === 'OUT_FOR_DELIVERY' ? 'On The Way' : 'Assigned'})
                  </p>
                  <p className="font-display text-sm font-black text-[#141D38]">{order.assignedRiderName}</p>
                </div>
              </div>
              {order.assignedRiderPhone && order.status !== 'DELIVERED' && (
                <a
                  href={`tel:${order.assignedRiderPhone}`}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#141D38] px-3.5 py-2 font-extrabold text-white hover:bg-[#4B3ED4] transition-colors"
                >
                  <Phone className="h-3.5 w-3.5" /> Call Runner
                </a>
              )}
            </div>
          )}

          {order.handoverOtpPreview && order.status !== 'PAYMENT_PENDING' && order.status !== 'DELIVERED' && (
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
              <div className="h-full bg-[#4B3ED4] transition-all duration-300" style={{ width: `${progressPct}%` }} />
            </div>
            <ol className="space-y-4">
              {stages.map((stage, idx) => {
                const done = idx <= currentIdx;
                const isCurrent = idx === currentIdx && order.status !== 'DELIVERED';
                return (
                  <li key={stage.key} className="flex items-start justify-between gap-3 text-sm">
                    <div className="flex items-start gap-3">
                      {done ? (
                        <CheckCircle2 className={`h-5 w-5 shrink-0 mt-0.5 ${isCurrent ? 'text-[#4B3ED4]' : 'text-[#15803D]'}`} />
                      ) : (
                        <Circle className="h-5 w-5 text-[#CBD5E1] shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className={done ? 'font-extrabold text-[#141D38]' : 'font-semibold text-[#646E88]'}>
                          {stage.label}
                          {isCurrent && (
                            <span className="ml-2 inline-flex items-center gap-1 rounded bg-[#EEEDFC] px-1.5 py-0.5 text-[10px] font-extrabold text-[#4B3ED4]">
                              <span className="h-1.5 w-1.5 rounded-full bg-[#4B3ED4] animate-pulse" /> Live
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-[#646E88]">{stage.sublabel}</p>
                      </div>
                    </div>
                    {stage.time && (
                      <span className="shrink-0 text-[11px] font-bold text-[#646E88] inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" /> {stage.time}
                      </span>
                    )}
                  </li>
                );
              })}
            </ol>
          </div>
        </>
      )}

      {order.timeline && order.timeline.length > 0 && (
        <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-3 shadow-xs text-xs">
          <h2 className="font-display text-sm font-black text-[#141D38]">Live Status Log</h2>
          <ul className="space-y-2">
            {order.timeline.map((entry, idx) => (
              <li key={`${entry.createdAt}-${idx}`} className="flex items-center justify-between gap-2 border-b border-[#F3F4F6] pb-2 last:border-b-0 last:pb-0">
                <div>
                  <span className="font-extrabold text-[#141D38]">{getCustomerOrderStatusMeta(entry.toStatus).label}</span>
                  {entry.reason && <span className="text-[#646E88]"> · {entry.reason}</span>}
                </div>
                <span className="shrink-0 text-[11px] font-semibold text-[#646E88]">
                  {formatIstShort(entry.createdAt) ?? ''}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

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
                className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2 text-xs"
              />
              {reviewError && <p className="font-bold text-[#DC2626]">{reviewError}</p>}
              <NbButton type="submit" size="sm" disabled={reviewBusy}>
                {reviewBusy ? 'Saving...' : 'Submit Verified Rating'}
              </NbButton>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
