'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { LifeBuoy, Printer } from 'lucide-react';
import { canCancelOrder } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { orders, cancelTestOrder } = useStore();
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);
  const order = orders.find((o) => o.orderId === id);

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center space-y-3">
        <h1 className="font-display text-2xl font-black text-[#111827]">Order Not Found</h1>
        <Link href="/orders"><NbButton>Back to Orders</NbButton></Link>
      </div>
    );
  }

  const retailItems = order.items.filter((i) => i.taxClassification === 'PACKAGED_GOODS_GST');
  const restaurantItems = order.items.filter((i) => i.taxClassification === 'ECO_SEC_9_5_RESTAURANT');
  const eligibleCancel = canCancelOrder(
    order.status,
    order.status === 'IN_PREPARATION' && restaurantItems.length > 0,
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-black text-[#111827]">{order.orderNumber}</h1>
          <p className="text-xs text-[#6B7280] mt-0.5">
            Status: <strong className="text-[#15803D]">{order.status}</strong> · {order.hostelLabel} ·{' '}
            {order.paymentMethod === 'COD' ? 'Pay at Room Door (COD)' : 'Paid Online'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <NbButton size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Receipt
          </NbButton>
          <Link href={`/support/tickets?order=${encodeURIComponent(order.orderNumber)}`}>
            <NbButton size="sm" variant="secondary"><LifeBuoy className="h-3.5 w-3.5" /> Report Issue</NbButton>
          </Link>
          <Link href={`/orders/${order.orderId}/track`}><NbButton size="sm">Track Status</NbButton></Link>
          {eligibleCancel && (
            <NbButton
              size="sm"
              variant="danger"
              onClick={() => {
                const res = cancelTestOrder(order.orderId, 'Customer requested cancellation');
                setCancelMsg(res.message);
              }}
            >
              Cancel Order
            </NbButton>
          )}
        </div>
      </div>

      {cancelMsg && <p className="rounded-xl border border-[#FDBA74] bg-[#FFF7ED] p-3 text-xs font-bold text-[#C2410C]">{cancelMsg}</p>}

      <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4 text-sm shadow-xs">
        <div className="flex flex-wrap justify-between gap-2 text-xs text-[#6B7280] border-b border-[#F3F4F6] pb-3">
          <span>Placed: {new Date(order.createdAt).toLocaleString()}</span>
          <span>Window: {order.deliverySlot}</span>
          {order.handoverOtpPreview && <span>Handover OTP: <strong className="text-[#111827]">{order.handoverOtpPreview}</strong></span>}
        </div>

        <h2 className="font-display font-black text-[#111827]">Items &amp; Tax Breakdown</h2>
        <ul className="divide-y divide-[#F3F4F6]">
          {order.items.map((i, idx) => (
            <li key={`${i.variantId}-${idx}`} className="flex justify-between py-2.5">
              <div>
                <p className="font-bold text-[#111827]">{i.quantity} × {i.title}</p>
                <p className="text-[11px] text-[#6B7280]">
                  {i.taxClassification === 'ECO_SEC_9_5_RESTAURANT'
                    ? 'ECO Sec 9(5) Canteen Service (5% GST)'
                    : 'NIGHTBITE Pantry Item (MRP-inclusive GST)'}
                </p>
              </div>
              <span className="font-extrabold text-[#111827]">{formatInrPaise(i.unitPricePaise * i.quantity)}</span>
            </li>
          ))}
        </ul>

        <div className="space-y-1.5 border-t border-[#E5E7EB] pt-3 text-xs text-[#4B5563]">
          <div className="flex justify-between"><span>Pantry Snack Line Items</span><span>{retailItems.length}</span></div>
          <div className="flex justify-between"><span>Fresh Canteen Line Items</span><span>{restaurantItems.length}</span></div>
          {order.couponCode && (
            <div className="flex justify-between text-[#15803D] font-bold">
              <span>Coupon ({order.couponCode})</span><span>−{formatInrPaise(order.pricing.discountPaise)}</span>
            </div>
          )}
          <div className="flex justify-between"><span>GST (Extracted / Sec 9(5))</span><span>{formatInrPaise(order.pricing.taxPaise)}</span></div>
          <div className="flex justify-between"><span>Hostel Room Delivery</span><span>{formatInrPaise(order.pricing.deliveryFeePaise)}</span></div>
        </div>

        <div className="flex justify-between font-black border-t border-[#E5E7EB] pt-3 text-base text-[#111827]">
          <span>{order.paymentMethod === 'COD' ? 'Total Payable (COD)' : 'Total Paid Online'}</span>
          <span>{formatInrPaise(order.pricing.totalPayablePaise)}</span>
        </div>
      </div>
    </div>
  );
}
