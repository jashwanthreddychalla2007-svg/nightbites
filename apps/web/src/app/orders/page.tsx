'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { formatHostelRoomAddress, formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';
import { getCustomerOrderStatusMeta } from '@/lib/orderStatus';

export default function OrdersPage() {
  const { orders, hostels, reorderItems } = useStore();
  const [hostelFilter, setHostelFilter] = useState<string>('ALL');

  const filteredOrders = hostelFilter === 'ALL' ? orders : orders.filter((o) => o.hostelCode === hostelFilter);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2E5F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-black text-[#141D38]">Order History</h1>
          <p className="text-xs text-[#646E88]">Grouped across hostels &amp; blocks with snacks/canteen stream indicators.</p>
        </div>
        <Link href="/dashboard" className="text-xs font-bold text-[#4B3ED4] hover:underline">Back to Dashboard</Link>
      </div>

      {orders.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setHostelFilter('ALL')}
            className={`rounded-lg px-3 py-1.5 cursor-pointer ${hostelFilter === 'ALL' ? 'bg-[#141D38] text-white' : 'bg-[#F4F5FA] text-[#475069]'}`}
          >
            All Hostels ({orders.length})
          </button>
          {hostels.map((h) => {
            const cnt = orders.filter((o) => o.hostelCode === h.hostelCode).length;
            if (cnt === 0) return null;
            return (
              <button
                key={h.hostelId}
                type="button"
                onClick={() => setHostelFilter(h.hostelCode)}
                className={`rounded-lg px-3 py-1.5 cursor-pointer ${hostelFilter === h.hostelCode ? 'bg-[#141D38] text-white' : 'bg-[#F4F5FA] text-[#475069]'}`}
              >
                {h.hostelCode} ({cnt})
              </button>
            );
          })}
        </div>
      )}

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-10 text-center space-y-3">
          <p className="font-bold text-[#141D38]">No orders yet.</p>
          <p className="text-xs text-[#646E88]">Order from Our Snacks or Campus Canteen to track live room deliveries here.</p>
          <div className="flex justify-center gap-2">
            <Link href="/snacks"><NbButton>Our Snacks</NbButton></Link>
            <Link href="/fresh-meals"><NbButton variant="accent">Campus Canteen</NbButton></Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((o) => {
            const statusMeta = getCustomerOrderStatusMeta(o.status, o.assignedRiderName);
            return (
              <div key={o.orderId} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-display font-extrabold text-[#141D38]">{o.orderNumber}</p>
                    <span className="rounded bg-[#EEEDFC] border border-[#C7C3F6] px-2 py-0.5 text-[10px] font-extrabold text-[#4B3ED4]">
                      {formatHostelRoomAddress(o)}
                    </span>
                    <span className="rounded bg-[#F4F5FA] px-2 py-0.5 text-[10px] font-bold text-[#475069]">
                      {o.paymentMethod === 'COD' ? 'COD' : 'Paid Online'}
                    </span>
                    {o.assignedRiderName && o.status !== 'CANCELLED' && (
                      <span className="rounded bg-[#F0FDF4] border border-[#BBF7D0] px-2 py-0.5 text-[10px] font-extrabold text-[#15803D]">
                        Runner: {o.assignedRiderName}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#646E88]">
                    {o.hasSnacks ? 'Our Snacks' : ''}{o.hasSnacks && o.hasCanteenFresh ? ' + ' : ''}{o.hasCanteenFresh ? 'Campus Canteen' : ''} · {o.items.length} item(s) ·{' '}
                    <strong className="text-[#141D38]">{formatInrPaise(o.pricing.totalPayablePaise)}</strong>
                  </p>
                  <p className="text-[11px] font-semibold text-[#475069]">
                    {o.status === 'CANCELLED' && o.cancellationReason ? `Reason: ${o.cancellationReason}` : statusMeta.shortNote}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-lg px-2.5 py-1 text-xs font-extrabold ${statusMeta.badgeClass}`}>{statusMeta.label}</span>
                  <NbButton size="sm" variant="secondary" onClick={() => reorderItems(o.items)}>
                    <RefreshCw className="h-3.5 w-3.5" /> Reorder
                  </NbButton>
                  <Link href={`/orders/${o.orderId}/track`}><NbButton size="sm">Track</NbButton></Link>
                  <Link href={`/orders/${o.orderId}`}><NbButton size="sm" variant="secondary">Details</NbButton></Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
