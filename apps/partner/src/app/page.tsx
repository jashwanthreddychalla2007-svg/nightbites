'use client';

import React, { useState } from 'react';
import { calculatePartnerCommissionSplit } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import type { ThemeMode } from '@nightbite/domain-types';

interface PartnerOrder {
  id: string;
  orderNumber: string;
  itemsSummary: string;
  grossPaise: number;
  status: 'PENDING' | 'PACKING_OR_PREPARING' | 'READY_FOR_PICKUP' | 'REJECTED';
}

export default function PartnerPortalPage() {
  const [acceptingOrders, setAcceptingOrders] = useState(true);
  const [capacityMax, setCapacityMax] = useState(15);
  const [menuAvailability, setMenuAvailability] = useState({
    wrap: true,
    maggi: true,
  });
  const [orders, setOrders] = useState<PartnerOrder[]>([
    { id: 'fg-1', orderNumber: 'NB-DEMO-101', itemsSummary: '2× Paneer Tikka Grilled Wrap', grossPaise: 23800, status: 'PENDING' },
    { id: 'fg-2', orderNumber: 'NB-DEMO-102', itemsSummary: '1× Double Cheese Masala Maggi', grossPaise: 9900, status: 'PACKING_OR_PREPARING' },
  ]);

  const activeCount = orders.filter((o) => o.status === 'PENDING' || o.status === 'PACKING_OR_PREPARING').length;
  const autoPaused = !acceptingOrders || activeCount >= capacityMax;

  const updateOrder = (id: string, next: PartnerOrder['status']) => {
    setOrders((prev) => prev.map((o) => (o.id === id ? { ...o, status: next } : o)));
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--nb-border)] pb-4">
        <div>
          <span className="text-xs font-bold text-[var(--nb-primary)]">CANTEEN PARTNER PORTAL · SYNTHETIC DEMO DATA</span>
          <h1 className="text-2xl font-extrabold">Hostel Courtyard Kitchen (Demo)</h1>
          <p className="text-xs text-[var(--nb-text-muted)]">FSSAI: 22126063000001 (Demo) · Default Proposed Commission: 12% (Configurable)</p>
        </div>
        <span className="inline-flex items-center rounded-lg bg-[#FFF7ED] border border-[#FDBA74] px-2.5 py-1 text-[11px] font-bold text-[#C2410C]">
          Partner Live Portal
        </span>
      </header>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
          <p className="text-xs text-[var(--nb-text-muted)]">Order Intake Status</p>
          <p className="mt-1 text-lg font-extrabold">{autoPaused ? 'PAUSED / AT CAPACITY' : 'ACCEPTING ORDERS'}</p>
          <NbButton size="sm" variant="secondary" className="mt-2" onClick={() => setAcceptingOrders((v) => !v)}>
            {acceptingOrders ? 'Pause Kitchen' : 'Resume Kitchen'}
          </NbButton>
        </div>
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
          <p className="text-xs text-[var(--nb-text-muted)]">Active / Max Concurrent Capacity</p>
          <p className="mt-1 text-lg font-extrabold">{activeCount} / {capacityMax}</p>
          <input type="range" min={5} max={30} value={capacityMax} onChange={(e) => setCapacityMax(Number(e.target.value))} aria-label="Max concurrent orders" className="mt-2 w-full" />
        </div>
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
          <p className="text-xs text-[var(--nb-text-muted)]">Weekly Settlement Cycle</p>
          <p className="mt-1 text-lg font-extrabold">Weekly (12% Configurable)</p>
          <p className="text-xs text-[var(--nb-text-muted)]">Tenant-isolated to Partner #2222</p>
        </div>
      </section>

      <section className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 space-y-2 text-xs">
        <h2 className="text-sm font-extrabold">Menu Item Availability</h2>
        <div className="flex flex-wrap gap-3">
          <NbButton size="sm" variant={menuAvailability.wrap ? 'primary' : 'secondary'} onClick={() => setMenuAvailability((m) => ({ ...m, wrap: !m.wrap }))}>
            Paneer Tikka Wrap: {menuAvailability.wrap ? 'IN STOCK' : 'PAUSED'}
          </NbButton>
          <NbButton size="sm" variant={menuAvailability.maggi ? 'primary' : 'secondary'} onClick={() => setMenuAvailability((m) => ({ ...m, maggi: !m.maggi }))}>
            Cheese Masala Maggi: {menuAvailability.maggi ? 'IN STOCK' : 'PAUSED'}
          </NbButton>
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-extrabold">Incoming Paid Orders</h2>
        {orders.map((o) => {
          const split = calculatePartnerCommissionSplit(o.grossPaise, 1200);
          return (
            <div key={o.id} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
              <div>
                <p className="font-bold">{o.orderNumber} · {o.itemsSummary}</p>
                <p className="text-xs text-[var(--nb-text-muted)]">
                  Gross: {formatInrPaise(split.grossPartnerPaise)} · Commission (12%): {formatInrPaise(split.commissionPaise)} · Net Payout: {formatInrPaise(split.partnerNetPayablePaise)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-[var(--nb-accent)] px-2.5 py-1 text-xs font-bold text-[var(--nb-on-accent)]">{o.status}</span>
                {o.status === 'PENDING' && (
                  <>
                    <NbButton size="sm" onClick={() => updateOrder(o.id, 'PACKING_OR_PREPARING')}>Accept &amp; Prep</NbButton>
                    <NbButton size="sm" variant="danger" onClick={() => updateOrder(o.id, 'REJECTED')}>Reject</NbButton>
                  </>
                )}
                {o.status === 'PACKING_OR_PREPARING' && (
                  <NbButton size="sm" onClick={() => updateOrder(o.id, 'READY_FOR_PICKUP')}>Mark Ready for Pickup</NbButton>
                )}
              </div>
            </div>
          );
        })}
      </section>
    </main>
  );
}
