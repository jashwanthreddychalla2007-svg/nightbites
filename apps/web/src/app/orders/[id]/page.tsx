'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { FileText, LifeBuoy, Printer, Star } from 'lucide-react';
import { canCancelOrder } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';
import { getCustomerOrderStatusMeta } from '@/lib/orderStatus';

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { orders, cancelTestOrder, getOrderInvoice, submitOrderReview } = useStore();
  const [cancelMsg, setCancelMsg] = useState<string | null>(null);
  const [invoiceData, setInvoiceData] = useState<{
    order: Record<string, unknown>;
    items: Array<Record<string, unknown>>;
    sellers: Array<Record<string, unknown>>;
    invoices: Array<Record<string, unknown>>;
  } | null>(null);
  const [showInvoiceModal, setShowInvoiceModal] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [ratedDone, setRatedDone] = useState(false);
  const [rateErr, setRateErr] = useState<string | null>(null);

  const order = orders.find((o) => o.orderId === id);

  useEffect(() => {
    if (!order) return;
    let active = true;
    void getOrderInvoice(order.orderId)
      .then((res) => {
        if (active) setInvoiceData(res);
      })
      .catch(() => { /* offline fallback uses local order record */ });
    return () => {
      active = false;
    };
  }, [order, getOrderInvoice]);

  if (!order) {
    return (
      <div className="mx-auto max-w-xl px-4 py-12 text-center space-y-3">
        <h1 className="font-display text-2xl font-black text-[#141D38]">Order Not Found</h1>
        <Link href="/orders"><NbButton>Back to Orders</NbButton></Link>
      </div>
    );
  }

  const retailItems = order.items.filter((i) => i.taxClassification === 'PACKAGED_GOODS_GST');
  const restaurantItems = order.items.filter((i) => i.taxClassification === 'ECO_SEC_9_5_RESTAURANT');
  const statusMeta = getCustomerOrderStatusMeta(order.status, order.assignedRiderName);
  const eligibleCancel = canCancelOrder(
    order.status,
    order.status === 'IN_PREPARATION' && restaurantItems.length > 0,
  );

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E5F0] pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-2xl font-black text-[#141D38]">{order.orderNumber}</h1>
            <span className={`rounded-md px-2.5 py-0.5 text-[11px] font-extrabold ${statusMeta.badgeClass}`}>
              {statusMeta.label}
            </span>
          </div>
          <p className="text-xs text-[#646E88] mt-1">
            {statusMeta.shortNote} · {order.hostelLabel} ·{' '}
            {order.paymentMethod === 'COD' ? 'Pay at Room Door (COD)' : 'Paid Online'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <NbButton size="sm" variant="secondary" onClick={() => setShowInvoiceModal((v) => !v)}>
            <FileText className="h-3.5 w-3.5" /> {showInvoiceModal ? 'Hide Tax Invoice' : 'View Invoice'}
          </NbButton>
          <NbButton size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print
          </NbButton>
          <Link href={`/support/tickets?order=${encodeURIComponent(order.orderNumber)}`}>
            <NbButton size="sm" variant="secondary"><LifeBuoy className="h-3.5 w-3.5" /> Report Issue</NbButton>
          </Link>
          <Link href={`/orders/${order.orderId}/track`}><NbButton size="sm">Track Status</NbButton></Link>
          {eligibleCancel && (
            <NbButton
              size="sm"
              variant="danger"
              onClick={async () => {
                const res = await cancelTestOrder(order.orderId, 'Customer requested cancellation');
                setCancelMsg(res.message);
              }}
            >
              Cancel Order
            </NbButton>
          )}
        </div>
      </div>

      {cancelMsg && <p className="rounded-xl border border-[#C7C3F6] bg-[#EEEDFC] p-3 text-xs font-bold text-[#4B3ED4]">{cancelMsg}</p>}
      {(order.status === 'CANCELLED' || order.status === 'FAILED_REFUNDED') && (
        <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4 text-xs text-[#DC2626] space-y-1">
          <p className="font-black uppercase tracking-wider text-[11px]">Order Cancelled</p>
          <p className="font-bold">
            {order.cancellationReason || 'This order was cancelled before delivery.'}
          </p>
        </div>
      )}

      {showInvoiceModal && (
        <section aria-label="Order Tax Invoice" className="rounded-2xl border-2 border-[#141D38] bg-white p-6 space-y-4 text-xs shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E5F0] pb-3">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#4B3ED4]">NIGHTBITE ORDER &amp; TAX SUMMARY</p>
              <h2 className="font-display text-lg font-black text-[#141D38]">Invoice · {order.orderNumber}</h2>
              <p className="text-[#646E88]">Issued: {new Date(order.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
            </div>
            <div className="text-right">
              <p className="font-extrabold text-[#141D38]">Hostel Delivery Point</p>
              <p className="text-[#475069]">{order.hostelLabel}</p>
              <p className="text-[#646E88]">Payment: {order.paymentMethod === 'COD' ? 'Pay on Delivery (COD)' : 'UPI / Online'}</p>
            </div>
          </div>

          {invoiceData && invoiceData.sellers.length > 0 && (
            <div className="rounded-xl bg-[#F8F9FC] p-3 space-y-1">
              <p className="font-extrabold text-[#141D38]">Fulfilling Seller Disclosure(s)</p>
              {invoiceData.sellers.map((s, idx) => (
                <p key={idx} className="text-[#475069]">
                  <strong>{String(s.legalName ?? s.sellerName)}</strong>
                  {s.fssaiLicenseNumber ? ` · FSSAI: ${String(s.fssaiLicenseNumber)}` : ''}
                  {s.gstin ? ` · GSTIN: ${String(s.gstin)}` : ''}
                  {s.registeredAddress ? ` · ${String(s.registeredAddress)}` : ''}
                </p>
              ))}
            </div>
          )}

          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E5F0] text-[#646E88]">
                <th className="py-1.5">Item</th>
                <th className="py-1.5">Qty</th>
                <th className="py-1.5 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3F4F6]">
              {order.items.map((i, idx) => (
                <tr key={idx}>
                  <td className="py-2 font-bold text-[#141D38]">{i.title}</td>
                  <td className="py-2">{i.quantity}</td>
                  <td className="py-2 text-right font-bold">{formatInrPaise(i.unitPricePaise * i.quantity)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="border-t border-[#E2E5F0] pt-3 space-y-1 text-right">
            <p className="text-[#475069]">Items Subtotal: <strong>{formatInrPaise(order.pricing.subtotalPaise)}</strong></p>
            {order.pricing.discountPaise > 0 && (
              <p className="text-[#15803D]">Discount ({order.couponCode ?? 'PROMO'}): <strong>−{formatInrPaise(order.pricing.discountPaise)}</strong></p>
            )}
            <p className="text-[#475069]">Delivery Charges: <strong>{formatInrPaise(order.pricing.deliveryFeePaise)}</strong></p>
            <p className="text-[#475069]">Processing Fee: <strong>{formatInrPaise(order.pricing.processingFeePaise ?? 0)}</strong></p>
            <p className="text-sm font-black text-[#141D38] pt-1">
              Grand Total (Taxes Included): {formatInrPaise(order.pricing.totalPayablePaise)}
            </p>
          </div>
        </section>
      )}

      <div className="rounded-2xl border border-[#E2E5F0] bg-white p-6 space-y-4 text-sm shadow-xs">
        <div className="flex flex-wrap justify-between gap-2 text-xs text-[#646E88] border-b border-[#F3F4F6] pb-3">
          <span>Placed: {new Date(order.createdAt).toLocaleString()}</span>
          <span>Window: {order.deliverySlot}</span>
          {order.handoverOtpPreview && <span>Handover OTP: <strong className="text-[#141D38]">{order.handoverOtpPreview}</strong></span>}
        </div>

        <h2 className="font-display font-black text-[#141D38]">Items &amp; Bill Breakdown</h2>
        <ul className="divide-y divide-[#F3F4F6]">
          {order.items.map((i, idx) => (
            <li key={`${i.variantId}-${idx}`} className="flex justify-between py-2.5">
              <div>
                <p className="font-bold text-[#141D38]">{i.quantity} × {i.title}</p>
                <p className="text-[11px] text-[#646E88]">
                  {i.taxClassification === 'ECO_SEC_9_5_RESTAURANT'
                    ? 'Fresh Canteen Partner Kitchen'
                    : 'NIGHTBITE Pantry Item'}
                </p>
              </div>
              <span className="font-extrabold text-[#141D38]">{formatInrPaise(i.unitPricePaise * i.quantity)}</span>
            </li>
          ))}
        </ul>

        <div className="space-y-1.5 border-t border-[#E2E5F0] pt-3 text-xs text-[#475069]">
          <div className="flex justify-between"><span>Pantry Snack Line Items</span><span>{retailItems.length}</span></div>
          <div className="flex justify-between"><span>Fresh Canteen Line Items</span><span>{restaurantItems.length}</span></div>
          {order.couponCode && (
            <div className="flex justify-between text-[#15803D] font-bold">
              <span>Coupon ({order.couponCode})</span><span>−{formatInrPaise(order.pricing.discountPaise)}</span>
            </div>
          )}
          <div className="flex justify-between"><span>Delivery Charges</span><span>{formatInrPaise(order.pricing.deliveryFeePaise)}</span></div>
          <div className="flex justify-between"><span>Processing Fee</span><span>{formatInrPaise(order.pricing.processingFeePaise ?? 0)}</span></div>
        </div>

        <div className="flex justify-between font-black border-t border-[#E2E5F0] pt-3 text-base text-[#141D38]">
          <span>{order.paymentMethod === 'COD' ? 'Total Payable (COD)' : 'Total Paid Online'}</span>
          <span>{formatInrPaise(order.pricing.totalPayablePaise)}</span>
        </div>
      </div>

      {order.status === 'DELIVERED' && (
        <section className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-5 space-y-3 text-xs print:hidden">
          <h2 className="font-display text-sm font-black text-[#141D38]">Rate Items &amp; Delivery</h2>
          {ratedDone ? (
            <p className="font-bold text-[#15803D]">Verified review saved ({rating} ★). Thank you!</p>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setRateErr(null);
                try {
                  await submitOrderReview(order.orderId, rating, comment);
                  setRatedDone(true);
                } catch (err) {
                  setRateErr(err instanceof Error ? err.message : 'Could not submit rating.');
                }
              }}
              className="space-y-2.5"
            >
              <div className="flex items-center gap-1.5">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    onClick={() => setRating(star)}
                    className={`rounded-lg border p-1.5 cursor-pointer ${
                      rating >= star ? 'border-[#F9BA3E] bg-[#FEF3C7] text-[#B45309]' : 'border-[#E2E5F0] bg-white text-[#9CA3AF]'
                    }`}
                  >
                    <Star className={`h-4 w-4 ${rating >= star ? 'fill-[#F59E0B] text-[#F59E0B]' : ''}`} />
                  </button>
                ))}
                <span className="ml-1 font-bold text-[#141D38]">{rating} / 5</span>
              </div>
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Share quick feedback..."
                className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2"
              />
              {rateErr && <p className="text-[#DC2626] font-bold">{rateErr}</p>}
              <NbButton type="submit" size="sm">Submit Rating</NbButton>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
