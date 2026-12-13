'use client';

import React from 'react';
import Link from 'next/link';
import { RefreshCw } from 'lucide-react';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

export default function OrdersPage() {
  const { orders, reorderItems } = useStore();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between border-b border-[#E2E8F0] pb-4">
        <h1 className="font-display text-2xl font-black text-[#181818]">Order History</h1>
        <Link href="/dashboard" className="text-xs font-bold text-[#0C831F] hover:underline">Back to Dashboard</Link>
      </div>

      {orders.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-10 text-center space-y-3">
          <p className="font-bold text-[#181818]">No orders placed yet.</p>
          <p className="text-xs text-[#6B7280]">Add snacks or fresh canteen food and place a sandbox test order.</p>
          <Link href="/browse"><NbButton>Start Ordering</NbButton></Link>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((o) => (
            <div key={o.orderId} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
              <div className="space-y-1">
                <p className="font-display font-extrabold text-[#181818]">
                  {o.orderNumber} {o.isTestOrder && <span className="rounded bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold text-[#B45309]">SANDBOX</span>}
                </p>
                <p className="text-xs text-[#6B7280]">
                  {o.hostelLabel} · {o.items.length} item(s) · <strong className="text-[#181818]">{formatInrPaise(o.pricing.totalPayablePaise)}</strong>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-xs font-extrabold text-[#0C831F]">{o.status}</span>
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
