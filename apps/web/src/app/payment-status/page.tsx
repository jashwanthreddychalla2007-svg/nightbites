'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AlertCircle, Banknote, CheckCircle2, RefreshCw } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

function PaymentStatusContent() {
  const params = useSearchParams();
  const orderId = params.get('orderId');
  const gatewayPendingParam = params.get('gatewayPending') === '1';
  const { orders, createPaymentIntent, verifyPaymentSignature, switchOrderToCod, syncStore } = useStore();
  const order = orders.find((o) => o.orderId === orderId);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const isPaymentPending = order?.status === 'PAYMENT_PENDING' || (gatewayPendingParam && order?.paymentMethod === 'UPI_ONLINE');

  const handleRetryOnline = async () => {
    if (!orderId || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      const intent = await createPaymentIntent(orderId);
      if (!intent.configured || !intent.providerOrderId || !intent.keyId) {
        setFeedback(
          intent.message ??
            'Online UPI merchant gateway is not active yet. You can safely switch this order to Pay on Room Delivery (COD) below.',
        );
        return;
      }
      const RazorpayCtor = (window as unknown as {
        Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
      }).Razorpay;
      if (!RazorpayCtor) {
        setFeedback('Payment popup blocked or unavailable. Please switch to Pay on Delivery (COD) or refresh and retry.');
        return;
      }
      const rzp = new RazorpayCtor({
        key: intent.keyId,
        amount: intent.amountPaise,
        currency: intent.currency,
        name: 'NIGHTBITE',
        description: `Order ${intent.orderNumber}`,
        order_id: intent.providerOrderId,
        handler: async (resp: {
          razorpay_order_id?: string;
          razorpay_payment_id?: string;
          razorpay_signature?: string;
        }) => {
          await verifyPaymentSignature({
            orderId,
            razorpayOrderId: String(resp.razorpay_order_id ?? intent.providerOrderId),
            razorpayPaymentId: String(resp.razorpay_payment_id ?? ''),
            razorpaySignature: String(resp.razorpay_signature ?? ''),
          });
          await syncStore();
          setFeedback('Payment verified and order confirmed!');
        },
        theme: { color: '#4B3ED4' },
      });
      rzp.open();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to initiate online payment.');
    } finally {
      setBusy(false);
    }
  };

  const handleSwitchCod = async () => {
    if (!orderId || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await switchOrderToCod(orderId);
      setFeedback('Switched to Pay on Room Delivery (COD). Your order is now confirmed for dispatch!');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Could not switch payment method.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl px-4 py-14 text-center space-y-5">
      {isPaymentPending ? (
        <AlertCircle className="mx-auto h-14 w-14 text-[#D97706]" />
      ) : (
        <CheckCircle2 className="mx-auto h-14 w-14 text-[#15803D]" />
      )}

      <h1 className="font-display text-2xl sm:text-3xl font-black text-[#141D38]">
        {isPaymentPending ? 'Awaiting Online Payment Confirmation' : 'Order Confirmed'}
      </h1>

      <p className="text-sm text-[#475069]">
        {order
          ? isPaymentPending
            ? `Order ${order.orderNumber} (${formatInrPaise(order.pricing.totalPayablePaise)}) is saved for ${order.hostelLabel}. Complete online payment or switch to Pay on Room Delivery.`
            : `Order ${order.orderNumber} (${order.paymentMethod === 'COD' ? 'Pay at Room Door' : 'Paid Online'}) is confirmed for ${order.hostelLabel}.`
          : 'Your order has been placed and queued for dispatch.'}
      </p>

      {feedback && (
        <div role="status" className="rounded-2xl border border-[#C7C3F6] bg-[#EEEDFC] p-3.5 text-xs font-bold text-[#141D38]">
          {feedback}
        </div>
      )}

      {isPaymentPending && orderId && (
        <div className="rounded-2xl border border-[#FDE68A] bg-[#FFFBEB] p-5 space-y-3 text-xs">
          <p className="font-extrabold text-[#92400E]">
            Payment Recovery — Avoid duplicate orders by retrying or switching to COD
          </p>
          <div className="flex flex-wrap justify-center gap-2.5">
            <NbButton size="sm" onClick={() => void handleRetryOnline()} disabled={busy}>
              <RefreshCw className="h-3.5 w-3.5" /> Retry Online UPI
            </NbButton>
            <NbButton size="sm" variant="accent" onClick={() => void handleSwitchCod()} disabled={busy}>
              <Banknote className="h-3.5 w-3.5" /> Switch to Pay on Delivery (COD)
            </NbButton>
          </div>
        </div>
      )}

      {order?.handoverOtpPreview && !isPaymentPending && (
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
