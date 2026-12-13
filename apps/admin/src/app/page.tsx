'use client';

import React, { useState } from 'react';
import { DEFAULT_PILOT_ASSUMPTIONS } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';

interface AdminSkuRow {
  id: string;
  sku: string;
  name: string;
  pricePaise: number;
  stock: number;
  active: boolean;
}

export default function SuperAdminPage() {
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [campusSuspended, setCampusSuspended] = useState(false);
  const [commissionBps, setCommissionBps] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultCommissionBps);
  const [deliveryFeePaise, setDeliveryFeePaise] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultDeliveryFeePaise);
  const [trigramFlag, setTrigramFlag] = useState(true);
  const [sandboxFlag, setSandboxFlag] = useState(true);
  const [skus, setSkus] = useState<AdminSkuRow[]>([
    { id: '1', sku: 'NB-SNK-001', name: 'Kettle Masala Crunch Chips (Demo)', pricePaise: 4500, stock: 40, active: true },
    { id: '2', sku: 'NB-BEV-001', name: 'Chilled Cold Brew Coffee Can (Demo)', pricePaise: 7900, stock: 40, active: true },
    { id: '3', sku: 'CT-MEL-001', name: 'Paneer Tikka Grilled Wrap (Canteen)', pricePaise: 11900, stock: 15, active: true },
  ]);
  const [newSku, setNewSku] = useState('NB-SNK-201');
  const [newName, setNewName] = useState('');
  const [newPriceRupees, setNewPriceRupees] = useState('45');

  return (
    <main className="mx-auto max-w-6xl px-4 py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
        <div>
          <span className="inline-flex rounded bg-[#F8CB46] px-2 py-0.5 text-[10px] font-black text-[#181818]">
            SUPER ADMIN CONTROL CENTER · MFA REQUIRED · DEMO DATA LABELED
          </span>
          <h1 className="text-2xl font-black text-[#181818] mt-1">NIGHTBITE Governance, Catalogue &amp; Operations</h1>
        </div>
        <span className="inline-flex items-center rounded-lg bg-[#DCFCE7] px-3 py-1 text-xs font-extrabold text-[#0C831F]">
          Admin Operations
        </span>
      </header>

      {/* Product Add & Remove Control */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold text-[#181818]">Catalogue &amp; SKU Administration</h2>
          <span className="text-xs font-bold text-[#6B7280]">{skus.length} Active SKUs</span>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            setSkus((prev) => [
              {
                id: String(Date.now()),
                sku: newSku.trim().toUpperCase(),
                name: newName.trim(),
                pricePaise: Math.max(100, Math.round(Number(newPriceRupees) * 100)),
                stock: 25,
                active: true,
              },
              ...prev,
            ]);
            setNewName('');
          }}
          className="grid gap-3 sm:grid-cols-4 text-xs items-end"
        >
          <div>
            <label htmlFor="sa-sku" className="block font-bold mb-1">SKU</label>
            <input id="sa-sku" required value={newSku} onChange={(e) => setNewSku(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono" />
          </div>
          <div>
            <label htmlFor="sa-name" className="block font-bold mb-1">Product Title</label>
            <input id="sa-name" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Add campus SKU..." className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
          </div>
          <div>
            <label htmlFor="sa-price" className="block font-bold mb-1">Selling Price (₹)</label>
            <input id="sa-price" type="number" min="1" value={newPriceRupees} onChange={(e) => setNewPriceRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
          </div>
          <NbButton type="submit" size="sm">+ Add Product</NbButton>
        </form>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#6B7280]">
              <tr><th className="p-3">SKU</th><th className="p-3">Title</th><th className="p-3">Price</th><th className="p-3">Stock</th><th className="p-3">Actions</th></tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {skus.map((s) => (
                <tr key={s.id}>
                  <td className="p-3 font-mono font-bold">{s.sku}</td>
                  <td className="p-3 font-bold text-[#181818]">{s.name}</td>
                  <td className="p-3 font-extrabold text-[#0C831F]">{formatInrPaise(s.pricePaise)}</td>
                  <td className="p-3">{s.stock}</td>
                  <td className="p-3 flex gap-2">
                    <NbButton size="sm" variant="secondary" onClick={() => setSkus((p) => p.map((x) => (x.id === s.id ? { ...x, active: !x.active } : x)))}>
                      {s.active ? 'Pause' : 'Resume'}
                    </NbButton>
                    <NbButton size="sm" variant="danger" onClick={() => setSkus((p) => p.filter((x) => x.id !== s.id))}>
                      Delete
                    </NbButton>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Emergency Controls */}
      <section className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex items-center justify-between shadow-xs">
          <div>
            <h2 className="font-bold text-[#181818]">Maintenance Mode</h2>
            <p className="text-xs text-[#6B7280]">Blocks new checkout requests platform-wide.</p>
          </div>
          <NbButton size="sm" variant={maintenanceMode ? 'danger' : 'secondary'} onClick={() => setMaintenanceMode((v) => !v)}>
            {maintenanceMode ? 'ACTIVE (Clear)' : 'Enable Maintenance'}
          </NbButton>
        </div>
        <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex items-center justify-between shadow-xs">
          <div>
            <h2 className="font-bold text-[#181818]">LPU Campus Emergency Suspension</h2>
            <p className="text-xs text-[#6B7280]">Immediately suspends LPU-MAIN &amp; BH13 serviceability.</p>
          </div>
          <NbButton size="sm" variant={campusSuspended ? 'danger' : 'secondary'} onClick={() => setCampusSuspended((v) => !v)}>
            {campusSuspended ? 'SUSPENDED' : 'Suspend Campus'}
          </NbButton>
        </div>
      </section>

      {/* Configurable Business Planning Assumptions */}
      <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xs">
        <h2 className="text-lg font-extrabold text-[#181818]">Configurable Business Rules (Planning Assumptions — Not Hardcoded)</h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div>
            <label htmlFor="cfg-comm" className="block text-xs font-bold mb-1">Partner Commission (bps)</label>
            <input id="cfg-comm" type="number" min={0} max={5000} value={commissionBps} onChange={(e) => setCommissionBps(Number(e.target.value))} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
            <p className="mt-1 text-xs text-[#6B7280]">{(commissionBps / 100).toFixed(2)}% (Proposed 12%)</p>
          </div>
          <div>
            <label htmlFor="cfg-fee" className="block text-xs font-bold mb-1">Delivery Fee (paise)</label>
            <input id="cfg-fee" type="number" min={0} step={100} value={deliveryFeePaise} onChange={(e) => setDeliveryFeePaise(Number(e.target.value))} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
            <p className="mt-1 text-xs text-[#6B7280]">{formatInrPaise(deliveryFeePaise)} (Proposed ₹15–₹20)</p>
          </div>
          <div className="rounded-xl bg-[#F4F6FB] p-3 text-xs space-y-2">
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
          <div className="rounded-xl bg-[#F4F6FB] p-3 text-xs">
            <p className="font-bold">Pilot Schedule</p>
            <p className="mt-1 text-[#6B7280]">{DEFAULT_PILOT_ASSUMPTIONS.operatingHours}</p>
            <p className="text-[#6B7280]">Max Partners/Order: {DEFAULT_PILOT_ASSUMPTIONS.maxPartnersPerOrder}</p>
            <p className="text-[#6B7280]">University Permission: PROPOSED_PENDING</p>
          </div>
        </div>
      </section>
    </main>
  );
}
