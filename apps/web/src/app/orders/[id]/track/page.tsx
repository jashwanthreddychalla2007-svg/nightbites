'use client';

import React, { use } from 'react';
import Link from 'next/link';
import { CheckCircle2, Circle, KeyRound, PackageCheck } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

const STAGES = [
  { key: 'PAYMENT_PENDING', label: 'Order Placed & Payment Pending' },
  { key: 'CONFIRMED', label: 'Payment Confirmed' },
  { key: 'IN_PREPARATION', label: 'Packing Stock / Preparing Fresh Food' },
  { key: 'READY_FOR_PICKUP', label: 'Consolidated & Ready for Runner' },
  { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery to Approved Gate' },
  { key: 'DELIVERED', label: 'Delivered (OTP Verified)' },
] as const;

export default function OrderTrackingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { orders, advanceTestOrderStatus } = useStore();
  const order = orders.find((o) => o.orderId === id);

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-3">
        <h1 className="font-display text-2xl font-black text-[#111827]">Order Not Found</h1>
        <Link href="/orders"><NbButton>Back to Orders</NbButton></Link>
      </div>
    );
  }

  const currentIdx = Math.max(0, STAGES.findIndex((s) => s.key === order.status));
  const progressPct = Math.round(((currentIdx + 1) / STAGES.length) * 100);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
        <div>
          <span className="inline-flex items-center gap-1 rounded-md bg-[#FFF7ED] px-2.5 py-0.5 text-[11px] font-extrabold text-[#C2410C]">
            <PackageCheck className="h-3.5 w-3.5" /> {order.status}
          </span>
          <h1 className="font-display text-2xl font-black text-[#111827] mt-1">Track {order.orderNumber}</h1>
          <p className="text-xs text-[#6B7280]">{order.hostelLabel} · {formatInrPaise(order.pricing.totalPayablePaise)} · Status-based tracking</p>
        </div>
        {order.isTestOrder && order.status !== 'DELIVERED' && order.status !== 'CANCELLED' && (
          <NbButton size="sm" variant="secondary" onClick={() => advanceTestOrderStatus(order.orderId)}>
            Advance Stage (Test)
          </NbButton>
        )}
      </div>

      {order.handoverOtpPreview && (
        <div className="flex items-center justify-between rounded-2xl border border-[#FDBA74] bg-[#FFF7ED] p-4 text-xs">
          <div className="flex items-center gap-2 font-bold text-[#111827]">
            <KeyRound className="h-4 w-4 text-[#C2410C]" />
            <span>Share this Handover OTP at your gate counter</span>
          </div>
          <span className="rounded-lg bg-[#111827] px-3 py-1 font-mono text-sm font-black text-white">
            {order.handoverOtpPreview}
          </span>
        </div>
      )}

      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-5 shadow-xs">
        <div className="h-2 w-full rounded-full bg-[#F7F8FA] overflow-hidden">
          <div className="h-full bg-[#C2410C] transition-all" style={{ width: `${progressPct}%` }} />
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
                <span className={done ? 'font-extrabold text-[#111827]' : 'text-[#6B7280]'}>
                  {stage.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
