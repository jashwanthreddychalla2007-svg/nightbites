'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

export default function OrdersPage() {
  const { orders, hostels, reorderItems } = useStore();
  const [hostelFilter, setHostelFilter] = useState<string>('ALL');

  const filteredOrders = hostelFilter === 'ALL' ? orders : orders.filter((o) => o.hostelCode === hostelFilter);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5E7EB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-black text-[#111827]">Order History</h1>
          <p className="text-xs text-[#6B7280]">Grouped across hostels &amp; blocks with snacks/canteen stream indicators.</p>
        </div>
        <Link href="/dashboard" className="text-xs font-bold text-[#C2410C] hover:underline">Back to Dashboard</Link>
      </div>

      {orders.length > 0 && (
        <div className="flex flex-wrap gap-1.5 text-xs font-bold">
          <button
            type="button"
            onClick={() => setHostelFilter('ALL')}
            className={`rounded-lg px-3 py-1.5 cursor-pointer ${hostelFilter === 'ALL' ? 'bg-[#111827] text-white' : 'bg-[#F7F8FA] text-[#4B5563]'}`}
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
                className={`rounded-lg px-3 py-1.5 cursor-pointer ${hostelFilter === h.hostelCode ? 'bg-[#111827] text-white' : 'bg-[#F7F8FA] text-[#4B5563]'}`}
              >
                {h.hostelCode} ({cnt})
              </button>
            );
          })}
        </div>
      )}

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC] p-10 text-center space-y-3">
          <p className="font-bold text-[#111827]">No orders yet.</p>
          <p className="text-xs text-[#6B7280]">Order from Our Snacks or Campus Canteen to track live room deliveries here.</p>
          <div className="flex justify-center gap-2">
            <Link href="/snacks"><NbButton>Our Snacks</NbButton></Link>
            <Link href="/fresh-meals"><NbButton variant="accent">Campus Canteen</NbButton></Link>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((o) => (
            <div key={o.orderId} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-display font-extrabold text-[#111827]">{o.orderNumber}</p>
                  <span className="rounded bg-[#FFF7ED] border border-[#FDBA74] px-2 py-0.5 text-[10px] font-extrabold text-[#C2410C]">
                    {o.hostelCode} · Blk {o.blockCode} · Rm {o.roomNumber}
                  </span>
                  <span className="rounded bg-[#F7F8FA] px-2 py-0.5 text-[10px] font-bold text-[#4B5563]">
                    {o.paymentMethod === 'COD' ? 'COD' : 'Paid Online'}
                  </span>
                </div>
                <p className="text-xs text-[#6B7280]">
                  {o.hasSnacks ? 'Our Snacks' : ''}{o.hasSnacks && o.hasCanteenFresh ? ' + ' : ''}{o.hasCanteenFresh ? 'Campus Canteen' : ''} · {o.items.length} item(s) ·{' '}
                  <strong className="text-[#111827]">{formatInrPaise(o.pricing.totalPayablePaise)}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-[#F0FDF4] px-2.5 py-1 text-xs font-extrabold text-[#15803D]">{o.status}</span>
                <NbButton size="sm" variant="secondary" onClick={() => reorderItems(o.items)}>
                  <RefreshCw className="h-3.5 w-3.5" /> Reorder
                </NbButton>
                <Link href={`/orders/${o.orderId}/track`}><NbButton size="sm">Track</NbButton></Link>
                <Link href={`/orders/${o.orderId}`}><NbButton size="sm" variant="secondary">Details</NbButton></Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
