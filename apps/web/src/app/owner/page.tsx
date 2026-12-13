'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Boxes,
  Building2,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  IndianRupee,
  LifeBuoy,
  Lock,
  PackagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldAlert,
  Store,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  buildOrderCaptureLedgerEntries,
  calculatePartnerCommissionSplit,
  DEFAULT_PILOT_ASSUMPTIONS,
} from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import type { DietaryType, FulfillmentSource } from '@nightbite/domain-types';
import { useStore } from '@/components/StoreContext';
import { CATEGORIES, PILOT_CAMPUS } from '@/data/catalog';

type OwnerTab = 'products' | 'hostels' | 'orders' | 'overview' | 'partners' | 'inventory' | 'support' | 'finance';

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

const IMAGE_PRESETS = [
  { label: 'Chips Pack', url: '/images/products/chips.svg' },
  { label: 'Corn Puffs', url: '/images/products/puffs.svg' },
  { label: 'Cold Brew Can', url: '/images/products/coldbrew.svg' },
  { label: 'Soft Drink', url: '/images/products/drink.svg' },
  { label: 'Cup Noodles', url: '/images/products/noodles.svg' },
  { label: 'Cheese Maggi', url: '/images/products/maggi.svg' },
  { label: 'Chocolate Bar', url: '/images/products/chocolate.svg' },
  { label: 'Cookies Pack', url: '/images/products/cookies.svg' },
  { label: 'Grilled Wrap', url: '/images/products/wrap.svg' },
  { label: 'Study Combo', url: '/images/products/combo.svg' },
];

export default function OwnerDashboardPage() {
  const {
    catalog,
    addCatalogProduct,
    updateCatalogProduct,
    removeCatalogProduct,
    resetCatalogToDefault,
    hostels,
    addHostel,
    updateHostel,
    removeHostel,
    addHostelBlock,
    toggleHostelBlock,
    removeHostelBlock,
    storeConfig,
    updateStoreConfig,
    adminAuditEvents,
    orders,
    advanceTestOrderStatus,
    supportTickets,
    updateSupportTicketStatus,
  } = useStore();

  const [authorized, setAuthorized] = useState(false);
  const [staffEmail, setStaffEmail] = useState('owner@nightbite.local');
  const [mfaCode, setMfaCode] = useState('123456');
  const [activeTab, setActiveTab] = useState<OwnerTab>('hostels');

  // Product Manager state
  const [showAddForm, setShowAddForm] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productFilter, setProductFilter] = useState<'ALL' | 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH' | 'LOW_STOCK'>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPriceRupees, setEditPriceRupees] = useState('');
  const [editStockQty, setEditStockQty] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // New Product form
  const [newSku, setNewSku] = useState('NB-SNK-109');
  const [newName, setNewName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState<string>(CATEGORIES[0].slug);
  const [newSource, setNewSource] = useState<FulfillmentSource>('NIGHTBITE_STOCK');
  const [newDiet, setNewDiet] = useState<DietaryType>('VEG');
  const [newPriceRupees, setNewPriceRupees] = useState('40');
  const [newMrpRupees, setNewMrpRupees] = useState('50');
  const [newPackQty, setNewPackQty] = useState('1 Pack (75g)');
  const [newWeightVal, setNewWeightVal] = useState('75');
  const [newWeightUnit, setNewWeightUnit] = useState<'g' | 'kg' | 'ml' | 'l' | 'pcs'>('g');
  const [newPrepMins, setNewPrepMins] = useState('12');
  const [newStockQty, setNewStockQty] = useState('30');
  const [newImageUrl, setNewImageUrl] = useState('/images/products/chips.svg');
  const [newIngredients, setNewIngredients] = useState('Potatoes, Edible Vegetable Oil, Natural Spice Seasoning, Salt');

  // Hostel & Blocks Manager state
  const [showAddHostelForm, setShowAddHostelForm] = useState(false);
  const [newHostelCode, setNewHostelCode] = useState('BH-15');
  const [newHostelName, setNewHostelName] = useState('');
  const [newHostelBlocks, setNewHostelBlocks] = useState('A, B, C, D');
  const [newHostelFeeRupees, setNewHostelFeeRupees] = useState('15');
  const [newHostelMinOrderRupees, setNewHostelMinOrderRupees] = useState('79');
  const [newRoomDelivery, setNewRoomDelivery] = useState(true);
  const [hostelFormError, setHostelFormError] = useState<string | null>(null);
  const [blockDraftByHostel, setBlockDraftByHostel] = useState<Record<string, string>>({});

  // Orders Section Filter
  const [selectedHostelTab, setSelectedHostelTab] = useState<string>('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');

  // Inventory FEFO state
  const [batches, setBatches] = useState<BatchRow[]>([
    { id: 'b1', sku: 'NB-SNK-001', name: 'Kettle Masala Crunch Chips', batchCode: 'BATCH-001', expiryDate: '2027-06-30', qtyAvailable: 38, qtyReserved: 2, status: 'ACTIVE' },
    { id: 'b2', sku: 'NB-BEV-001', name: 'Chilled Cold Brew Coffee Can', batchCode: 'BATCH-002', expiryDate: '2027-05-15', qtyAvailable: 36, qtyReserved: 4, status: 'ACTIVE' },
    { id: 'b3', sku: 'NB-INS-001', name: 'Hot Cup Masala Noodles', batchCode: 'BATCH-003', expiryDate: '2027-08-01', qtyAvailable: 40, qtyReserved: 0, status: 'ACTIVE' },
  ]);
  const [grnSku, setGrnSku] = useState('NB-SNK-001');
  const [grnBatch, setGrnBatch] = useState('');
  const [grnQty, setGrnQty] = useState(25);

  const [settlementStatus, setSettlementStatus] = useState<'PENDING_APPROVAL' | 'APPROVED' | 'PAID'>('PENDING_APPROVAL');
  const [utr, setUtr] = useState('');

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return catalog.filter((p) => {
      if (productFilter === 'NIGHTBITE_STOCK' && p.fulfillmentSource !== 'NIGHTBITE_STOCK') return false;
      if (productFilter === 'CANTEEN_FRESH' && p.fulfillmentSource !== 'CANTEEN_FRESH') return false;
      if (productFilter === 'LOW_STOCK' && (p.availableQty === null || p.availableQty > 5)) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q) && !p.categoryName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [catalog, productSearch, productFilter]);

  const lowStockCount = catalog.filter((p) => p.availableQty !== null && p.availableQty <= 5).length;
  const totalBlocksCount = hostels.reduce((s, h) => s + (h.blocks?.length ?? 0), 0);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (selectedHostelTab !== 'ALL' && o.hostelCode !== selectedHostelTab) return false;
      if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
      return true;
    });
  }, [orders, selectedHostelTab, orderStatusFilter]);

  // Group visible orders cleanly by Hostel Code
  const ordersByHostel = useMemo(() => {
    const groups = new Map<string, typeof filteredOrders>();
    for (const o of filteredOrders) {
      const code = o.hostelCode || 'UNASSIGNED';
      const arr = groups.get(code) ?? [];
      arr.push(o);
      groups.set(code, arr);
    }
    return Array.from(groups.entries());
  }, [filteredOrders]);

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
  const partnerSplit = calculatePartnerCommissionSplit(partnerGrossPaise, storeConfig.commissionBps);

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
      <div className="mx-auto max-w-md px-4 py-14">
        <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 sm:p-8 space-y-5 shadow-sm">
          <div className="space-y-1.5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111827]">
              <ShieldAlert className="h-6 w-6 text-[#FB923C]" />
            </div>
            <h1 className="font-display text-2xl font-black text-[#111827] pt-1">NIGHTBITE Admin Console</h1>
            <p className="text-xs text-[#6B7280]">
              Manage Hostels &amp; Blocks, Products, Hostel-Grouped Orders, Kitchens &amp; Settlements.
            </p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setAuthorized(true);
            }}
            className="space-y-3.5 text-sm"
          >
            <div>
              <label htmlFor="owner-email" className="block text-xs font-bold text-[#111827] mb-1">Admin / Operator Email</label>
              <input id="owner-email" type="email" required value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5" />
            </div>
            <div>
              <label htmlFor="owner-mfa" className="block text-xs font-bold text-[#111827] mb-1">6-Digit Operator Passcode</label>
              <input id="owner-mfa" required pattern="\d{6}" maxLength={6} placeholder="123456" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 tracking-widest text-center font-black" />
            </div>
            <NbButton type="submit" size="lg" className="w-full">
              <Lock className="h-4 w-4 text-[#FB923C]" /> Unlock Operations Console
            </NbButton>
          </form>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: OwnerTab; label: string; icon: React.ReactNode }> = [
    { id: 'hostels', label: `Hostels & Blocks (${hostels.length})`, icon: <Building2 className="h-4 w-4" /> },
    { id: 'orders', label: `Orders by Hostel (${orders.length})`, icon: <Truck className="h-4 w-4" /> },
    { id: 'products', label: `Products & Stock (${catalog.length})`, icon: <PackagePlus className="h-4 w-4" /> },
    { id: 'overview', label: 'Analytics & Config', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'partners', label: 'Canteen Kitchens', icon: <ChefHat className="h-4 w-4" /> },
    { id: 'inventory', label: 'FEFO Batches', icon: <Boxes className="h-4 w-4" /> },
    { id: 'support', label: `Support Tickets (${supportTickets.length})`, icon: <LifeBuoy className="h-4 w-4" /> },
    { id: 'finance', label: 'Finance & Audit', icon: <IndianRupee className="h-4 w-4" /> },
    { id: 'inventory', label: 'FEFO Batches', icon: <Boxes className="h-4 w-4" /> },
    { id: 'finance', label: 'Finance & Audit', icon: <IndianRupee className="h-4 w-4" /> },
  ];

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const pricePaise = Math.round(Number(newPriceRupees) * 100);
    const mrpPaise = Math.round(Number(newMrpRupees) * 100);
    if (!Number.isFinite(pricePaise) || pricePaise <= 0 || !Number.isFinite(mrpPaise) || mrpPaise <= 0) {
      setFormError('Enter valid positive ₹ Selling Price and MRP.');
      return;
    }
    const res = addCatalogProduct({
      sku: newSku,
      name: newName,
      categorySlug: newCatSlug,
      fulfillmentSource: newSource,
      dietaryType: newDiet,
      packQuantity: newPackQty,
      netWeightValue: Math.max(1, Number(newWeightVal) || 100),
      netWeightUnit: newWeightUnit,
      mrpPaise,
      sellingPricePaise: pricePaise,
      prepTimeMinutes: Number(newPrepMins) || 12,
      availableQty: Number(newStockQty) || 0,
      imageUrl: newImageUrl,
      ingredientsText: newIngredients,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Could not add product.');
      return;
    }
    setNewName('');
    setNewSku(`NB-SKU-${Math.floor(200 + Math.random() * 799)}`);
    setShowAddForm(false);
  };

  const handleCreateHostel = (e: React.FormEvent) => {
    e.preventDefault();
    setHostelFormError(null);
    const res = addHostel({
      hostelCode: newHostelCode,
      hostelName: newHostelName,
      blocks: newHostelBlocks.split(',').map((s) => s.trim()).filter(Boolean),
      deliveryFeePaise: Math.max(0, Math.round(Number(newHostelFeeRupees) * 100)),
      minOrderPaise: Math.max(0, Math.round(Number(newHostelMinOrderRupees) * 100)),
      estimatedMinutesMin: 12,
      estimatedMinutesMax: 22,
      roomDeliveryAuthorized: newRoomDelivery,
    });
    if (!res.ok) {
      setHostelFormError(res.error ?? 'Could not add hostel.');
      return;
    }
    setNewHostelName('');
    setNewHostelCode(`BH-${Math.floor(16 + Math.random() * 20)}`);
    setShowAddHostelForm(false);
  };

  return (
    <div className="bg-[#FAFAFC] min-h-[calc(100vh-140px)]">
      <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#111827] px-2 py-0.5 text-[10px] font-black text-white">
                OPERATIONS BACKEND
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-[#FFF7ED] border border-[#FDBA74] px-2 py-0.5 text-[10px] font-extrabold text-[#C2410C]">
                {hostels.length} HOSTELS · {totalBlocksCount} BLOCKS · {catalog.length} SKUs
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-black text-[#111827] mt-1">
              NIGHTBITE Command Center
            </h1>
            <p className="text-xs text-[#6B7280]">
              Signed in as <strong className="text-[#111827]">{staffEmail}</strong> · {PILOT_CAMPUS.campusName}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/snacks"><NbButton size="sm" variant="secondary"><Store className="h-3.5 w-3.5" /> View Snacks</NbButton></Link>
            <Link href="/fresh-meals"><NbButton size="sm" variant="secondary"><ChefHat className="h-3.5 w-3.5" /> View Canteen</NbButton></Link>
            <NbButton size="sm" variant="secondary" onClick={() => setAuthorized(false)}>
              <Lock className="h-3.5 w-3.5" /> Lock
            </NbButton>
          </div>
        </header>

        <div className="grid gap-6 lg:grid-cols-12 items-start">
          <aside className="lg:col-span-3 space-y-2 rounded-2xl border border-[#E5E7EB] bg-white p-3 shadow-xs lg:sticky lg:top-24">
            <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#6B7280]">
              Admin Modules
            </p>
            <nav aria-label="Owner backend modules" className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 gap-1.5">
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold text-left transition-colors cursor-pointer ${
                      active ? 'bg-[#111827] text-white shadow-xs' : 'text-[#4B5563] hover:bg-[#F7F8FA] hover:text-[#111827]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>

          <div className="lg:col-span-9 space-y-5">
            {/* TAB: HOSTELS & BLOCKS MANAGEMENT */}
            {activeTab === 'hostels' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
                  <div>
                    <h2 className="font-display text-lg font-black text-[#111827]">Hostels &amp; Block Management</h2>
                    <p className="text-xs text-[#6B7280]">
                      Add hostels, manage blocks, toggle room-door delivery, and pause/open delivery zones live across customer login &amp; checkout.
                    </p>
                  </div>
                  <NbButton size="sm" variant="accent" onClick={() => setShowAddHostelForm((v) => !v)}>
                    <Plus className="h-4 w-4" /> {showAddHostelForm ? 'Close Form' : 'Add New Hostel'}
                  </NbButton>
                </div>

                {showAddHostelForm && (
                  <form onSubmit={handleCreateHostel} className="rounded-2xl border border-[#FDBA74] bg-white p-5 space-y-4 shadow-sm text-xs">
                    <h3 className="font-display text-base font-black text-[#111827]">Add Campus Hostel &amp; Initial Blocks</h3>
                    {hostelFormError && (
                      <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 font-bold text-[#DC2626]">
                        {hostelFormError}
                      </div>
                    )}
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label htmlFor="adm-hcode" className="block font-bold mb-1">Hostel Code *</label>
                        <input id="adm-hcode" required value={newHostelCode} onChange={(e) => setNewHostelCode(e.target.value)} placeholder="e.g. BH-15 or GH-02" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 font-bold uppercase" />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="adm-hname" className="block font-bold mb-1">Full Hostel Name *</label>
                        <input id="adm-hname" required value={newHostelName} onChange={(e) => setNewHostelName(e.target.value)} placeholder="e.g. Boys Hostel 15" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
                      </div>
                      <div className="sm:col-span-2">
                        <label htmlFor="adm-hblocks" className="block font-bold mb-1">Blocks (comma-separated) *</label>
                        <input id="adm-hblocks" required value={newHostelBlocks} onChange={(e) => setNewHostelBlocks(e.target.value)} placeholder="A, B, C, D" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 font-bold uppercase" />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label htmlFor="adm-hfee" className="block font-bold mb-1">Delivery (₹)</label>
                          <input id="adm-hfee" type="number" min="0" value={newHostelFeeRupees} onChange={(e) => setNewHostelFeeRupees(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
                        </div>
                        <div>
                          <label htmlFor="adm-hmin" className="block font-bold mb-1">Min Order (₹)</label>
                          <input id="adm-hmin" type="number" min="0" value={newHostelMinOrderRupees} onChange={(e) => setNewHostelMinOrderRupees(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
                        </div>
                      </div>
                    </div>
                    <label className="flex items-center gap-2 font-bold cursor-pointer">
                      <input type="checkbox" checked={newRoomDelivery} onChange={(e) => setNewRoomDelivery(e.target.checked)} className="h-4 w-4" />
                      <span>Enable direct Hostel Room-Door Delivery</span>
                    </label>
                    <div className="flex justify-end gap-2">
                      <NbButton type="button" size="sm" variant="secondary" onClick={() => setShowAddHostelForm(false)}>Cancel</NbButton>
                      <NbButton type="submit" size="sm"><Plus className="h-4 w-4" /> Save Hostel &amp; Activate</NbButton>
                    </div>
                  </form>
                )}

                <div className="grid gap-4 sm:grid-cols-2">
                  {hostels.map((h) => {
                    const orderCount = orders.filter((o) => o.hostelCode === h.hostelCode).length;
                    const draftBlk = blockDraftByHostel[h.hostelId] ?? '';
                    return (
                      <div key={h.hostelId} className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-4 shadow-xs">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="rounded-md bg-[#111827] px-2 py-0.5 text-xs font-black text-white">{h.hostelCode}</span>
                              <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                                h.isServiceable !== false ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#FEF2F2] text-[#DC2626]'
                              }`}>
                                {h.isServiceable !== false ? 'SERVICEABLE' : 'PAUSED'}
                              </span>
                            </div>
                            <h3 className="font-display font-extrabold text-base text-[#111827] mt-1">{h.hostelName}</h3>
                            <p className="text-[11px] text-[#6B7280]">
                              Fee: {formatInrPaise(h.deliveryFeePaise)} · Min: {formatInrPaise(h.minOrderPaise)} · {orderCount} orders placed
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeHostel(h.hostelId)}
                            aria-label={`Remove ${h.hostelCode}`}
                            className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#DC2626] hover:bg-[#DC2626] hover:text-white cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex flex-wrap gap-2 text-xs">
                          <NbButton
                            size="sm"
                            variant={h.isServiceable !== false ? 'secondary' : 'primary'}
                            onClick={() => updateHostel(h.hostelId, { isServiceable: h.isServiceable === false })}
                          >
                            {h.isServiceable !== false ? 'Pause Hostel' : 'Enable Hostel'}
                          </NbButton>
                          <NbButton
                            size="sm"
                            variant="secondary"
                            onClick={() => updateHostel(h.hostelId, { roomDeliveryAuthorized: !h.roomDeliveryAuthorized })}
                          >
                            {h.roomDeliveryAuthorized ? 'Room Delivery: ON' : 'Room Delivery: OFF (Gate)'}
                          </NbButton>
                        </div>

                        {/* Block Management */}
                        <div className="pt-3 border-t border-[#F3F4F6] space-y-2.5 text-xs">
                          <p className="font-bold text-[#111827]">Manage Blocks ({(h.blocks ?? []).length})</p>
                          <div className="flex flex-wrap gap-1.5">
                            {(h.blocks ?? []).map((b) => (
                              <div
                                key={b.code}
                                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-bold ${
                                  b.isActive ? 'border-[#E5E7EB] bg-[#F7F8FA] text-[#111827]' : 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => toggleHostelBlock(h.hostelId, b.code)}
                                  className="cursor-pointer"
                                  title={b.isActive ? 'Click to pause block' : 'Click to resume block'}
                                >
                                  {b.name} {b.isActive ? '' : '(Paused)'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => removeHostelBlock(h.hostelId, b.code)}
                                  aria-label={`Remove block ${b.code}`}
                                  className="text-[#9CA3AF] hover:text-[#DC2626] cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>

                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const res = addHostelBlock(h.hostelId, draftBlk);
                              if (res.ok) setBlockDraftByHostel((prev) => ({ ...prev, [h.hostelId]: '' }));
                            }}
                            className="flex gap-2"
                          >
                            <input
                              value={draftBlk}
                              onChange={(e) => setBlockDraftByHostel((prev) => ({ ...prev, [h.hostelId]: e.target.value }))}
                              placeholder="New block code (e.g. E)"
                              maxLength={12}
                              className="flex-1 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] px-2.5 py-1.5 text-xs font-bold uppercase"
                            />
                            <NbButton type="submit" size="sm">+ Block</NbButton>
                          </form>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB: ORDERS GROUPED BY HOSTEL */}
            {activeTab === 'orders' && (
              <section className="space-y-4">
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 space-y-3 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-black text-[#111827]">Orders Separated by Hostel &amp; Block</h2>
                    <span className="text-xs font-bold text-[#6B7280]">{filteredOrders.length} orders shown</span>
                  </div>

                  {/* Separate Hostel Filter Strip */}
                  <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setSelectedHostelTab('ALL')}
                      className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                        selectedHostelTab === 'ALL' ? 'bg-[#111827] text-white' : 'bg-[#F7F8FA] text-[#4B5563]'
                      }`}
                    >
                      All Hostels ({orders.length})
                    </button>
                    {hostels.map((h) => {
                      const cnt = orders.filter((o) => o.hostelCode === h.hostelCode).length;
                      return (
                        <button
                          key={h.hostelId}
                          type="button"
                          onClick={() => setSelectedHostelTab(h.hostelCode)}
                          className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                            selectedHostelTab === h.hostelCode ? 'bg-[#C2410C] text-white' : 'bg-[#FFF7ED] text-[#C2410C]'
                          }`}
                        >
                          {h.hostelCode} ({cnt})
                        </button>
                      );
                    })}
                  </div>

                  {/* Status Filter */}
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-bold pt-1 border-t border-[#F3F4F6]">
                    {['ALL', 'CONFIRMED', 'IN_PREPARATION', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderStatusFilter(st)}
                        className={`rounded-md px-2.5 py-1 cursor-pointer ${
                          orderStatusFilter === st ? 'bg-[#111827] text-white' : 'bg-[#F7F8FA] text-[#4B5563]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {ordersByHostel.length === 0 ? (
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center text-sm text-[#6B7280] shadow-xs">
                    No orders match this hostel/status filter yet. Orders placed by students will automatically group here by Hostel &amp; Block!
                  </div>
                ) : (
                  <div className="space-y-5">
                    {ordersByHostel.map(([hostelCode, hostelOrders]) => {
                      // Compute runner block batch counts for efficient single-trip delivery
                      const blockCounts = hostelOrders.reduce<Record<string, number>>((acc, o) => {
                        if (o.status !== 'DELIVERED' && o.status !== 'CANCELLED') {
                          acc[o.blockCode] = (acc[o.blockCode] ?? 0) + 1;
                        }
                        return acc;
                      }, {});
                      return (
                        <div key={hostelCode} className="rounded-2xl border border-[#E5E7EB] bg-white overflow-hidden shadow-xs">
                          <div className="flex flex-wrap items-center justify-between gap-2 bg-[#FAFAFC] border-b border-[#E5E7EB] px-5 py-3">
                            <div className="flex items-center gap-2">
                              <span className="rounded-md bg-[#111827] px-2.5 py-1 text-xs font-black text-white">
                                {hostelCode}
                              </span>
                              <span className="font-display font-extrabold text-sm text-[#111827]">
                                {hostelOrders[0]?.hostelName ?? hostelCode} · {hostelOrders.length} Order(s)
                              </span>
                            </div>
                            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
                              {Object.entries(blockCounts).map(([blk, count]) => (
                                <span key={blk} className="rounded-md bg-[#FFF7ED] border border-[#FDBA74] px-2 py-0.5 text-[#C2410C]">
                                  Batch Block {blk}: {count} active
                                </span>
                              ))}
                            </div>
                          </div>

                          <div className="divide-y divide-[#F3F4F6]">
                            {hostelOrders.map((o) => {
                              const snackItems = o.items.filter((i) => i.fulfillmentSource === 'NIGHTBITE_STOCK');
                              const canteenItems = o.items.filter((i) => i.fulfillmentSource === 'CANTEEN_FRESH');
                              return (
                                <div key={o.orderId} className="p-5 flex flex-wrap items-start justify-between gap-4">
                                  <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-extrabold text-sm text-[#111827]">{o.orderNumber}</span>
                                      <span className="rounded bg-[#111827] px-2 py-0.5 text-[11px] font-extrabold text-white">
                                        Block {o.blockCode} · Room {o.roomNumber}
                                      </span>
                                      <span className="rounded bg-[#F7F8FA] px-2 py-0.5 text-[11px] font-bold text-[#4B5563]">
                                        {o.paymentMethod === 'COD' ? `Collect ${formatInrPaise(o.pricing.totalPayablePaise)} (COD)` : `Paid ${formatInrPaise(o.pricing.totalPayablePaise)}`}
                                      </span>
                                    </div>
                                    <p className="text-xs text-[#6B7280]">
                                      Resident: <strong className="text-[#111827]">{o.customerName}</strong> ({o.customerContact}) · {o.deliverySlot} · OTP: <strong className="text-[#C2410C]">{o.handoverOtpPreview}</strong>
                                    </p>
                                    {snackItems.length > 0 && (
                                      <p className="text-xs text-[#111827]">
                                        <span className="rounded bg-[#F0FDF4] px-1.5 py-0.5 text-[10px] font-extrabold text-[#15803D] mr-1.5">OUR SNACKS</span>
                                        {snackItems.map((i) => `${i.quantity}× ${i.title}`).join(', ')}
                                      </p>
                                    )}
                                    {canteenItems.length > 0 && (
                                      <p className="text-xs text-[#111827]">
                                        <span className="rounded bg-[#FFF7ED] px-1.5 py-0.5 text-[10px] font-extrabold text-[#C2410C] mr-1.5">CANTEEN KITCHEN</span>
                                        {canteenItems.map((i) => `${i.quantity}× ${i.title}`).join(', ')}
                                      </p>
                                    )}
                                  </div>

                                  <div className="flex items-center gap-2">
                                    <span className="rounded-lg bg-[#F0FDF4] px-2.5 py-1 text-xs font-extrabold text-[#15803D]">{o.status}</span>
                                    {o.status !== 'DELIVERED' && o.status !== 'CANCELLED' && (
                                      <NbButton size="sm" onClick={() => advanceTestOrderStatus(o.orderId)}>Advance Stage →</NbButton>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            )}

            {/* TAB: PRODUCTS & STOCK */}
            {activeTab === 'products' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
                  <div>
                    <h2 className="font-display text-lg font-black text-[#111827]">Catalogue &amp; SKU Manager</h2>
                    <p className="text-xs text-[#6B7280]">Add, reprice, restock, pause, or delete Snacks &amp; Canteen items live.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <NbButton size="sm" variant="secondary" onClick={resetCatalogToDefault}>
                      <RotateCcw className="h-3.5 w-3.5" /> Restore Defaults
                    </NbButton>
                    <NbButton size="sm" variant="accent" onClick={() => setShowAddForm((v) => !v)}>
                      <Plus className="h-4 w-4" /> {showAddForm ? 'Close Form' : 'Add New Product'}
                    </NbButton>
                  </div>
                </div>

                {showAddForm && (
                  <form onSubmit={handleCreateProduct} className="rounded-2xl border border-[#FDBA74] bg-white p-5 space-y-4 shadow-sm text-xs">
                    <h3 className="font-display text-base font-black text-[#111827]">Publish New Product</h3>
                    {formError && <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 font-bold text-[#DC2626]">{formError}</div>}
                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-sku">SKU Code *</label>
                        <input id="adm-sku" required value={newSku} onChange={(e) => setNewSku(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 font-mono uppercase" />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-bold mb-1" htmlFor="adm-name">Product Title *</label>
                        <input id="adm-name" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Classic Salted Potato Chips 75g" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-cat">Category *</label>
                        <select id="adm-cat" value={newCatSlug} onChange={(e) => setNewCatSlug(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2">
                          {CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-source">Storefront Stream *</label>
                        <select id="adm-source" value={newSource} onChange={(e) => setNewSource(e.target.value as FulfillmentSource)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2">
                          <option value="NIGHTBITE_STOCK">Our Snacks (NIGHTBITE Stock)</option>
                          <option value="CANTEEN_FRESH">Order from Canteen (Cooked Fresh)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-diet">Diet</label>
                        <select id="adm-diet" value={newDiet} onChange={(e) => setNewDiet(e.target.value as DietaryType)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2">
                          <option value="VEG">VEG</option><option value="VEGAN">VEGAN</option><option value="EGG">EGG</option><option value="NON_VEG">NON_VEG</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-price">Selling Price (₹) *</label>
                        <input id="adm-price" type="number" min="1" step="0.5" required value={newPriceRupees} onChange={(e) => setNewPriceRupees(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 font-bold" />
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-mrp">MRP (₹) *</label>
                        <input id="adm-mrp" type="number" min="1" step="0.5" required value={newMrpRupees} onChange={(e) => setNewMrpRupees(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-stock">{newSource === 'CANTEEN_FRESH' ? 'Prep Mins' : 'Stock Qty'}</label>
                        {newSource === 'CANTEEN_FRESH' ? (
                          <input id="adm-stock" type="number" min="5" max="60" value={newPrepMins} onChange={(e) => setNewPrepMins(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
                        ) : (
                          <input id="adm-stock" type="number" min="0" max="5000" value={newStockQty} onChange={(e) => setNewStockQty(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
                        )}
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-pack">Pack Size</label>
                        <input id="adm-pack" required value={newPackQty} onChange={(e) => setNewPackQty(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1"><label className="block font-bold mb-1" htmlFor="adm-wt">Net Wt</label><input id="adm-wt" type="number" min="1" value={newWeightVal} onChange={(e) => setNewWeightVal(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /></div>
                        <div className="w-20"><label className="block font-bold mb-1" htmlFor="adm-unit">Unit</label><select id="adm-unit" value={newWeightUnit} onChange={(e) => setNewWeightUnit(e.target.value as typeof newWeightUnit)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-2 py-2"><option value="g">g</option><option value="ml">ml</option><option value="pcs">pcs</option><option value="kg">kg</option><option value="l">l</option></select></div>
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-img">Artwork</label>
                        <select id="adm-img" value={newImageUrl} onChange={(e) => setNewImageUrl(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2">
                          {IMAGE_PRESETS.map((p) => <option key={p.url} value={p.url}>{p.label}</option>)}
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block font-bold mb-1" htmlFor="adm-ing">Ingredients / Allergens *</label>
                        <input id="adm-ing" required value={newIngredients} onChange={(e) => setNewIngredients(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <NbButton type="button" variant="secondary" size="sm" onClick={() => setShowAddForm(false)}>Cancel</NbButton>
                      <NbButton type="submit" size="sm"><Plus className="h-4 w-4" /> Publish Product</NbButton>
                    </div>
                  </form>
                )}

                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 text-xs shadow-xs">
                  <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2">
                    <Search className="h-4 w-4 text-[#6B7280]" />
                    <input type="search" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search SKU, product name, or category..." aria-label="Filter admin products" className="w-full bg-transparent focus:outline-none" />
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-bold">
                    {([
                      { id: 'ALL', label: 'All SKUs' },
                      { id: 'NIGHTBITE_STOCK', label: 'Our Snacks' },
                      { id: 'CANTEEN_FRESH', label: 'Canteen' },
                      { id: 'LOW_STOCK', label: `Low Stock (${lowStockCount})` },
                    ] as const).map((f) => (
                      <button key={f.id} type="button" onClick={() => setProductFilter(f.id)} className={`rounded-lg px-3 py-1.5 cursor-pointer ${productFilter === f.id ? 'bg-[#111827] text-white' : 'bg-[#F7F8FA] text-[#4B5563]'}`}>{f.label}</button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E7EB] bg-[#FAFAFC] text-[#6B7280]">
                      <tr><th className="p-3.5">Product</th><th className="p-3.5">SKU / Stream</th><th className="p-3.5">Price / MRP</th><th className="p-3.5">Stock</th><th className="p-3.5">Status</th><th className="p-3.5 text-right">Actions</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#F3F4F6]">
                      {filteredProducts.map((p) => {
                        const isEditing = editingId === p.id;
                        const isConfirmingDel = confirmDeleteId === p.id;
                        return (
                          <tr key={p.id} className="hover:bg-[#FAFAFC]">
                            <td className="p-3.5">
                              <div className="flex items-center gap-3">
                                <img src={p.imageUrl} alt={p.name} className="h-10 w-10 rounded-lg bg-[#F7F8FA] p-1 object-contain shrink-0" />
                                <div>
                                  <Link href={`/products/${p.slug}`} className="font-extrabold text-[#111827] hover:text-[#C2410C]">{p.name}</Link>
                                  <p className="text-[11px] text-[#6B7280]">{p.disclosure.packQuantity}</p>
                                </div>
                              </div>
                            </td>
                            <td className="p-3.5">
                              <span className="font-mono font-bold text-[#111827]">{p.sku}</span>
                              <p className="text-[11px] text-[#6B7280]">{p.fulfillmentSource === 'CANTEEN_FRESH' ? 'Campus Canteen' : 'Our Snacks'}</p>
                            </td>
                            <td className="p-3.5">
                              {isEditing ? (
                                <input type="number" min="1" value={editPriceRupees} onChange={(e) => setEditPriceRupees(e.target.value)} className="w-20 rounded-lg border border-[#C2410C] px-2 py-1 font-bold" />
                              ) : (
                                <>
                                  <span className="font-black text-[#111827]">{formatInrPaise(p.disclosure.sellingPricePaise)}</span>
                                  <p className="text-[11px] text-[#6B7280] line-through">{formatInrPaise(p.disclosure.mrpPaise)}</p>
                                </>
                              )}
                            </td>
                            <td className="p-3.5">
                              {isEditing && p.availableQty !== null ? (
                                <input type="number" min="0" value={editStockQty} onChange={(e) => setEditStockQty(e.target.value)} className="w-16 rounded-lg border border-[#C2410C] px-2 py-1 font-bold" />
                              ) : p.availableQty === null ? (
                                <span className="font-bold text-[#C2410C]">Cooked Fresh</span>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <span className={`font-black ${p.availableQty <= 5 ? 'text-[#DC2626]' : 'text-[#111827]'}`}>{p.availableQty}</span>
                                  <button type="button" onClick={() => updateCatalogProduct(p.id, { availableQty: (p.availableQty ?? 0) + 10 })} className="rounded border border-[#E5E7EB] bg-[#F7F8FA] px-1.5 py-0.5 text-[10px] font-bold cursor-pointer">+10</button>
                                </div>
                              )}
                            </td>
                            <td className="p-3.5">
                              <button type="button" onClick={() => updateCatalogProduct(p.id, { inStock: !p.inStock })} className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold cursor-pointer ${p.inStock ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#FEF2F2] text-[#DC2626]'}`}>
                                {p.inStock ? 'LIVE' : 'PAUSED'}
                              </button>
                            </td>
                            <td className="p-3.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {isEditing ? (
                                  <>
                                    <NbButton size="sm" onClick={() => {
                                      const nextPaise = Math.round(Number(editPriceRupees) * 100);
                                      updateCatalogProduct(p.id, {
                                        sellingPricePaise: nextPaise > 0 ? nextPaise : p.disclosure.sellingPricePaise,
                                        mrpPaise: Math.max(p.disclosure.mrpPaise, nextPaise),
                                        availableQty: p.availableQty === null ? null : Math.max(0, Number(editStockQty) || 0),
                                      });
                                      setEditingId(null);
                                    }}>Save</NbButton>
                                    <NbButton size="sm" variant="secondary" onClick={() => setEditingId(null)}>Cancel</NbButton>
                                  </>
                                ) : (
                                  <button type="button" onClick={() => { setEditingId(p.id); setEditPriceRupees(String(p.disclosure.sellingPricePaise / 100)); setEditStockQty(String(p.availableQty ?? 0)); }} className="rounded-lg border border-[#E5E7EB] p-1.5 text-[#4B5563] cursor-pointer" aria-label={`Edit ${p.name}`}><Pencil className="h-3.5 w-3.5" /></button>
                                )}
                                {isConfirmingDel ? (
                                  <NbButton size="sm" variant="danger" onClick={() => { removeCatalogProduct(p.id); setConfirmDeleteId(null); }}>Confirm Delete</NbButton>
                                ) : (
                                  <button type="button" onClick={() => setConfirmDeleteId(p.id)} className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#DC2626] cursor-pointer" aria-label={`Remove ${p.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: OVERVIEW */}
            {activeTab === 'overview' && (
              <div className="space-y-5">
                <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 text-xs">
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs"><p className="text-[#6B7280] font-semibold">Gross Order Volume</p><p className="mt-1 text-xl font-black text-[#111827]">{formatInrPaise(totalGmvPaise)}</p></div>
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs"><p className="text-[#6B7280] font-semibold">Our Snacks Sales</p><p className="mt-1 text-xl font-black text-[#111827]">{formatInrPaise(ownedGrossPaise)}</p></div>
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs"><p className="text-[#6B7280] font-semibold">Canteen Comm ({(storeConfig.commissionBps / 100).toFixed(1)}%)</p><p className="mt-1 text-xl font-black text-[#15803D]">{formatInrPaise(partnerSplit.commissionPaise)}</p></div>
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs"><p className="text-[#6B7280] font-semibold">Partner Payable</p><p className="mt-1 text-xl font-black text-[#111827]">{formatInrPaise(partnerSplit.partnerNetPayablePaise)}</p></div>
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs"><p className="text-[#6B7280] font-semibold">Delivery Fees</p><p className="mt-1 text-xl font-black text-[#111827]">{formatInrPaise(totalDeliveryPaise)}</p></div>
                </section>

                <section className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 flex items-center justify-between gap-3 shadow-xs">
                    <div><h2 className="font-bold text-[#111827]">Store Maintenance Mode</h2><p className="text-xs text-[#6B7280]">Immediately pauses customer checkouts.</p></div>
                    <NbButton size="sm" variant={storeConfig.maintenanceMode ? 'danger' : 'secondary'} onClick={() => updateStoreConfig({ maintenanceMode: !storeConfig.maintenanceMode }, staffEmail)}>{storeConfig.maintenanceMode ? 'ACTIVE (Clear)' : 'Enable'}</NbButton>
                  </div>
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 flex items-center justify-between gap-3 shadow-xs">
                    <div><h2 className="font-bold text-[#111827]">Campus Emergency Suspension</h2><p className="text-xs text-[#6B7280]">Temporarily closes all hostel deliveries.</p></div>
                    <NbButton size="sm" variant={storeConfig.campusSuspended ? 'danger' : 'secondary'} onClick={() => updateStoreConfig({ campusSuspended: !storeConfig.campusSuspended }, staffEmail)}>{storeConfig.campusSuspended ? 'SUSPENDED (Resume)' : 'Suspend Campus'}</NbButton>
                  </div>
                </section>

                <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4 shadow-xs">
                  <h2 className="font-display text-lg font-black text-[#111827]">Storewide Configuration</h2>
                  <div className="grid gap-4 sm:grid-cols-3 text-sm">
                    <div><label htmlFor="own-comm" className="block text-xs font-bold mb-1">Partner Commission (bps)</label><input id="own-comm" type="number" min={0} max={5000} value={storeConfig.commissionBps} onChange={(e) => updateStoreConfig({ commissionBps: Number(e.target.value) }, staffEmail)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /><p className="mt-1 text-xs text-[#6B7280]">{(storeConfig.commissionBps / 100).toFixed(2)}%</p></div>
                    <div><label htmlFor="own-fee" className="block text-xs font-bold mb-1">Fallback Delivery Fee (paise)</label><input id="own-fee" type="number" min={0} step={100} value={storeConfig.deliveryFeePaise} onChange={(e) => updateStoreConfig({ deliveryFeePaise: Number(e.target.value) }, staffEmail)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /><p className="mt-1 text-xs text-[#6B7280]">{formatInrPaise(storeConfig.deliveryFeePaise)}</p></div>
                    <div className="rounded-xl bg-[#F7F8FA] p-3.5 text-xs space-y-1"><p className="font-extrabold text-[#111827]">Operating Rules</p><p className="text-[#4B5563]">Hours: {DEFAULT_PILOT_ASSUMPTIONS.operatingHours}</p><p className="text-[#4B5563]">Max Canteens/Order: {DEFAULT_PILOT_ASSUMPTIONS.maxPartnersPerOrder}</p></div>
                  </div>
                </section>
              </div>
            )}

            {/* TAB: CANTEEN KITCHENS */}
            {activeTab === 'partners' && (
              <section className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between"><h2 className="font-display font-black text-[#111827]">Hostel Courtyard Canteen</h2><span className="inline-flex items-center gap-1 rounded-full bg-[#F0FDF4] px-2.5 py-0.5 text-[11px] font-extrabold text-[#15803D]"><CheckCircle2 className="h-3.5 w-3.5" /> APPROVED</span></div>
                  <p className="text-xs text-[#6B7280]">FSSAI: 22126063000001 · Commission: {(storeConfig.commissionBps / 100).toFixed(1)}%</p>
                  <div className="flex items-center justify-between pt-2 border-t border-[#F3F4F6]">
                    <span className="text-xs font-extrabold text-[#111827]">Intake: {storeConfig.canteenAccepting ? 'OPEN' : 'PAUSED'}</span>
                    <NbButton size="sm" variant={storeConfig.canteenAccepting ? 'secondary' : 'primary'} onClick={() => updateStoreConfig({ canteenAccepting: !storeConfig.canteenAccepting }, staffEmail)}>{storeConfig.canteenAccepting ? 'Pause Kitchen' : 'Resume Kitchen'}</NbButton>
                  </div>
                  <div><label htmlFor="cap-slider" className="block text-xs font-bold mb-1 text-[#111827]">Max Concurrent Orders: {storeConfig.canteenCapacity}</label><input id="cap-slider" type="range" min={5} max={30} value={storeConfig.canteenCapacity} onChange={(e) => updateStoreConfig({ canteenCapacity: Number(e.target.value) }, staffEmail)} className="w-full accent-[#C2410C]" /></div>
                </div>
              </section>
            )}

            {/* TAB: FEFO BATCHES */}
            {activeTab === 'inventory' && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!grnBatch.trim()) return;
                    const matched = catalog.find((p) => p.sku === grnSku);
                    setBatches((prev) => [{ id: `b-${Date.now()}`, sku: grnSku, name: matched?.name ?? grnSku, batchCode: grnBatch.trim().toUpperCase(), expiryDate: '2027-09-30', qtyAvailable: grnQty, qtyReserved: 0, status: 'ACTIVE' }, ...prev]);
                    setGrnBatch('');
                  }}
                  className="grid gap-3 sm:grid-cols-4 rounded-2xl border border-[#E5E7EB] bg-white p-4 text-xs items-end shadow-xs"
                >
                  <div><label htmlFor="own-grn-sku" className="block font-bold mb-1">SKU</label><select id="own-grn-sku" value={grnSku} onChange={(e) => setGrnSku(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2">{catalog.filter((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK').map((p) => <option key={p.sku} value={p.sku}>{p.sku}</option>)}</select></div>
                  <div><label htmlFor="own-grn-batch" className="block font-bold mb-1">New Batch Code</label><input id="own-grn-batch" required value={grnBatch} onChange={(e) => setGrnBatch(e.target.value)} placeholder="BATCH-2026-12" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /></div>
                  <div><label htmlFor="own-grn-qty" className="block font-bold mb-1">Qty Received</label><input id="own-grn-qty" type="number" min={1} max={1000} value={grnQty} onChange={(e) => setGrnQty(Number(e.target.value))} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /></div>
                  <NbButton type="submit" size="sm">Record GRN Batch</NbButton>
                </form>
                <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E7EB] bg-[#FAFAFC] text-[#6B7280]"><tr><th className="p-3.5">SKU</th><th className="p-3.5">Product</th><th className="p-3.5">Batch</th><th className="p-3.5">Expiry</th><th className="p-3.5">Avail</th><th className="p-3.5">Status</th><th className="p-3.5">Action</th></tr></thead>
                    <tbody className="divide-y divide-[#F3F4F6]">
                      {batches.map((b) => (
                        <tr key={b.id}><td className="p-3.5 font-mono font-bold">{b.sku}</td><td className="p-3.5 font-bold text-[#111827]">{b.name}</td><td className="p-3.5">{b.batchCode}</td><td className="p-3.5">{b.expiryDate}</td><td className="p-3.5 font-black">{b.qtyAvailable}</td><td className="p-3.5 font-extrabold text-[#15803D]">{b.status}</td><td className="p-3.5"><NbButton size="sm" variant={b.status === 'ACTIVE' ? 'danger' : 'secondary'} onClick={() => setBatches((prev) => prev.map((x) => (x.id === b.id ? { ...x, status: x.status === 'ACTIVE' ? 'QUARANTINED' : 'ACTIVE' } : x)))}>{b.status === 'ACTIVE' ? 'Quarantine' : 'Restore'}</NbButton></td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* TAB: SUPPORT TICKETS */}
            {activeTab === 'support' && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
                  <h2 className="font-display text-lg font-black text-[#111827]">Customer Support &amp; Grievance Tickets</h2>
                  <p className="text-xs text-[#6B7280]">Acknowledge within 48h SLA and mark resolved once verified.</p>
                </div>
                {supportTickets.length === 0 ? (
                  <div className="rounded-2xl border border-[#E5E7EB] bg-white p-8 text-center text-sm text-[#6B7280] shadow-xs">
                    No customer support tickets recorded yet.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {supportTickets.map((t) => (
                      <div key={t.id} className="rounded-2xl border border-[#E5E7EB] bg-white p-5 flex flex-wrap items-start justify-between gap-4 shadow-xs">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-extrabold text-[#111827]">{t.ticketNumber}</span>
                            <span className="rounded bg-[#FFF7ED] border border-[#FDBA74] px-2 py-0.5 text-[10px] font-extrabold text-[#C2410C]">
                              {t.category}
                            </span>
                            {t.orderNumber && (
                              <span className="rounded bg-[#F7F8FA] px-2 py-0.5 text-[10px] font-bold text-[#111827]">
                                Order {t.orderNumber}
                              </span>
                            )}
                          </div>
                          <p className="font-bold text-sm text-[#111827]">{t.subject}</p>
                          <p className="text-xs text-[#4B5563]">{t.message}</p>
                          <p className="text-[11px] text-[#6B7280]">
                            Resident: {t.customerName} · {t.hostelLabel}
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-[#F0FDF4] px-2.5 py-1 text-xs font-extrabold text-[#15803D]">{t.status}</span>
                          {t.status === 'OPEN' && (
                            <NbButton size="sm" variant="secondary" onClick={() => updateSupportTicketStatus(t.id, 'ACKNOWLEDGED')}>
                              Acknowledge
                            </NbButton>
                          )}
                          {t.status !== 'RESOLVED' && (
                            <NbButton size="sm" onClick={() => updateSupportTicketStatus(t.id, 'RESOLVED')}>
                              Mark Resolved
                            </NbButton>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* TAB: FINANCE & AUDIT */}
            {activeTab === 'finance' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                  <div><h2 className="font-bold text-[#111827]">Weekly Partner Settlement #STL-W50</h2><p className="text-xs text-[#6B7280]">Status: {settlementStatus} {utr ? `· UTR: ${utr}` : ''}</p></div>
                  <div className="flex items-center gap-2">
                    {settlementStatus === 'PENDING_APPROVAL' && <NbButton size="sm" onClick={() => setSettlementStatus('APPROVED')}>Approve Payout</NbButton>}
                    {settlementStatus === 'APPROVED' && (<><input value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="Bank UTR Ref" className="rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] px-2.5 py-1.5 text-xs" /><NbButton size="sm" onClick={() => { if (utr.trim()) setSettlementStatus('PAID'); }}>Mark Paid</NbButton></>)}
                  </div>
                </div>
                <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
                  <div className="p-4 border-b border-[#E5E7EB]"><h3 className="font-bold text-sm text-[#111827]">Double-Entry Ledger Journal</h3></div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E5E7EB] bg-[#FAFAFC] text-[#6B7280]"><tr><th className="p-3.5">Account Code</th><th className="p-3.5">Side</th><th className="p-3.5">Amount</th></tr></thead>
                    <tbody className="divide-y divide-[#F3F4F6]">{sampleJournal.map((j, idx) => <tr key={idx}><td className="p-3.5 font-mono">{j.accountCode}</td><td className="p-3.5 font-bold">{j.side}</td><td className="p-3.5 font-bold">{formatInrPaise(j.amountPaise)}</td></tr>)}</tbody>
                  </table>
                </div>
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-3 shadow-xs">
                  <h3 className="font-bold text-sm text-[#111827] flex items-center gap-2"><ClipboardList className="h-4 w-4 text-[#C2410C]" /> Admin Audit Trail ({adminAuditEvents.length})</h3>
                  {adminAuditEvents.length === 0 ? <p className="text-xs text-[#6B7280]">Admin actions (Hostels, Blocks, Products, Config) record here.</p> : (
                    <ul className="divide-y divide-[#F3F4F6] text-xs">{adminAuditEvents.slice(0, 12).map((ev) => <li key={ev.id} className="py-2 flex flex-wrap justify-between gap-2"><span><strong className="rounded bg-[#F7F8FA] px-1.5 py-0.5 font-mono text-[10px] mr-2">{ev.action}</strong>{ev.detail}</span><span className="text-[11px] text-[#6B7280]">{new Date(ev.timestamp).toLocaleTimeString()}</span></li>)}</ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
