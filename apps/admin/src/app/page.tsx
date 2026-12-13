'use client';

import React, { useState } from 'react';
import { DEFAULT_PILOT_ASSUMPTIONS } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import type { ThemeMode } from '@nightbite/domain-types';

export default function SuperAdminPage() {
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [campusSuspended, setCampusSuspended] = useState(false);
  const [commissionBps, setCommissionBps] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultCommissionBps);
  const [deliveryFeePaise, setDeliveryFeePaise] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultDeliveryFeePaise);
  const [trigramFlag, setTrigramFlag] = useState(true);
  const [sandboxFlag, setSandboxFlag] = useState(true);

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--nb-border)] pb-4">
        <div>
          <span className="text-xs font-bold text-[var(--nb-warning)]">SUPER ADMIN CONTROL CENTER · MFA REQUIRED · DEMO DATA LABELED</span>
          <h1 className="text-2xl font-extrabold">NIGHTBITE Governance, Analytics &amp; Configuration</h1>
        </div>
        <span className="inline-flex items-center rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-bold text-[#0C831F]">
          Admin Operations
        </span>
      </header>

      {/* Business Analytics Overview (Synthetic Demo Labeled) */}
      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4"><p className="text-[var(--nb-text-muted)]">Orders / Day (Demo)</p><p className="mt-1 text-xl font-extrabold">0 Live · 12 Sandbox</p></div>
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4"><p className="text-[var(--nb-text-muted)]">Target AOV (Config)</p><p className="mt-1 text-xl font-extrabold">{formatInrPaise(DEFAULT_PILOT_ASSUMPTIONS.targetAovPaise)}</p></div>
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4"><p className="text-[var(--nb-text-muted)]">On-Time Handover SLA</p><p className="mt-1 text-xl font-extrabold">15–28 mins</p></div>
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4"><p className="text-[var(--nb-text-muted)]">Grievance 48h Ack Rate</p><p className="mt-1 text-xl font-extrabold">100% (Target)</p></div>
      </section>

      {/* Emergency Controls */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 flex items-center justify-between">
          <div>
            <h2 className="font-bold">Maintenance Mode</h2>
            <p className="text-xs text-[var(--nb-text-muted)]">Blocks new checkout requests platform-wide.</p>
          </div>
          <NbButton size="sm" variant={maintenanceMode ? 'danger' : 'secondary'} onClick={() => setMaintenanceMode((v) => !v)}>
            {maintenanceMode ? 'ACTIVE (Click to Clear)' : 'Enable Maintenance'}
          </NbButton>
        </div>
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 flex items-center justify-between">
          <div>
            <h2 className="font-bold">LPU Campus Emergency Suspension</h2>
            <p className="text-xs text-[var(--nb-text-muted)]">Immediately suspends LPU-MAIN &amp; BH13 serviceability.</p>
          </div>
          <NbButton size="sm" variant={campusSuspended ? 'danger' : 'secondary'} onClick={() => setCampusSuspended((v) => !v)}>
            {campusSuspended ? 'SUSPENDED' : 'Suspend Campus'}
          </NbButton>
        </div>
      </section>

      {/* Configurable Business Planning Assumptions */}
      <section className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 space-y-4">
        <h2 className="text-lg font-extrabold">Configurable Business Rules (Planning Assumptions — Not Hardcoded)</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div>
            <label htmlFor="cfg-comm" className="block text-xs font-bold mb-1">Partner Commission (bps)</label>
            <input id="cfg-comm" type="number" min={0} max={5000} value={commissionBps} onChange={(e) => setCommissionBps(Number(e.target.value))} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2" />
            <p className="mt-1 text-xs text-[var(--nb-text-muted)]">{(commissionBps / 100).toFixed(2)}% (Proposed 12%)</p>
          </div>
          <div>
            <label htmlFor="cfg-fee" className="block text-xs font-bold mb-1">Delivery Fee (paise)</label>
            <input id="cfg-fee" type="number" min={0} step={100} value={deliveryFeePaise} onChange={(e) => setDeliveryFeePaise(Number(e.target.value))} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2" />
            <p className="mt-1 text-xs text-[var(--nb-text-muted)]">{formatInrPaise(deliveryFeePaise)} (Proposed ₹15–₹20)</p>
          </div>
          <div className="rounded-xl bg-[var(--nb-bg)] p-3 text-xs space-y-2">
            <p className="font-bold">Feature Flags</p>
            <label className="flex items-center justify-between cursor-pointer">
              <span>search.trigram_enabled</span>
              <input type="checkbox" checked={trigramFlag} onChange={(e) => setTrigramFlag(e.target.checked)} />
            </label>
            <label className="flex items-center justify-between cursor-pointer">
              <span>checkout.sandbox_mode</span>
              <input type="checkbox" checked={sandboxFlag} onChange={(e) => setSandboxFlag(e.target.checked)} />
            </label>
          </div>
          <div className="rounded-xl bg-[var(--nb-bg)] p-3 text-xs">
            <p className="font-bold">Pilot Schedule</p>
            <p className="mt-1 text-[var(--nb-text-muted)]">{DEFAULT_PILOT_ASSUMPTIONS.operatingHours}</p>
            <p className="text-[var(--nb-text-muted)]">Max Partners/Order: {DEFAULT_PILOT_ASSUMPTIONS.maxPartnersPerOrder}</p>
            <p className="text-[var(--nb-text-muted)]">University Permission: PROPOSED_PENDING</p>
          </div>
        </div>
      </section>
    </main>
  );
}
