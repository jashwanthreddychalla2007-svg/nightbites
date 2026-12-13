'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  CheckCircle2,
  ChefHat,
  IndianRupee,
  Lock,
  ShieldAlert,
  Truck,
} from 'lucide-react';
import {
  buildOrderCaptureLedgerEntries,
  calculatePartnerCommissionSplit,
  DEFAULT_PILOT_ASSUMPTIONS,
} from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';
import { PILOT_CAMPUS } from '@/data/catalog';

type OwnerTab = 'overview' | 'orders' | 'partners' | 'inventory' | 'finance';

interface BatchRow {
  id: string;
  sku: string;
  name: string;
  batchCode: string;
  expiryDate: string;
  qtyAvailable: number;
  qtyReserved: number;
  status: 'ACTIVE' | 'QUARANTINED' | 'RECALLED';
}

export default function OwnerDashboardPage() {
  const { orders, advanceTestOrderStatus } = useStore();
  const [authorized, setAuthorized] = useState(false);
  const [staffEmail, setStaffEmail] = useState('owner@nightbite.local');
  const [mfaCode, setMfaCode] = useState('');
  const [activeTab, setActiveTab] = useState<OwnerTab>('overview');

  // Configurable Owner Settings
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [campusSuspended, setCampusSuspended] = useState(false);
  const [commissionBps, setCommissionBps] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultCommissionBps);
  const [deliveryFeePaise, setDeliveryFeePaise] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultDeliveryFeePaise);
  const [acceptingCanteen, setAcceptingCanteen] = useState(true);
  const [canteenCapacity, setCanteenCapacity] = useState(15);

  // Inventory FEFO state
  const [batches, setBatches] = useState<BatchRow[]>([
    { id: 'b1', sku: 'NB-SNK-001', name: 'Kettle Masala Crunch Chips', batchCode: 'DEMO-BATCH-001', expiryDate: '2027-06-30', qtyAvailable: 38, qtyReserved: 2, status: 'ACTIVE' },
    { id: 'b2', sku: 'NB-BEV-001', name: 'Chilled Cold Brew Coffee Can', batchCode: 'DEMO-BATCH-002', expiryDate: '2027-05-15', qtyAvailable: 36, qtyReserved: 4, status: 'ACTIVE' },
    { id: 'b3', sku: 'NB-INS-001', name: 'Hot Cup Masala Noodles', batchCode: 'DEMO-BATCH-003', expiryDate: '2027-08-01', qtyAvailable: 40, qtyReserved: 0, status: 'ACTIVE' },
  ]);
  const [grnSku, setGrnSku] = useState('NB-SNK-001');
  const [grnBatch, setGrnBatch] = useState('');
  const [grnQty, setGrnQty] = useState(25);

  // Finance settlement state
  const [settlementStatus, setSettlementStatus] = useState<'PENDING_APPROVAL' | 'APPROVED' | 'PAID'>('PENDING_APPROVAL');
  const [utr, setUtr] = useState('');

  // Compute live sandbox metrics from actual orders placed in StoreContext (no fabricated KPIs)
  const activeOrders = orders.filter((o) => o.status !== 'CANCELLED');
  const totalGmvPaise = activeOrders.reduce((s, o) => s + o.pricing.totalPayablePaise, 0);
  const totalDeliveryPaise = activeOrders.reduce((s, o) => s + o.pricing.deliveryFeePaise, 0);
  const ownedGrossPaise = activeOrders.reduce(
    (s, o) => s + o.items.filter((i) => i.fulfillmentSource === 'NIGHTBITE_STOCK').reduce((x, i) => x + i.unitPricePaise * i.quantity, 0),
    0,
  );
  const partnerGrossPaise = activeOrders.reduce(
    (s, o) => s + o.items.filter((i) => i.fulfillmentSource === 'CANTEEN_FRESH').reduce((x, i) => x + i.unitPricePaise * i.quantity, 0),
    0,
  );
  const partnerSplit = calculatePartnerCommissionSplit(partnerGrossPaise, commissionBps);

  const sampleJournal = buildOrderCaptureLedgerEntries({
    totalCapturedPaise: 46190,
    ownedStockGrossPaise: 18200,
    ownedStockGstPaise: 1950,
    partnerGrossPaise: 23800,
    partnerCommissionPaise: 2856,
    partnerNetPayablePaise: 20944,
    sec95GstPaise: 1190,
    deliveryFeePaise: 3000,
    discountPaise: 0,
    partnerId: '22222222-2222-4222-8222-222222222201',
  });

  if (!authorized) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-3xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 sm:p-8 space-y-5">
          <div className="space-y-1 text-center">
            <ShieldAlert className="mx-auto h-10 w-10 text-[var(--nb-warning)]" />
            <h1 className="font-display text-2xl font-extrabold">Owner &amp; Staff Control Center</h1>
            <p className="text-xs text-[var(--nb-text-muted)]">
              MFA (`aal2`) &amp; privileged RBAC role required on production API. Sandbox preview active for testing.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAuthorized(true);
            }}
            className="space-y-3 text-sm"
          >
            <div>
              <label htmlFor="owner-email" className="block text-xs font-bold mb-1">Staff / Owner Email</label>
              <input id="owner-email" type="email" required value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2" />
            </div>
            <div>
              <label htmlFor="owner-mfa" className="block text-xs font-bold mb-1">6-Digit Authenticator Code (Any 6 digits in Sandbox)</label>
              <input id="owner-mfa" required pattern="\d{6}" maxLength={6} placeholder="123456" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2 tracking-widest text-center font-bold" />
            </div>
            <NbButton type="submit" size="lg" className="w-full">
              <Lock className="h-4 w-4" /> Unlock Owner Console (Sandbox)
            </NbButton>
          </form>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: OwnerTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview & Config', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'orders', label: `Orders & Riders (${orders.length})`, icon: <Truck className="h-4 w-4" /> },
    { id: 'partners', label: 'Canteen Partners', icon: <ChefHat className="h-4 w-4" /> },
    { id: 'inventory', label: 'Inventory & FEFO', icon: <Boxes className="h-4 w-4" /> },
    { id: 'finance', label: 'Finance & Ledger', icon: <IndianRupee className="h-4 w-4" /> },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--nb-border)] pb-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--nb-warning)]">
            <AlertTriangle className="h-3.5 w-3.5" /> OWNER CONTROL CENTER · SANDBOX DATA LABELED
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">NIGHTBITE Operations, Inventory, Partners &amp; Finance</h1>
          <p className="text-xs text-[var(--nb-text-muted)]">
            Signed in as {staffEmail} · {PILOT_CAMPUS.campusName} · Standalone portals also available on ports 3001–3005.
          </p>
        </div>
        <NbButton size="sm" variant="secondary" onClick={() => setAuthorized(false)}>Lock Console</NbButton>
      </header>

      {/* Navigation Tabs */}
      <nav aria-label="Owner dashboard sections" className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer transition-colors ${
                active
                  ? 'bg-[var(--nb-primary)] text-[var(--nb-on-primary)]'
                  : 'border border-[var(--nb-border)] bg-[var(--nb-surface)] text-[var(--nb-text-secondary)] hover:text-[var(--nb-text)]'
              }`}
            >
              {tab.icon}
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* TAB 1: OVERVIEW & CONFIG */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 text-xs">
            <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
              <p className="text-[var(--nb-text-muted)]">Sandbox GMV</p>
              <p className="mt-1 text-xl font-black">{formatInrPaise(totalGmvPaise)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
              <p className="text-[var(--nb-text-muted)]">Owned Stock Sales</p>
              <p className="mt-1 text-xl font-black">{formatInrPaise(ownedGrossPaise)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
              <p className="text-[var(--nb-text-muted)]">Partner Commission ({(commissionBps / 100).toFixed(1)}%)</p>
              <p className="mt-1 text-xl font-black text-[var(--nb-success)]">{formatInrPaise(partnerSplit.commissionPaise)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
              <p className="text-[var(--nb-text-muted)]">Partner Payable</p>
              <p className="mt-1 text-xl font-black">{formatInrPaise(partnerSplit.partnerNetPayablePaise)}</p>
            </div>
            <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4">
              <p className="text-[var(--nb-text-muted)]">Delivery Revenue</p>
              <p className="mt-1 text-xl font-black">{formatInrPaise(totalDeliveryPaise)}</p>
            </div>
          </section>

          <section className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold">Maintenance Mode</h2>
                <p className="text-xs text-[var(--nb-text-muted)]">Temporarily blocks new customer checkouts.</p>
              </div>
              <NbButton size="sm" variant={maintenanceMode ? 'danger' : 'secondary'} onClick={() => setMaintenanceMode((v) => !v)}>
                {maintenanceMode ? 'ACTIVE (Clear)' : 'Enable'}
              </NbButton>
            </div>
            <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold">LPU BH-13 Emergency Suspension</h2>
                <p className="text-xs text-[var(--nb-text-muted)]">Pauses campus serviceability immediately.</p>
              </div>
              <NbButton size="sm" variant={campusSuspended ? 'danger' : 'secondary'} onClick={() => setCampusSuspended((v) => !v)}>
                {campusSuspended ? 'SUSPENDED' : 'Suspend Zone'}
              </NbButton>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 space-y-4">
            <h2 className="font-display text-lg font-extrabold">Configurable Pilot Rules (Not Hardcoded)</h2>
            <div className="grid gap-4 sm:grid-cols-3 text-sm">
              <div>
                <label htmlFor="own-comm" className="block text-xs font-bold mb-1">Partner Commission (bps)</label>
                <input id="own-comm" type="number" min={0} max={5000} value={commissionBps} onChange={(e) => setCommissionBps(Number(e.target.value))} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2" />
                <p className="mt-1 text-xs text-[var(--nb-text-muted)]">{(commissionBps / 100).toFixed(2)}% (Proposed 12%)</p>
              </div>
              <div>
                <label htmlFor="own-fee" className="block text-xs font-bold mb-1">Delivery Fee (paise)</label>
                <input id="own-fee" type="number" min={0} step={100} value={deliveryFeePaise} onChange={(e) => setDeliveryFeePaise(Number(e.target.value))} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2" />
                <p className="mt-1 text-xs text-[var(--nb-text-muted)]">{formatInrPaise(deliveryFeePaise)} (Proposed ₹15–₹20)</p>
              </div>
              <div className="rounded-xl bg-[var(--nb-bg)] p-3 text-xs space-y-1">
                <p className="font-bold">Operating Rules</p>
                <p className="text-[var(--nb-text-muted)]">Hours: {DEFAULT_PILOT_ASSUMPTIONS.operatingHours}</p>
                <p className="text-[var(--nb-text-muted)]">Max Canteens/Order: {DEFAULT_PILOT_ASSUMPTIONS.maxPartnersPerOrder}</p>
                <p className="text-[var(--nb-text-muted)]">Max Pickup Stops: {DEFAULT_PILOT_ASSUMPTIONS.maxPickupPoints}</p>
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: ORDERS & RIDERS */}
      {activeTab === 'orders' && (
        <section className="space-y-3">
          <h2 className="font-display text-lg font-extrabold">Order Queue &amp; Rider Dispatch</h2>
          {orders.length === 0 ? (
            <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 text-sm text-[var(--nb-text-muted)]">
              No sandbox orders placed yet. Place a test order from the Customer Storefront to inspect live dispatch, status advancement, and OTP verification here.
            </div>
          ) : (
            orders.map((o) => (
              <div key={o.orderId} className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="font-bold text-sm">{o.orderNumber} · {formatInrPaise(o.pricing.totalPayablePaise)}</p>
                  <p className="text-xs text-[var(--nb-text-muted)]">{o.hostelLabel} · {o.items.length} line item(s) · OTP: {o.handoverOtpPreview ?? 'N/A'}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-[var(--nb-accent)] px-2.5 py-1 text-xs font-bold text-[var(--nb-on-accent)]">{o.status}</span>
                  {o.status !== 'DELIVERED' && o.status !== 'CANCELLED' && (
                    <NbButton size="sm" onClick={() => advanceTestOrderStatus(o.orderId)}>Advance Stage</NbButton>
                  )}
                </div>
              </div>
            ))
          )}
        </section>
      )}

      {/* TAB 3: CANTEEN PARTNERS */}
      {activeTab === 'partners' && (
        <section className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Hostel Courtyard Kitchen (Demo Partner)</h2>
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--nb-success)]">
                <CheckCircle2 className="h-3.5 w-3.5" /> APPROVED (DEMO)
              </span>
            </div>
            <p className="text-xs text-[var(--nb-text-muted)]">FSSAI: 22126063000001 (Demo) · Commission: {(commissionBps / 100).toFixed(1)}%</p>
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs font-bold">Accepting Orders: {acceptingCanteen ? 'YES' : 'PAUSED'}</span>
              <NbButton size="sm" variant="secondary" onClick={() => setAcceptingCanteen((v) => !v)}>
                {acceptingCanteen ? 'Pause Partner' : 'Resume Partner'}
              </NbButton>
            </div>
            <div>
              <label htmlFor="cap-slider" className="block text-xs font-bold mb-1">Max Concurrent Orders: {canteenCapacity}</label>
              <input id="cap-slider" type="range" min={5} max={30} value={canteenCapacity} onChange={(e) => setCanteenCapacity(Number(e.target.value))} className="w-full" />
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: INVENTORY & FEFO */}
      {activeTab === 'inventory' && (
        <div className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!grnBatch.trim()) return;
              setBatches((prev) => [
                {
                  id: `b-${Date.now()}`,
                  sku: grnSku,
                  name: grnSku === 'NB-BEV-001' ? 'Chilled Cold Brew Coffee Can' : 'Kettle Masala Crunch Chips',
                  batchCode: grnBatch.trim().toUpperCase(),
                  expiryDate: '2027-09-30',
                  qtyAvailable: grnQty,
                  qtyReserved: 0,
                  status: 'ACTIVE',
                },
                ...prev,
              ]);
              setGrnBatch('');
            }}
            className="grid gap-3 sm:grid-cols-4 rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 text-xs items-end"
          >
            <div>
              <label htmlFor="own-grn-sku" className="block font-bold mb-1">SKU</label>
              <select id="own-grn-sku" value={grnSku} onChange={(e) => setGrnSku(e.target.value)} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2">
                <option value="NB-SNK-001">NB-SNK-001</option>
                <option value="NB-BEV-001">NB-BEV-001</option>
                <option value="NB-INS-001">NB-INS-001</option>
              </select>
            </div>
            <div>
              <label htmlFor="own-grn-batch" className="block font-bold mb-1">New Batch Code</label>
              <input id="own-grn-batch" required value={grnBatch} onChange={(e) => setGrnBatch(e.target.value)} placeholder="BATCH-2026-12" className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2" />
            </div>
            <div>
              <label htmlFor="own-grn-qty" className="block font-bold mb-1">Qty Received</label>
              <input id="own-grn-qty" type="number" min={1} max={1000} value={grnQty} onChange={(e) => setGrnQty(Number(e.target.value))} className="w-full rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2" />
            </div>
            <NbButton type="submit" size="sm">Record GRN Batch</NbButton>
          </form>

          <div className="overflow-x-auto rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--nb-border)] text-[var(--nb-text-muted)]">
                <tr><th className="p-3">SKU</th><th className="p-3">Product</th><th className="p-3">Batch</th><th className="p-3">Expiry</th><th className="p-3">Avail</th><th className="p-3">Status</th><th className="p-3">Action</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--nb-border)]">
                {batches.map((b) => (
                  <tr key={b.id}>
                    <td className="p-3 font-mono">{b.sku}</td>
                    <td className="p-3 font-bold">{b.name}</td>
                    <td className="p-3">{b.batchCode}</td>
                    <td className="p-3">{b.expiryDate}</td>
                    <td className="p-3 font-bold">{b.qtyAvailable}</td>
                    <td className="p-3 font-bold">{b.status}</td>
                    <td className="p-3">
                      <NbButton
                        size="sm"
                        variant={b.status === 'ACTIVE' ? 'danger' : 'secondary'}
                        onClick={() =>
                          setBatches((prev) =>
                            prev.map((x) => (x.id === b.id ? { ...x, status: x.status === 'ACTIVE' ? 'QUARANTINED' : 'ACTIVE' } : x)),
                          )
                        }
                      >
                        {b.status === 'ACTIVE' ? 'Quarantine' : 'Restore'}
                      </NbButton>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: FINANCE & LEDGER */}
      {activeTab === 'finance' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-bold">Weekly Partner Settlement #STL-DEMO-W50</h2>
              <p className="text-xs text-[var(--nb-text-muted)]">Status: {settlementStatus} {utr ? `· UTR: ${utr}` : ''}</p>
            </div>
            <div className="flex items-center gap-2">
              {settlementStatus === 'PENDING_APPROVAL' && (
                <NbButton size="sm" onClick={() => setSettlementStatus('APPROVED')}>Approve Payout</NbButton>
              )}
              {settlementStatus === 'APPROVED' && (
                <>
                  <input value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="Bank UTR Ref" className="rounded-lg border border-[var(--nb-border)] bg-[var(--nb-bg)] px-2.5 py-1.5 text-xs" />
                  <NbButton size="sm" onClick={() => { if (utr.trim()) setSettlementStatus('PAID'); }}>Mark Paid</NbButton>
                </>
              )}
            </div>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)]">
            <div className="p-4 border-b border-[var(--nb-border)]">
              <h3 className="font-bold text-sm">Balanced Double-Entry Journal Sample (Debits = Credits)</h3>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--nb-border)] text-[var(--nb-text-muted)]">
                <tr><th className="p-3">Account Code</th><th className="p-3">Side</th><th className="p-3">Amount</th></tr>
              </thead>
              <tbody className="divide-y divide-[var(--nb-border)]">
                {sampleJournal.map((j, idx) => (
                  <tr key={idx}>
                    <td className="p-3 font-mono">{j.accountCode}</td>
                    <td className="p-3 font-bold">{j.side}</td>
                    <td className="p-3">{formatInrPaise(j.amountPaise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
