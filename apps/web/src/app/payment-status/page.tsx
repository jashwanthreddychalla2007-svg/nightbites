'use client';

import React, { Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2 } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

function PaymentStatusContent() {
  const params = useSearchParams();
  const orderId = params.get('orderId');
  const { orders } = useStore();
  const order = orders.find((o) => o.orderId === orderId);

  return (
    <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-5">
      <CheckCircle2 className="mx-auto h-14 w-14 text-[#15803D]" />
      <h1 className="font-display text-2xl sm:text-3xl font-black text-[#141D38]">Order Confirmed</h1>
      <p className="text-sm text-[#475069]">
        {order
          ? `Order ${order.orderNumber} (${order.paymentMethod === 'COD' ? 'Pay at Room Door' : 'Paid Online'}) is confirmed for ${order.hostelLabel}.`
          : 'Your order has been placed and queued for dispatch.'}
      </p>
      {order?.handoverOtpPreview && (
        <div className="rounded-2xl border border-[#C7C3F6] bg-[#EEEDFC] p-5 text-sm">
          <p className="text-xs font-bold text-[#4B3ED4]">Room Handover Verification OTP (Share at delivery)</p>
          <p className="mt-1 font-display text-2xl font-black tracking-widest text-[#141D38]">
            {order.handoverOtpPreview}
          </p>
        </div>
      )}
      <div className="flex justify-center gap-3">
        {orderId && (
          <Link href={`/orders/${orderId}/track`}>
            <NbButton size="lg">Track Order Status</NbButton>
          </Link>
        )}
        <Link href="/orders"><NbButton variant="secondary" size="lg">View All Orders</NbButton></Link>
      </div>
    </div>
  );
}

export default function PaymentStatusPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-xl px-4 py-12 text-center text-sm">Loading order status...</div>}>
      <PaymentStatusContent />
    </Suspense>
  );
}
