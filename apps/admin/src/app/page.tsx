'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Boxes,
  Building2,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  ExternalLink,
  IndianRupee,
  LifeBuoy,
  Lock,
  PackagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Server,
  ShieldAlert,
  Trash2,
  Truck,
} from 'lucide-react';
import {
  buildOrderCaptureLedgerEntries,
  calculatePartnerCommissionSplit,
  DEFAULT_PILOT_ASSUMPTIONS,
} from '@nightbite/business-rules';
import { NightbiteApiClient } from '@nightbite/api-client';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import type {
  CatalogProductView,
  CustomerOrderStatus,
  DietaryType,
  FulfillmentSource,
  HostelDeliveryPoint,
} from '@nightbite/domain-types';

type AdminTab = 'hostels' | 'orders' | 'products' | 'overview' | 'partners' | 'inventory' | 'support' | 'finance';

interface AdminOrderRow {
  orderId: string;
  orderNumber: string;
  createdAt: string;
  status: CustomerOrderStatus;
  hostelCode: string;
  hostelName: string;
  blockCode: string;
  roomNumber: string;
  customerName: string;
  customerContact: string;
  paymentMethod: 'COD' | 'UPI_ONLINE';
  totalPayablePaise: number;
  deliveryFeePaise: number;
  handoverOtpPreview?: string;
  items: Array<{
    title: string;
    quantity: number;
    unitPricePaise: number;
    fulfillmentSource: FulfillmentSource;
  }>;
}

interface AdminTicketRow {
  id: string;
  ticketNumber: string;
  category: string;
  orderNumber?: string;
  subject: string;
  message: string;
  customerName: string;
  hostelLabel: string;
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
  createdAt: string;
}

interface BatchRow {
  id: string;
  sku: string;
  name: string;
  batchCode: string;
  expiryDate: string;
  qtyAvailable: number;
  status: 'ACTIVE' | 'QUARANTINED' | 'RECALLED';
}

interface AuditRow {
  id: string;
  timestamp: string;
  action: string;
  detail: string;
}

const ADMIN_CATEGORIES = [
  { slug: 'chips-crisps', name: 'CHIPS & CRISPS' },
  { slug: 'cold-beverages', name: 'COLD DRINKS' },
  { slug: 'instant-meals', name: 'INSTANT FOOD' },
  { slug: 'chocolates-sweets', name: 'CHOCOLATES' },
  { slug: 'fresh-meals', name: 'CANTEEN MEALS' },
  { slug: 'study-combos', name: 'STUDY COMBOS' },
] as const;

const INITIAL_HOSTELS: HostelDeliveryPoint[] = [
  {
    hostelId: 'h0000000-0000-4000-8000-000000000013',
    hostelCode: 'BH-13',
    hostelName: 'Boys Hostel 13 (BH-13)',
    isPilot: true,
    isServiceable: true,
    roomDeliveryAuthorized: true,
    deliveryLocationId: 'd0000000-0000-4000-8000-000000000013',
    locationLabel: 'Block & Hostel Room Delivery',
    handoverInstructions: 'Deliver to selected block & room with 6-digit OTP.',
    deliveryFeePaise: 1500,
    minOrderPaise: 7900,
    estimatedMinutesMin: 12,
    estimatedMinutesMax: 22,
    blocks: [
      { id: 'bh13-a', code: 'A', name: 'Block A', isActive: true },
      { id: 'bh13-b', code: 'B', name: 'Block B', isActive: true },
      { id: 'bh13-c', code: 'C', name: 'Block C', isActive: true },
      { id: 'bh13-d', code: 'D', name: 'Block D', isActive: true },
    ],
  },
  {
    hostelId: 'h0000000-0000-4000-8000-000000000014',
    hostelCode: 'BH-14',
    hostelName: 'Boys Hostel 14 (BH-14)',
    isPilot: false,
    isServiceable: true,
    roomDeliveryAuthorized: true,
    deliveryLocationId: 'd0000000-0000-4000-8000-000000000014',
    locationLabel: 'Block & Hostel Room Delivery',
    handoverInstructions: 'Deliver to selected block & room with 6-digit OTP.',
    deliveryFeePaise: 1500,
    minOrderPaise: 7900,
    estimatedMinutesMin: 15,
    estimatedMinutesMax: 25,
    blocks: [
      { id: 'bh14-a', code: 'A', name: 'Block A', isActive: true },
      { id: 'bh14-b', code: 'B', name: 'Block B', isActive: true },
    ],
  },
];

const INITIAL_PRODUCTS: CatalogProductView[] = [
  {
    id: '55555555-5555-4555-8555-555555555501',
    variantId: '66666666-6666-4666-8666-666666666601',
    sku: 'NB-SNK-001',
    slug: 'kettle-masala-chips-90g',
    name: 'Kettle Masala Crunch Chips',
    categorySlug: 'chips-crisps',
    categoryName: 'Chips & Crisps',
    sellerId: '11111111-1111-4111-8111-111111111101',
    sellerDisplayName: 'NIGHTBITE Pantry Store',
    fulfillmentSource: 'NIGHTBITE_STOCK',
    dietaryType: 'VEG',
    prepTimeMinutes: 0,
    isSponsored: false,
    taxClassification: 'PACKAGED_GOODS_GST',
    gstRateBps: 1200,
    inStock: true,
    availableQty: 40,
    imageUrl: '/images/products/chips.svg',
    disclosure: {
      genericName: 'Potato Chips',
      packQuantity: '90g Pack',
      netWeightValue: 90,
      netWeightUnit: 'g',
      unitPriceDisplay: '₹50.00 / 100g',
      mrpPaise: 5000,
      sellingPricePaise: 4500,
      prior30dLowestPaise: 5000,
      countryOfOrigin: 'India',
      manufacturerDetails: 'NIGHTBITE Approved Supplier',
      importerDetails: null,
      consumerCareEmail: 'support@nightbite.example',
      consumerCarePhone: '+91-0000000000',
      storageRequirements: 'Store cool and dry.',
      ingredientsText: 'Potatoes, Edible Vegetable Oil, Spices, Salt.',
      allergens: [],
      fssaiLicenseNumber: '10026063000000',
    },
  },
  {
    id: '55555555-5555-4555-8555-555555555502',
    variantId: '66666666-6666-4666-8666-666666666602',
    sku: 'NB-BEV-001',
    slug: 'iced-cold-brew-can-250ml',
    name: 'Chilled Cold Brew Coffee Can',
    categorySlug: 'cold-beverages',
    categoryName: 'Cold Beverages',
    sellerId: '11111111-1111-4111-8111-111111111101',
    sellerDisplayName: 'NIGHTBITE Pantry Store',
    fulfillmentSource: 'NIGHTBITE_STOCK',
    dietaryType: 'VEGAN',
    prepTimeMinutes: 0,
    isSponsored: false,
    taxClassification: 'PACKAGED_GOODS_GST',
    gstRateBps: 1800,
    inStock: true,
    availableQty: 40,
    imageUrl: '/images/products/coldbrew.svg',
    disclosure: {
      genericName: 'Coffee Beverage',
      packQuantity: '250ml Can',
      netWeightValue: 250,
      netWeightUnit: 'ml',
      unitPriceDisplay: '₹31.60 / 100ml',
      mrpPaise: 8500,
      sellingPricePaise: 7900,
      prior30dLowestPaise: 8500,
      countryOfOrigin: 'India',
      manufacturerDetails: 'Approved Coffee Roastery',
      importerDetails: null,
      consumerCareEmail: 'support@nightbite.example',
      consumerCarePhone: '+91-0000000000',
      storageRequirements: 'Keep refrigerated.',
      ingredientsText: 'Water, Arabica Coffee Extract, Cane Sugar.',
      allergens: [],
      fssaiLicenseNumber: '10026063000000',
    },
  },
  {
    id: '55555555-5555-4555-8555-555555555505',
    variantId: '66666666-6666-4666-8666-666666666605',
    sku: 'CT-MEL-001',
    slug: 'paneer-tikka-grilled-wrap',
    name: 'Paneer Tikka Grilled Wrap',
    categorySlug: 'fresh-meals',
    categoryName: 'Fresh Canteen Meals',
    sellerId: '11111111-1111-4111-8111-111111111102',
    sellerDisplayName: 'Hostel Courtyard Canteen',
    fulfillmentSource: 'CANTEEN_FRESH',
    dietaryType: 'VEG',
    prepTimeMinutes: 14,
    isSponsored: false,
    taxClassification: 'ECO_SEC_9_5_RESTAURANT',
    gstRateBps: 500,
    inStock: true,
    availableQty: null,
    imageUrl: '/images/products/wrap.svg',
    disclosure: {
      genericName: 'Prepared Veg Wrap',
      packQuantity: '1 Wrap (220g)',
      netWeightValue: 220,
      netWeightUnit: 'g',
      unitPriceDisplay: '₹54.09 / 100g',
      mrpPaise: 11900,
      sellingPricePaise: 11900,
      prior30dLowestPaise: 11900,
      countryOfOrigin: 'India',
      manufacturerDetails: 'Hostel Courtyard Canteen Kitchen',
      importerDetails: null,
      consumerCareEmail: 'canteen1@nightbite.example',
      consumerCarePhone: '+91-0000000001',
      storageRequirements: 'Consume fresh.',
      ingredientsText: 'Whole Wheat Tortilla, Paneer, Marinade, Mint.',
      allergens: ['GLUTEN', 'DAIRY'],
      fssaiLicenseNumber: '22126063000001',
    },
  },
];

export default function AdminPortalPage() {
  const customerSiteUrl = process.env.NEXT_PUBLIC_WEB_URL ?? 'https://nightbite-ashen.vercel.app';
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

  const apiClient = useMemo(
    () => new NightbiteApiClient({ baseUrl: apiBaseUrl }),
    [apiBaseUrl],
  );

  const [authorized, setAuthorized] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [staffEmail, setStaffEmail] = useState('owner@nightbite.local');
  const [mfaCode, setMfaCode] = useState('123456');
  const [activeTab, setActiveTab] = useState<AdminTab>('hostels');

  // Dynamic State (hydrated from API when connected, persisted locally as fallback)
  const [hostels, setHostels] = useState<HostelDeliveryPoint[]>(INITIAL_HOSTELS);
  const [products, setProducts] = useState<CatalogProductView[]>(INITIAL_PRODUCTS);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [tickets, setTickets] = useState<AdminTicketRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);

  // Store Controls
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [campusSuspended, setCampusSuspended] = useState(false);
  const [commissionBps, setCommissionBps] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultCommissionBps);
  const [deliveryFeePaise, setDeliveryFeePaise] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultDeliveryFeePaise);
  const [processingFeePaise, setProcessingFeePaise] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultProcessingFeePaise ?? 0);
  const [feeSavedMsg, setFeeSavedMsg] = useState<string | null>(null);
  const [canteenAccepting, setCanteenAccepting] = useState(true);
  const [canteenCapacity, setCanteenCapacity] = useState(15);

  // Forms
  const [showAddHostelForm, setShowAddHostelForm] = useState(false);
  const [newHostelCode, setNewHostelCode] = useState('BH-15');
  const [newHostelName, setNewHostelName] = useState('');
  const [newHostelBlocks, setNewHostelBlocks] = useState('A, B, C, D');
  const [newHostelFeeRupees, setNewHostelFeeRupees] = useState('15');
  const [newRoomDelivery, setNewRoomDelivery] = useState(true);
  const [blockDraftByHostel, setBlockDraftByHostel] = useState<Record<string, string>>({});

  const [showAddProductForm, setShowAddProductForm] = useState(false);
  const [productSearch, setProductSearch] = useState('');
  const [productFilter, setProductFilter] = useState<'ALL' | 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH' | 'LOW_STOCK'>('ALL');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editPriceRupees, setEditPriceRupees] = useState('');
  const [editStockQty, setEditStockQty] = useState('');
  const [newSku, setNewSku] = useState('NB-SNK-201');
  const [newName, setNewName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState<string>(ADMIN_CATEGORIES[0].slug);
  const [newSource, setNewSource] = useState<FulfillmentSource>('NIGHTBITE_STOCK');
  const [newDiet, setNewDiet] = useState<DietaryType>('VEG');
  const [newPriceRupees, setNewPriceRupees] = useState('45');
  const [newMrpRupees, setNewMrpRupees] = useState('50');
  const [newPackQty, setNewPackQty] = useState('1 Pack (75g)');
  const [newStockQty, setNewStockQty] = useState('30');

  const [selectedHostelTab, setSelectedHostelTab] = useState<string>('ALL');
  const [orderStatusFilter, setOrderStatusFilter] = useState<string>('ALL');

  const [batches, setBatches] = useState<BatchRow[]>([
    { id: 'b1', sku: 'NB-SNK-001', name: 'Kettle Masala Crunch Chips', batchCode: 'BATCH-001', expiryDate: '2027-06-30', qtyAvailable: 40, status: 'ACTIVE' },
    { id: 'b2', sku: 'NB-BEV-001', name: 'Chilled Cold Brew Coffee Can', batchCode: 'BATCH-002', expiryDate: '2027-05-15', qtyAvailable: 40, status: 'ACTIVE' },
  ]);
  const [grnSku, setGrnSku] = useState('NB-SNK-001');
  const [grnBatch, setGrnBatch] = useState('');
  const [grnQty, setGrnQty] = useState(25);
  const [settlementStatus, setSettlementStatus] = useState<'PENDING_APPROVAL' | 'APPROVED' | 'PAID'>('PENDING_APPROVAL');
  const [utr, setUtr] = useState('');

  const addAudit = (action: string, detail: string) => {
    setAuditLogs((prev) => [{ id: String(Date.now()), timestamp: new Date().toISOString(), action, detail }, ...prev].slice(0, 50));
  };

  useEffect(() => {
    apiClient
      .getCampuses()
      .then(async () => {
        setApiConnected(true);
        try {
          const [hRes, pRes, cfgRes] = await Promise.all([
            apiClient.getAdminHostels(),
            apiClient.getAdminProducts(),
            apiClient.getStoreConfig().catch(() => null),
          ]);
          if (hRes.hostels.length > 0) setHostels(hRes.hostels);
          if (pRes.products.length > 0) setProducts(pRes.products as unknown as CatalogProductView[]);
          if (cfgRes) {
            setDeliveryFeePaise(cfgRes.deliveryFeePaise);
            setProcessingFeePaise(cfgRes.processingFeePaise);
            setCommissionBps(cfgRes.commissionBps);
            setMaintenanceMode(cfgRes.maintenanceMode);
            setCampusSuspended(cfgRes.campusSuspended);
          }
        } catch {
          // Requires authenticated admin JWT session on backend
        }
      })
      .catch(() => setApiConnected(false));
  }, [apiClient]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productFilter === 'NIGHTBITE_STOCK' && p.fulfillmentSource !== 'NIGHTBITE_STOCK') return false;
      if (productFilter === 'CANTEEN_FRESH' && p.fulfillmentSource !== 'CANTEEN_FRESH') return false;
      if (productFilter === 'LOW_STOCK' && (p.availableQty === null || p.availableQty > 5)) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, productSearch, productFilter]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (selectedHostelTab !== 'ALL' && o.hostelCode !== selectedHostelTab) return false;
      if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
      return true;
    });
  }, [orders, selectedHostelTab, orderStatusFilter]);

  const ordersByHostel = useMemo(() => {
    const map = new Map<string, AdminOrderRow[]>();
    for (const o of filteredOrders) {
      const list = map.get(o.hostelCode) ?? [];
      list.push(o);
      map.set(o.hostelCode, list);
    }
    return Array.from(map.entries());
  }, [filteredOrders]);

  const lowStockCount = products.filter((p) => p.availableQty !== null && p.availableQty <= 5).length;
  const totalBlocksCount = hostels.reduce((s, h) => s + (h.blocks?.length ?? 0), 0);

  const totalGmvPaise = orders.filter((o) => o.status !== 'CANCELLED').reduce((s, o) => s + o.totalPayablePaise, 0);
  const ownedGrossPaise = orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((s, o) => s + o.items.filter((i) => i.fulfillmentSource === 'NIGHTBITE_STOCK').reduce((x, i) => x + i.unitPricePaise * i.quantity, 0), 0);
  const partnerGrossPaise = orders
    .filter((o) => o.status !== 'CANCELLED')
    .reduce((s, o) => s + o.items.filter((i) => i.fulfillmentSource === 'CANTEEN_FRESH').reduce((x, i) => x + i.unitPricePaise * i.quantity, 0), 0);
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
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-3xl border border-[#E5E7EB] bg-white p-7 space-y-5 shadow-sm">
          <div className="text-center space-y-1.5">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111827]">
              <ShieldAlert className="h-6 w-6 text-[#FB923C]" />
            </div>
            <span className="inline-block rounded-full bg-[#FFF7ED] border border-[#FDBA74] px-2.5 py-0.5 text-[10px] font-extrabold text-[#C2410C] mt-1">
              DEDICATED ADMIN WEBSITE · SEPARATE FROM STOREFRONT
            </span>
            <h1 className="font-display text-2xl font-black text-[#111827]">NIGHTBITE Operations Admin</h1>
            <p className="text-xs text-[#6B7280]">
              Dedicated portal for Hostels, Blocks, Catalogue CRUD, Hostel Order Dispatch, Support &amp; Settlements.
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
              <label htmlFor="ad-email" className="block text-xs font-bold mb-1">Operator Email</label>
              <input id="ad-email" type="email" required value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5" />
            </div>
            <div>
              <label htmlFor="ad-mfa" className="block text-xs font-bold mb-1">6-Digit MFA Code</label>
              <input id="ad-mfa" required pattern="\d{6}" maxLength={6} value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 tracking-widest text-center font-black" />
            </div>
            <NbButton type="submit" size="lg" className="w-full">
              <Lock className="h-4 w-4 text-[#FB923C]" /> Sign In to Admin Console
            </NbButton>
          </form>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'hostels', label: `Hostels & Blocks (${hostels.length})`, icon: <Building2 className="h-4 w-4" /> },
    { id: 'orders', label: `Orders by Hostel (${orders.length})`, icon: <Truck className="h-4 w-4" /> },
    { id: 'products', label: `Products & Stock (${products.length})`, icon: <PackagePlus className="h-4 w-4" /> },
    { id: 'overview', label: 'Analytics & Config', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'partners', label: 'Canteen Kitchens', icon: <ChefHat className="h-4 w-4" /> },
    { id: 'inventory', label: 'FEFO Batches', icon: <Boxes className="h-4 w-4" /> },
    { id: 'support', label: `Support Tickets (${tickets.length})`, icon: <LifeBuoy className="h-4 w-4" /> },
    { id: 'finance', label: 'Finance & Audit', icon: <IndianRupee className="h-4 w-4" /> },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      {/* Header */}
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E5E7EB] bg-white p-5 shadow-xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded bg-[#111827] px-2 py-0.5 text-[10px] font-black text-white">ADMIN PORTAL</span>
            <span className={`inline-flex items-center gap-1 rounded px-2 py-0.5 text-[10px] font-extrabold ${
              apiConnected ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#FFF7ED] border border-[#FDBA74] text-[#C2410C]'
            }`}>
              <Server className="h-3 w-3" />
              {apiConnected ? `Connected to Live API (${apiBaseUrl})` : 'Local Preview (Set NEXT_PUBLIC_API_BASE_URL for Live Cross-Site Sync)'}
            </span>
          </div>
          <h1 className="font-display text-2xl font-black text-[#111827] mt-1">NIGHTBITE Command Center</h1>
          <p className="text-xs text-[#6B7280]">
            Operator: <strong>{staffEmail}</strong> · {hostels.length} Hostels · {totalBlocksCount} Blocks · {products.length} SKUs
          </p>
        </div>
        <div className="flex items-center gap-2">
          <a
            href={customerSiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-[36px] items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 text-xs font-bold text-[#111827] hover:bg-[#F7F8FA]"
          >
            Customer Site <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <NbButton size="sm" variant="secondary" onClick={() => setAuthorized(false)}>
            <Lock className="h-3.5 w-3.5" /> Lock
          </NbButton>
        </div>
      </header>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <aside className="lg:col-span-3 space-y-2 rounded-2xl border border-[#E5E7EB] bg-white p-3 shadow-xs lg:sticky lg:top-6">
          <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#6B7280]">Modules</p>
          <nav aria-label="Admin sections" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold text-left cursor-pointer transition-colors ${
                  activeTab === tab.id ? 'bg-[#111827] text-white' : 'text-[#4B5563] hover:bg-[#F7F8FA] hover:text-[#111827]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="lg:col-span-9 space-y-5">
          {/* HOSTELS & BLOCKS */}
          {activeTab === 'hostels' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
                <div>
                  <h2 className="font-display text-lg font-black text-[#111827]">Hostels &amp; Block Management</h2>
                  <p className="text-xs text-[#6B7280]">Add campus hostels, add/pause/remove blocks, and control room-door delivery.</p>
                </div>
                <NbButton size="sm" variant="accent" onClick={() => setShowAddHostelForm((v) => !v)}>
                  <Plus className="h-4 w-4" /> {showAddHostelForm ? 'Close Form' : 'Add New Hostel'}
                </NbButton>
              </div>

              {showAddHostelForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const code = newHostelCode.trim().toUpperCase();
                    if (!code || !newHostelName.trim()) return;
                    const blocks = newHostelBlocks
                      .split(',')
                      .map((s) => s.trim().toUpperCase())
                      .filter(Boolean);
                    const id = crypto.randomUUID();
                    const nextHostel: HostelDeliveryPoint = {
                      hostelId: id,
                      hostelCode: code,
                      hostelName: newHostelName.trim(),
                      isPilot: false,
                      isServiceable: true,
                      roomDeliveryAuthorized: newRoomDelivery,
                      deliveryLocationId: crypto.randomUUID(),
                      locationLabel: newRoomDelivery ? 'Block & Room Delivery' : 'Hostel Gate',
                      handoverInstructions: 'Delivered with 6-digit OTP verification.',
                      deliveryFeePaise: Math.max(0, Math.round(Number(newHostelFeeRupees) * 100)),
                      minOrderPaise: 7900,
                      estimatedMinutesMin: 12,
                      estimatedMinutesMax: 22,
                      blocks: blocks.map((b) => ({ id: `${id}-${b}`, code: b, name: `Block ${b}`, isActive: true })),
                    };
                    setHostels((prev) => [...prev, nextHostel]);
                    addAudit('HOSTEL_ADDED', `Added ${code} (${nextHostel.hostelName}) with blocks ${blocks.join(', ')}`);
                    if (apiConnected) {
                      apiClient.createAdminHostel({
                        hostelCode: code,
                        hostelName: newHostelName.trim(),
                        blocks,
                        deliveryFeePaise: nextHostel.deliveryFeePaise,
                        roomDeliveryAuthorized: newRoomDelivery,
                      }).catch(() => {});
                    }
                    setNewHostelName('');
                    setShowAddHostelForm(false);
                  }}
                  className="rounded-2xl border border-[#FDBA74] bg-white p-5 space-y-4 shadow-sm text-xs"
                >
                  <h3 className="font-display text-base font-black">Add New Hostel</h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div><label className="block font-bold mb-1">Hostel Code *</label><input required value={newHostelCode} onChange={(e) => setNewHostelCode(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 font-bold uppercase" /></div>
                    <div className="sm:col-span-2"><label className="block font-bold mb-1">Hostel Name *</label><input required value={newHostelName} onChange={(e) => setNewHostelName(e.target.value)} placeholder="e.g. Boys Hostel 15" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /></div>
                    <div className="sm:col-span-2"><label className="block font-bold mb-1">Blocks (comma separated) *</label><input required value={newHostelBlocks} onChange={(e) => setNewHostelBlocks(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 uppercase font-bold" /></div>
                    <div><label className="block font-bold mb-1">Delivery Fee (₹)</label><input type="number" min="0" value={newHostelFeeRupees} onChange={(e) => setNewHostelFeeRupees(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /></div>
                  </div>
                  <label className="flex items-center gap-2 font-bold cursor-pointer"><input type="checkbox" checked={newRoomDelivery} onChange={(e) => setNewRoomDelivery(e.target.checked)} className="h-4 w-4" /> Enable direct Room-Door Delivery</label>
                  <div className="flex justify-end gap-2"><NbButton type="button" size="sm" variant="secondary" onClick={() => setShowAddHostelForm(false)}>Cancel</NbButton><NbButton type="submit" size="sm">+ Save Hostel</NbButton></div>
                </form>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {hostels.map((h) => {
                  const draftBlk = blockDraftByHostel[h.hostelId] ?? '';
                  return (
                    <div key={h.hostelId} className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-4 shadow-xs">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-[#111827] px-2 py-0.5 text-xs font-black text-white">{h.hostelCode}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${h.isServiceable !== false ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#FEF2F2] text-[#DC2626]'}`}>
                              {h.isServiceable !== false ? 'SERVICEABLE' : 'PAUSED'}
                            </span>
                          </div>
                          <h3 className="font-display font-extrabold text-base mt-1">{h.hostelName}</h3>
                          <p className="text-[11px] text-[#6B7280]">Fee: {formatInrPaise(h.deliveryFeePaise)} · Min: {formatInrPaise(h.minOrderPaise)}</p>
                        </div>
                        {hostels.length > 1 && (
                          <button type="button" onClick={() => { setHostels((p) => p.filter((x) => x.hostelId !== h.hostelId)); addAudit('HOSTEL_REMOVED', h.hostelCode); }} className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#DC2626] cursor-pointer" aria-label={`Remove ${h.hostelCode}`}><Trash2 className="h-3.5 w-3.5" /></button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs">
                        <NbButton size="sm" variant="secondary" onClick={() => setHostels((p) => p.map((x) => (x.hostelId === h.hostelId ? { ...x, isServiceable: x.isServiceable === false } : x)))}>
                          {h.isServiceable !== false ? 'Pause Hostel' : 'Enable Hostel'}
                        </NbButton>
                        <NbButton size="sm" variant="secondary" onClick={() => setHostels((p) => p.map((x) => (x.hostelId === h.hostelId ? { ...x, roomDeliveryAuthorized: !x.roomDeliveryAuthorized } : x)))}>
                          {h.roomDeliveryAuthorized ? 'Room Delivery: ON' : 'Room Delivery: OFF'}
                        </NbButton>
                      </div>

                      <div className="pt-3 border-t border-[#F3F4F6] space-y-2.5 text-xs">
                        <p className="font-bold">Blocks ({(h.blocks ?? []).length})</p>
                        <div className="flex flex-wrap gap-1.5">
                          {(h.blocks ?? []).map((b) => (
                            <div key={b.code} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-bold ${b.isActive ? 'border-[#E5E7EB] bg-[#F7F8FA]' : 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'}`}>
                              <button type="button" onClick={() => setHostels((p) => p.map((x) => x.hostelId === h.hostelId ? { ...x, blocks: (x.blocks ?? []).map((blk) => blk.code === b.code ? { ...blk, isActive: !blk.isActive } : blk) } : x))} className="cursor-pointer">
                                {b.name} {b.isActive ? '' : '(Paused)'}
                              </button>
                              <button type="button" onClick={() => setHostels((p) => p.map((x) => x.hostelId === h.hostelId && (x.blocks?.length ?? 0) > 1 ? { ...x, blocks: (x.blocks ?? []).filter((blk) => blk.code !== b.code) } : x))} className="text-[#9CA3AF] hover:text-[#DC2626] cursor-pointer">×</button>
                            </div>
                          ))}
                        </div>
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            const code = draftBlk.trim().toUpperCase();
                            if (!code || h.blocks?.some((blk) => blk.code === code)) return;
                            setHostels((p) => p.map((x) => x.hostelId === h.hostelId ? { ...x, blocks: [...(x.blocks ?? []), { id: `${h.hostelId}-${code}`, code, name: `Block ${code}`, isActive: true }] } : x));
                            if (apiConnected) apiClient.addAdminHostelBlock(h.hostelId, { code, name: `Block ${code}`, isActive: true }).catch(() => {});
                            setBlockDraftByHostel((p) => ({ ...p, [h.hostelId]: '' }));
                          }}
                          className="flex gap-2"
                        >
                          <input value={draftBlk} onChange={(e) => setBlockDraftByHostel((p) => ({ ...p, [h.hostelId]: e.target.value }))} placeholder="New block (e.g. E)" maxLength={12} className="flex-1 rounded-lg border border-[#E5E7EB] bg-[#F7F8FA] px-2.5 py-1.5 text-xs font-bold uppercase" />
                          <NbButton type="submit" size="sm">+ Block</NbButton>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ORDERS BY HOSTEL */}
          {activeTab === 'orders' && (
            <section className="space-y-4">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4 space-y-3 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-black">Orders Separated by Hostel &amp; Block</h2>
                  <NbButton size="sm" variant="secondary" onClick={() => apiClient.getAdminOrders().then((r) => setOrders(r.orders as unknown as AdminOrderRow[])).catch(() => {})}>
                    Refresh Live Orders
                  </NbButton>
                </div>
                <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                  <button type="button" onClick={() => setSelectedHostelTab('ALL')} className={`rounded-lg px-3 py-1.5 cursor-pointer ${selectedHostelTab === 'ALL' ? 'bg-[#111827] text-white' : 'bg-[#F7F8FA] text-[#4B5563]'}`}>
                    All Hostels ({orders.length})
                  </button>
                  {hostels.map((h) => (
                    <button key={h.hostelId} type="button" onClick={() => setSelectedHostelTab(h.hostelCode)} className={`rounded-lg px-3 py-1.5 cursor-pointer ${selectedHostelTab === h.hostelCode ? 'bg-[#C2410C] text-white' : 'bg-[#FFF7ED] text-[#C2410C]'}`}>
                      {h.hostelCode} ({orders.filter((o) => o.hostelCode === h.hostelCode).length})
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-1.5 text-[11px] font-bold pt-1 border-t border-[#F3F4F6]">
                  {['ALL', 'CONFIRMED', 'IN_PREPARATION', 'READY_FOR_PICKUP', 'OUT_FOR_DELIVERY', 'DELIVERED'].map((st) => (
                    <button key={st} type="button" onClick={() => setOrderStatusFilter(st)} className={`rounded-md px-2.5 py-1 cursor-pointer ${orderStatusFilter === st ? 'bg-[#111827] text-white' : 'bg-[#F7F8FA] text-[#4B5563]'}`}>{st}</button>
                  ))}
                </div>
              </div>

              {ordersByHostel.length === 0 ? (
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-10 text-center text-sm text-[#6B7280] shadow-xs">
                  No orders in queue yet. Once connected to your live API, incoming customer orders group automatically here by Hostel &amp; Block.
                </div>
              ) : (
                ordersByHostel.map(([code, hostelOrders]) => (
                  <div key={code} className="rounded-2xl border border-[#E5E7EB] bg-white overflow-hidden shadow-xs">
                    <div className="bg-[#FAFAFC] border-b border-[#E5E7EB] px-5 py-3 flex justify-between items-center">
                      <span className="font-display font-black text-sm">{code} · {hostelOrders.length} Order(s)</span>
                    </div>
                    <div className="divide-y divide-[#F3F4F6]">
                      {hostelOrders.map((o) => (
                        <div key={o.orderId} className="p-4 flex flex-wrap justify-between gap-4 text-xs">
                          <div>
                            <p className="font-black text-sm">{o.orderNumber} · Block {o.blockCode} · Room {o.roomNumber}</p>
                            <p className="text-[#6B7280]">{o.customerName} · {formatInrPaise(o.totalPayablePaise)}</p>
                          </div>
                          <span className="rounded bg-[#F0FDF4] px-2.5 py-1 font-extrabold text-[#15803D]">{o.status}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </section>
          )}

          {/* PRODUCTS & STOCK */}
          {activeTab === 'products' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
                <div>
                  <h2 className="font-display text-lg font-black">Catalogue &amp; Product Control</h2>
                  <p className="text-xs text-[#6B7280]">Add, reprice, pause, restock, or remove Snacks &amp; Canteen products.</p>
                </div>
                <div className="flex gap-2">
                  <NbButton size="sm" variant="secondary" onClick={() => setProducts(INITIAL_PRODUCTS)}><RotateCcw className="h-3.5 w-3.5" /> Reset</NbButton>
                  <NbButton size="sm" variant="accent" onClick={() => setShowAddProductForm((v) => !v)}><Plus className="h-4 w-4" /> Add Product</NbButton>
                </div>
              </div>

              {showAddProductForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const pricePaise = Math.round(Number(newPriceRupees) * 100);
                    const mrpPaise = Math.round(Number(newMrpRupees) * 100);
                    if (!newName.trim() || pricePaise > mrpPaise) return;
                    const created: CatalogProductView = {
                      id: crypto.randomUUID(),
                      variantId: crypto.randomUUID(),
                      sku: newSku.trim().toUpperCase(),
                      slug: `${newName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString().slice(-3)}`,
                      name: newName.trim(),
                      categorySlug: newCatSlug,
                      categoryName: ADMIN_CATEGORIES.find((c) => c.slug === newCatSlug)?.name ?? 'Snacks',
                      sellerId: newSource === 'CANTEEN_FRESH' ? '11111111-1111-4111-8111-111111111102' : '11111111-1111-4111-8111-111111111101',
                      sellerDisplayName: newSource === 'CANTEEN_FRESH' ? 'Hostel Courtyard Canteen' : 'NIGHTBITE Pantry Store',
                      fulfillmentSource: newSource,
                      dietaryType: newDiet,
                      prepTimeMinutes: newSource === 'CANTEEN_FRESH' ? 14 : 0,
                      isSponsored: false,
                      taxClassification: newSource === 'CANTEEN_FRESH' ? 'ECO_SEC_9_5_RESTAURANT' : 'PACKAGED_GOODS_GST',
                      gstRateBps: newSource === 'CANTEEN_FRESH' ? 500 : 1200,
                      inStock: true,
                      availableQty: newSource === 'CANTEEN_FRESH' ? null : Number(newStockQty),
                      imageUrl: '/images/products/chips.svg',
                      disclosure: {
                        genericName: newName.trim(),
                        packQuantity: newPackQty,
                        netWeightValue: 100,
                        netWeightUnit: 'g',
                        unitPriceDisplay: `₹${(pricePaise / 100).toFixed(2)}`,
                        mrpPaise,
                        sellingPricePaise: pricePaise,
                        prior30dLowestPaise: mrpPaise,
                        countryOfOrigin: 'India',
                        manufacturerDetails: 'NIGHTBITE Approved Partner',
                        importerDetails: null,
                        consumerCareEmail: 'support@nightbite.example',
                        consumerCarePhone: '+91-0000000000',
                        storageRequirements: 'Store hygienically.',
                        ingredientsText: 'Approved food ingredients.',
                        allergens: [],
                        fssaiLicenseNumber: '10026063000000',
                      },
                    };
                    setProducts((p) => [created, ...p]);
                    addAudit('PRODUCT_CREATED', `${created.sku} · ${created.name}`);
                    if (apiConnected) apiClient.createAdminProduct({ ...created, initialStockQty: Number(newStockQty) }).catch(() => {});
                    setNewName('');
                    setShowAddProductForm(false);
                  }}
                  className="rounded-2xl border border-[#FDBA74] bg-white p-5 space-y-4 shadow-sm text-xs"
                >
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div><label className="block font-bold mb-1">SKU *</label><input required value={newSku} onChange={(e) => setNewSku(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 font-mono uppercase" /></div>
                    <div className="sm:col-span-2"><label className="block font-bold mb-1">Product Title *</label><input required value={newName} onChange={(e) => setNewName(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /></div>
                    <div><label className="block font-bold mb-1">Category</label><select value={newCatSlug} onChange={(e) => setNewCatSlug(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2">{ADMIN_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
                    <div><label className="block font-bold mb-1">Stream</label><select value={newSource} onChange={(e) => setNewSource(e.target.value as FulfillmentSource)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2"><option value="NIGHTBITE_STOCK">Our Snacks</option><option value="CANTEEN_FRESH">Order from Canteen</option></select></div>
                    <div><label className="block font-bold mb-1">Diet</label><select value={newDiet} onChange={(e) => setNewDiet(e.target.value as DietaryType)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2"><option value="VEG">VEG</option><option value="VEGAN">VEGAN</option><option value="EGG">EGG</option><option value="NON_VEG">NON_VEG</option></select></div>
                    <div><label className="block font-bold mb-1">Selling Price (₹) *</label><input type="number" min="1" required value={newPriceRupees} onChange={(e) => setNewPriceRupees(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 font-bold" /></div>
                    <div><label className="block font-bold mb-1">MRP (₹) *</label><input type="number" min="1" required value={newMrpRupees} onChange={(e) => setNewMrpRupees(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /></div>
                    <div><label className="block font-bold mb-1">Pack / Stock</label><input value={newPackQty} onChange={(e) => setNewPackQty(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" /></div>
                  </div>
                  <div className="flex justify-end gap-2"><NbButton type="button" size="sm" variant="secondary" onClick={() => setShowAddProductForm(false)}>Cancel</NbButton><NbButton type="submit" size="sm">Publish SKU</NbButton></div>
                </form>
              )}

              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E5E7EB] bg-white p-3.5 text-xs shadow-xs">
                <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2">
                  <Search className="h-4 w-4 text-[#6B7280]" />
                  <input type="search" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search SKU or name..." className="w-full bg-transparent focus:outline-none" />
                </div>
                {(['ALL', 'NIGHTBITE_STOCK', 'CANTEEN_FRESH', 'LOW_STOCK'] as const).map((f) => (
                  <button key={f} type="button" onClick={() => setProductFilter(f)} className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${productFilter === f ? 'bg-[#111827] text-white' : 'bg-[#F7F8FA] text-[#4B5563]'}`}>
                    {f === 'ALL' ? 'All' : f === 'NIGHTBITE_STOCK' ? 'Our Snacks' : f === 'CANTEEN_FRESH' ? 'Canteen' : `Low (${lowStockCount})`}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E5E7EB] bg-[#FAFAFC] text-[#6B7280]"><tr><th className="p-3.5">SKU / Title</th><th className="p-3.5">Stream</th><th className="p-3.5">Price / MRP</th><th className="p-3.5">Stock</th><th className="p-3.5">Status</th><th className="p-3.5 text-right">Actions</th></tr></thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {filteredProducts.map((p) => {
                      const editing = editingId === p.id;
                      return (
                        <tr key={p.id}>
                          <td className="p-3.5"><span className="font-mono font-bold block">{p.sku}</span><span className="font-extrabold">{p.name}</span></td>
                          <td className="p-3.5">{p.fulfillmentSource === 'CANTEEN_FRESH' ? 'Canteen' : 'Snacks'}</td>
                          <td className="p-3.5">
                            {editing ? <input type="number" min="1" value={editPriceRupees} onChange={(e) => setEditPriceRupees(e.target.value)} className="w-20 rounded border px-2 py-1" /> : formatInrPaise(p.disclosure.sellingPricePaise)}
                          </td>
                          <td className="p-3.5">
                            {editing && p.availableQty !== null ? <input type="number" min="0" value={editStockQty} onChange={(e) => setEditStockQty(e.target.value)} className="w-16 rounded border px-2 py-1" /> : p.availableQty ?? 'Fresh'}
                          </td>
                          <td className="p-3.5">
                            <button type="button" onClick={() => setProducts((prev) => prev.map((x) => x.id === p.id ? { ...x, inStock: !x.inStock } : x))} className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold cursor-pointer ${p.inStock ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#FEF2F2] text-[#DC2626]'}`}>
                              {p.inStock ? 'LIVE' : 'PAUSED'}
                            </button>
                          </td>
                          <td className="p-3.5 text-right space-x-1">
                            {editing ? (
                              <NbButton size="sm" onClick={() => {
                                const priceP = Math.round(Number(editPriceRupees) * 100);
                                setProducts((prev) => prev.map((x) => x.id === p.id ? { ...x, availableQty: x.availableQty === null ? null : Number(editStockQty), disclosure: { ...x.disclosure, sellingPricePaise: priceP, mrpPaise: Math.max(x.disclosure.mrpPaise, priceP) } } : x));
                                setEditingId(null);
                              }}>Save</NbButton>
                            ) : (
                              <button type="button" onClick={() => { setEditingId(p.id); setEditPriceRupees(String(p.disclosure.sellingPricePaise / 100)); setEditStockQty(String(p.availableQty ?? 0)); }} className="rounded border p-1.5 cursor-pointer" aria-label={`Edit ${p.name}`}><Pencil className="h-3.5 w-3.5" /></button>
                            )}
                            <button type="button" onClick={() => { setProducts((prev) => prev.filter((x) => x.id !== p.id)); addAudit('PRODUCT_DELETED', p.sku); if (apiConnected) apiClient.deleteAdminProduct(p.id).catch(() => {}); }} className="rounded border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#DC2626] cursor-pointer" aria-label={`Delete ${p.name}`}><Trash2 className="h-3.5 w-3.5" /></button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* OVERVIEW & STORE CONFIG */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <section className="grid gap-4 sm:grid-cols-4 text-xs">
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4"><p className="text-[#6B7280]">Gross Merchandise Value</p><p className="mt-1 text-xl font-black">{formatInrPaise(totalGmvPaise)}</p></div>
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4"><p className="text-[#6B7280]">Our Snacks Revenue</p><p className="mt-1 text-xl font-black">{formatInrPaise(ownedGrossPaise)}</p></div>
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4"><p className="text-[#6B7280]">Commission Earned</p><p className="mt-1 text-xl font-black text-[#15803D]">{formatInrPaise(partnerSplit.commissionPaise)}</p></div>
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-4"><p className="text-[#6B7280]">Active Hostels</p><p className="mt-1 text-xl font-black">{hostels.filter((h) => h.isServiceable !== false).length}</p></div>
              </section>
              <section className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 flex items-center justify-between"><span className="font-bold text-sm">Maintenance Mode</span><NbButton size="sm" variant={maintenanceMode ? 'danger' : 'secondary'} onClick={() => setMaintenanceMode((v) => !v)}>{maintenanceMode ? 'ACTIVE' : 'Enable'}</NbButton></div>
                <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 flex items-center justify-between"><span className="font-bold text-sm">Emergency Campus Suspension</span><NbButton size="sm" variant={campusSuspended ? 'danger' : 'secondary'} onClick={() => setCampusSuspended((v) => !v)}>{campusSuspended ? 'SUSPENDED' : 'Suspend'}</NbButton></div>
              </section>
              <section className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4 text-xs">
                <div>
                  <h2 className="font-display text-base font-black text-[#111827]">Delivery Charges &amp; Processing Fee (No Taxes)</h2>
                  <p className="text-[#6B7280] mt-0.5">Configure the only two charges applied at checkout: Delivery Charges and Processing Fee.</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-3">
                  <div>
                    <label htmlFor="admin-delivery-fee" className="block font-bold mb-1">Delivery Charges (₹)</label>
                    <input
                      id="admin-delivery-fee"
                      type="number"
                      min="0"
                      step="1"
                      value={Math.round(deliveryFeePaise / 100)}
                      onChange={(e) => setDeliveryFeePaise(Math.max(0, Math.round(Number(e.target.value || 0) * 100)))}
                      className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 font-bold"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-processing-fee" className="block font-bold mb-1">Processing Fee (₹)</label>
                    <input
                      id="admin-processing-fee"
                      type="number"
                      min="0"
                      step="1"
                      value={Math.round(processingFeePaise / 100)}
                      onChange={(e) => setProcessingFeePaise(Math.max(0, Math.round(Number(e.target.value || 0) * 100)))}
                      className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2 font-bold"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-commission-bps" className="block font-bold mb-1">Partner Commission (bps)</label>
                    <input
                      id="admin-commission-bps"
                      type="number"
                      min="0"
                      value={commissionBps}
                      onChange={(e) => setCommissionBps(Math.max(0, Number(e.target.value || 0)))}
                      className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F3F4F6]">
                  <p className="text-[#4B5563]">
                    Active Customer Charges: <strong>Delivery {formatInrPaise(deliveryFeePaise)}</strong> + <strong>Processing {formatInrPaise(processingFeePaise)}</strong> (Taxes: ₹0)
                  </p>
                  <NbButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      const nextPayload = {
                        maintenanceMode,
                        campusSuspended,
                        commissionBps,
                        deliveryFeePaise,
                        processingFeePaise,
                        canteenAccepting,
                        canteenCapacity,
                      };
                      try {
                        localStorage.setItem('nb_store_config_v1', JSON.stringify(nextPayload));
                      } catch { /* ignore */ }
                      addAudit('FEE_CONFIG_UPDATED', `Delivery ₹${(deliveryFeePaise / 100).toFixed(0)} · Processing ₹${(processingFeePaise / 100).toFixed(0)}`);
                      if (apiConnected) {
                        apiClient
                          .updateAdminSetting('pilot.assumptions', {
                            defaultDeliveryFeePaise: deliveryFeePaise,
                            defaultProcessingFeePaise: processingFeePaise,
                            defaultCommissionBps: commissionBps,
                            maintenanceMode,
                            campusSuspended,
                          })
                          .catch(() => {});
                      }
                      setFeeSavedMsg(`Saved: Delivery ₹${(deliveryFeePaise / 100).toFixed(0)} + Processing ₹${(processingFeePaise / 100).toFixed(0)}`);
                    }}
                  >
                    Save Fee Settings
                  </NbButton>
                </div>
                {feeSavedMsg && <p className="font-bold text-[#15803D]">{feeSavedMsg}</p>}
              </section>
            </div>
          )}

          {activeTab === 'partners' && (
            <section className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-4 shadow-xs max-w-md">
              <div className="flex justify-between items-center"><h2 className="font-bold">Hostel Courtyard Canteen</h2><span className="rounded-full bg-[#F0FDF4] px-2 py-0.5 text-[10px] font-bold text-[#15803D]">APPROVED</span></div>
              <div className="flex justify-between items-center text-xs"><span className="font-bold">Accepting Orders: {canteenAccepting ? 'OPEN' : 'PAUSED'}</span><NbButton size="sm" variant="secondary" onClick={() => setCanteenAccepting((v) => !v)}>{canteenAccepting ? 'Pause Kitchen' : 'Resume'}</NbButton></div>
              <div><label className="block text-xs font-bold mb-1">Max Concurrent Orders: {canteenCapacity}</label><input type="range" min={5} max={30} value={canteenCapacity} onChange={(e) => setCanteenCapacity(Number(e.target.value))} className="w-full accent-[#C2410C]" /></div>
            </section>
          )}

          {activeTab === 'inventory' && (
            <div className="space-y-4">
              <form onSubmit={(e) => { e.preventDefault(); if (!grnBatch.trim()) return; setBatches((p) => [{ id: String(Date.now()), sku: grnSku, name: grnSku, batchCode: grnBatch.toUpperCase(), expiryDate: '2027-09-30', qtyAvailable: grnQty, status: 'ACTIVE' }, ...p]); setGrnBatch(''); }} className="grid gap-3 sm:grid-cols-4 rounded-2xl border border-[#E5E7EB] bg-white p-4 text-xs items-end">
                <div><label className="block font-bold mb-1">SKU</label><select value={grnSku} onChange={(e) => setGrnSku(e.target.value)} className="w-full rounded-xl border px-3 py-2">{products.filter((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK').map((p) => <option key={p.sku} value={p.sku}>{p.sku}</option>)}</select></div>
                <div><label className="block font-bold mb-1">Batch Code</label><input required value={grnBatch} onChange={(e) => setGrnBatch(e.target.value)} className="w-full rounded-xl border px-3 py-2" /></div>
                <div><label className="block font-bold mb-1">Qty</label><input type="number" min={1} value={grnQty} onChange={(e) => setGrnQty(Number(e.target.value))} className="w-full rounded-xl border px-3 py-2" /></div>
                <NbButton type="submit" size="sm">Record GRN</NbButton>
              </form>
              <div className="rounded-2xl border border-[#E5E7EB] bg-white overflow-x-auto text-xs">
                <table className="w-full text-left"><thead className="border-b bg-[#FAFAFC]"><tr><th className="p-3">SKU</th><th className="p-3">Batch</th><th className="p-3">Avail</th><th className="p-3">Status</th><th className="p-3">Action</th></tr></thead>
                  <tbody className="divide-y">{batches.map((b) => <tr key={b.id}><td className="p-3 font-mono">{b.sku}</td><td className="p-3">{b.batchCode}</td><td className="p-3 font-bold">{b.qtyAvailable}</td><td className="p-3">{b.status}</td><td className="p-3"><NbButton size="sm" variant="secondary" onClick={() => setBatches((p) => p.map((x) => x.id === b.id ? { ...x, status: x.status === 'ACTIVE' ? 'QUARANTINED' : 'ACTIVE' } : x))}>{b.status === 'ACTIVE' ? 'Quarantine' : 'Restore'}</NbButton></td></tr>)}</tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'support' && (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-3 shadow-xs">
              <div className="flex justify-between items-center"><h2 className="font-display text-lg font-black">Customer Grievance Desk</h2><NbButton size="sm" variant="secondary" onClick={() => apiClient.getAdminSupportTickets().then((r) => setTickets(r.tickets as unknown as AdminTicketRow[])).catch(() => {})}>Sync Tickets</NbButton></div>
              {tickets.length === 0 ? <p className="text-xs text-[#6B7280]">No open support tickets fetched.</p> : tickets.map((t) => <div key={t.id} className="border rounded-xl p-3 text-xs flex justify-between"><span><strong>{t.ticketNumber}</strong> · {t.subject}</span><span>{t.status}</span></div>)}
            </div>
          )}

          {activeTab === 'finance' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 flex flex-wrap justify-between items-center gap-3">
                <div><h2 className="font-bold">Weekly Settlement #STL-W50</h2><p className="text-xs text-[#6B7280]">Status: {settlementStatus} {utr ? `· UTR: ${utr}` : ''}</p></div>
                <div className="flex gap-2">
                  {settlementStatus === 'PENDING_APPROVAL' && <NbButton size="sm" onClick={() => setSettlementStatus('APPROVED')}>Approve</NbButton>}
                  {settlementStatus === 'APPROVED' && (<><input value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="UTR Ref" className="border rounded px-2 py-1 text-xs" /><NbButton size="sm" onClick={() => { if (utr.trim()) setSettlementStatus('PAID'); }}>Mark Paid</NbButton></>)}
                </div>
              </div>
              <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 text-xs space-y-2">
                <h3 className="font-bold text-sm flex items-center gap-1.5"><ClipboardList className="h-4 w-4 text-[#C2410C]" /> Audit Log ({auditLogs.length})</h3>
                {auditLogs.map((a) => <div key={a.id} className="flex justify-between border-b py-1.5"><span><strong>{a.action}</strong> {a.detail}</span><span className="text-[#6B7280]">{new Date(a.timestamp).toLocaleTimeString()}</span></div>)}
              </div>
              <div className="rounded-2xl border border-[#E5E7EB] bg-white overflow-x-auto text-xs">
                <table className="w-full text-left"><thead className="border-b bg-[#FAFAFC]"><tr><th className="p-3">Account</th><th className="p-3">Side</th><th className="p-3">Amount</th></tr></thead>
                  <tbody className="divide-y">{sampleJournal.map((j, i) => <tr key={i}><td className="p-3 font-mono">{j.accountCode}</td><td className="p-3 font-bold">{j.side}</td><td className="p-3">{formatInrPaise(j.amountPaise)}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
