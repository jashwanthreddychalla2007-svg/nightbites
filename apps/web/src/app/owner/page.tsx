'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  AlertTriangle,
  BarChart3,
  Boxes,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  IndianRupee,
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

type OwnerTab = 'overview' | 'products' | 'orders' | 'partners' | 'inventory' | 'finance';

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
    storeConfig,
    updateStoreConfig,
    adminAuditEvents,
    orders,
    advanceTestOrderStatus,
  } = useStore();

  const [authorized, setAuthorized] = useState(false);
  const [staffEmail, setStaffEmail] = useState('owner@nightbite.local');
  const [mfaCode, setMfaCode] = useState('123456');
  const [activeTab, setActiveTab] = useState<OwnerTab>('products');

  // Product Manager state
  const [showAddForm, setShowAddForm] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productFilter, setProductFilter] = useState<'ALL' | 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH' | 'LOW_STOCK'>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPriceRupees, setEditPriceRupees] = useState('');
  const [editStockQty, setEditStockQty] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  // New Product form fields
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

  // Order filter
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');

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
        <div className="rounded-3xl border border-[#E2E8F0] bg-white p-6 sm:p-8 space-y-5 shadow-sm">
          <div className="space-y-1.5 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#F8CB46]">
              <ShieldAlert className="h-6 w-6 text-[#181818]" />
            </div>
            <h1 className="font-display text-2xl font-black text-[#181818] pt-1">NIGHTBITE Admin Console</h1>
            <p className="text-xs text-[#6B7280]">
              Manage Products, Live Stock, Orders, Canteen Partners &amp; Settlements. (MFA `aal2` required in production; sandbox unlocked below.)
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
              <label htmlFor="owner-email" className="block text-xs font-bold text-[#181818] mb-1">Admin / Operator Email</label>
              <input id="owner-email" type="email" required value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5" />
            </div>
            <div>
              <label htmlFor="owner-mfa" className="block text-xs font-bold text-[#181818] mb-1">6-Digit MFA Passcode (Sandbox default: 123456)</label>
              <input id="owner-mfa" required pattern="\d{6}" maxLength={6} placeholder="123456" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2.5 tracking-widest text-center font-black" />
            </div>
            <NbButton type="submit" size="lg" className="w-full">
              <Lock className="h-4 w-4" /> Enter Owner Backend Console
            </NbButton>
          </form>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: OwnerTab; label: string; icon: React.ReactNode }> = [
    { id: 'products', label: `Products & Stock (${catalog.length})`, icon: <PackagePlus className="h-4 w-4" /> },
    { id: 'overview', label: 'Analytics & Rules', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'orders', label: `Live Orders (${orders.length})`, icon: <Truck className="h-4 w-4" /> },
    { id: 'partners', label: 'Canteen Kitchens', icon: <ChefHat className="h-4 w-4" /> },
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

  return (
    <div className="bg-[#F8FAFC] min-h-[calc(100vh-140px)]">
      <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
        {/* Console Header */}
        <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-xs">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-md bg-[#F8CB46] px-2 py-0.5 text-[10px] font-black text-[#181818]">
                DARK-STORE &amp; CATALOG ADMIN
              </span>
              <span className="inline-flex items-center gap-1 rounded-md bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-extrabold text-[#0C831F]">
                LIVE SYNC WITH STOREFRONT
              </span>
            </div>
            <h1 className="font-display text-xl sm:text-2xl font-black text-[#181818] mt-1">
              NIGHTBITE Operations &amp; Catalogue Backend
            </h1>
            <p className="text-xs text-[#6B7280]">
              Operator: <strong className="text-[#181818]">{staffEmail}</strong> · {PILOT_CAMPUS.campusName} · Changes here reflect live on the Storefront
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href="/browse">
              <NbButton size="sm" variant="secondary"><Store className="h-3.5 w-3.5" /> View Live Store</NbButton>
            </Link>
            <NbButton size="sm" variant="secondary" onClick={() => setAuthorized(false)}>
              <Lock className="h-3.5 w-3.5" /> Lock
            </NbButton>
          </div>
        </header>

        {/* Sidebar + Main Workspace Grid */}
        <div className="grid gap-6 lg:grid-cols-12 items-start">
          {/* Left Navigation Rail */}
          <aside className="lg:col-span-3 space-y-2 rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-xs lg:sticky lg:top-24">
            <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#6B7280]">
              Backend Modules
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
                      active
                        ? 'bg-[#0C831F] text-white shadow-xs'
                        : 'text-[#4B5563] hover:bg-[#F4F6FB] hover:text-[#181818]'
                    }`}
                  >
                    {tab.icon}
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-3 pt-3 border-t border-[#F1F5F9] px-2 space-y-2 text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Live SKUs</span>
                <span className="font-black text-[#181818]">{catalog.length}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Low Stock Alerts</span>
                <span className={`font-black ${lowStockCount > 0 ? 'text-[#DC2626]' : 'text-[#0C831F]'}`}>
                  {lowStockCount}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#6B7280]">Delivery Fee</span>
                <span className="font-black text-[#181818]">{formatInrPaise(storeConfig.deliveryFeePaise)}</span>
              </div>
            </div>
          </aside>

          {/* Main Workspace Panel */}
          <div className="lg:col-span-9 space-y-5">
            {/* TAB: PRODUCTS & CATALOGUE CRUD */}
            {activeTab === 'products' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <div>
                    <h2 className="font-display text-lg font-black text-[#181818]">Catalogue &amp; SKU Manager</h2>
                    <p className="text-xs text-[#6B7280]">Add, price-edit, restock, pause, or delete products from the live storefront.</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <NbButton size="sm" variant="secondary" onClick={resetCatalogToDefault}>
                      <RotateCcw className="h-3.5 w-3.5" /> Restore Defaults
                    </NbButton>
                    <NbButton size="sm" onClick={() => setShowAddForm((v) => !v)}>
                      <Plus className="h-4 w-4" /> {showAddForm ? 'Close Form' : 'Add New Product'}
                    </NbButton>
                  </div>
                </div>

                {/* Add New Product Panel */}
                {showAddForm && (
                  <form onSubmit={handleCreateProduct} className="rounded-2xl border border-[#0C831F]/40 bg-white p-5 space-y-4 shadow-sm text-xs">
                    <div className="flex items-center justify-between border-b border-[#F1F5F9] pb-2">
                      <h3 className="font-display text-base font-black text-[#181818]">Publish New Product to Live Storefront</h3>
                      <span className="rounded bg-[#F0FDF4] px-2 py-0.5 font-bold text-[#0C831F]">Legal Metrology Verified</span>
                    </div>

                    {formError && (
                      <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 font-bold text-[#DC2626]">
                        {formError}
                      </div>
                    )}

                    <div className="grid gap-3 sm:grid-cols-3">
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-sku">SKU Code *</label>
                        <input id="adm-sku" required value={newSku} onChange={(e) => setNewSku(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-mono uppercase" />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-bold mb-1" htmlFor="adm-name">Product Title *</label>
                        <input id="adm-name" required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g. Classic Salted Potato Chips 75g" className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-cat">Category *</label>
                        <select id="adm-cat" value={newCatSlug} onChange={(e) => setNewCatSlug(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                          {CATEGORIES.map((c) => (
                            <option key={c.slug} value={c.slug}>{c.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-source">Fulfillment Source *</label>
                        <select id="adm-source" value={newSource} onChange={(e) => setNewSource(e.target.value as FulfillmentSource)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                          <option value="NIGHTBITE_STOCK">NIGHTBITE Stock (15 mins)</option>
                          <option value="CANTEEN_FRESH">Fresh Canteen Kitchen</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-diet">Dietary Classification</label>
                        <select id="adm-diet" value={newDiet} onChange={(e) => setNewDiet(e.target.value as DietaryType)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                          <option value="VEG">VEG</option>
                          <option value="VEGAN">VEGAN</option>
                          <option value="EGG">EGG</option>
                          <option value="NON_VEG">NON_VEG</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-price">Selling Price (₹) *</label>
                        <input id="adm-price" type="number" min="1" step="0.5" required value={newPriceRupees} onChange={(e) => setNewPriceRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2 font-bold" />
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-mrp">MRP (₹) *</label>
                        <input id="adm-mrp" type="number" min="1" step="0.5" required value={newMrpRupees} onChange={(e) => setNewMrpRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-stock">{newSource === 'CANTEEN_FRESH' ? 'Prep Time (mins)' : 'Opening Stock Qty'}</label>
                        {newSource === 'CANTEEN_FRESH' ? (
                          <input id="adm-stock" type="number" min="5" max="60" value={newPrepMins} onChange={(e) => setNewPrepMins(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
                        ) : (
                          <input id="adm-stock" type="number" min="0" max="5000" value={newStockQty} onChange={(e) => setNewStockQty(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
                        )}
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-pack">Pack Description</label>
                        <input id="adm-pack" required value={newPackQty} onChange={(e) => setNewPackQty(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
                      </div>
                      <div className="flex gap-2">
                        <div className="flex-1">
                          <label className="block font-bold mb-1" htmlFor="adm-wt">Net Wt</label>
                          <input id="adm-wt" type="number" min="1" value={newWeightVal} onChange={(e) => setNewWeightVal(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
                        </div>
                        <div className="w-20">
                          <label className="block font-bold mb-1" htmlFor="adm-unit">Unit</label>
                          <select id="adm-unit" value={newWeightUnit} onChange={(e) => setNewWeightUnit(e.target.value as typeof newWeightUnit)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-2 py-2">
                            <option value="g">g</option>
                            <option value="ml">ml</option>
                            <option value="pcs">pcs</option>
                            <option value="kg">kg</option>
                            <option value="l">l</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="block font-bold mb-1" htmlFor="adm-img">Product Artwork Preset</label>
                        <select id="adm-img" value={newImageUrl} onChange={(e) => setNewImageUrl(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                          {IMAGE_PRESETS.map((p) => (
                            <option key={p.url} value={p.url}>{p.label}</option>
                          ))}
                        </select>
                      </div>
                      <div className="sm:col-span-3">
                        <label className="block font-bold mb-1" htmlFor="adm-ing">Ingredients / Allergen Declaration *</label>
                        <input id="adm-ing" required value={newIngredients} onChange={(e) => setNewIngredients(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
                      </div>
                    </div>
                    <div className="flex justify-end gap-2 pt-2">
                      <NbButton type="button" variant="secondary" size="sm" onClick={() => setShowAddForm(false)}>Cancel</NbButton>
                      <NbButton type="submit" size="sm"><Plus className="h-4 w-4" /> Publish Product Live</NbButton>
                    </div>
                  </form>
                )}

                {/* Search & Filter Strip */}
                <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 text-xs shadow-xs">
                  <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                    <Search className="h-4 w-4 text-[#6B7280]" />
                    <input
                      type="search"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search by SKU, name, or category..."
                      aria-label="Filter admin product catalogue"
                      className="w-full bg-transparent focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5 font-bold">
                    {([
                      { id: 'ALL', label: 'All SKUs' },
                      { id: 'NIGHTBITE_STOCK', label: '15-Min Stock' },
                      { id: 'CANTEEN_FRESH', label: 'Fresh Canteen' },
                      { id: 'LOW_STOCK', label: `Low Stock (${lowStockCount})` },
                    ] as const).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setProductFilter(f.id)}
                        className={`rounded-lg px-3 py-1.5 cursor-pointer transition-colors ${
                          productFilter === f.id ? 'bg-[#181818] text-white' : 'bg-[#F4F6FB] text-[#4B5563] hover:text-[#181818]'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Live Catalog Management Table */}
                <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#6B7280]">
                      <tr>
                        <th className="p-3.5">Product</th>
                        <th className="p-3.5">SKU / Category</th>
                        <th className="p-3.5">Price / MRP</th>
                        <th className="p-3.5">Stock</th>
                        <th className="p-3.5">Status</th>
                        <th className="p-3.5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {filteredProducts.map((p) => {
                        const isEditing = editingId === p.id;
                        const isConfirmingDel = confirmDeleteId === p.id;
                        return (
                          <tr key={p.id} className="hover:bg-[#F8FAFC]">
                            <td className="p-3.5">
                              <div className="flex items-center gap-3">
                                <img src={p.imageUrl} alt={p.name} className="h-10 w-10 rounded-lg bg-[#F4F6FB] p-1 object-contain shrink-0" />
                                <div>
                                  <Link href={`/products/${p.slug}`} className="font-extrabold text-[#181818] hover:text-[#0C831F]">
                                    {p.name}
                                  </Link>
                                  <p className="text-[11px] text-[#6B7280]">
                                    {p.fulfillmentSource === 'CANTEEN_FRESH' ? 'Fresh Canteen' : 'NIGHTBITE Stock'} · {p.disclosure.packQuantity}
                                  </p>
                                </div>
                              </div>
                            </td>
                            <td className="p-3.5">
                              <span className="font-mono font-bold text-[#181818]">{p.sku}</span>
                              <p className="text-[11px] text-[#6B7280]">{p.categoryName}</p>
                            </td>
                            <td className="p-3.5">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min="1"
                                  value={editPriceRupees}
                                  onChange={(e) => setEditPriceRupees(e.target.value)}
                                  aria-label={`Edit price in INR for ${p.name}`}
                                  className="w-20 rounded-lg border border-[#0C831F] px-2 py-1 font-bold"
                                />
                              ) : (
                                <>
                                  <span className="font-black text-[#181818]">{formatInrPaise(p.disclosure.sellingPricePaise)}</span>
                                  <p className="text-[11px] text-[#6B7280] line-through">{formatInrPaise(p.disclosure.mrpPaise)}</p>
                                </>
                              )}
                            </td>
                            <td className="p-3.5">
                              {isEditing && p.availableQty !== null ? (
                                <input
                                  type="number"
                                  min="0"
                                  value={editStockQty}
                                  onChange={(e) => setEditStockQty(e.target.value)}
                                  aria-label={`Edit stock qty for ${p.name}`}
                                  className="w-16 rounded-lg border border-[#0C831F] px-2 py-1 font-bold"
                                />
                              ) : p.availableQty === null ? (
                                <span className="font-bold text-[#4C1D95]">Made Fresh</span>
                              ) : (
                                <div className="flex items-center gap-1.5">
                                  <span className={`font-black ${p.availableQty <= 5 ? 'text-[#DC2626]' : 'text-[#181818]'}`}>
                                    {p.availableQty}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateCatalogProduct(p.id, { availableQty: (p.availableQty ?? 0) + 10 })}
                                    className="rounded border border-[#E2E8F0] bg-[#F4F6FB] px-1.5 py-0.5 text-[10px] font-bold hover:border-[#0C831F] cursor-pointer"
                                    title="Quick restock +10 units"
                                  >
                                    +10
                                  </button>
                                </div>
                              )}
                            </td>
                            <td className="p-3.5">
                              <button
                                type="button"
                                onClick={() => updateCatalogProduct(p.id, { inStock: !p.inStock })}
                                className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold cursor-pointer ${
                                  p.inStock ? 'bg-[#DCFCE7] text-[#0C831F]' : 'bg-[#FEF2F2] text-[#DC2626]'
                                }`}
                              >
                                {p.inStock ? 'LIVE' : 'PAUSED'}
                              </button>
                            </td>
                            <td className="p-3.5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                {isEditing ? (
                                  <>
                                    <NbButton
                                      size="sm"
                                      onClick={() => {
                                        const nextPaise = Math.round(Number(editPriceRupees) * 100);
                                        updateCatalogProduct(p.id, {
                                          sellingPricePaise: nextPaise > 0 ? nextPaise : p.disclosure.sellingPricePaise,
                                          mrpPaise: Math.max(p.disclosure.mrpPaise, nextPaise),
                                          availableQty: p.availableQty === null ? null : Math.max(0, Number(editStockQty) || 0),
                                        });
                                        setEditingId(null);
                                      }}
                                    >
                                      Save
                                    </NbButton>
                                    <NbButton size="sm" variant="secondary" onClick={() => setEditingId(null)}>Cancel</NbButton>
                                  </>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingId(p.id);
                                      setEditPriceRupees(String(p.disclosure.sellingPricePaise / 100));
                                      setEditStockQty(String(p.availableQty ?? 0));
                                    }}
                                    className="rounded-lg border border-[#E2E8F0] p-1.5 text-[#4B5563] hover:border-[#0C831F] hover:text-[#0C831F] cursor-pointer"
                                    aria-label={`Edit ${p.name}`}
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                )}

                                {isConfirmingDel ? (
                                  <NbButton
                                    size="sm"
                                    variant="danger"
                                    onClick={() => {
                                      removeCatalogProduct(p.id);
                                      setConfirmDeleteId(null);
                                    }}
                                  >
                                    Confirm Delete
                                  </NbButton>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(p.id)}
                                    className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#DC2626] hover:bg-[#DC2626] hover:text-white cursor-pointer"
                                    aria-label={`Remove ${p.name}`}
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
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

            {/* TAB: OVERVIEW & STORE RULES */}
            {activeTab === 'overview' && (
              <div className="space-y-5">
                <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5 text-xs">
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                    <p className="text-[#6B7280] font-semibold">Sandbox GMV</p>
                    <p className="mt-1 text-xl font-black text-[#181818]">{formatInrPaise(totalGmvPaise)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                    <p className="text-[#6B7280] font-semibold">Owned Stock Sales</p>
                    <p className="mt-1 text-xl font-black text-[#181818]">{formatInrPaise(ownedGrossPaise)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                    <p className="text-[#6B7280] font-semibold">Commission ({(storeConfig.commissionBps / 100).toFixed(1)}%)</p>
                    <p className="mt-1 text-xl font-black text-[#0C831F]">{formatInrPaise(partnerSplit.commissionPaise)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                    <p className="text-[#6B7280] font-semibold">Partner Payable</p>
                    <p className="mt-1 text-xl font-black text-[#181818]">{formatInrPaise(partnerSplit.partnerNetPayablePaise)}</p>
                  </div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                    <p className="text-[#6B7280] font-semibold">Delivery Revenue</p>
                    <p className="mt-1 text-xl font-black text-[#181818]">{formatInrPaise(totalDeliveryPaise)}</p>
                  </div>
                </section>

                <section className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex items-center justify-between gap-3 shadow-xs">
                    <div>
                      <h2 className="font-bold text-[#181818]">Store Maintenance Mode</h2>
                      <p className="text-xs text-[#6B7280]">Immediately pauses customer checkouts with a live header banner.</p>
                    </div>
                    <NbButton
                      size="sm"
                      variant={storeConfig.maintenanceMode ? 'danger' : 'secondary'}
                      onClick={() => updateStoreConfig({ maintenanceMode: !storeConfig.maintenanceMode }, staffEmail)}
                    >
                      {storeConfig.maintenanceMode ? 'ACTIVE (Clear)' : 'Enable'}
                    </NbButton>
                  </div>
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex items-center justify-between gap-3 shadow-xs">
                    <div>
                      <h2 className="font-bold text-[#181818]">LPU BH-13 Emergency Suspension</h2>
                      <p className="text-xs text-[#6B7280]">Temporarily closes hostel delivery zone across storefront.</p>
                    </div>
                    <NbButton
                      size="sm"
                      variant={storeConfig.campusSuspended ? 'danger' : 'secondary'}
                      onClick={() => updateStoreConfig({ campusSuspended: !storeConfig.campusSuspended }, staffEmail)}
                    >
                      {storeConfig.campusSuspended ? 'SUSPENDED (Resume)' : 'Suspend Zone'}
                    </NbButton>
                  </div>
                </section>

                <section className="rounded-2xl border border-[#E2E8F0] bg-white p-6 space-y-4 shadow-xs">
                  <h2 className="font-display text-lg font-black text-[#181818]">Live Commercial Configuration (Syncs to Checkout)</h2>
                  <div className="grid gap-4 sm:grid-cols-3 text-sm">
                    <div>
                      <label htmlFor="own-comm" className="block text-xs font-bold mb-1">Partner Commission (bps)</label>
                      <input
                        id="own-comm"
                        type="number"
                        min={0}
                        max={5000}
                        value={storeConfig.commissionBps}
                        onChange={(e) => updateStoreConfig({ commissionBps: Number(e.target.value) }, staffEmail)}
                        className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                      />
                      <p className="mt-1 text-xs text-[#6B7280]">{(storeConfig.commissionBps / 100).toFixed(2)}% (Proposed 12%)</p>
                    </div>
                    <div>
                      <label htmlFor="own-fee" className="block text-xs font-bold mb-1">Delivery Fee (paise)</label>
                      <input
                        id="own-fee"
                        type="number"
                        min={0}
                        step={100}
                        value={storeConfig.deliveryFeePaise}
                        onChange={(e) => updateStoreConfig({ deliveryFeePaise: Number(e.target.value) }, staffEmail)}
                        className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2"
                      />
                      <p className="mt-1 text-xs text-[#6B7280]">{formatInrPaise(storeConfig.deliveryFeePaise)} live on Checkout</p>
                    </div>
                    <div className="rounded-xl bg-[#F4F6FB] p-3.5 text-xs space-y-1">
                      <p className="font-extrabold text-[#181818]">Operating Guardrails</p>
                      <p className="text-[#4B5563]">Hours: {DEFAULT_PILOT_ASSUMPTIONS.operatingHours}</p>
                      <p className="text-[#4B5563]">Max Canteens/Order: {DEFAULT_PILOT_ASSUMPTIONS.maxPartnersPerOrder}</p>
                      <p className="text-[#4B5563]">Max Pickup Stops: {DEFAULT_PILOT_ASSUMPTIONS.maxPickupPoints}</p>
                    </div>
                  </div>
                </section>
              </div>
            )}

            {/* TAB: ORDERS & RIDERS */}
            {activeTab === 'orders' && (
              <section className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E8F0] bg-white p-4 shadow-xs">
                  <h2 className="font-display text-lg font-black text-[#181818]">Live Order Dispatch Queue</h2>
                  <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                    {['ALL', 'CONFIRMED', 'IN_PREPARATION', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED'].map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setOrderStatusFilter(st)}
                        className={`rounded-lg px-2.5 py-1 cursor-pointer ${
                          orderStatusFilter === st ? 'bg-[#0C831F] text-white' : 'bg-[#F4F6FB] text-[#4B5563]'
                        }`}
                      >
                        {st}
                      </button>
                    ))}
                  </div>
                </div>

                {orders.filter((o) => orderStatusFilter === 'ALL' || o.status === orderStatusFilter).length === 0 ? (
                  <div className="rounded-2xl border border-[#E2E8F0] bg-white p-8 text-center text-sm text-[#6B7280] shadow-xs">
                    No matching orders yet. Place a sandbox order from the Storefront to dispatch and verify OTP handover here.
                  </div>
                ) : (
                  orders
                    .filter((o) => orderStatusFilter === 'ALL' || o.status === orderStatusFilter)
                    .map((o) => (
                      <div key={o.orderId} className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                        <div className="space-y-1">
                          <p className="font-extrabold text-sm text-[#181818]">
                            {o.orderNumber} · {formatInrPaise(o.pricing.totalPayablePaise)}
                          </p>
                          <p className="text-xs text-[#6B7280]">
                            {o.hostelLabel} · {o.items.map((i) => `${i.quantity}× ${i.title}`).join(', ')}
                          </p>
                          <p className="text-[11px] font-bold text-[#0C831F]">Handover OTP: {o.handoverOtpPreview ?? 'N/A'}</p>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-xs font-extrabold text-[#0C831F]">{o.status}</span>
                          {o.status !== 'DELIVERED' && o.status !== 'CANCELLED' && (
                            <NbButton size="sm" onClick={() => advanceTestOrderStatus(o.orderId)}>Advance Stage →</NbButton>
                          )}
                        </div>
                      </div>
                    ))
                )}
              </section>
            )}

            {/* TAB: CANTEEN PARTNERS */}
            {activeTab === 'partners' && (
              <section className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-black text-[#181818]">Hostel Courtyard Kitchen (Demo Partner)</h2>
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-extrabold text-[#0C831F]">
                      <CheckCircle2 className="h-3.5 w-3.5" /> APPROVED
                    </span>
                  </div>
                  <p className="text-xs text-[#6B7280]">
                    FSSAI: 22126063000001 (Demo) · Proposed Commission: {(storeConfig.commissionBps / 100).toFixed(1)}%
                  </p>
                  <div className="flex items-center justify-between pt-2 border-t border-[#F1F5F9]">
                    <span className="text-xs font-extrabold text-[#181818]">
                      Accepting Orders: {storeConfig.canteenAccepting ? 'OPEN' : 'PAUSED'}
                    </span>
                    <NbButton
                      size="sm"
                      variant={storeConfig.canteenAccepting ? 'secondary' : 'primary'}
                      onClick={() => updateStoreConfig({ canteenAccepting: !storeConfig.canteenAccepting }, staffEmail)}
                    >
                      {storeConfig.canteenAccepting ? 'Pause Kitchen' : 'Resume Kitchen'}
                    </NbButton>
                  </div>
                  <div>
                    <label htmlFor="cap-slider" className="block text-xs font-bold mb-1 text-[#181818]">
                      Max Concurrent Orders Throttle: {storeConfig.canteenCapacity}
                    </label>
                    <input
                      id="cap-slider"
                      type="range"
                      min={5}
                      max={30}
                      value={storeConfig.canteenCapacity}
                      onChange={(e) => updateStoreConfig({ canteenCapacity: Number(e.target.value) }, staffEmail)}
                      className="w-full accent-[#0C831F]"
                    />
                  </div>
                </div>
              </section>
            )}

            {/* TAB: INVENTORY & FEFO */}
            {activeTab === 'inventory' && (
              <div className="space-y-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!grnBatch.trim()) return;
                    const matched = catalog.find((p) => p.sku === grnSku);
                    setBatches((prev) => [
                      {
                        id: `b-${Date.now()}`,
                        sku: grnSku,
                        name: matched?.name ?? grnSku,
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
                  className="grid gap-3 sm:grid-cols-4 rounded-2xl border border-[#E2E8F0] bg-white p-4 text-xs items-end shadow-xs"
                >
                  <div>
                    <label htmlFor="own-grn-sku" className="block font-bold mb-1">SKU</label>
                    <select id="own-grn-sku" value={grnSku} onChange={(e) => setGrnSku(e.target.value)} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2">
                      {catalog.filter((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK').map((p) => (
                        <option key={p.sku} value={p.sku}>{p.sku}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="own-grn-batch" className="block font-bold mb-1">New Batch Code</label>
                    <input id="own-grn-batch" required value={grnBatch} onChange={(e) => setGrnBatch(e.target.value)} placeholder="BATCH-2026-12" className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
                  </div>
                  <div>
                    <label htmlFor="own-grn-qty" className="block font-bold mb-1">Qty Received</label>
                    <input id="own-grn-qty" type="number" min={1} max={1000} value={grnQty} onChange={(e) => setGrnQty(Number(e.target.value))} className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-2" />
                  </div>
                  <NbButton type="submit" size="sm">Record GRN Batch</NbButton>
                </form>

                <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#6B7280]">
                      <tr><th className="p-3.5">SKU</th><th className="p-3.5">Product</th><th className="p-3.5">Batch</th><th className="p-3.5">Expiry</th><th className="p-3.5">Avail</th><th className="p-3.5">Status</th><th className="p-3.5">Action</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {batches.map((b) => (
                        <tr key={b.id}>
                          <td className="p-3.5 font-mono font-bold">{b.sku}</td>
                          <td className="p-3.5 font-bold text-[#181818]">{b.name}</td>
                          <td className="p-3.5">{b.batchCode}</td>
                          <td className="p-3.5">{b.expiryDate}</td>
                          <td className="p-3.5 font-black">{b.qtyAvailable}</td>
                          <td className="p-3.5 font-extrabold text-[#0C831F]">{b.status}</td>
                          <td className="p-3.5">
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

            {/* TAB: FINANCE, LEDGER & AUDIT LOG */}
            {activeTab === 'finance' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 flex flex-wrap items-center justify-between gap-4 shadow-xs">
                  <div>
                    <h2 className="font-bold text-[#181818]">Weekly Partner Settlement #STL-DEMO-W50</h2>
                    <p className="text-xs text-[#6B7280]">Status: {settlementStatus} {utr ? `· UTR: ${utr}` : ''}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {settlementStatus === 'PENDING_APPROVAL' && (
                      <NbButton size="sm" onClick={() => setSettlementStatus('APPROVED')}>Approve Payout</NbButton>
                    )}
                    {settlementStatus === 'APPROVED' && (
                      <>
                        <input value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="Bank UTR Ref" className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-2.5 py-1.5 text-xs" />
                        <NbButton size="sm" onClick={() => { if (utr.trim()) setSettlementStatus('PAID'); }}>Mark Paid</NbButton>
                      </>
                    )}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-2xl border border-[#E2E8F0] bg-white shadow-xs">
                  <div className="p-4 border-b border-[#E2E8F0]">
                    <h3 className="font-bold text-sm text-[#181818]">Balanced Double-Entry Journal (Debits = Credits)</h3>
                  </div>
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[#6B7280]">
                      <tr><th className="p-3.5">Account Code</th><th className="p-3.5">Side</th><th className="p-3.5">Amount</th></tr>
                    </thead>
                    <tbody className="divide-y divide-[#F1F5F9]">
                      {sampleJournal.map((j, idx) => (
                        <tr key={idx}>
                          <td className="p-3.5 font-mono">{j.accountCode}</td>
                          <td className="p-3.5 font-bold">{j.side}</td>
                          <td className="p-3.5 font-bold">{formatInrPaise(j.amountPaise)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Live Admin Audit Trail */}
                <div className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-3 shadow-xs">
                  <h3 className="font-bold text-sm text-[#181818] flex items-center gap-2">
                    <ClipboardList className="h-4 w-4 text-[#0C831F]" /> Live Admin Audit Trail ({adminAuditEvents.length})
                  </h3>
                  {adminAuditEvents.length === 0 ? (
                    <p className="text-xs text-[#6B7280]">Add, update, or remove a product or toggle a config switch to see immutable audit logs appear here.</p>
                  ) : (
                    <ul className="divide-y divide-[#F1F5F9] text-xs">
                      {adminAuditEvents.slice(0, 12).map((ev) => (
                        <li key={ev.id} className="py-2 flex flex-wrap justify-between gap-2">
                          <span>
                            <strong className="rounded bg-[#F4F6FB] px-1.5 py-0.5 font-mono text-[10px] mr-2">{ev.action}</strong>
                            {ev.detail}
                          </span>
                          <span className="text-[11px] text-[#6B7280]">{new Date(ev.timestamp).toLocaleTimeString()}</span>
                        </li>
                      ))}
                    </ul>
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
