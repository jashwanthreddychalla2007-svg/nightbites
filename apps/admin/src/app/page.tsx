'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  Building2,
  Camera,
  CheckCircle2,
  ChefHat,
  ClipboardList,
  ExternalLink,
  Image as ImageIcon,
  IndianRupee,
  Layers,
  LifeBuoy,
  Lock,
  Moon,
  PackagePlus,
  PackageCheck,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  Sun,
  Tag,
  Trash2,
  Truck,
  UserCheck,
} from 'lucide-react';
import { ProductPhotoEditor } from '../components/ProductPhotoEditor';
import { SiteMediaPanel } from '../components/SiteMediaPanel';
import { StoreSettingsSection, type AdminThemePreference } from '../components/StoreSettingsSection';
import { AdminOrdersPanel, type AdminOrderView } from '../components/AdminOrdersPanel';
import {
  AuditLogsPanel,
  BannersPanel,
  CategoriesPanel,
  CouponsPanel,
  ReportsPanel,
  RidersPanel,
} from '../components/AdminOpsModules';
import {
  buildOrderCaptureLedgerEntries,
  calculatePartnerCommissionSplit,
  DEFAULT_PILOT_ASSUMPTIONS,
  evaluateWeeklyStoreStatus,
} from '@nightbite/business-rules';
import { isJwtTokenExpired, isSessionExpiredError, NightbiteApiClient } from '@nightbite/api-client';
import { formatHostelRoomAddress, formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import type {
  AdminBannerView,
  AdminCategoryView,
  AdminCouponView,
  AdminRiderView,
  CatalogProductView,
  CustomerOrderStatus,
  DietaryType,
  FulfillmentSource,
  HostelDeliveryPoint,
  HostelStockAllocationRow,
  SiteMediaConfig,
  StoreAvailabilityMode,
  WeeklyOperatingDay,
} from '@nightbite/domain-types';

type AdminTab =
  | 'overview'
  | 'orders'
  | 'hostels'
  | 'banners'
  | 'products'
  | 'categories'
  | 'media'
  | 'stock'
  | 'partners'
  | 'inventory'
  | 'riders'
  | 'coupons'
  | 'support'
  | 'reports'
  | 'finance'
  | 'settings'
  | 'audit';

const DEFAULT_SITE_MEDIA: SiteMediaConfig = {
  compactLogoUrl: '/images/brand/nightbite-logo-compact.svg',
  horizontalLogoUrl: '/images/brand/nightbite-logo-horizontal.svg',
  snacksPortalImageUrl: '/images/products/chips.svg',
  canteenPortalImageUrl: '/images/products/wrap.svg',
  categoryImages: {
    'chips-crisps': '/images/products/chips.svg',
    'cold-beverages': '/images/products/coldbrew.svg',
    'instant-meals': '/images/products/noodles.svg',
    'chocolates-sweets': '/images/products/chocolate.svg',
    'fresh-meals': '/images/products/wrap.svg',
    'study-combos': '/images/products/combo.svg',
  },
};

const DEFAULT_WEEKLY_HOURS: WeeklyOperatingDay[] = [
  { dayOfWeek: 1, dayName: 'Monday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 2, dayName: 'Tuesday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 3, dayName: 'Wednesday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 4, dayName: 'Thursday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 5, dayName: 'Friday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 6, dayName: 'Saturday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
  { dayOfWeek: 0, dayName: 'Sunday', isActive: true, opensAt: '18:30', closesAt: '22:30' },
];

const INITIAL_BANNERS: AdminBannerView[] = [
  {
    id: 'bn-1',
    title: 'Midnight Pantry & Fresh Hostel Kitchen',
    subtitle: 'Snacks from our hostel store and hot meals from campus canteen — one checkout, room delivery.',
    ctaLabel: 'Explore Snacks',
    ctaHref: '/snacks',
    imageUrl: '/images/banners/banner-1.svg',
    sortOrder: 1,
    isActive: true,
  },
];

const INITIAL_COUPONS: AdminCouponView[] = [
  {
    id: 'cp-1',
    code: 'WELCOME20',
    discountType: 'PERCENT_BPS',
    discountValue: 2000,
    maxDiscountPaise: 4000,
    minOrderPaise: 9900,
    firstOrderOnly: true,
    maxRedemptionsTotal: 1000,
    startsAt: new Date().toISOString(),
    endsAt: new Date(Date.now() + 90 * 86400000).toISOString(),
    isActive: true,
  },
  {
    id: 'cp-2',
    code: 'STUDY50',
    discountType: 'FLAT_PAISE',
    discountValue: 2500,
    maxDiscountPaise: 2500,
    minOrderPaise: 14900,
    firstOrderOnly: false,
    maxRedemptionsTotal: 1000,
    startsAt: new Date().toISOString(),
    endsAt: new Date(Date.now() + 90 * 86400000).toISOString(),
    isActive: true,
  },
];

type AdminOrderRow = AdminOrderView;

function normalizeAdminOrder(raw: Record<string, unknown>): AdminOrderRow {
  const note = typeof raw.customerNote === 'string' ? raw.customerNote : '';
  const blkMatch = note.match(/Block\s+([A-Za-z0-9-]+)/i);
  const rmMatch = note.match(/Room\s+([^·|]+)/i);
  const payMatch = note.match(/Pay:\s*([A-Z_]+)/i);
  const otpMatch = note.match(/OTP:\s*(\d{4,6})/i);
  const paymentStatus = String(raw.paymentStatus ?? 'AUTHORIZED');
  const inferredPay: 'COD' | 'UPI_ONLINE' =
    payMatch?.[1] === 'UPI' || (payMatch?.[1] !== 'COD' && paymentStatus === 'CAPTURED') ? 'UPI_ONLINE' : 'COD';

  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  return {
    orderId: String(raw.orderId ?? raw.id ?? ''),
    orderNumber: String(raw.orderNumber ?? ''),
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
    status: String(raw.status ?? raw.orderStatus ?? 'CONFIRMED') as CustomerOrderStatus,
    paymentStatus,
    hostelCode: String(raw.hostelCode ?? 'BH13'),
    hostelName: String(raw.hostelName ?? ''),
    blockCode: String(raw.blockCode ?? blkMatch?.[1]?.trim() ?? 'A'),
    roomNumber: String(raw.roomNumber ?? rmMatch?.[1]?.trim() ?? 'Gate'),
    customerName: String(raw.customerName ?? 'Campus Resident'),
    customerContact: String(raw.customerContact ?? raw.customerEmail ?? 'Verified Session'),
    paymentMethod: raw.paymentMethod === 'UPI_ONLINE' || raw.paymentMethod === 'COD' ? raw.paymentMethod : inferredPay,
    totalPayablePaise: Number(raw.totalPayablePaise ?? 0),
    deliveryFeePaise: Number(raw.deliveryFeePaise ?? 0),
    handoverOtpPreview:
      typeof raw.handoverOtpPreview === 'string'
        ? raw.handoverOtpPreview
        : otpMatch?.[1] ?? (note || undefined),
    deliveryStatus: typeof raw.deliveryStatus === 'string' ? raw.deliveryStatus : undefined,
    assignedRiderId: typeof raw.assignedRiderId === 'string' ? raw.assignedRiderId : undefined,
    assignedRiderName: typeof raw.assignedRiderName === 'string' ? raw.assignedRiderName : undefined,
    assignedRiderPhone: typeof raw.assignedRiderPhone === 'string' ? raw.assignedRiderPhone : undefined,
    items: rawItems.map((it) => {
      const obj = (it ?? {}) as Record<string, unknown>;
      return {
        title: String(obj.title ?? 'Item'),
        quantity: Number(obj.quantity ?? 1),
        unitPricePaise: Number(obj.unitPricePaise ?? 0),
        fulfillmentSource:
          obj.fulfillmentSource === 'CANTEEN_FRESH' || obj.taxClassification === 'ECO_SEC_9_5_RESTAURANT'
            ? 'CANTEEN_FRESH'
            : 'NIGHTBITE_STOCK',
      };
    }),
  };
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

function isJwtUnexpired(token: string): boolean {
  try {
    const parts = token.trim().split('.');
    if (parts.length !== 3 || !parts[1]) return false;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const payload = JSON.parse(atob(padded)) as { exp?: number };
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) return false;
    return true;
  } catch {
    return false;
  }
}

export default function AdminPortalPage() {
  const customerSiteUrl = process.env.NEXT_PUBLIC_WEB_URL ?? 'https://nightbite-ashen.vercel.app';
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';
  const isRemoteApi = Boolean(apiBaseUrl && !apiBaseUrl.includes('localhost:4000'));
  const rawGoogleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';
  const hasGoogleClientId = Boolean(rawGoogleClientId && !rawGoogleClientId.includes('REPLACE_WITH'));

  const [authorized, setAuthorized] = useState(false);
  const [apiConnected, setApiConnected] = useState(false);
  const [staffEmail, setStaffEmail] = useState('');
  const [adminPasscode, setAdminPasscode] = useState('');
  const [adminToken, setAdminToken] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [adminNotice, setAdminNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  const apiClient = useMemo(
    () =>
      new NightbiteApiClient({
        baseUrl: apiBaseUrl,
        getToken: () => adminToken.trim() || null,
      }),
    [apiBaseUrl, adminToken],
  );

  const [hostels, setHostels] = useState<HostelDeliveryPoint[]>(INITIAL_HOSTELS);
  const [products, setProducts] = useState<CatalogProductView[]>(INITIAL_PRODUCTS);
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [tickets, setTickets] = useState<AdminTicketRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);

  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [campusSuspended, setCampusSuspended] = useState(false);
  const [commissionBps, setCommissionBps] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultCommissionBps);
  const [deliveryFeePaise, setDeliveryFeePaise] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultDeliveryFeePaise);
  const [processingFeePaise, setProcessingFeePaise] = useState(DEFAULT_PILOT_ASSUMPTIONS.defaultProcessingFeePaise ?? 0);
  const [feeSavedMsg, setFeeSavedMsg] = useState<string | null>(null);
  const [canteenAccepting, setCanteenAccepting] = useState(true);
  const [canteenCapacity, setCanteenCapacity] = useState(15);
  const [availabilityMode, setAvailabilityMode] = useState<StoreAvailabilityMode>('AUTO');
  const [manualReason, setManualReason] = useState('');
  const [weeklyHours, setWeeklyHours] = useState<WeeklyOperatingDay[]>(DEFAULT_WEEKLY_HOURS);

  const [banners, setBanners] = useState<AdminBannerView[]>(INITIAL_BANNERS);
  const [categories, setCategories] = useState<AdminCategoryView[]>(
    ADMIN_CATEGORIES.map((c, idx) => ({ id: c.slug, slug: c.slug, name: c.name, iconName: 'tag', sortOrder: idx + 1, isActive: true })),
  );
  const [coupons, setCoupons] = useState<AdminCouponView[]>(INITIAL_COUPONS);
  const [riders, setRiders] = useState<AdminRiderView[]>([]);
  const [siteMedia, setSiteMedia] = useState<SiteMediaConfig>(DEFAULT_SITE_MEDIA);
  const [adminTheme, setAdminTheme] = useState<AdminThemePreference>('light');
  const [pollIntervalSec, setPollIntervalSec] = useState(15);
  const [soundAlertsEnabled, setSoundAlertsEnabled] = useState(true);
  const [ackUpdatesBaseline, setAckUpdatesBaseline] = useState(0);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [clockTick, setClockTick] = useState(0);
  const [newOrderToast, setNewOrderToast] = useState<AdminOrderRow | null>(null);
  const seenOrderIdsRef = useRef<Set<string> | null>(null);
  const riderPortalUrl = process.env.NEXT_PUBLIC_RIDER_URL ?? 'http://localhost:3002';

  const [showAddHostelForm, setShowAddHostelForm] = useState(false);
  const [newHostelCode, setNewHostelCode] = useState('BH14');
  const [newHostelName, setNewHostelName] = useState('');
  const [newHostelBlocks, setNewHostelBlocks] = useState('A, B, C, D');
  const [newHostelFeeRupees, setNewHostelFeeRupees] = useState('15');
  const [newHostelProcRupees, setNewHostelProcRupees] = useState('0');
  const [newHostelMinOrderRupees, setNewHostelMinOrderRupees] = useState('79');
  const [cloneFromHostelId, setCloneFromHostelId] = useState('');
  const [copyInitialStock, setCopyInitialStock] = useState(true);
  const [newRoomDelivery, setNewRoomDelivery] = useState(true);
  const [blockDraftByHostel, setBlockDraftByHostel] = useState<Record<string, string>>({});
  const [workspaceHostelId, setWorkspaceHostelId] = useState<string>('ALL');
  const [minOrderPaise, setMinOrderPaise] = useState<number>(7900);
  const [inventoryMatrix, setInventoryMatrix] = useState<HostelStockAllocationRow[]>([]);
  const [transferProductId, setTransferProductId] = useState('');
  const [transferFromHostelId, setTransferFromHostelId] = useState('');
  const [transferToHostelId, setTransferToHostelId] = useState('');
  const [transferQty, setTransferQty] = useState('5');
  const [transferReason, setTransferReason] = useState('Stock rebalancing between hostels');
  const [transferringStock, setTransferringStock] = useState(false);
  const [topProducts, setTopProducts] = useState<Array<{ productId: string; name: string; unitsSold: number; revenuePaise: number }>>([]);
  const [newProductScopeAll, setNewProductScopeAll] = useState(true);
  const [hostelPriceDrafts, setHostelPriceDrafts] = useState<Record<string, string>>({});

  const [showAddProductForm, setShowAddProductForm] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productFilter, setProductFilter] = useState<'ALL' | 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH'>('ALL');
  const [stockSearch, setStockSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH'>('ALL');
  const [stockDrafts, setStockDrafts] = useState<Record<string, string>>({});
  const [newSku, setNewSku] = useState('NB-SNK-201');
  const [newName, setNewName] = useState('');
  const [newGenericName, setNewGenericName] = useState('');
  const [newCatSlug, setNewCatSlug] = useState<string>(ADMIN_CATEGORIES[0].slug);
  const [newSource, setNewSource] = useState<FulfillmentSource>('NIGHTBITE_STOCK');
  const [newDiet, setNewDiet] = useState<DietaryType>('VEG');
  const [newPriceRupees, setNewPriceRupees] = useState('45');
  const [newMrpRupees, setNewMrpRupees] = useState('50');
  const [newPackQty, setNewPackQty] = useState('1 Pack (75g)');
  const [newNetWeightVal, setNewNetWeightVal] = useState('75');
  const [newNetWeightUnit, setNewNetWeightUnit] = useState<'g' | 'kg' | 'ml' | 'l' | 'pcs'>('g');
  const [newPrepMins, setNewPrepMins] = useState('12');
  const [newStockQty, setNewStockQty] = useState('30');
  const [newImageUrl, setNewImageUrl] = useState('/images/products/chips.svg');
  const [newIngredients, setNewIngredients] = useState('Approved packaged snack / kitchen ingredients.');
  const [newAllergens, setNewAllergens] = useState<string[]>([]);
  const [newStorage, setNewStorage] = useState('Store in a cool, dry hygienic place.');
  const [newOrigin, setNewOrigin] = useState('India');
  const [newManufacturer, setNewManufacturer] = useState('NIGHTBITE Approved Supplier, Punjab');
  const [newFssai, setNewFssai] = useState('10026063000000');
  const [newCareEmail, setNewCareEmail] = useState('support@nightbite.example');
  const [newCarePhone, setNewCarePhone] = useState('+91-0000000000');
  const [productFormMsg, setProductFormMsg] = useState<string | null>(null);
  const [variantTargetProduct, setVariantTargetProduct] = useState<CatalogProductView | null>(null);
  const [varLabel, setVarLabel] = useState('Large Pack (90g)');
  const [varPriceRupees, setVarPriceRupees] = useState('45');
  const [varMrpRupees, setVarMrpRupees] = useState('50');
  const [varStockQty, setVarStockQty] = useState('25');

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
  const [hostelFeeDrafts, setHostelFeeDrafts] = useState<Record<string, string>>({});
  const [ticketFilter, setTicketFilter] = useState<'ALL' | 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'>('ALL');

  const showNotice = (type: 'success' | 'error' | 'info', text: string) => {
    setAdminNotice({ type, text });
  };

  const handleApiError = (context: string, err: unknown) => {
    const msg = err instanceof Error ? err.message : 'Request failed';
    if (isSessionExpiredError(err)) {
      setAdminToken('');
      setAuthorized(false);
      setAuthError('Your admin backend session is missing or expired. Sign in again with an authorized Google Admin account or Staff Access Key to save changes.');
      try {
        sessionStorage.removeItem('nb_admin_session_v1');
      } catch { /* ignore */ }
      return;
    }
    showNotice('error', `${context}: ${msg}`);
  };

  const completeAdminGoogleSignIn = useCallback(
    async (idToken: string) => {
      setAuthError(null);
      setAuthBusy(true);
      try {
        const res = await apiClient.verifyAdminGoogleLogin(idToken);
        setAdminToken(res.accessToken);
        setStaffEmail(res.user.email);
        setAuthorized(true);
        showNotice('success', `Authenticated as ${res.user.email} (${res.user.roles.join(', ')}).`);
        try {
          sessionStorage.setItem(
            'nb_admin_session_v1',
            JSON.stringify({ authorized: true, staffEmail: res.user.email, adminToken: res.accessToken }),
          );
        } catch { /* ignore */ }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Google admin verification failed.';
        setAuthError(msg);
      } finally {
        setAuthBusy(false);
      }
    },
    [apiClient],
  );

  const launchGoogleAdminRedirect = () => {
    setAuthError(null);
    if (!hasGoogleClientId || typeof window === 'undefined') {
      setAuthError('Google Sign-In is not configured on this admin deployment.');
      return;
    }
    const nonce = crypto.randomUUID();
    const params = new URLSearchParams({
      client_id: rawGoogleClientId,
      redirect_uri: window.location.origin,
      response_type: 'id_token',
      scope: 'openid email profile',
      nonce,
      prompt: 'select_account',
    });
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  };

  const addAudit = (action: string, detail: string) => {
    setAuditLogs((prev) => {
      const next = [{ id: String(Date.now()), timestamp: new Date().toISOString(), action, detail }, ...prev].slice(0, 50);
      try {
        localStorage.setItem('nb_admin_audit_v1', JSON.stringify(next));
      } catch { /* ignore */ }
      return next;
    });
  };

  const persistAdminProducts = (nextList: CatalogProductView[]) => {
    setProducts(nextList);
    try {
      localStorage.setItem('nb_catalog_v2', JSON.stringify(nextList));
    } catch { /* ignore */ }
  };

  const persistAdminHostels = (nextList: HostelDeliveryPoint[]) => {
    setHostels(nextList);
    try {
      localStorage.setItem('nb_hostels_v2', JSON.stringify(nextList));
    } catch { /* ignore */ }
  };

  const persistAdminConfig = (patch: Partial<{
    maintenanceMode: boolean;
    campusSuspended: boolean;
    commissionBps: number;
    deliveryFeePaise: number;
    processingFeePaise: number;
    canteenAccepting: boolean;
    canteenCapacity: number;
    availabilityMode: StoreAvailabilityMode;
    manualReason: string;
    weeklyHours: WeeklyOperatingDay[];
  }>) => {
    const nextCfg = {
      maintenanceMode: patch.maintenanceMode ?? maintenanceMode,
      campusSuspended: patch.campusSuspended ?? campusSuspended,
      commissionBps: patch.commissionBps ?? commissionBps,
      deliveryFeePaise: patch.deliveryFeePaise ?? deliveryFeePaise,
      processingFeePaise: patch.processingFeePaise ?? processingFeePaise,
      canteenAccepting: patch.canteenAccepting ?? canteenAccepting,
      canteenCapacity: patch.canteenCapacity ?? canteenCapacity,
      availabilityMode: patch.availabilityMode ?? availabilityMode,
      manualReason: patch.manualReason ?? manualReason,
      weeklyHours: patch.weeklyHours ?? weeklyHours,
    };
    try {
      localStorage.setItem('nb_store_config_v1', JSON.stringify(nextCfg));
    } catch { /* ignore */ }
    if (apiConnected) {
      const targetHostelId = workspaceHostelId === 'ALL' ? undefined : workspaceHostelId;
      if (targetHostelId) {
        apiClient
          .updateAdminHostelStoreSettings(targetHostelId, {
            deliveryFeePaise: nextCfg.deliveryFeePaise,
            processingFeePaise: nextCfg.processingFeePaise,
            minOrderPaise,
            commissionBps: nextCfg.commissionBps,
            maintenanceMode: nextCfg.maintenanceMode,
            isServiceable: !nextCfg.campusSuspended,
            canteenAccepting: nextCfg.canteenAccepting,
            canteenCapacity: nextCfg.canteenCapacity,
          })
          .then(() => apiClient.getAdminHostels())
          .then((hRes) => {
            if (hRes?.hostels?.length) setHostels(hRes.hostels);
          })
          .catch((err) => handleApiError('Live hostel settings sync', err));
      } else {
        apiClient
          .updateAdminSetting('pilot.assumptions', {
            defaultDeliveryFeePaise: nextCfg.deliveryFeePaise,
            defaultProcessingFeePaise: nextCfg.processingFeePaise,
            defaultCommissionBps: nextCfg.commissionBps,
            maintenanceMode: nextCfg.maintenanceMode,
            campusSuspended: nextCfg.campusSuspended,
            canteenAccepting: nextCfg.canteenAccepting,
            canteenCapacity: nextCfg.canteenCapacity,
          })
          .catch((err) => handleApiError('Live API setting sync', err));
      }
    }
  };

  const refreshStoreStatusFromApi = async () => {
    try {
      const targetHostelId = workspaceHostelId === 'ALL' ? undefined : workspaceHostelId;
      const cfgRes = await apiClient.getStoreConfig(targetHostelId);
      setApiConnected(true);
      setDeliveryFeePaise(cfgRes.deliveryFeePaise);
      setProcessingFeePaise(cfgRes.processingFeePaise);
      setMinOrderPaise(cfgRes.minOrderPaise ?? 7900);
      setCommissionBps(cfgRes.commissionBps);
      setMaintenanceMode(cfgRes.maintenanceMode);
      setCampusSuspended(cfgRes.campusSuspended);
      setAvailabilityMode(cfgRes.availabilityMode);
      setManualReason(cfgRes.manualReason ?? '');
      if (Array.isArray(cfgRes.weeklyHours) && cfgRes.weeklyHours.length > 0) {
        setWeeklyHours(cfgRes.weeklyHours);
      }
      setClockTick((t) => t + 1);
      showNotice('success', `Store status refreshed: ${cfgRes.isOpenNow ? 'LIVE' : 'CLOSED'} (${cfgRes.availabilityMode}).`);
    } catch (err) {
      setClockTick((t) => t + 1);
      if (apiConnected) handleApiError('Refresh store status', err);
    }
  };

  const persistAdminBatches = (nextList: BatchRow[]) => {
    setBatches(nextList);
    try {
      localStorage.setItem('nb_admin_batches_v1', JSON.stringify(nextList));
    } catch { /* ignore */ }
  };

  const persistAdminOrders = (nextList: AdminOrderRow[]) => {
    setOrders(nextList);
    try {
      localStorage.setItem('nb_orders_v2', JSON.stringify(nextList));
    } catch { /* ignore */ }
  };

  const persistAdminTickets = (nextList: AdminTicketRow[]) => {
    setTickets(nextList);
    try {
      localStorage.setItem('nb_support_tickets_v1', JSON.stringify(nextList));
    } catch { /* ignore */ }
  };

  useEffect(() => {
    try {
      const savedAuth = sessionStorage.getItem('nb_admin_session_v1');
      if (savedAuth) {
        const parsedAuth = JSON.parse(savedAuth) as { authorized?: boolean; staffEmail?: string; adminToken?: string };
        const hasValidToken = Boolean(parsedAuth.adminToken && isJwtUnexpired(parsedAuth.adminToken));
        if (parsedAuth.staffEmail) setStaffEmail(parsedAuth.staffEmail);
        if (hasValidToken && parsedAuth.adminToken) {
          setAdminToken(parsedAuth.adminToken);
          setAuthorized(true);
        } else if (parsedAuth.authorized && !isRemoteApi) {
          setAuthorized(true);
        } else if (parsedAuth.authorized) {
          sessionStorage.removeItem('nb_admin_session_v1');
          setAuthError('Please sign in with your authorized Google Admin account or Staff Access Key to save changes to the live database.');
        }
      }
    } catch { /* ignore */ }

    if (typeof window !== 'undefined') {
      const searchParams = new URLSearchParams(window.location.search);
      const queryErr = searchParams.get('error_description') || searchParams.get('error');
      const hashParams = window.location.hash ? new URLSearchParams(window.location.hash.slice(1)) : null;
      const hashErr = hashParams?.get('error_description') || hashParams?.get('error');
      const idToken = hashParams?.get('id_token');
      if (queryErr || hashErr) {
        setAuthError(`Google Sign-In failed: ${decodeURIComponent(queryErr || hashErr || 'Access denied')}`);
        window.history.replaceState(null, '', window.location.pathname);
      } else if (idToken) {
        window.history.replaceState(null, '', window.location.pathname);
        void completeAdminGoogleSignIn(idToken);
      }
    }

    try {
      const savedHostels = localStorage.getItem('nb_hostels_v2');
      if (savedHostels) {
        const parsedH = JSON.parse(savedHostels) as HostelDeliveryPoint[];
        if (Array.isArray(parsedH) && parsedH.length > 0) setHostels(parsedH);
      }
      const savedCatalog = localStorage.getItem('nb_catalog_v2');
      if (savedCatalog) {
        const parsed = JSON.parse(savedCatalog) as CatalogProductView[];
        if (Array.isArray(parsed) && parsed.length > 0) setProducts(parsed);
      }
      const savedOrders = localStorage.getItem('nb_orders_v2');
      if (savedOrders) {
        const parsedO = JSON.parse(savedOrders) as AdminOrderRow[];
        if (Array.isArray(parsedO)) setOrders(parsedO);
      }
      const savedTickets = localStorage.getItem('nb_support_tickets_v1');
      if (savedTickets) {
        const parsedT = JSON.parse(savedTickets) as AdminTicketRow[];
        if (Array.isArray(parsedT)) setTickets(parsedT);
      }
      const savedBatches = localStorage.getItem('nb_admin_batches_v1');
      if (savedBatches) {
        const parsedB = JSON.parse(savedBatches) as BatchRow[];
        if (Array.isArray(parsedB) && parsedB.length > 0) setBatches(parsedB);
      }
      const savedAudit = localStorage.getItem('nb_admin_audit_v1');
      if (savedAudit) {
        const parsedA = JSON.parse(savedAudit) as AuditRow[];
        if (Array.isArray(parsedA)) setAuditLogs(parsedA);
      }
      const savedCfg = localStorage.getItem('nb_store_config_v1');
      if (savedCfg) {
        const parsedCfg = JSON.parse(savedCfg) as {
          deliveryFeePaise?: number;
          processingFeePaise?: number;
          commissionBps?: number;
          maintenanceMode?: boolean;
          campusSuspended?: boolean;
          canteenAccepting?: boolean;
          canteenCapacity?: number;
          availabilityMode?: StoreAvailabilityMode;
          manualReason?: string;
          weeklyHours?: WeeklyOperatingDay[];
        };
        if (typeof parsedCfg.deliveryFeePaise === 'number') setDeliveryFeePaise(parsedCfg.deliveryFeePaise);
        if (typeof parsedCfg.processingFeePaise === 'number') setProcessingFeePaise(parsedCfg.processingFeePaise);
        if (typeof parsedCfg.commissionBps === 'number') setCommissionBps(parsedCfg.commissionBps);
        if (typeof parsedCfg.maintenanceMode === 'boolean') setMaintenanceMode(parsedCfg.maintenanceMode);
        if (typeof parsedCfg.campusSuspended === 'boolean') setCampusSuspended(parsedCfg.campusSuspended);
        if (typeof parsedCfg.canteenAccepting === 'boolean') setCanteenAccepting(parsedCfg.canteenAccepting);
        if (typeof parsedCfg.canteenCapacity === 'number') setCanteenCapacity(parsedCfg.canteenCapacity);
        if (parsedCfg.availabilityMode) setAvailabilityMode(parsedCfg.availabilityMode);
        if (typeof parsedCfg.manualReason === 'string') setManualReason(parsedCfg.manualReason);
        if (Array.isArray(parsedCfg.weeklyHours) && parsedCfg.weeklyHours.length > 0) setWeeklyHours(parsedCfg.weeklyHours);
      }
      const savedTheme = localStorage.getItem('nb_admin_theme_v1') as AdminThemePreference | null;
      if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') setAdminTheme(savedTheme);
      const savedBanners = localStorage.getItem('nb_banners_v1');
      if (savedBanners) {
        const pb = JSON.parse(savedBanners) as AdminBannerView[];
        if (Array.isArray(pb) && pb.length > 0) setBanners(pb);
      }
      const savedCoupons = localStorage.getItem('nb_coupons_v1');
      if (savedCoupons) {
        const pc = JSON.parse(savedCoupons) as AdminCouponView[];
        if (Array.isArray(pc) && pc.length > 0) setCoupons(pc);
      }
      const savedMedia = localStorage.getItem('nb_site_media_v1');
      if (savedMedia) {
        const pm = JSON.parse(savedMedia) as Partial<SiteMediaConfig>;
        setSiteMedia((prev) => ({
          ...prev,
          ...pm,
          categoryImages: { ...prev.categoryImages, ...(pm.categoryImages ?? {}) },
        }));
      }
    } catch { /* ignore */ }

    apiClient
      .getCampuses()
      .then(async () => {
        setApiConnected(true);
        try {
          const targetHostelId = workspaceHostelId === 'ALL' ? undefined : workspaceHostelId;
          const [cfgRes, smRes] = await Promise.all([
            apiClient.getStoreConfig(targetHostelId).catch(() => null),
            apiClient.getSiteMedia().catch(() => null),
          ]);
          if (smRes?.siteMedia) {
            setSiteMedia((prev) => ({
              ...prev,
              ...smRes.siteMedia,
              categoryImages: { ...prev.categoryImages, ...(smRes.siteMedia.categoryImages ?? {}) },
            }));
          }
          if (cfgRes) {
            setDeliveryFeePaise(cfgRes.deliveryFeePaise);
            setProcessingFeePaise(cfgRes.processingFeePaise);
            setMinOrderPaise(cfgRes.minOrderPaise ?? 7900);
            setCommissionBps(cfgRes.commissionBps);
            setMaintenanceMode(cfgRes.maintenanceMode);
            setCampusSuspended(cfgRes.campusSuspended);
            if (typeof cfgRes.canteenAccepting === 'boolean') setCanteenAccepting(cfgRes.canteenAccepting);
            if (typeof cfgRes.canteenCapacity === 'number') setCanteenCapacity(cfgRes.canteenCapacity);
            setAvailabilityMode(cfgRes.availabilityMode);
            setManualReason(cfgRes.manualReason ?? '');
            if (Array.isArray(cfgRes.weeklyHours) && cfgRes.weeklyHours.length > 0) {
              setWeeklyHours(cfgRes.weeklyHours);
            }
          }
        } catch { /* ignore */ }
      })
      .catch(() => setApiConnected(false));
  }, [apiClient, workspaceHostelId]);

  const scopedHostelId = workspaceHostelId === 'ALL' ? undefined : workspaceHostelId;
  const activeWorkspaceHostel = useMemo(
    () => hostels.find((h) => h.hostelId === workspaceHostelId) ?? null,
    [hostels, workspaceHostelId],
  );
  const workspaceScopeLabel = activeWorkspaceHostel
    ? `${activeWorkspaceHostel.hostelCode} · ${activeWorkspaceHostel.hostelName}`
    : 'All Hostels (Campus HQ)';

  useEffect(() => {
    if (!authorized || !apiConnected || !adminToken) return;
    let active = true;
    Promise.all([
      apiClient.getAdminHostels(),
      apiClient.getAdminProducts(scopedHostelId),
      apiClient.getAdminOrders(undefined, scopedHostelId).catch(() => null),
      apiClient.getAdminSupportTickets(scopedHostelId).catch(() => null),
      apiClient.getAdminBanners(scopedHostelId).catch(() => null),
      apiClient.getAdminCategories(scopedHostelId).catch(() => null),
      apiClient.getAdminCoupons(scopedHostelId).catch(() => null),
      apiClient.getAdminRiders().catch(() => null),
      apiClient.getAdminStoreSettings(scopedHostelId).catch(() => null),
      apiClient.getAdminAnalytics(scopedHostelId).catch(() => null),
      apiClient.getAdminInventoryMatrix().catch(() => null),
      apiClient.getAdminAuditLogs(scopedHostelId).catch(() => null),
    ])
      .then(([hRes, pRes, oRes, tRes, bRes, cRes, cpRes, rRes, ssRes, anRes, mxRes, auRes]) => {
        if (!active) return;
        if (hRes.hostels.length > 0) {
          setHostels(hRes.hostels);
          setTransferFromHostelId((prev) => prev || hRes.hostels[0]!.hostelId);
          setTransferToHostelId((prev) => prev || (hRes.hostels[1] ?? hRes.hostels[0])!.hostelId);
        }
        if (pRes.products) {
          const list = pRes.products as unknown as CatalogProductView[];
          setProducts(list);
          setTransferProductId((prev) => {
            if (prev && list.some((p) => p.id === prev)) return prev;
            return list.find((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK')?.id ?? list[0]?.id ?? '';
          });
        }
        if (oRes && Array.isArray(oRes.orders)) {
          const mappedOrders = oRes.orders.map((o) => normalizeAdminOrder(o));
          setOrders(mappedOrders);
          seenOrderIdsRef.current = new Set(mappedOrders.map((o) => o.orderId));
        }
        if (tRes && Array.isArray(tRes.tickets)) setTickets(tRes.tickets as unknown as AdminTicketRow[]);
        if (bRes && Array.isArray(bRes.banners)) setBanners(bRes.banners);
        if (cRes && Array.isArray(cRes.categories)) setCategories(cRes.categories);
        if (cpRes && Array.isArray(cpRes.coupons)) setCoupons(cpRes.coupons);
        if (rRes && Array.isArray(rRes.riders)) setRiders(rRes.riders);
        if (ssRes?.storeConfig) {
          const cfg = ssRes.storeConfig;
          setDeliveryFeePaise(cfg.deliveryFeePaise);
          setProcessingFeePaise(cfg.processingFeePaise);
          setMinOrderPaise(cfg.minOrderPaise ?? 7900);
          setCommissionBps(cfg.commissionBps);
          setMaintenanceMode(cfg.maintenanceMode);
          setCampusSuspended(cfg.campusSuspended);
          if (typeof cfg.canteenAccepting === 'boolean') setCanteenAccepting(cfg.canteenAccepting);
          if (typeof cfg.canteenCapacity === 'number') setCanteenCapacity(cfg.canteenCapacity);
          setAvailabilityMode(cfg.availabilityMode);
          setManualReason(cfg.manualReason ?? '');
          if (Array.isArray(cfg.weeklyHours) && cfg.weeklyHours.length > 0) {
            setWeeklyHours(cfg.weeklyHours);
          }
        }
        if (anRes) {
          const rawTop = (anRes.analytics as { topProducts?: unknown })?.topProducts;
          if (Array.isArray(rawTop)) {
            setTopProducts(
              rawTop.map((tp) => {
                const row = tp as Record<string, unknown>;
                return {
                  productId: String(row.productId ?? row.id ?? row.name ?? ''),
                  name: String(row.name ?? 'Product'),
                  unitsSold: Number(row.unitsSold ?? 0),
                  revenuePaise: Number(row.revenuePaise ?? 0),
                };
              }),
            );
          } else {
            setTopProducts([]);
          }
        }
        if (mxRes && Array.isArray(mxRes.rows)) {
          setInventoryMatrix(mxRes.rows);
        }
        if (auRes && Array.isArray(auRes.auditLogs)) {
          setAuditLogs(
            auRes.auditLogs.map((l) => ({
              id: String(l.id ?? Date.now()),
              timestamp: String(l.createdAt ?? new Date().toISOString()),
              action: String(l.action ?? 'ACTION'),
              detail: `${String(l.resourceType ?? '')} ${String(l.resourceId ?? '')}`.trim(),
            })),
          );
        }
      })
      .catch((err) => {
        if (active && isSessionExpiredError(err)) {
          handleApiError('Session verification', err);
        }
      });
    return () => {
      active = false;
    };
  }, [authorized, apiConnected, adminToken, apiClient, scopedHostelId]);

  useEffect(() => {
    if (!authorized || !apiConnected || pollIntervalSec <= 0) return;
    const playOrderChime = () => {
      if (!soundAlertsEnabled || typeof window === 'undefined') return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        const ctx = new AudioCtx();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(660, now);
        osc.frequency.setValueAtTime(880, now + 0.12);
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.35);
      } catch { /* ignore autoplay blocks */ }
    };

    const timer = setInterval(() => {
      apiClient
        .getAdminOrders(undefined, scopedHostelId)
        .then((res) => {
          if (!Array.isArray(res.orders)) return;
          const mapped = res.orders.map((o) => normalizeAdminOrder(o));
          setOrders(mapped);
          if (seenOrderIdsRef.current) {
            const fresh = mapped.find((o) => !seenOrderIdsRef.current!.has(o.orderId));
            if (fresh) {
              setNewOrderToast(fresh);
              playOrderChime();
            }
          }
          seenOrderIdsRef.current = new Set(mapped.map((o) => o.orderId));
        })
        .catch((err) => {
          if (isSessionExpiredError(err)) {
            handleApiError('Session verification', err);
          }
        });
    }, pollIntervalSec * 1000);
    return () => clearInterval(timer);
  }, [authorized, apiConnected, pollIntervalSec, soundAlertsEnabled, apiClient, scopedHostelId]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products.filter((p) => {
      if (productFilter === 'NIGHTBITE_STOCK' && p.fulfillmentSource !== 'NIGHTBITE_STOCK') return false;
      if (productFilter === 'CANTEEN_FRESH' && p.fulfillmentSource !== 'CANTEEN_FRESH') return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, productSearch, productFilter]);

  const filteredStockProducts = useMemo(() => {
    const q = stockSearch.trim().toLowerCase();
    return products.filter((p) => {
      const isOut = !p.inStock || (p.availableQty !== null && p.availableQty <= 0);
      const isLow = !isOut && p.availableQty !== null && p.availableQty <= 5;
      if (stockFilter === 'IN_STOCK' && isOut) return false;
      if (stockFilter === 'OUT_OF_STOCK' && !isOut) return false;
      if (stockFilter === 'LOW_STOCK' && !isLow) return false;
      if (stockFilter === 'NIGHTBITE_STOCK' && p.fulfillmentSource !== 'NIGHTBITE_STOCK') return false;
      if (stockFilter === 'CANTEEN_FRESH' && p.fulfillmentSource !== 'CANTEEN_FRESH') return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [products, stockSearch, stockFilter]);

  const outOfStockCount = products.filter((p) => !p.inStock || (p.availableQty !== null && p.availableQty <= 0)).length;
  const inStockCount = products.length - outOfStockCount;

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
    totalCapturedPaise: 45000,
    ownedStockGrossPaise: 18200,
    ownedStockGstPaise: 0,
    partnerGrossPaise: 23800,
    partnerCommissionPaise: 2856,
    partnerNetPayablePaise: 20944,
    sec95GstPaise: 0,
    deliveryFeePaise: 3000,
    discountPaise: 0,
    partnerId: '22222222-2222-4222-8222-222222222201',
  });

  const liveStoreStatus = useMemo(() => {
    void clockTick;
    return evaluateWeeklyStoreStatus({
      mode: availabilityMode,
      weeklyHours,
      maintenanceMode,
      campusSuspended,
      manualReason,
    });
  }, [availabilityMode, weeklyHours, maintenanceMode, campusSuspended, manualReason, clockTick]);

  if (!authorized) {
    const handleCredentialSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setAuthError(null);

      const pastedToken = adminToken.trim();
      if (pastedToken) {
        if (!isJwtUnexpired(pastedToken)) {
          setAuthError('The pasted JWT token is malformed or expired.');
          return;
        }
        const resolvedEmail = staffEmail.trim() || 'staff@nightbite.in';
        setStaffEmail(resolvedEmail);
        setAuthorized(true);
        try {
          sessionStorage.setItem(
            'nb_admin_session_v1',
            JSON.stringify({ authorized: true, staffEmail: resolvedEmail, adminToken: pastedToken }),
          );
        } catch { /* ignore */ }
        return;
      }

      if (isRemoteApi || apiConnected) {
        if (!staffEmail.trim() || !adminPasscode.trim()) {
          setAuthError('Sign in with Google above, or enter both your authorized email and Staff Access Key.');
          return;
        }
        setAuthBusy(true);
        try {
          const res = await apiClient.adminPasswordLogin({
            email: staffEmail.trim(),
            passcode: adminPasscode.trim(),
          });
          setAdminToken(res.accessToken);
          setStaffEmail(res.user.email);
          setAuthorized(true);
          showNotice('success', `Authenticated as ${res.user.email}.`);
          try {
            sessionStorage.setItem(
              'nb_admin_session_v1',
              JSON.stringify({ authorized: true, staffEmail: res.user.email, adminToken: res.accessToken }),
            );
          } catch { /* ignore */ }
        } catch (err) {
          setAuthError(err instanceof Error ? err.message : 'Admin authentication failed.');
        } finally {
          setAuthBusy(false);
        }
        return;
      }

      const localEmail = staffEmail.trim() || 'owner@nightbite.local';
      setStaffEmail(localEmail);
      setAuthorized(true);
      try {
        sessionStorage.setItem(
          'nb_admin_session_v1',
          JSON.stringify({ authorized: true, staffEmail: localEmail, adminToken: '' }),
        );
      } catch { /* ignore */ }
    };

    return (
      <div className="mx-auto max-w-md px-4 py-16">
        <div className="rounded-3xl border border-[#E2E5F0] bg-white p-7 space-y-5 shadow-sm">
          <div className="text-center space-y-2">
            <img src={siteMedia.horizontalLogoUrl} alt="Nightbite" className="mx-auto h-12 w-auto object-contain" />
            <span className="inline-flex items-center gap-1 rounded-full bg-[#EEEDFC] border border-[#C7C3F6] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4B3ED4] mt-1">
              <ShieldAlert className="h-3 w-3" /> DEDICATED ADMIN WEBSITE · SEPARATE FROM STOREFRONT
            </span>
            <h1 className="font-display text-2xl font-black text-[#141D38]">Operations Control Center</h1>
            <p className="text-xs text-[#646E88]">
              Sign in with an authorized Admin account to manage Hostels, Products, Site Photos &amp; Live Store Settings.
            </p>
          </div>

          {authError && (
            <div role="alert" className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-3.5 py-2.5 text-xs font-bold text-[#DC2626]">
              {authError}
            </div>
          )}

          {hasGoogleClientId && (
            <div className="space-y-2.5">
              <NbButton type="button" size="lg" className="w-full" disabled={authBusy} onClick={launchGoogleAdminRedirect}>
                <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
                </svg>
                {authBusy ? 'Verifying Google Admin Account...' : 'Continue with Google'}
              </NbButton>
              <div className="relative py-1">
                <div className="absolute inset-0 flex items-center"><span className="w-full border-t border-[#E2E5F0]" /></div>
                <div className="relative flex justify-center text-[10px] uppercase font-extrabold text-[#646E88]">
                  <span className="bg-white px-2">or Staff Credentials</span>
                </div>
              </div>
            </div>
          )}

          <form onSubmit={handleCredentialSubmit} className="space-y-3.5 text-sm">
            <div>
              <label htmlFor="ad-email" className="block text-xs font-bold mb-1">Authorized Operator Email</label>
              <input
                id="ad-email"
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                placeholder="owner@gmail.com"
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2.5"
              />
            </div>
            <div>
              <label htmlFor="ad-passcode" className="block text-xs font-bold mb-1">Staff Access Key</label>
              <input
                id="ad-passcode"
                type="password"
                value={adminPasscode}
                onChange={(e) => setAdminPasscode(e.target.value)}
                placeholder="Enter server ADMIN_ACCESS_PASSCODE"
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2.5"
              />
            </div>
            <details className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-2">
              <summary className="cursor-pointer text-[11px] font-bold text-[#646E88]">Advanced: Paste Signed Staff JWT</summary>
              <input
                id="ad-token"
                type="password"
                value={adminToken}
                onChange={(e) => setAdminToken(e.target.value)}
                placeholder="eyJhbGciOiJIUzI1NiIs..."
                className="mt-2 w-full rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-2 text-xs font-mono"
              />
            </details>
            <NbButton type="submit" size="lg" className="w-full" disabled={authBusy}>
              <Lock className="h-4 w-4 text-[#F9BA3E]" /> {authBusy ? 'Verifying Session...' : 'Sign In to Admin Console'}
            </NbButton>
          </form>
        </div>
      </div>
    );
  }

  const activeUpdatesTotal = orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length + tickets.filter((t) => t.status === 'OPEN').length;
  const unreadUpdatesCount = Math.max(0, activeUpdatesTotal - ackUpdatesBaseline);

  const isDarkUi =
    adminTheme === 'dark' ||
    (adminTheme === 'system' && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'orders', label: `Orders (${orders.length})`, icon: <Truck className="h-4 w-4" /> },
    { id: 'hostels', label: `Hostels & Blocks (${hostels.length})`, icon: <Building2 className="h-4 w-4" /> },
    { id: 'banners', label: `Homepage Banners (${banners.length})`, icon: <ImageIcon className="h-4 w-4" /> },
    { id: 'media', label: 'Site Media & Photos', icon: <Camera className="h-4 w-4" /> },
    { id: 'products', label: `Products (${products.length})`, icon: <PackagePlus className="h-4 w-4" /> },
    { id: 'categories', label: `Categories (${categories.length})`, icon: <Layers className="h-4 w-4" /> },
    { id: 'stock', label: `Inventory Stock (${outOfStockCount > 0 ? `${outOfStockCount} Out` : 'OK'})`, icon: <PackageCheck className="h-4 w-4" /> },
    { id: 'riders', label: `Delivery Staff (${riders.length})`, icon: <UserCheck className="h-4 w-4" /> },
    { id: 'coupons', label: `Coupons (${coupons.length})`, icon: <Tag className="h-4 w-4" /> },
    { id: 'partners', label: 'Canteen Kitchens', icon: <ChefHat className="h-4 w-4" /> },
    { id: 'inventory', label: 'FEFO Batches', icon: <Boxes className="h-4 w-4" /> },
    { id: 'support', label: `Support Tickets (${tickets.length})`, icon: <LifeBuoy className="h-4 w-4" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="h-4 w-4" /> },
    { id: 'finance', label: 'Finance & Settlements', icon: <IndianRupee className="h-4 w-4" /> },
    { id: 'settings', label: 'Store Settings', icon: <Settings className="h-4 w-4" /> },
    { id: 'audit', label: `Audit Logs (${auditLogs.length})`, icon: <ClipboardList className="h-4 w-4" /> },
  ];

  return (
    <div className={`min-h-screen transition-colors ${isDarkUi ? 'nb-admin-dark' : ''}`}>
    <div className="mx-auto max-w-7xl px-4 py-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs">
        <div className="flex items-start gap-3">
          <img src={siteMedia.compactLogoUrl} alt="Nightbite" className="h-11 w-11 object-contain shrink-0 mt-0.5" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded bg-[#141D38] px-2 py-0.5 text-[10px] font-black text-[#F9BA3E]">SUPER_ADMIN</span>
              <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                apiConnected ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#EEEDFC] border border-[#C7C3F6] text-[#4B3ED4]'
              }`}>
                <span className={`h-2 w-2 rounded-full ${apiConnected ? 'bg-[#16A34A]' : 'bg-[#4B3ED4]'}`} />
                {apiConnected ? 'Live Orders Connected' : 'Local Preview (Offline Sync)'}
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                liveStoreStatus.isOpenNow ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEE2E2] text-[#DC2626]'
              }`}>
                Store {liveStoreStatus.isOpenNow ? 'LIVE' : 'CLOSED'}
              </span>
              {apiConnected && (
                <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                  adminToken ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEF2F2] text-[#DC2626]'
                }`}>
                  {adminToken ? 'DB Write Verified' : 'Sign In Required for Writes'}
                </span>
              )}
            </div>
            <h1 className="font-display text-2xl font-black text-[#141D38] mt-1">
              <span className="italic">Night<span className="text-[#4B3ED4]">bite</span></span> Admin Operations
            </h1>
            <p className="text-xs text-[#646E88]">
              Operator: <strong>{staffEmail}</strong> · {hostels.length} Hostels · {totalBlocksCount} Blocks · {products.length} SKUs
            </p>
          </div>
        </div>
        <div className="relative flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setUpdatesOpen((v) => !v)}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-xl border border-[#C7C3F6] bg-[#EEEDFC] px-3 text-xs font-extrabold text-[#4B3ED4] hover:bg-[#E0DEFA] cursor-pointer"
          >
            <Bell className="h-3.5 w-3.5" />
            {unreadUpdatesCount} Unread Updates
          </button>

          {updatesOpen && (
            <div className="absolute right-0 top-12 z-50 w-72 rounded-2xl border border-[#E2E5F0] bg-white p-3.5 shadow-lg text-xs space-y-2">
              <div className="flex items-center justify-between font-black text-[#141D38]">
                <span>Active Operational Alerts</span>
                <button
                  type="button"
                  onClick={() => {
                    setAckUpdatesBaseline(activeUpdatesTotal);
                    setUpdatesOpen(false);
                  }}
                  className="text-[11px] text-[#4B3ED4] hover:underline cursor-pointer"
                >
                  Mark Read
                </button>
              </div>
              <p className="text-[#646E88]">
                {orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length} active orders ·{' '}
                {tickets.filter((t) => t.status === 'OPEN').length} open support tickets · {outOfStockCount} out-of-stock SKUs.
              </p>
              <div className="flex gap-2 pt-1">
                <NbButton size="sm" onClick={() => { setActiveTab('orders'); setUpdatesOpen(false); }}>View Orders</NbButton>
                <NbButton size="sm" variant="secondary" onClick={() => { setActiveTab('settings'); setUpdatesOpen(false); }}>Store Settings</NbButton>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const nextTheme: AdminThemePreference = isDarkUi ? 'light' : 'dark';
              setAdminTheme(nextTheme);
              try { localStorage.setItem('nb_admin_theme_v1', nextTheme); } catch { /* ignore */ }
            }}
            className="inline-flex h-[36px] items-center gap-1.5 rounded-xl border border-[#E2E5F0] bg-white px-3 text-xs font-bold text-[#141D38] hover:bg-[#F4F5FA] cursor-pointer"
            aria-label="Toggle Light or Dark mode"
          >
            {isDarkUi ? <Sun className="h-3.5 w-3.5 text-[#F59E0B]" /> : <Moon className="h-3.5 w-3.5" />}
            {isDarkUi ? 'Light' : 'Dark'}
          </button>

          <a
            href={customerSiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-[36px] items-center gap-1.5 rounded-xl border border-[#E2E5F0] bg-white px-3 text-xs font-bold text-[#141D38] hover:bg-[#F4F5FA]"
          >
            Customer Site <ExternalLink className="h-3.5 w-3.5" />
          </a>
          <NbButton
            size="sm"
            variant="secondary"
            onClick={() => {
              void apiClient.logout().catch(() => { /* ignore */ });
              setAuthorized(false);
              setAdminToken('');
              setAdminPasscode('');
              setAuthError(null);
              try {
                sessionStorage.removeItem('nb_admin_session_v1');
              } catch { /* ignore */ }
            }}
          >
            <Lock className="h-3.5 w-3.5" /> Log Out
          </NbButton>
        </div>
      </header>

      {adminNotice && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-bold ${
            adminNotice.type === 'error'
              ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
              : adminNotice.type === 'success'
              ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
              : 'border-[#C7C3F6] bg-[#EEEDFC] text-[#4B3ED4]'
          }`}
        >
          <span>{adminNotice.text}</span>
          <button type="button" onClick={() => setAdminNotice(null)} className="font-black px-2 cursor-pointer" aria-label="Dismiss notice">×</button>
        </div>
      )}

      <div className="rounded-2xl border border-[#C7C3F6] bg-white p-3.5 shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs">
            <Building2 className="h-4 w-4 text-[#4B3ED4]" />
            <span className="font-extrabold uppercase tracking-wider text-[#4B3ED4]">Active Hostel Workspace:</span>
            <span className="font-display font-black text-[#141D38]">{workspaceScopeLabel}</span>
          </div>
          <div className="flex items-center gap-2 text-[11px] font-bold text-[#646E88]">
            <span>{scopedHostelId ? 'Scoped stock, orders, prices, reports & store settings' : 'Campus-wide aggregate across all hostels'}</span>
            <button
              type="button"
              onClick={() => {
                setActiveTab('hostels');
                setShowAddHostelForm(true);
              }}
              className="rounded-lg bg-[#EEEDFC] px-2.5 py-1 text-[11px] font-extrabold text-[#4B3ED4] hover:bg-[#E0DEFA] cursor-pointer"
            >
              + New Hostel
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setWorkspaceHostelId('ALL');
              setSelectedHostelTab('ALL');
            }}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
              workspaceHostelId === 'ALL'
                ? 'bg-[#141D38] text-white shadow-xs'
                : 'border border-[#E2E5F0] bg-[#F4F5FA] text-[#475069] hover:border-[#4B3ED4]'
            }`}
          >
            All Hostels (Campus HQ · {hostels.length})
          </button>
          {hostels.map((h) => {
            const isSelected = workspaceHostelId === h.hostelId;
            return (
              <button
                key={h.hostelId}
                type="button"
                onClick={() => {
                  setWorkspaceHostelId(h.hostelId);
                  setSelectedHostelTab(h.hostelCode);
                  showNotice('info', `Switched workspace to ${h.hostelCode} · ${h.hostelName}`);
                }}
                className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-extrabold cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[#4B3ED4] text-white shadow-xs'
                    : 'border border-[#E2E5F0] bg-[#F4F5FA] text-[#141D38] hover:border-[#4B3ED4]'
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${h.isServiceable !== false ? 'bg-[#22C55E]' : 'bg-[#EF4444]'}`} />
                <span>{h.hostelCode}</span>
                <span className={`text-[10px] font-bold ${isSelected ? 'text-white/80' : 'text-[#646E88]'}`}>
                  ₹{Math.round(Number(h.deliveryFeePaise ?? 1500) / 100)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 items-start">
        <aside className="lg:col-span-3 space-y-2 rounded-2xl border border-[#E2E5F0] bg-white p-3 shadow-xs lg:sticky lg:top-6">
          <p className="px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#646E88]">Modules</p>
          <nav aria-label="Admin sections" className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-1 gap-1.5">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2.5 rounded-xl px-3.5 py-2.5 text-xs font-extrabold text-left cursor-pointer transition-colors ${
                  activeTab === tab.id ? 'bg-[#141D38] text-white' : 'text-[#475069] hover:bg-[#F4F5FA] hover:text-[#141D38]'
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        <div className="lg:col-span-9 space-y-5">
          {activeTab === 'hostels' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs">
                <div>
                  <h2 className="font-display text-lg font-black text-[#141D38]">Hostels &amp; Block Management</h2>
                  <p className="text-xs text-[#646E88]">Add campus hostels (auto-provisions dedicated warehouse, settings &amp; IST schedule), manage blocks, and jump into each hostel&apos;s workspace.</p>
                </div>
                <NbButton size="sm" variant="accent" onClick={() => setShowAddHostelForm((v) => !v)}>
                  <Plus className="h-4 w-4" /> {showAddHostelForm ? 'Close Form' : 'Add New Hostel'}
                </NbButton>
              </div>

              {showAddHostelForm && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const code = newHostelCode.trim().toUpperCase();
                    if (!code || !newHostelName.trim()) return;
                    const blocks = newHostelBlocks
                      .split(',')
                      .map((s) => s.trim().toUpperCase())
                      .filter(Boolean);
                    const id = crypto.randomUUID();
                    const feePaise = Math.max(0, Math.round(Number(newHostelFeeRupees || 0) * 100));
                    const procPaise = Math.max(0, Math.round(Number(newHostelProcRupees || 0) * 100));
                    const minOrdPaise = Math.max(0, Math.round(Number(newHostelMinOrderRupees || 0) * 100));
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
                      deliveryFeePaise: feePaise,
                      minOrderPaise: minOrdPaise,
                      estimatedMinutesMin: 12,
                      estimatedMinutesMax: 22,
                      blocks: blocks.map((b) => ({ id: `${id}-${b}`, code: b, name: `Block ${b}`, isActive: true })),
                    };
                    if (apiConnected) {
                      try {
                        await apiClient.createAdminHostel({
                          hostelCode: code,
                          hostelName: newHostelName.trim(),
                          blocks,
                          deliveryFeePaise: feePaise,
                          processingFeePaise: procPaise,
                          minOrderPaise: minOrdPaise,
                          roomDeliveryAuthorized: newRoomDelivery,
                          ...(cloneFromHostelId ? { cloneFromHostelId, copyInitialStock } : {}),
                        });
                        const [hRes, mxRes] = await Promise.all([
                          apiClient.getAdminHostels(),
                          apiClient.getAdminInventoryMatrix().catch(() => null),
                        ]);
                        if (hRes.hostels.length > 0) persistAdminHostels(hRes.hostels);
                        if (mxRes?.rows) setInventoryMatrix(mxRes.rows);
                        addAudit('HOSTEL_ADDED', `Added ${code} (${nextHostel.hostelName}) with blocks ${blocks.join(', ')}`);
                        showNotice('success', `Provisioned ${code} (${nextHostel.hostelName}) with dedicated pantry warehouse & store settings.`);
                        setNewHostelName('');
                        setShowAddHostelForm(false);
                      } catch (err) {
                        handleApiError('Live API hostel sync', err);
                      }
                      return;
                    }
                    persistAdminHostels([...hostels, nextHostel]);
                    addAudit('HOSTEL_ADDED', `Added ${code} (${nextHostel.hostelName}) with blocks ${blocks.join(', ')}`);
                    showNotice('success', `Provisioned ${code} (${nextHostel.hostelName}).`);
                    setNewHostelName('');
                    setShowAddHostelForm(false);
                  }}
                  className="rounded-2xl border border-[#C7C3F6] bg-white p-5 space-y-4 shadow-sm text-xs"
                >
                  <h3 className="font-display text-base font-black">Add New Hostel (Auto-Provisions Warehouse, Settings &amp; Hours)</h3>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div><label className="block font-bold mb-1">Hostel Code *</label><input required value={newHostelCode} onChange={(e) => setNewHostelCode(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold uppercase" /></div>
                    <div className="sm:col-span-2"><label className="block font-bold mb-1">Hostel Name *</label><input required value={newHostelName} onChange={(e) => setNewHostelName(e.target.value)} placeholder="e.g. Boys Hostel 14" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div><label className="block font-bold mb-1">Blocks (comma separated) *</label><input required value={newHostelBlocks} onChange={(e) => setNewHostelBlocks(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 uppercase font-bold" /></div>
                    <div><label className="block font-bold mb-1">Delivery Fee (₹)</label><input type="number" min="0" value={newHostelFeeRupees} onChange={(e) => setNewHostelFeeRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div><label className="block font-bold mb-1">Processing Fee (₹)</label><input type="number" min="0" value={newHostelProcRupees} onChange={(e) => setNewHostelProcRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div><label className="block font-bold mb-1">Min Order (₹)</label><input type="number" min="0" value={newHostelMinOrderRupees} onChange={(e) => setNewHostelMinOrderRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold mb-1">Clone Store Settings, Schedule &amp; Product Rules From (Optional)</label>
                      <select
                        value={cloneFromHostelId}
                        onChange={(e) => setCloneFromHostelId(e.target.value)}
                        className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
                      >
                        <option value="">Start Fresh (Default IST Schedule &amp; Empty Pantry)</option>
                        {hostels.map((h) => (
                          <option key={h.hostelId} value={h.hostelId}>
                            Clone from {h.hostelCode} · {h.hostelName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-5">
                    <label className="flex items-center gap-2 font-bold cursor-pointer"><input type="checkbox" checked={newRoomDelivery} onChange={(e) => setNewRoomDelivery(e.target.checked)} className="h-4 w-4" /> Enable direct Room-Door Delivery</label>
                    {cloneFromHostelId && (
                      <label className="flex items-center gap-2 font-bold cursor-pointer text-[#4B3ED4]"><input type="checkbox" checked={copyInitialStock} onChange={(e) => setCopyInitialStock(e.target.checked)} className="h-4 w-4" /> Copy initial stock quantities from source hostel</label>
                    )}
                  </div>
                  <div className="flex justify-end gap-2"><NbButton type="button" size="sm" variant="secondary" onClick={() => setShowAddHostelForm(false)}>Cancel</NbButton><NbButton type="submit" size="sm">+ Save &amp; Provision Hostel</NbButton></div>
                </form>
              )}

              <div className="grid gap-4 sm:grid-cols-2">
                {hostels.map((h) => {
                  const feePaise = Number(h.deliveryFeePaise ?? 1500);
                  const minOrderPaise = Number(h.minOrderPaise ?? 7900);
                  const draftBlk = blockDraftByHostel[h.hostelId] ?? '';
                  const draftFee = hostelFeeDrafts[h.hostelId] ?? String(Math.round(feePaise / 100));
                  return (
                    <div key={h.hostelId} className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-4 shadow-xs">
                      <div className="flex items-start justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="rounded bg-[#141D38] px-2 py-0.5 text-xs font-black text-white">{h.hostelCode}</span>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${h.isServiceable !== false ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#FEF2F2] text-[#DC2626]'}`}>
                              {h.isServiceable !== false ? 'SERVICEABLE' : 'PAUSED'}
                            </span>
                          </div>
                          <h3 className="font-display font-extrabold text-base mt-1">{h.hostelName}</h3>
                          <p className="text-[11px] text-[#646E88]">Fee: {formatInrPaise(feePaise)} · Min: {formatInrPaise(minOrderPaise)}</p>
                        </div>
                        {hostels.length > 1 && (
                          <button
                            type="button"
                            onClick={() => {
                              persistAdminHostels(hostels.filter((x) => x.hostelId !== h.hostelId));
                              addAudit('HOSTEL_REMOVED', h.hostelCode);
                              showNotice('info', `Removed ${h.hostelCode}.`);
                            }}
                            className="rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-1.5 text-[#DC2626] cursor-pointer"
                            aria-label={`Remove ${h.hostelCode}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2 text-xs">
                        <NbButton
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            const nextServiceable = h.isServiceable === false;
                            const nextState = hostels.map((x) =>
                              x.hostelId === h.hostelId ? { ...x, isServiceable: nextServiceable } : x,
                            );
                            persistAdminHostels(nextState);
                            addAudit('HOSTEL_TOGGLED', `${h.hostelCode} serviceable: ${nextServiceable}`);
                            if (apiConnected) {
                              apiClient
                                .updateAdminHostel(h.hostelId, { isServiceable: nextServiceable })
                                .catch((err) => handleApiError('Update hostel serviceable status', err));
                            }
                          }}
                        >
                          {h.isServiceable !== false ? 'Pause Hostel' : 'Enable Hostel'}
                        </NbButton>
                        <NbButton
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            const nextState = hostels.map((x) =>
                              x.hostelId === h.hostelId ? { ...x, roomDeliveryAuthorized: !x.roomDeliveryAuthorized } : x,
                            );
                            persistAdminHostels(nextState);
                            addAudit('HOSTEL_DELIVERY_TOGGLED', `${h.hostelCode} room delivery: ${!h.roomDeliveryAuthorized}`);
                            if (apiConnected) {
                              apiClient
                                .updateAdminHostel(h.hostelId, { roomDeliveryAuthorized: !h.roomDeliveryAuthorized })
                                .catch((err) => handleApiError('Update hostel room delivery', err));
                            }
                          }}
                        >
                          {h.roomDeliveryAuthorized ? 'Room Delivery: ON' : 'Room Delivery: OFF'}
                        </NbButton>
                        <NbButton
                          size="sm"
                          variant={workspaceHostelId === h.hostelId ? 'primary' : 'accent'}
                          onClick={() => {
                            setWorkspaceHostelId(h.hostelId);
                            setSelectedHostelTab(h.hostelCode);
                            setActiveTab('overview');
                            showNotice('success', `Opened workspace for ${h.hostelCode} · ${h.hostelName}.`);
                          }}
                        >
                          {workspaceHostelId === h.hostelId ? 'Active Workspace' : 'Open Workspace →'}
                        </NbButton>
                      </div>

                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          const feeP = Math.max(0, Math.round(Number(draftFee || 0) * 100));
                          persistAdminHostels(
                            hostels.map((x) => (x.hostelId === h.hostelId ? { ...x, deliveryFeePaise: feeP } : x)),
                          );
                          if (workspaceHostelId === h.hostelId) {
                            setDeliveryFeePaise(feeP);
                          }
                          addAudit('HOSTEL_FEE_UPDATED', `${h.hostelCode} delivery fee set to ₹${(feeP / 100).toFixed(0)}`);
                          showNotice('success', `${h.hostelCode} delivery fee updated to ₹${(feeP / 100).toFixed(0)}.`);
                          if (apiConnected) {
                            apiClient
                              .updateAdminHostelStoreSettings(h.hostelId, { deliveryFeePaise: feeP })
                              .catch((err) => handleApiError('Update hostel fee', err));
                          }
                        }}
                        className="flex items-center gap-2 text-xs"
                      >
                        <label htmlFor={`fee-${h.hostelId}`} className="font-bold text-[#475069]">Fee (₹):</label>
                        <input
                          id={`fee-${h.hostelId}`}
                          type="number"
                          min="0"
                          value={draftFee}
                          onChange={(e) => setHostelFeeDrafts((d) => ({ ...d, [h.hostelId]: e.target.value }))}
                          className="w-20 rounded-lg border border-[#E2E5F0] bg-[#F4F5FA] px-2.5 py-1.5 font-bold"
                        />
                        <NbButton type="submit" size="sm" variant="secondary">Update Fee</NbButton>
                      </form>

                      <div className="pt-3 border-t border-[#F3F4F6] space-y-2.5 text-xs">
                        <p className="font-bold">Blocks ({(h.blocks ?? []).length})</p>
                        <div className="flex flex-wrap gap-1.5">
                          {(h.blocks ?? []).map((b) => (
                            <div key={b.code} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-bold ${b.isActive ? 'border-[#E2E5F0] bg-[#F4F5FA]' : 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'}`}>
                              <button
                                type="button"
                                onClick={() => {
                                  const nextActive = !b.isActive;
                                  const nextBlocks = (h.blocks ?? []).map((blk) => blk.code === b.code ? { ...blk, isActive: nextActive } : blk);
                                  persistAdminHostels(
                                    hostels.map((x) => (x.hostelId === h.hostelId ? { ...x, blocks: nextBlocks } : x)),
                                  );
                                  addAudit('BLOCK_TOGGLED', `${h.hostelCode} Block ${b.code} -> ${nextActive ? 'ACTIVE' : 'PAUSED'}`);
                                  if (apiConnected && /^[0-9a-f]{8}-/i.test(b.id)) {
                                    apiClient
                                      .toggleAdminHostelBlock(h.hostelId, b.id, nextActive)
                                      .catch((err) => handleApiError('Toggle hostel block', err));
                                  }
                                }}
                                className="cursor-pointer"
                              >
                                {b.name} {b.isActive ? '' : '(Paused)'}
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  if ((h.blocks?.length ?? 0) <= 1) return;
                                  const nextBlocks = (h.blocks ?? []).filter((blk) => blk.code !== b.code);
                                  persistAdminHostels(
                                    hostels.map((x) => (x.hostelId === h.hostelId ? { ...x, blocks: nextBlocks } : x)),
                                  );
                                  addAudit('BLOCK_REMOVED', `${h.hostelCode} Block ${b.code}`);
                                  if (apiConnected && /^[0-9a-f]{8}-/i.test(b.id)) {
                                    apiClient
                                      .deleteAdminHostelBlock(h.hostelId, b.id)
                                      .catch((err) => handleApiError('Remove hostel block', err));
                                  }
                                }}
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
                            const code = draftBlk.trim().toUpperCase();
                            if (!code || h.blocks?.some((blk) => blk.code === code)) return;
                            const tempBlockId = `${h.hostelId}-${code}`;
                            persistAdminHostels(
                              hostels.map((x) =>
                                x.hostelId === h.hostelId
                                  ? { ...x, blocks: [...(x.blocks ?? []), { id: tempBlockId, code, name: `Block ${code}`, isActive: true }] }
                                  : x,
                              ),
                            );
                            addAudit('BLOCK_ADDED', `Added Block ${code} to ${h.hostelCode}`);
                            if (apiConnected) {
                              apiClient
                                .addAdminHostelBlock(h.hostelId, { code, name: `Block ${code}`, isActive: true })
                                .then((res) => {
                                  if (res.blockId) {
                                    setHostels((prev) =>
                                      prev.map((x) =>
                                        x.hostelId === h.hostelId
                                          ? { ...x, blocks: (x.blocks ?? []).map((blk) => (blk.code === code ? { ...blk, id: res.blockId } : blk)) }
                                          : x,
                                      ),
                                    );
                                  }
                                })
                                .catch((err) => handleApiError('Live API block sync', err));
                            }
                            setBlockDraftByHostel((p) => ({ ...p, [h.hostelId]: '' }));
                          }}
                          className="flex gap-2"
                        >
                          <input value={draftBlk} onChange={(e) => setBlockDraftByHostel((p) => ({ ...p, [h.hostelId]: e.target.value }))} placeholder="New block (e.g. E)" maxLength={12} className="flex-1 rounded-lg border border-[#E2E5F0] bg-[#F4F5FA] px-2.5 py-1.5 text-xs font-bold uppercase" />
                          <NbButton type="submit" size="sm">+ Block</NbButton>
                        </form>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
          {activeTab === 'orders' && (
            <AdminOrdersPanel
              orders={orders}
              hostels={hostels}
              riders={riders}
              selectedHostelTab={selectedHostelTab}
              setSelectedHostelTab={setSelectedHostelTab}
              orderStatusFilter={orderStatusFilter}
              setOrderStatusFilter={setOrderStatusFilter}
              riderPortalUrl={riderPortalUrl}
              onRefresh={() => {
                if (!apiConnected) {
                  showNotice('info', 'API offline (Local Preview): showing locally persisted hostel orders.');
                  return;
                }
                Promise.all([
                  apiClient.getAdminOrders(undefined, scopedHostelId),
                  apiClient.getAdminRiders().catch(() => null),
                ])
                  .then(([r, rRes]) => {
                    const mapped = r.orders.map((o) => normalizeAdminOrder(o));
                    setOrders(mapped);
                    seenOrderIdsRef.current = new Set(mapped.map((o) => o.orderId));
                    if (rRes && Array.isArray(rRes.riders)) setRiders(rRes.riders);
                    showNotice('success', `Synced ${mapped.length} live order(s) for ${workspaceScopeLabel}.`);
                  })
                  .catch((err) => handleApiError('Failed to fetch live orders', err));
              }}
              onUpdateStatus={async (o, nextStatus) => {
                if (apiConnected) {
                  try {
                    await apiClient.updateAdminOrderStatus(o.orderId, nextStatus);
                  } catch (err) {
                    handleApiError(`Live status sync (${o.orderNumber})`, err);
                    throw err;
                  }
                }
                const nextList = orders.map((row) => (row.orderId === o.orderId ? { ...row, status: nextStatus } : row));
                persistAdminOrders(nextList);
                addAudit('ORDER_STATUS_UPDATED', `${o.orderNumber} -> ${nextStatus}`);
                showNotice(
                  'success',
                  nextStatus === 'READY_FOR_PICKUP'
                    ? `Order ${o.orderNumber} marked Ready for Pickup (locked).`
                    : `Order ${o.orderNumber} cancelled (locked).`,
                );
              }}
              onAssignRider={async (orderIdOrNumber, riderIdentifier, productSku, note) => {
                if (!apiConnected) {
                  const matchedRider = riders.find(
                    (r) =>
                      r.id === riderIdentifier ||
                      r.displayName.toLowerCase() === riderIdentifier.toLowerCase() ||
                      r.phone === riderIdentifier,
                  );
                  const nextList = orders.map((row) =>
                    row.orderId === orderIdOrNumber || row.orderNumber.toLowerCase() === orderIdOrNumber.toLowerCase()
                      ? {
                          ...row,
                          assignedRiderId: matchedRider?.id ?? riderIdentifier,
                          assignedRiderName: matchedRider?.displayName ?? riderIdentifier,
                          deliveryStatus: 'ASSIGNED',
                        }
                      : row,
                  );
                  persistAdminOrders(nextList);
                  showNotice('success', `Assigned ${matchedRider?.displayName ?? riderIdentifier} locally.`);
                  return;
                }
                try {
                  const res = await apiClient.assignAdminOrderRider(orderIdOrNumber, {
                    riderIdentifier,
                    ...(productSku ? { productSku } : {}),
                    ...(note ? { note } : {}),
                  });
                  setOrders((prev) =>
                    prev.map((row) =>
                      row.orderId === res.orderId
                        ? {
                            ...row,
                            assignedRiderId: res.riderId,
                            assignedRiderName: res.riderName,
                            deliveryStatus: res.deliveryStatus,
                          }
                        : row,
                    ),
                  );
                  addAudit('ORDER_RIDER_ASSIGNED', `${orderIdOrNumber} -> ${res.riderName}`);
                  showNotice('success', `Assigned ${res.riderName} (${res.deliveryStatus}) to order.`);
                } catch (err) {
                  handleApiError('Assign delivery rider', err);
                  throw err;
                }
              }}
              onMarkPaymentCollected={(o) => {
                const nextList = orders.map((row) =>
                  row.orderId === o.orderId ? { ...row, paymentStatus: 'CAPTURED' } : row,
                );
                persistAdminOrders(nextList);
                addAudit('ORDER_PAYMENT_COLLECTED', `${o.orderNumber} COD collected`);
                showNotice('success', `Marked ${o.orderNumber} payment as Collected.`);
                if (apiConnected) {
                  apiClient
                    .updateAdminOrderPayment(o.orderId, 'CAPTURED')
                    .catch((err) => handleApiError(`Payment sync (${o.orderNumber})`, err));
                }
              }}
            />
          )}
          {activeTab === 'products' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs">
                <div>
                  <h2 className="font-display text-lg font-black">Products — {workspaceScopeLabel}</h2>
                  <p className="text-xs text-[#646E88]">
                    {scopedHostelId
                      ? `Manage hostel-exclusive SKUs, toggle availability, or override selling prices specifically for ${activeWorkspaceHostel?.hostelCode}.`
                      : 'Add complete product details, upload & adjust product photos, edit metadata, or remove SKUs.'}
                  </p>
                </div>
                <div className="flex gap-2">
                  <NbButton size="sm" variant="secondary" onClick={() => persistAdminProducts(INITIAL_PRODUCTS)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
                  </NbButton>
                  <NbButton
                    size="sm"
                    variant="accent"
                    onClick={() => {
                      setEditingProductId(null);
                      setNewSku(`NB-SNK-${Math.floor(200 + Math.random() * 799)}`);
                      setNewName('');
                      setNewGenericName('');
                      setNewImageUrl('/images/products/chips.svg');
                      setProductFormMsg(null);
                      setShowAddProductForm((v) => !v);
                    }}
                  >
                    <Plus className="h-4 w-4" /> Add New Product
                  </NbButton>
                </div>
              </div>

              {showAddProductForm && (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    const pricePaise = Math.round(Number(newPriceRupees) * 100);
                    const mrpPaise = Math.round(Number(newMrpRupees) * 100);
                    if (!newName.trim() || pricePaise <= 0 || pricePaise > mrpPaise) {
                      setProductFormMsg('Error: Product title required and Selling Price cannot exceed MRP.');
                      return;
                    }
                    const catName = ADMIN_CATEGORIES.find((c) => c.slug === newCatSlug)?.name ?? 'Snacks';
                    const isFresh = newSource === 'CANTEEN_FRESH';
                    const netVal = Math.max(1, Number(newNetWeightVal) || 100);
                    const stockCount = isFresh ? null : Math.max(0, Math.round(Number(newStockQty) || 0));

                    if (editingProductId) {
                      const nextList = products.map((p) => {
                        if (p.id !== editingProductId) return p;
                        return {
                          ...p,
                          sku: newSku.trim().toUpperCase(),
                          name: newName.trim(),
                          categorySlug: newCatSlug,
                          categoryName: catName,
                          fulfillmentSource: newSource,
                          dietaryType: newDiet,
                          prepTimeMinutes: isFresh ? Math.max(1, Number(newPrepMins) || 12) : 0,
                          inStock: isFresh ? p.inStock : (stockCount ?? 0) > 0,
                          availableQty: stockCount,
                          imageUrl: newImageUrl || p.imageUrl,
                          sellerDisplayName: isFresh ? 'Hostel Courtyard Canteen' : 'NIGHTBITE Pantry Store',
                          disclosure: {
                            ...p.disclosure,
                            genericName: newGenericName.trim() || newName.trim(),
                            packQuantity: newPackQty.trim(),
                            netWeightValue: netVal,
                            netWeightUnit: newNetWeightUnit,
                            unitPriceDisplay: `₹${(pricePaise / 100).toFixed(2)} / ${newPackQty.trim()}`,
                            mrpPaise,
                            sellingPricePaise: pricePaise,
                            countryOfOrigin: newOrigin.trim() || 'India',
                            manufacturerDetails: newManufacturer.trim() || 'NIGHTBITE Approved Supplier',
                            consumerCareEmail: newCareEmail.trim() || 'support@nightbite.example',
                            consumerCarePhone: newCarePhone.trim() || '+91-0000000000',
                            storageRequirements: newStorage.trim() || 'Store hygienically.',
                            ingredientsText: newIngredients.trim() || 'Approved food ingredients.',
                            allergens: newAllergens,
                            fssaiLicenseNumber: newFssai.trim() || '10026063000000',
                          },
                        };
                      });
                      persistAdminProducts(nextList);
                      addAudit('PRODUCT_UPDATED', `${newSku.toUpperCase()} · ${newName.trim()}`);
                      if (apiConnected) {
                        apiClient
                          .updateAdminProduct(editingProductId, {
                            ...(scopedHostelId ? { hostelId: scopedHostelId } : {}),
                            name: newName.trim(),
                            genericName: newGenericName.trim() || newName.trim(),
                            packQuantity: newPackQty.trim(),
                            netWeightValue: netVal,
                            netWeightUnit: newNetWeightUnit,
                            dietaryType: newDiet,
                            prepTimeMinutes: isFresh ? Math.max(1, Number(newPrepMins) || 12) : 0,
                            imageUrl: newImageUrl,
                            ingredientsText: newIngredients.trim(),
                            storageRequirements: newStorage.trim(),
                            countryOfOrigin: newOrigin.trim(),
                            sellingPricePaise: pricePaise,
                            mrpPaise,
                            availableQty: stockCount,
                          })
                          .then(() => apiClient.getAdminInventoryMatrix().catch(() => null))
                          .then((mxRes) => {
                            if (mxRes?.rows) setInventoryMatrix(mxRes.rows);
                          })
                          .catch((err) => handleApiError('Live product update', err));
                      }
                      setProductFormMsg(`Updated ${newName.trim()}`);
                      setEditingProductId(null);
                      setShowAddProductForm(false);
                      return;
                    }

                    const targetHostelExclusive = scopedHostelId && !newProductScopeAll ? scopedHostelId : null;
                    const created: CatalogProductView = {
                      id: crypto.randomUUID(),
                      variantId: crypto.randomUUID(),
                      hostelId: targetHostelExclusive,
                      sku: newSku.trim().toUpperCase(),
                      slug: `${newName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}-${Date.now().toString().slice(-4)}`,
                      name: newName.trim(),
                      categorySlug: newCatSlug,
                      categoryName: catName,
                      sellerId: isFresh ? '11111111-1111-4111-8111-111111111102' : '11111111-1111-4111-8111-111111111101',
                      sellerDisplayName: isFresh ? 'Hostel Courtyard Canteen' : 'NIGHTBITE Pantry Store',
                      fulfillmentSource: newSource,
                      dietaryType: newDiet,
                      prepTimeMinutes: isFresh ? Math.max(1, Number(newPrepMins) || 12) : 0,
                      isSponsored: false,
                      taxClassification: isFresh ? 'ECO_SEC_9_5_RESTAURANT' : 'PACKAGED_GOODS_GST',
                      gstRateBps: isFresh ? 500 : 1200,
                      inStock: isFresh ? true : (stockCount ?? 0) > 0,
                      availableQty: stockCount,
                      imageUrl: newImageUrl || '/images/products/chips.svg',
                      disclosure: {
                        genericName: newGenericName.trim() || newName.trim(),
                        packQuantity: newPackQty.trim(),
                        netWeightValue: netVal,
                        netWeightUnit: newNetWeightUnit,
                        unitPriceDisplay: `₹${(pricePaise / 100).toFixed(2)} / ${newPackQty.trim()}`,
                        mrpPaise,
                        sellingPricePaise: pricePaise,
                        prior30dLowestPaise: mrpPaise,
                        countryOfOrigin: newOrigin.trim() || 'India',
                        manufacturerDetails: newManufacturer.trim() || 'NIGHTBITE Approved Supplier',
                        importerDetails: null,
                        consumerCareEmail: newCareEmail.trim() || 'support@nightbite.example',
                        consumerCarePhone: newCarePhone.trim() || '+91-0000000000',
                        storageRequirements: newStorage.trim() || 'Store hygienically.',
                        ingredientsText: newIngredients.trim() || 'Approved food ingredients.',
                        allergens: newAllergens,
                        fssaiLicenseNumber: newFssai.trim() || '10026063000000',
                      },
                    };
                    persistAdminProducts([created, ...products]);
                    addAudit('PRODUCT_CREATED', `${created.sku} · ${created.name}${targetHostelExclusive ? ` (${activeWorkspaceHostel?.hostelCode})` : ' (Shared)'}`);
                    if (apiConnected) {
                      apiClient
                        .createAdminProduct({
                          sku: created.sku,
                          name: created.name,
                          genericName: created.disclosure.genericName,
                          categorySlug: created.categorySlug,
                          fulfillmentSource: created.fulfillmentSource,
                          dietaryType: created.dietaryType,
                          packQuantity: created.disclosure.packQuantity,
                          netWeightValue: created.disclosure.netWeightValue,
                          netWeightUnit: created.disclosure.netWeightUnit,
                          mrpPaise: created.disclosure.mrpPaise,
                          sellingPricePaise: created.disclosure.sellingPricePaise,
                          prior30dLowestPaise: created.disclosure.prior30dLowestPaise,
                          prepTimeMinutes: created.prepTimeMinutes,
                          initialStockQty: stockCount ?? 50,
                          imageUrl: created.imageUrl,
                          ingredientsText: created.disclosure.ingredientsText,
                          countryOfOrigin: created.disclosure.countryOfOrigin,
                          storageRequirements: created.disclosure.storageRequirements,
                          publicationStatus: 'PUBLISHED',
                          ...(targetHostelExclusive ? { hostelId: targetHostelExclusive } : {}),
                        })
                        .then(async () => {
                          const [pRes, mxRes] = await Promise.all([
                            apiClient.getAdminProducts(scopedHostelId),
                            apiClient.getAdminInventoryMatrix().catch(() => null),
                          ]);
                          if (pRes.products) setProducts(pRes.products as unknown as CatalogProductView[]);
                          if (mxRes?.rows) setInventoryMatrix(mxRes.rows);
                        })
                        .catch((err) => handleApiError('Live product create', err));
                    }
                    setNewName('');
                    setNewGenericName('');
                    setShowAddProductForm(false);
                  }}
                  className="rounded-2xl border border-[#C7C3F6] bg-white p-5 space-y-5 shadow-sm text-xs"
                >
                  <div className="flex items-center justify-between border-b border-[#F3F4F6] pb-3">
                    <h3 className="font-display text-base font-black text-[#141D38]">
                      {editingProductId ? `Edit Product (${newSku})` : 'Add Complete Product & Photo'}
                    </h3>
                    <button type="button" onClick={() => setShowAddProductForm(false)} className="text-[#646E88] font-bold hover:text-[#141D38] cursor-pointer">
                      Close
                    </button>
                  </div>
                  <ProductPhotoEditor value={newImageUrl} onChange={setNewImageUrl} />

                  <div className="grid gap-3 sm:grid-cols-4">
                    <div><label className="block font-bold mb-1">SKU *</label><input required value={newSku} onChange={(e) => setNewSku(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-mono uppercase" /></div>
                    <div className="sm:col-span-2"><label className="block font-bold mb-1">Product Title *</label><input required value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="e.g., Lays American Style Cream & Onion" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-semibold" /></div>
                    <div><label className="block font-bold mb-1">Generic / Short Subtitle</label><input value={newGenericName} onChange={(e) => setNewGenericName(e.target.value)} placeholder="e.g., Potato Chips" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>

                    <div><label className="block font-bold mb-1">Category</label><select value={newCatSlug} onChange={(e) => setNewCatSlug(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2">{ADMIN_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></div>
                    <div><label className="block font-bold mb-1">Section / Stream</label><select value={newSource} onChange={(e) => setNewSource(e.target.value as FulfillmentSource)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2"><option value="NIGHTBITE_STOCK">Our Snacks &amp; Pantry</option><option value="CANTEEN_FRESH">Order from Canteen</option></select></div>
                    <div><label className="block font-bold mb-1">Dietary Type</label><select value={newDiet} onChange={(e) => setNewDiet(e.target.value as DietaryType)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2"><option value="VEG">VEG</option><option value="VEGAN">VEGAN</option><option value="EGG">EGG</option><option value="NON_VEG">NON_VEG</option></select></div>
                    <div><label className="block font-bold mb-1">Prep / Delivery Time (mins)</label><input type="number" min="0" value={newPrepMins} onChange={(e) => setNewPrepMins(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>

                    <div><label className="block font-bold mb-1">Selling Price (₹) *</label><input type="number" min="1" step="1" required value={newPriceRupees} onChange={(e) => setNewPriceRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold" /></div>
                    <div><label className="block font-bold mb-1">MRP (₹) *</label><input type="number" min="1" step="1" required value={newMrpRupees} onChange={(e) => setNewMrpRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div><label className="block font-bold mb-1">Pack Display Label *</label><input required value={newPackQty} onChange={(e) => setNewPackQty(e.target.value)} placeholder="1 Pack (90g)" className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div>
                      <label className="block font-bold mb-1">Net Weight &amp; Unit</label>
                      <div className="flex gap-1.5">
                        <input type="number" min="1" value={newNetWeightVal} onChange={(e) => setNewNetWeightVal(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-2.5 py-2" />
                        <select value={newNetWeightUnit} onChange={(e) => setNewNetWeightUnit(e.target.value as 'g' | 'kg' | 'ml' | 'l' | 'pcs')} className="rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-2 py-2 font-bold">
                          {(['g', 'kg', 'ml', 'l', 'pcs'] as const).map((u) => <option key={u} value={u}>{u}</option>)}
                        </select>
                      </div>
                    </div>

                    {newSource === 'NIGHTBITE_STOCK' && (
                      <div><label className="block font-bold mb-1">Initial Stock Qty</label><input type="number" min="0" value={newStockQty} onChange={(e) => setNewStockQty(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold" /></div>
                    )}
                    {scopedHostelId && !editingProductId && (
                      <div className="sm:col-span-2">
                        <label className="block font-bold mb-1">Hostel Catalog Scope</label>
                        <select
                          value={newProductScopeAll ? 'ALL' : 'HOSTEL'}
                          onChange={(e) => setNewProductScopeAll(e.target.value === 'ALL')}
                          className="w-full rounded-xl border border-[#C7C3F6] bg-[#EEEDFC] px-3 py-2 font-bold text-[#4B3ED4]"
                        >
                          <option value="ALL">Shared Catalog (All Hostels)</option>
                          <option value="HOSTEL">Exclusive to {activeWorkspaceHostel?.hostelCode} Only</option>
                        </select>
                      </div>
                    )}
                    <div><label className="block font-bold mb-1">Manufacturer / Kitchen</label><input value={newManufacturer} onChange={(e) => setNewManufacturer(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div><label className="block font-bold mb-1">FSSAI License No.</label><input value={newFssai} onChange={(e) => setNewFssai(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-mono" /></div>
                    <div><label className="block font-bold mb-1">Country of Origin</label><input value={newOrigin} onChange={(e) => setNewOrigin(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>

                    <div className="sm:col-span-2"><label className="block font-bold mb-1">Ingredients *</label><input required value={newIngredients} onChange={(e) => setNewIngredients(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div className="sm:col-span-2"><label className="block font-bold mb-1">Storage &amp; Expiry Note</label><input value={newStorage} onChange={(e) => setNewStorage(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div><label className="block font-bold mb-1">Consumer Care Email</label><input type="email" value={newCareEmail} onChange={(e) => setNewCareEmail(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div><label className="block font-bold mb-1">Consumer Care Phone</label><input value={newCarePhone} onChange={(e) => setNewCarePhone(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2" /></div>
                    <div className="sm:col-span-2">
                      <label className="block font-bold mb-1">Allergens</label>
                      <div className="flex flex-wrap gap-1.5">
                        {['GLUTEN', 'DAIRY', 'SOY', 'NUTS', 'PEANUTS', 'EGG'].map((alg) => {
                          const active = newAllergens.includes(alg);
                          return (
                            <button
                              key={alg}
                              type="button"
                              onClick={() => setNewAllergens((prev) => active ? prev.filter((a) => a !== alg) : [...prev, alg])}
                              className={`rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer ${
                                active ? 'border-[#141D38] bg-[#141D38] text-white' : 'border-[#E2E5F0] bg-[#F4F5FA] text-[#475069]'
                              }`}
                            >
                              {alg}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {productFormMsg && <p className="font-bold text-[#DC2626]">{productFormMsg}</p>}
                  <div className="flex justify-end gap-2 pt-2 border-t border-[#F3F4F6]">
                    <NbButton type="button" size="sm" variant="secondary" onClick={() => setShowAddProductForm(false)}>Cancel</NbButton>
                    <NbButton type="submit" size="sm">{editingProductId ? 'Save Product Changes' : 'Publish Product to Store'}</NbButton>
                  </div>
                </form>
              )}

              <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E2E5F0] bg-white p-3.5 text-xs shadow-xs">
                <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2">
                  <Search className="h-4 w-4 text-[#646E88]" />
                  <input type="search" value={productSearch} onChange={(e) => setProductSearch(e.target.value)} placeholder="Search added products by SKU or name..." className="w-full bg-transparent focus:outline-none" />
                </div>
                {(['ALL', 'NIGHTBITE_STOCK', 'CANTEEN_FRESH'] as const).map((f) => (
                  <button key={f} type="button" onClick={() => setProductFilter(f)} className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${productFilter === f ? 'bg-[#141D38] text-white' : 'bg-[#F4F5FA] text-[#475069]'}`}>
                    {f === 'ALL' ? 'All Products' : f === 'NIGHTBITE_STOCK' ? 'Our Snacks' : 'Canteen Meals'}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E5F0] bg-white shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E5F0] bg-[#F8F9FC] text-[#646E88]">
                    <tr><th className="p-3.5">Photo &amp; Product</th><th className="p-3.5">Category &amp; Stream</th><th className="p-3.5">Selling Price / MRP</th><th className="p-3.5">Pack &amp; Diet</th><th className="p-3.5 text-right">Edit / Remove</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {filteredProducts.map((p) => (
                      <tr key={p.id} className={scopedHostelId && p.isEnabledForHostel === false ? 'bg-[#FEF2F2]/40 opacity-85' : ''}>
                        <td className="p-3.5">
                          <div className="flex items-center gap-3">
                            <img src={p.imageUrl} alt={p.name} className="h-11 w-11 rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] object-contain p-1 shrink-0" />
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="font-mono text-[10px] font-bold text-[#646E88]">{p.sku}</span>
                                {p.hostelId ? (
                                  <span className="rounded bg-[#EEEDFC] px-1.5 py-0.5 text-[9px] font-extrabold text-[#4B3ED4]">
                                    EXCLUSIVE
                                  </span>
                                ) : null}
                                {scopedHostelId && p.isEnabledForHostel === false && (
                                  <span className="rounded bg-[#FEF2F2] border border-[#FECACA] px-1.5 py-0.5 text-[9px] font-extrabold text-[#DC2626]">
                                    HIDDEN IN {activeWorkspaceHostel?.hostelCode}
                                  </span>
                                )}
                              </div>
                              <span className="font-extrabold text-[#141D38]">{p.name}</span>
                            </div>
                          </div>
                        </td>
                        <td className="p-3.5">
                          <span className="block font-semibold text-[#141D38]">{p.categoryName}</span>
                          <span className="text-[11px] text-[#646E88]">{p.fulfillmentSource === 'CANTEEN_FRESH' ? 'Order from Canteen' : 'Our Snacks'}</span>
                        </td>
                        <td className="p-3.5 space-y-1">
                          <div>
                            <span className="font-extrabold text-[#141D38]">{formatInrPaise(p.hostelSellingPricePaise ?? p.disclosure.sellingPricePaise)}</span>
                            <span className="block text-[11px] text-[#646E88] line-through">MRP {formatInrPaise(p.disclosure.mrpPaise)}</span>
                          </div>
                          {scopedHostelId && (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                const draft = hostelPriceDrafts[p.id] ?? '';
                                const overridePaise = draft.trim() ? Math.max(100, Math.round(Number(draft) * 100)) : null;
                                persistAdminProducts(
                                  products.map((x) =>
                                    x.id === p.id ? { ...x, hostelSellingPricePaise: overridePaise } : x,
                                  ),
                                );
                                addAudit(
                                  'HOSTEL_PRICE_UPDATED',
                                  `${p.sku} in ${activeWorkspaceHostel?.hostelCode}: ${overridePaise ? `₹${(overridePaise / 100).toFixed(0)}` : 'Base price'}`,
                                );
                                showNotice(
                                  'success',
                                  overridePaise
                                    ? `${p.name} price set to ₹${(overridePaise / 100).toFixed(0)} for ${activeWorkspaceHostel?.hostelCode}.`
                                    : `${p.name} reset to base price for ${activeWorkspaceHostel?.hostelCode}.`,
                                );
                                if (apiConnected) {
                                  apiClient
                                    .updateAdminProduct(p.id, {
                                      hostelId: scopedHostelId,
                                      hostelSellingPricePaise: overridePaise,
                                    })
                                    .catch((err) => handleApiError('Hostel price override', err));
                                }
                              }}
                              className="flex items-center gap-1 pt-0.5"
                            >
                              <input
                                type="number"
                                min="1"
                                placeholder={String(Math.round((p.hostelSellingPricePaise ?? p.disclosure.sellingPricePaise) / 100))}
                                value={hostelPriceDrafts[p.id] ?? (p.hostelSellingPricePaise ? String(Math.round(p.hostelSellingPricePaise / 100)) : '')}
                                onChange={(e) => setHostelPriceDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                                className="w-16 rounded border border-[#E2E5F0] bg-[#F4F5FA] px-1.5 py-0.5 text-[10px] font-bold"
                                title={`Custom price (₹) for ${activeWorkspaceHostel?.hostelCode}. Clear to use base price.`}
                              />
                              <button
                                type="submit"
                                className="rounded bg-[#EEEDFC] px-1.5 py-0.5 text-[10px] font-extrabold text-[#4B3ED4] hover:bg-[#E0DEFA] cursor-pointer"
                              >
                                {activeWorkspaceHostel?.hostelCode} ₹
                              </button>
                            </form>
                          )}
                        </td>
                        <td className="p-3.5">
                          <span className="block font-semibold">{p.disclosure.packQuantity}</span>
                          <span className="text-[10px] font-bold text-[#15803D]">{p.dietaryType}</span>
                        </td>
                        <td className="p-3.5 text-right space-x-1.5 whitespace-nowrap">
                          {scopedHostelId && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextEnabled = p.isEnabledForHostel === false;
                                persistAdminProducts(
                                  products.map((x) => (x.id === p.id ? { ...x, isEnabledForHostel: nextEnabled } : x)),
                                );
                                addAudit(
                                  nextEnabled ? 'HOSTEL_PRODUCT_ENABLED' : 'HOSTEL_PRODUCT_HIDDEN',
                                  `${p.sku} in ${activeWorkspaceHostel?.hostelCode}`,
                                );
                                if (apiConnected) {
                                  apiClient
                                    .updateAdminProduct(p.id, {
                                      hostelId: scopedHostelId,
                                      isEnabledForHostel: nextEnabled,
                                    })
                                    .catch((err) => handleApiError('Toggle hostel product', err));
                                }
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1.5 font-bold cursor-pointer ${
                                p.isEnabledForHostel === false
                                  ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                                  : 'border-[#FDE68A] bg-[#FEFCE8] text-[#B45309]'
                              }`}
                            >
                              {p.isEnabledForHostel === false ? `Show in ${activeWorkspaceHostel?.hostelCode}` : `Hide in ${activeWorkspaceHostel?.hostelCode}`}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditingProductId(p.id);
                              setNewSku(p.sku);
                              setNewName(p.name);
                              setNewGenericName(p.disclosure.genericName);
                              setNewCatSlug(p.categorySlug);
                              setNewSource(p.fulfillmentSource);
                              setNewDiet(p.dietaryType);
                              setNewPriceRupees(String(Math.round(p.disclosure.sellingPricePaise / 100)));
                              setNewMrpRupees(String(Math.round(p.disclosure.mrpPaise / 100)));
                              setNewPackQty(p.disclosure.packQuantity);
                              setNewNetWeightVal(String(p.disclosure.netWeightValue));
                              setNewNetWeightUnit(p.disclosure.netWeightUnit);
                              setNewPrepMins(String(p.prepTimeMinutes));
                              setNewStockQty(String(p.availableQty ?? 20));
                              setNewImageUrl(p.imageUrl);
                              setNewIngredients(p.disclosure.ingredientsText);
                              setNewAllergens(p.disclosure.allergens);
                              setNewStorage(p.disclosure.storageRequirements);
                              setNewOrigin(p.disclosure.countryOfOrigin);
                              setNewManufacturer(p.disclosure.manufacturerDetails ?? '');
                              setNewFssai(p.disclosure.fssaiLicenseNumber ?? '');
                              setNewCareEmail(p.disclosure.consumerCareEmail ?? '');
                              setNewCarePhone(p.disclosure.consumerCarePhone ?? '');
                              setProductFormMsg(null);
                              setShowAddProductForm(true);
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-1.5 font-bold hover:bg-[#F4F5FA] cursor-pointer"
                            aria-label={`Edit ${p.name}`}
                          >
                            <Pencil className="h-3.5 w-3.5" /> Edit
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setVariantTargetProduct(p);
                              setVarLabel(`Family Pack (${p.disclosure.packQuantity})`);
                              setVarPriceRupees(String(Math.round((p.disclosure.sellingPricePaise * 1.5) / 100)));
                              setVarMrpRupees(String(Math.round((p.disclosure.mrpPaise * 1.5) / 100)));
                              setVarStockQty('20');
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#C7C3F6] bg-[#EEEDFC] px-2.5 py-1.5 font-bold text-[#4B3ED4] hover:bg-[#E0DEFA] cursor-pointer"
                            aria-label={`Add variant for ${p.name}`}
                          >
                            + Pack
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              persistAdminProducts(products.filter((x) => x.id !== p.id));
                              addAudit('PRODUCT_DELETED', p.sku);
                              if (apiConnected) apiClient.deleteAdminProduct(p.id).catch((err) => handleApiError('Live product delete', err));
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1.5 font-bold text-[#DC2626] hover:bg-[#FEE2E2] cursor-pointer"
                            aria-label={`Remove ${p.name}`}
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {variantTargetProduct && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const sellP = Math.max(100, Math.round(Number(varPriceRupees) * 100));
                    const mrpP = Math.max(sellP, Math.round(Number(varMrpRupees) * 100));
                    const target = variantTargetProduct;
                    setVariantTargetProduct(null);
                    if (apiConnected) {
                      try {
                        await apiClient.addAdminProductVariant(target.id, {
                          label: varLabel.trim(),
                          packQuantity: varLabel.trim(),
                          sellingPricePaise: sellP,
                          mrpPaise: mrpP,
                          netWeightValue: target.disclosure.netWeightValue,
                          netWeightUnit: target.disclosure.netWeightUnit,
                          initialStockQty: Math.max(0, Math.round(Number(varStockQty) || 0)),
                        });
                        showNotice('success', `Added variant "${varLabel}" for ${target.name}.`);
                      } catch (err) {
                        handleApiError('Add variant', err);
                      }
                    }
                  }}
                  className="rounded-2xl border border-[#C7C3F6] bg-[#F8F9FC] p-4 grid gap-3 sm:grid-cols-5 items-end text-xs"
                >
                  <div className="sm:col-span-5 flex items-center justify-between">
                    <span className="font-black text-[#141D38]">Add Extra Pack Size / Variant for {variantTargetProduct.name}</span>
                    <button type="button" onClick={() => setVariantTargetProduct(null)} className="text-[#646E88] hover:underline cursor-pointer">Cancel</button>
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block font-bold mb-1">Variant / Pack Label *</label>
                    <input required value={varLabel} onChange={(e) => setVarLabel(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">Selling Price (₹) *</label>
                    <input required type="number" min="1" value={varPriceRupees} onChange={(e) => setVarPriceRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2" />
                  </div>
                  <div>
                    <label className="block font-bold mb-1">MRP (₹) *</label>
                    <input required type="number" min="1" value={varMrpRupees} onChange={(e) => setVarMrpRupees(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2" />
                  </div>
                  <div className="flex gap-2 items-end">
                    <div className="flex-1">
                      <label className="block font-bold mb-1">Stock</label>
                      <input type="number" min="0" value={varStockQty} onChange={(e) => setVarStockQty(e.target.value)} className="w-full rounded-xl border border-[#E2E5F0] bg-white px-2.5 py-2" />
                    </div>
                    <NbButton type="submit" size="sm">Save Variant</NbButton>
                  </div>
                </form>
              )}
            </div>
          )}
          {activeTab === 'stock' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs">
                <div>
                  <h2 className="font-display text-lg font-black">Stock &amp; Availability — {workspaceScopeLabel}</h2>
                  <p className="text-xs text-[#646E88]">
                    {scopedHostelId
                      ? `Manage pantry stock specifically inside ${activeWorkspaceHostel?.hostelCode}'s warehouse or mark items Out of Stock for that hostel.`
                      : 'View aggregated pantry stock across all hostel warehouses, or switch to a hostel above to allocate its dedicated stock.'}
                  </p>
                </div>
                <span className="rounded-lg bg-[#EEEDFC] border border-[#C7C3F6] px-3 py-1.5 text-xs font-extrabold text-[#4B3ED4]">
                  {outOfStockCount} Product{outOfStockCount === 1 ? '' : 's'} Currently Out of Stock
                </span>
              </div>

              <div className="grid gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Added Products</p><p className="mt-1 text-xl font-black text-[#141D38]">{products.length}</p></div>
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">In Stock &amp; Live</p><p className="mt-1 text-xl font-black text-[#15803D]">{inStockCount}</p></div>
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Low Stock (≤ 5)</p><p className="mt-1 text-xl font-black text-[#4B3ED4]">{lowStockCount}</p></div>
                <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-4"><p className="text-[#DC2626] font-bold">Out of Stock</p><p className="mt-1 text-xl font-black text-[#DC2626]">{outOfStockCount}</p></div>
              </div>

              <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-[#E2E5F0] bg-white p-3.5 text-xs shadow-xs">
                <div className="flex flex-1 min-w-[200px] items-center gap-2 rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2">
                  <Search className="h-4 w-4 text-[#646E88]" />
                  <input type="search" value={stockSearch} onChange={(e) => setStockSearch(e.target.value)} placeholder="Search stock by SKU or product..." className="w-full bg-transparent focus:outline-none" />
                </div>
                {(['ALL', 'IN_STOCK', 'LOW_STOCK', 'OUT_OF_STOCK', 'NIGHTBITE_STOCK', 'CANTEEN_FRESH'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setStockFilter(f)}
                    className={`rounded-lg px-2.5 py-1.5 font-bold cursor-pointer ${
                      stockFilter === f ? 'bg-[#141D38] text-white' : 'bg-[#F4F5FA] text-[#475069]'
                    }`}
                  >
                    {f === 'ALL' ? 'All' : f === 'IN_STOCK' ? 'In Stock' : f === 'LOW_STOCK' ? `Low (${lowStockCount})` : f === 'OUT_OF_STOCK' ? `Out of Stock (${outOfStockCount})` : f === 'NIGHTBITE_STOCK' ? 'Our Snacks' : 'Canteen'}
                  </button>
                ))}
              </div>

              <div className="overflow-x-auto rounded-2xl border border-[#E2E5F0] bg-white shadow-xs">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-[#E2E5F0] bg-[#F8F9FC] text-[#646E88]">
                    <tr><th className="p-3.5">Product</th><th className="p-3.5">Storefront Badge</th><th className="p-3.5">Stock Quantity</th><th className="p-3.5 text-right">Quick Stock &amp; Out of Stock Toggle</th></tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {filteredStockProducts.map((p) => {
                      const isOut = !p.inStock || (p.availableQty !== null && p.availableQty <= 0);
                      const isLow = !isOut && p.availableQty !== null && p.availableQty <= 5;
                      const draftVal = stockDrafts[p.id] ?? String(p.availableQty ?? 0);

                      const applyStockUpdate = (nextQty: number | null, nextInStock: boolean) => {
                        const nextList = products.map((x) =>
                          x.id === p.id ? { ...x, availableQty: nextQty, inStock: nextInStock } : x,
                        );
                        persistAdminProducts(nextList);
                        addAudit(
                          nextInStock ? 'STOCK_UPDATED' : 'MARKED_OUT_OF_STOCK',
                          `${workspaceScopeLabel} · ${p.sku} · Qty: ${nextQty ?? 'Fresh'} · Available: ${nextInStock}`,
                        );
                        if (apiConnected) {
                          apiClient
                            .updateAdminProduct(p.id, {
                              hostelId: scopedHostelId ?? null,
                              availableQty: nextQty,
                              inStock: nextInStock,
                              publicationStatus: nextInStock ? 'PUBLISHED' : 'OUT_OF_STOCK',
                            })
                            .then(() => apiClient.getAdminInventoryMatrix().catch(() => null))
                            .then((mxRes) => {
                              if (mxRes?.rows) setInventoryMatrix(mxRes.rows);
                            })
                            .catch((err) => handleApiError('Live stock update', err));
                        }
                      };

                      return (
                        <tr key={p.id} className={isOut ? 'bg-[#FEF2F2]/40' : ''}>
                          <td className="p-3.5">
                            <div className="flex items-center gap-2.5">
                              <img src={p.imageUrl} alt={p.name} className="h-9 w-9 rounded-lg border border-[#E2E5F0] bg-[#F4F5FA] object-contain p-0.5 shrink-0" />
                              <div>
                                <span className="font-mono text-[10px] font-bold text-[#646E88] block">{p.sku}</span>
                                <span className="font-extrabold text-[#141D38]">{p.name}</span>
                              </div>
                            </div>
                          </td>
                          <td className="p-3.5">
                            {isOut ? (
                              <span className="rounded-full bg-[#FEF2F2] border border-[#FECACA] px-2.5 py-1 text-[10px] font-black text-[#DC2626]">
                                OUT OF STOCK
                              </span>
                            ) : isLow ? (
                              <span className="rounded-full bg-[#EEEDFC] border border-[#C7C3F6] px-2.5 py-1 text-[10px] font-black text-[#4B3ED4]">
                                LOW STOCK ({p.availableQty})
                              </span>
                            ) : (
                              <span className="rounded-full bg-[#F0FDF4] px-2.5 py-1 text-[10px] font-black text-[#15803D]">
                                {p.availableQty === null ? 'AVAILABLE (FRESH)' : `IN STOCK (${p.availableQty})`}
                              </span>
                            )}
                          </td>
                          <td className="p-3.5">
                            {p.fulfillmentSource === 'NIGHTBITE_STOCK' ? (
                              <div className="flex items-center gap-1.5">
                                <input
                                  type="number"
                                  min="0"
                                  value={draftVal}
                                  onChange={(e) => setStockDrafts((d) => ({ ...d, [p.id]: e.target.value }))}
                                  className="w-20 rounded-lg border border-[#E2E5F0] bg-[#F4F5FA] px-2.5 py-1.5 font-extrabold"
                                />
                                <NbButton
                                  type="button"
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    const q = Math.max(0, Math.round(Number(draftVal) || 0));
                                    applyStockUpdate(q, q > 0);
                                  }}
                                >
                                  Save
                                </NbButton>
                              </div>
                            ) : (
                              <span className="text-[#646E88] font-semibold">Prepared Fresh (Kitchen Toggle)</span>
                            )}
                          </td>
                          <td className="p-3.5 text-right space-x-1.5">
                            {p.fulfillmentSource === 'NIGHTBITE_STOCK' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const q = Math.max(0, (p.availableQty ?? 0) - 1);
                                    setStockDrafts((d) => ({ ...d, [p.id]: String(q) }));
                                    applyStockUpdate(q, q > 0);
                                  }}
                                  className="rounded-lg border border-[#E2E5F0] bg-white px-2 py-1 font-extrabold hover:bg-[#F4F5FA] cursor-pointer"
                                >
                                  -1
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const q = (p.availableQty ?? 0) + 5;
                                    setStockDrafts((d) => ({ ...d, [p.id]: String(q) }));
                                    applyStockUpdate(q, true);
                                  }}
                                  className="rounded-lg border border-[#E2E5F0] bg-white px-2 py-1 font-extrabold hover:bg-[#F4F5FA] cursor-pointer"
                                >
                                  +5
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    const q = (p.availableQty ?? 0) + 10;
                                    setStockDrafts((d) => ({ ...d, [p.id]: String(q) }));
                                    applyStockUpdate(q, true);
                                  }}
                                  className="rounded-lg border border-[#E2E5F0] bg-white px-2 py-1 font-extrabold hover:bg-[#F4F5FA] cursor-pointer"
                                >
                                  +10
                                </button>
                              </>
                            )}
                            <NbButton
                              type="button"
                              size="sm"
                              variant={isOut ? 'accent' : 'danger'}
                              onClick={() => {
                                if (isOut) {
                                  const restockedQty = p.fulfillmentSource === 'NIGHTBITE_STOCK' ? Math.max(10, p.availableQty ?? 0) : null;
                                  if (restockedQty !== null) {
                                    setStockDrafts((d) => ({ ...d, [p.id]: String(restockedQty) }));
                                  }
                                  applyStockUpdate(restockedQty, true);
                                } else {
                                  if (p.fulfillmentSource === 'NIGHTBITE_STOCK') {
                                    setStockDrafts((d) => ({ ...d, [p.id]: '0' }));
                                  }
                                  applyStockUpdate(p.fulfillmentSource === 'NIGHTBITE_STOCK' ? 0 : null, false);
                                }
                              }}
                            >
                              {isOut ? 'Mark In Stock' : 'Mark Out of Stock'}
                            </NbButton>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {hostels.length > 0 && (
                <div className="rounded-2xl border border-[#C7C3F6] bg-white p-5 shadow-xs space-y-4 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-display text-base font-black text-[#141D38]">Cross-Hostel Stock Allocation Matrix &amp; Inter-Hostel Transfer</h3>
                      <p className="text-[#646E88] mt-0.5">Live pantry inventory distribution across every hostel warehouse. Transfer units safely between hostels with audit trail.</p>
                    </div>
                    <NbButton
                      type="button"
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        if (!apiConnected) return;
                        apiClient
                          .getAdminInventoryMatrix()
                          .then((r) => {
                            setInventoryMatrix(r.rows ?? []);
                            showNotice('success', `Synced cross-hostel stock matrix (${r.rows?.length ?? 0} SKUs).`);
                          })
                          .catch((err) => handleApiError('Sync stock matrix', err));
                      }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> Refresh Matrix
                    </NbButton>
                  </div>

                  {hostels.length >= 2 && inventoryMatrix.length > 0 && (
                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        const qtyNum = Math.max(1, Math.round(Number(transferQty || 0)));
                        if (!transferProductId || !transferFromHostelId || !transferToHostelId || transferFromHostelId === transferToHostelId || transferringStock) return;
                        const row = inventoryMatrix.find((r) => r.variantId === transferProductId || r.productId === transferProductId);
                        if (!row) return;
                        setTransferringStock(true);
                        try {
                          await apiClient.transferAdminStock({
                            variantId: row.variantId,
                            fromHostelId: transferFromHostelId,
                            toHostelId: transferToHostelId,
                            quantity: qtyNum,
                            reason: transferReason.trim() || 'Inter-hostel stock rebalancing',
                          });
                          const fromCode = hostels.find((h) => h.hostelId === transferFromHostelId)?.hostelCode ?? '';
                          const toCode = hostels.find((h) => h.hostelId === transferToHostelId)?.hostelCode ?? '';
                          addAudit('STOCK_TRANSFERRED', `Moved ${qtyNum}x ${row.sku} from ${fromCode} -> ${toCode}`);
                          showNotice('success', `Transferred ${qtyNum} units of ${row.name} from ${fromCode} to ${toCode}.`);
                          const [mxRes, pRes] = await Promise.all([
                            apiClient.getAdminInventoryMatrix().catch(() => null),
                            apiClient.getAdminProducts(scopedHostelId).catch(() => null),
                          ]);
                          if (mxRes?.rows) setInventoryMatrix(mxRes.rows);
                          if (pRes?.products) setProducts(pRes.products as unknown as CatalogProductView[]);
                        } catch (err) {
                          handleApiError('Transfer stock between hostels', err);
                        } finally {
                          setTransferringStock(false);
                        }
                      }}
                      className="grid gap-3 sm:grid-cols-6 items-end rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-3.5"
                    >
                      <div className="sm:col-span-2">
                        <label className="block font-bold mb-1">Product SKU *</label>
                        <select
                          value={transferProductId}
                          onChange={(e) => setTransferProductId(e.target.value)}
                          className="w-full rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-2 font-bold"
                        >
                          {inventoryMatrix.map((row) => (
                            <option key={row.variantId} value={row.variantId}>
                              {row.sku} · {row.name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1">From Hostel *</label>
                        <select
                          value={transferFromHostelId}
                          onChange={(e) => setTransferFromHostelId(e.target.value)}
                          className="w-full rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-2 font-bold"
                        >
                          {hostels.map((h) => (
                            <option key={h.hostelId} value={h.hostelId}>
                              {h.hostelCode}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1">To Hostel *</label>
                        <select
                          value={transferToHostelId}
                          onChange={(e) => setTransferToHostelId(e.target.value)}
                          className="w-full rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-2 font-bold"
                        >
                          {hostels.map((h) => (
                            <option key={h.hostelId} value={h.hostelId}>
                              {h.hostelCode}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold mb-1">Units *</label>
                        <input
                          type="number"
                          min="1"
                          value={transferQty}
                          onChange={(e) => setTransferQty(e.target.value)}
                          className="w-full rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-2 font-black"
                        />
                      </div>
                      <NbButton
                        type="submit"
                        size="sm"
                        disabled={!apiConnected || transferringStock || transferFromHostelId === transferToHostelId}
                      >
                        {transferringStock ? 'Moving...' : 'Transfer Stock'}
                      </NbButton>
                      <div className="sm:col-span-6">
                        <input
                          value={transferReason}
                          onChange={(e) => setTransferReason(e.target.value)}
                          placeholder="Transfer note (optional)"
                          className="w-full rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-1.5"
                        />
                      </div>
                    </form>
                  )}

                  {inventoryMatrix.length > 0 && (
                    <div className="overflow-x-auto rounded-xl border border-[#E2E5F0]">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#E2E5F0] bg-[#F8F9FC] text-[#646E88]">
                          <tr>
                            <th className="p-3">SKU &amp; Product</th>
                            {hostels.map((h) => (
                              <th key={h.hostelId} className="p-3 text-right">
                                {h.hostelCode}
                              </th>
                            ))}
                            <th className="p-3 text-right">Total Campus</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F3F4F6]">
                          {inventoryMatrix.map((row) => {
                            const totalQty = hostels.reduce(
                              (sum, h) => sum + Number(row.byHostel[h.hostelId]?.quantitySellable ?? 0),
                              0,
                            );
                            return (
                              <tr key={row.variantId}>
                                <td className="p-3">
                                  <span className="font-mono text-[10px] font-bold text-[#646E88] block">{row.sku}</span>
                                  <span className="font-extrabold text-[#141D38]">{row.name}</span>
                                </td>
                                {hostels.map((h) => {
                                  const qty = Number(row.byHostel[h.hostelId]?.quantitySellable ?? 0);
                                  return (
                                    <td key={h.hostelId} className="p-3 text-right font-black">
                                      <span className={qty <= 0 ? 'text-[#DC2626]' : qty <= 5 ? 'text-[#B45309]' : 'text-[#15803D]'}>
                                        {qty}
                                      </span>
                                    </td>
                                  );
                                })}
                                <td className="p-3 text-right font-black text-[#141D38]">{totalQty}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div className="rounded-2xl border border-[#E2E5F0] bg-white px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#475069]">
                  Viewing Metrics &amp; Controls for: <strong className="text-[#141D38]">{workspaceScopeLabel}</strong>
                </span>
                <span className="font-bold text-[#4B3ED4]">
                  {scopedHostelId ? 'Independent Hostel Settings & Stock' : 'Campus-Wide Rollup'}
                </span>
              </div>
              <section className="grid gap-4 sm:grid-cols-4 text-xs">
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Gross Merchandise Value</p><p className="mt-1 text-xl font-black">{formatInrPaise(totalGmvPaise)}</p></div>
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Our Snacks Revenue</p><p className="mt-1 text-xl font-black">{formatInrPaise(ownedGrossPaise)}</p></div>
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Commission Earned</p><p className="mt-1 text-xl font-black text-[#15803D]">{formatInrPaise(partnerSplit.commissionPaise)}</p></div>
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4"><p className="text-[#646E88]">Active Hostels</p><p className="mt-1 text-xl font-black">{hostels.filter((h) => h.isServiceable !== false).length}</p></div>
              </section>
              <section className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 flex items-center justify-between">
                  <span className="font-bold text-sm">{scopedHostelId ? 'Hostel Maintenance Mode' : 'Maintenance Mode'}</span>
                  <NbButton
                    size="sm"
                    variant={maintenanceMode ? 'danger' : 'secondary'}
                    onClick={() => {
                      const nextVal = !maintenanceMode;
                      setMaintenanceMode(nextVal);
                      persistAdminConfig({ maintenanceMode: nextVal });
                      addAudit('MAINTENANCE_MODE_TOGGLED', `${workspaceScopeLabel} Maintenance Mode: ${nextVal ? 'ACTIVE' : 'OFF'}`);
                      showNotice(nextVal ? 'error' : 'success', `Maintenance Mode ${nextVal ? 'ENABLED' : 'DISABLED'} (${workspaceScopeLabel}).`);
                    }}
                  >
                    {maintenanceMode ? 'ACTIVE' : 'Enable'}
                  </NbButton>
                </div>
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 flex items-center justify-between">
                  <span className="font-bold text-sm">{scopedHostelId ? 'Hostel Service Suspension' : 'Emergency Campus Suspension'}</span>
                  <NbButton
                    size="sm"
                    variant={campusSuspended ? 'danger' : 'secondary'}
                    onClick={() => {
                      const nextVal = !campusSuspended;
                      setCampusSuspended(nextVal);
                      persistAdminConfig({ campusSuspended: nextVal });
                      addAudit('CAMPUS_SUSPENSION_TOGGLED', `${workspaceScopeLabel} Suspended: ${nextVal ? 'YES' : 'NO'}`);
                      showNotice(nextVal ? 'error' : 'success', `Service Suspension ${nextVal ? 'ACTIVE' : 'CLEARED'} (${workspaceScopeLabel}).`);
                    }}
                  >
                    {campusSuspended ? 'SUSPENDED' : 'Suspend'}
                  </NbButton>
                </div>
              </section>
              <section className="rounded-2xl border border-[#E2E5F0] bg-white p-6 space-y-4 text-xs">
                <div>
                  <h2 className="font-display text-base font-black text-[#141D38]">Delivery Charges, Processing Fee &amp; Min Order ({workspaceScopeLabel})</h2>
                  <p className="text-[#646E88] mt-0.5">Configure Delivery Charges and Processing Fee for checkout (Taxes: ₹0).</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-4">
                  <div>
                    <label htmlFor="admin-delivery-fee" className="block font-bold mb-1">Delivery Charges (₹)</label>
                    <input
                      id="admin-delivery-fee"
                      type="number"
                      min="0"
                      step="1"
                      value={Math.round(deliveryFeePaise / 100)}
                      onChange={(e) => setDeliveryFeePaise(Math.max(0, Math.round(Number(e.target.value || 0) * 100)))}
                      className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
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
                      className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
                    />
                  </div>
                  <div>
                    <label htmlFor="admin-min-order" className="block font-bold mb-1">Min Order (₹)</label>
                    <input
                      id="admin-min-order"
                      type="number"
                      min="0"
                      step="1"
                      value={Math.round(minOrderPaise / 100)}
                      onChange={(e) => setMinOrderPaise(Math.max(0, Math.round(Number(e.target.value || 0) * 100)))}
                      className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2 font-bold"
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
                      className="w-full rounded-xl border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-2"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#F3F4F6]">
                  <p className="text-[#475069]">
                    Active Customer Charges: <strong>Delivery {formatInrPaise(deliveryFeePaise)}</strong> + <strong>Processing {formatInrPaise(processingFeePaise)}</strong> · Min {formatInrPaise(minOrderPaise)}
                  </p>
                  <NbButton
                    type="button"
                    size="sm"
                    onClick={() => {
                      persistAdminConfig({ deliveryFeePaise, processingFeePaise, commissionBps });
                      addAudit('FEE_CONFIG_UPDATED', `${workspaceScopeLabel}: Delivery ₹${(deliveryFeePaise / 100).toFixed(0)} · Processing ₹${(processingFeePaise / 100).toFixed(0)} · Min ₹${(minOrderPaise / 100).toFixed(0)}`);
                      setFeeSavedMsg(`Saved (${workspaceScopeLabel}): Delivery ₹${(deliveryFeePaise / 100).toFixed(0)} + Processing ₹${(processingFeePaise / 100).toFixed(0)}`);
                      showNotice('success', `Fee settings saved (${workspaceScopeLabel}): Delivery ₹${(deliveryFeePaise / 100).toFixed(0)} + Processing ₹${(processingFeePaise / 100).toFixed(0)}.`);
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
            <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-4 shadow-xs max-w-md">
              <div className="flex justify-between items-center"><h2 className="font-bold">Hostel Courtyard Canteen</h2><span className="rounded-full bg-[#F0FDF4] px-2 py-0.5 text-[10px] font-bold text-[#15803D]">APPROVED</span></div>
              <div className="flex justify-between items-center text-xs">
                <span className="font-bold">Accepting Orders: {canteenAccepting ? 'OPEN' : 'PAUSED'}</span>
                <NbButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    const nextVal = !canteenAccepting;
                    setCanteenAccepting(nextVal);
                    persistAdminConfig({ canteenAccepting: nextVal });
                    addAudit('CANTEEN_TOGGLED', `Canteen accepting orders: ${nextVal ? 'OPEN' : 'PAUSED'}`);
                  }}
                >
                  {canteenAccepting ? 'Pause Kitchen' : 'Resume'}
                </NbButton>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Max Concurrent Orders: {canteenCapacity}</label>
                <input
                  type="range"
                  min={5}
                  max={30}
                  value={canteenCapacity}
                  onChange={(e) => {
                    const cap = Number(e.target.value);
                    setCanteenCapacity(cap);
                    persistAdminConfig({ canteenCapacity: cap });
                  }}
                  className="w-full accent-[#4B3ED4]"
                />
              </div>
            </section>
          )}

          {activeTab === 'inventory' && (
            <div className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!grnBatch.trim()) return;
                  persistAdminBatches([
                    { id: String(Date.now()), sku: grnSku, name: grnSku, batchCode: grnBatch.toUpperCase(), expiryDate: '2027-09-30', qtyAvailable: grnQty, status: 'ACTIVE' },
                    ...batches,
                  ]);
                  addAudit('GRN_BATCH_RECORDED', `${grnSku} · ${grnBatch.toUpperCase()} (${grnQty} units)`);
                  setGrnBatch('');
                }}
                className="grid gap-3 sm:grid-cols-4 rounded-2xl border border-[#E2E5F0] bg-white p-4 text-xs items-end"
              >
                <div><label className="block font-bold mb-1">SKU</label><select value={grnSku} onChange={(e) => setGrnSku(e.target.value)} className="w-full rounded-xl border px-3 py-2">{products.filter((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK').map((p) => <option key={p.sku} value={p.sku}>{p.sku}</option>)}</select></div>
                <div><label className="block font-bold mb-1">Batch Code</label><input required value={grnBatch} onChange={(e) => setGrnBatch(e.target.value)} placeholder="e.g. BATCH-003" className="w-full rounded-xl border px-3 py-2 uppercase" /></div>
                <div><label className="block font-bold mb-1">Qty</label><input type="number" min={1} value={grnQty} onChange={(e) => setGrnQty(Number(e.target.value))} className="w-full rounded-xl border px-3 py-2" /></div>
                <NbButton type="submit" size="sm">Record GRN</NbButton>
              </form>
              <div className="rounded-2xl border border-[#E2E5F0] bg-white overflow-x-auto text-xs">
                <table className="w-full text-left"><thead className="border-b bg-[#F8F9FC]"><tr><th className="p-3">SKU</th><th className="p-3">Batch</th><th className="p-3">Avail</th><th className="p-3">Status</th><th className="p-3">Action</th></tr></thead>
                  <tbody className="divide-y">{batches.map((b) => <tr key={b.id}><td className="p-3 font-mono">{b.sku}</td><td className="p-3">{b.batchCode}</td><td className="p-3 font-bold">{b.qtyAvailable}</td><td className="p-3">{b.status}</td><td className="p-3"><NbButton size="sm" variant="secondary" onClick={() => persistAdminBatches(batches.map((x) => x.id === b.id ? { ...x, status: x.status === 'ACTIVE' ? 'QUARANTINED' : 'ACTIVE' } : x))}>{b.status === 'ACTIVE' ? 'Quarantine' : 'Restore'}</NbButton></td></tr>)}</tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'support' && (
            <div className="rounded-2xl border border-[#E2E5F0] bg-white p-6 space-y-4 shadow-xs">
              <div className="flex flex-wrap justify-between items-center gap-2">
                <h2 className="font-display text-lg font-black">Customer Grievance Desk</h2>
                <NbButton
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    if (!apiConnected) {
                      showNotice('info', 'API offline (Local Preview): showing locally saved support tickets.');
                      return;
                    }
                    apiClient
                      .getAdminSupportTickets()
                      .then((r) => {
                        setTickets(r.tickets as unknown as AdminTicketRow[]);
                        showNotice('success', `Synced ${r.tickets.length} support ticket(s).`);
                      })
                      .catch((err) => handleApiError('Failed to fetch support tickets', err));
                  }}
                >
                  Sync Tickets
                </NbButton>
              </div>
              <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                {(['ALL', 'OPEN', 'ACKNOWLEDGED', 'RESOLVED'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setTicketFilter(f)}
                    className={`rounded-lg px-2.5 py-1 cursor-pointer ${ticketFilter === f ? 'bg-[#141D38] text-white' : 'bg-[#F4F5FA] text-[#475069]'}`}
                  >
                    {f}
                  </button>
                ))}
              </div>
              {tickets.filter((t) => ticketFilter === 'ALL' || t.status === ticketFilter).length === 0 ? (
                <p className="text-xs text-[#646E88]">No matching support tickets.</p>
              ) : (
                tickets
                  .filter((t) => ticketFilter === 'ALL' || t.status === ticketFilter)
                  .map((t) => {
                    const updateTicket = (nextStatus: 'ACKNOWLEDGED' | 'RESOLVED') => {
                      persistAdminTickets(tickets.map((row) => (row.id === t.id ? { ...row, status: nextStatus } : row)));
                      addAudit('TICKET_UPDATED', `${t.ticketNumber} -> ${nextStatus}`);
                      showNotice('success', `Ticket ${t.ticketNumber} marked ${nextStatus}.`);
                      if (apiConnected) {
                        apiClient
                          .updateAdminSupportTicket(t.id, nextStatus)
                          .catch((err) => handleApiError(`Ticket update (${t.ticketNumber})`, err));
                      }
                    };
                    return (
                      <div key={t.id} className="border border-[#E2E5F0] rounded-xl p-4 text-xs flex flex-wrap justify-between items-start gap-3">
                        <div className="space-y-1">
                          <p className="font-extrabold text-[#141D38]">{t.ticketNumber} · {t.subject}</p>
                          <p className="text-[#646E88]">{t.customerName} ({t.hostelLabel}) · {t.category}{t.orderNumber ? ` · Order ${t.orderNumber}` : ''}</p>
                          <p className="text-[#475069]">{t.message}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-[#F0FDF4] px-2 py-1 font-extrabold text-[#15803D]">{t.status}</span>
                          {t.status === 'OPEN' && (
                            <NbButton size="sm" variant="secondary" onClick={() => updateTicket('ACKNOWLEDGED')}>Acknowledge</NbButton>
                          )}
                          {t.status !== 'RESOLVED' && (
                            <NbButton size="sm" onClick={() => updateTicket('RESOLVED')}>Resolve</NbButton>
                          )}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          )}

          {activeTab === 'finance' && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 flex flex-wrap justify-between items-center gap-3">
                <div><h2 className="font-bold">Weekly Settlement #STL-W50</h2><p className="text-xs text-[#646E88]">Status: {settlementStatus} {utr ? `· UTR: ${utr}` : ''}</p></div>
                <div className="flex gap-2">
                  {settlementStatus === 'PENDING_APPROVAL' && <NbButton size="sm" onClick={() => { setSettlementStatus('APPROVED'); addAudit('SETTLEMENT_APPROVED', '#STL-W50'); }}>Approve</NbButton>}
                  {settlementStatus === 'APPROVED' && (<><input value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="UTR Ref" className="border rounded px-2 py-1 text-xs" /><NbButton size="sm" onClick={() => { if (utr.trim()) { setSettlementStatus('PAID'); addAudit('SETTLEMENT_PAID', `#STL-W50 UTR: ${utr.trim()}`); } }}>Mark Paid</NbButton></>)}
                </div>
              </div>
              <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="font-bold text-sm flex items-center gap-1.5"><ClipboardList className="h-4 w-4 text-[#4B3ED4]" /> Audit Log ({auditLogs.length})</h3>
                  <NbButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      if (!apiConnected) {
                        showNotice('info', 'API offline (Local Preview): showing local session audit events.');
                        return;
                      }
                      apiClient
                        .getAdminAuditLogs()
                        .then((r) => {
                          setAuditLogs(
                            r.auditLogs.map((l) => ({
                              id: String(l.id ?? Date.now()),
                              timestamp: String(l.createdAt ?? new Date().toISOString()),
                              action: String(l.action ?? 'ACTION'),
                              detail: `${String(l.resourceType ?? '')} ${String(l.resourceId ?? '')}`.trim(),
                            })),
                          );
                          showNotice('success', `Synced ${r.auditLogs.length} audit log(s).`);
                        })
                        .catch((err) => handleApiError('Failed to fetch audit logs', err));
                    }}
                  >
                    Sync Audit Logs
                  </NbButton>
                </div>
                {auditLogs.length === 0 ? (
                  <p className="text-[#646E88]">No audit actions recorded yet.</p>
                ) : (
                  auditLogs.map((a) => <div key={a.id} className="flex justify-between border-b py-1.5"><span><strong>{a.action}</strong> {a.detail}</span><span className="text-[#646E88]">{new Date(a.timestamp).toLocaleTimeString()}</span></div>)
                )}
              </div>
              <div className="rounded-2xl border border-[#E2E5F0] bg-white overflow-x-auto text-xs">
                <table className="w-full text-left"><thead className="border-b bg-[#F8F9FC]"><tr><th className="p-3">Account (Zero-Tax Policy)</th><th className="p-3">Side</th><th className="p-3">Amount</th></tr></thead>
                  <tbody className="divide-y">{sampleJournal.map((j, i) => <tr key={i}><td className="p-3 font-mono">{j.accountCode}</td><td className="p-3 font-bold">{j.side}</td><td className="p-3">{formatInrPaise(j.amountPaise)}</td></tr>)}</tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'banners' && (
            <BannersPanel
              scopeLabel={workspaceScopeLabel}
              banners={banners}
              onCreate={(input) => {
                const { applyToAllHostels, ...bannerPayload } = input;
                const targetHostelId = scopedHostelId && !applyToAllHostels ? scopedHostelId : null;
                const temp: AdminBannerView = {
                  id: `bn-${Date.now()}`,
                  ...bannerPayload,
                  hostelId: targetHostelId,
                  hostelCode: targetHostelId ? activeWorkspaceHostel?.hostelCode ?? null : null,
                };
                const next = [...banners, temp];
                setBanners(next);
                try { localStorage.setItem('nb_banners_v1', JSON.stringify(next)); } catch { /* ignore */ }
                addAudit('BANNER_CREATED', `${bannerPayload.title} (${targetHostelId ? activeWorkspaceHostel?.hostelCode : 'Global'})`);
                showNotice('success', `Homepage banner "${bannerPayload.title}" created.`);
                if (apiConnected) {
                  apiClient
                    .createAdminBanner({ ...bannerPayload, ...(targetHostelId ? { hostelId: targetHostelId } : {}) })
                    .then((res) => {
                      const synced = next.map((b) => (b.id === temp.id ? res.banner : b));
                      setBanners(synced);
                      try { localStorage.setItem('nb_banners_v1', JSON.stringify(synced)); } catch { /* ignore */ }
                    })
                    .catch((err) => handleApiError('Create banner', err));
                }
              }}
              onToggle={(id, isActive) => {
                const next = banners.map((b) => (b.id === id ? { ...b, isActive } : b));
                setBanners(next);
                try { localStorage.setItem('nb_banners_v1', JSON.stringify(next)); } catch { /* ignore */ }
                addAudit('BANNER_TOGGLED', `${id} -> ${isActive ? 'ACTIVE' : 'HIDDEN'}`);
                if (apiConnected) {
                  apiClient.updateAdminBanner(id, { isActive }).catch((err) => handleApiError('Update banner', err));
                }
              }}
              onUpdateImage={(id, imageUrl) => {
                const next = banners.map((b) => (b.id === id ? { ...b, imageUrl } : b));
                setBanners(next);
                try { localStorage.setItem('nb_banners_v1', JSON.stringify(next)); } catch { /* ignore */ }
                addAudit('BANNER_PHOTO_UPDATED', id);
                showNotice('success', 'Banner photo updated.');
                if (apiConnected) {
                  apiClient.updateAdminBanner(id, { imageUrl }).catch((err) => handleApiError('Update banner photo', err));
                }
              }}
              onDelete={(id) => {
                const next = banners.filter((b) => b.id !== id);
                setBanners(next);
                try { localStorage.setItem('nb_banners_v1', JSON.stringify(next)); } catch { /* ignore */ }
                addAudit('BANNER_DELETED', id);
                if (apiConnected) {
                  apiClient.deleteAdminBanner(id).catch((err) => handleApiError('Delete banner', err));
                }
              }}
            />
          )}

          {activeTab === 'media' && (
            <SiteMediaPanel
              siteMedia={siteMedia}
              categories={categories}
              banners={banners}
              products={products}
              onSaveSiteMedia={(next) => {
                setSiteMedia(next);
                try { localStorage.setItem('nb_site_media_v1', JSON.stringify(next)); } catch { /* ignore */ }
                addAudit('SITE_MEDIA_UPDATED', 'Updated site photos & logos');
                if (apiConnected) {
                  apiClient
                    .updateAdminSiteMedia(next)
                    .then(() => showNotice('success', 'Website photos saved to database & synced across devices.'))
                    .catch((err) => handleApiError('Save site media', err));
                } else {
                  showNotice('success', 'Website photos saved locally.');
                }
              }}
              onUpdateBannerImage={(bannerId, imageUrl) => {
                const next = banners.map((b) => (b.id === bannerId ? { ...b, imageUrl } : b));
                setBanners(next);
                try { localStorage.setItem('nb_banners_v1', JSON.stringify(next)); } catch { /* ignore */ }
                addAudit('BANNER_PHOTO_UPDATED', bannerId);
                if (apiConnected) {
                  apiClient
                    .updateAdminBanner(bannerId, { imageUrl })
                    .then(() => showNotice('success', 'Banner photo updated in database.'))
                    .catch((err) => handleApiError('Update banner photo', err));
                } else {
                  showNotice('success', 'Banner photo updated locally.');
                }
              }}
              onUpdateProductImage={(productId, imageUrl) => {
                persistAdminProducts(products.map((p) => (p.id === productId ? { ...p, imageUrl } : p)));
                addAudit('PRODUCT_PHOTO_UPDATED', productId);
                if (apiConnected) {
                  apiClient
                    .updateAdminProduct(productId, { imageUrl })
                    .then(() => showNotice('success', 'Product photo updated in database.'))
                    .catch((err) => handleApiError('Update product photo', err));
                } else {
                  showNotice('success', 'Product photo updated locally.');
                }
              }}
            />
          )}

          {activeTab === 'categories' && (
            <CategoriesPanel
              scopeLabel={workspaceScopeLabel}
              categories={categories}
              onCreate={(input) => {
                const { applyToAllHostels, ...catPayload } = input;
                const targetHostelId = scopedHostelId && !applyToAllHostels ? scopedHostelId : null;
                const temp: AdminCategoryView = {
                  id: catPayload.slug,
                  ...catPayload,
                  hostelId: targetHostelId,
                  productCount: 0,
                };
                const next = [...categories.filter((c) => c.slug !== catPayload.slug), temp].sort((a, b) => a.sortOrder - b.sortOrder);
                setCategories(next);
                addAudit('CATEGORY_SAVED', `${catPayload.name} (${catPayload.slug} · ${targetHostelId ? activeWorkspaceHostel?.hostelCode : 'Global'})`);
                showNotice('success', `Category "${catPayload.name}" saved.`);
                if (apiConnected) {
                  apiClient
                    .createAdminCategory({ ...catPayload, ...(targetHostelId ? { hostelId: targetHostelId } : {}) })
                    .then((res) => setCategories((prev) => prev.map((c) => (c.slug === catPayload.slug ? { ...res.category, productCount: c.productCount ?? 0 } : c))))
                    .catch((err) => handleApiError('Create category', err));
                }
              }}
              onToggle={(id, isActive) => {
                setCategories((prev) => prev.map((c) => (c.id === id ? { ...c, isActive } : c)));
                addAudit('CATEGORY_TOGGLED', `${id} -> ${isActive ? 'ACTIVE' : 'PAUSED'} (${workspaceScopeLabel})`);
                if (apiConnected) {
                  apiClient
                    .updateAdminCategory(id, { isActive, ...(scopedHostelId ? { hostelId: scopedHostelId } : {}) })
                    .catch((err) => handleApiError('Update category', err));
                }
              }}
              onDelete={(id) => {
                setCategories((prev) => prev.filter((c) => c.id !== id));
                addAudit('CATEGORY_REMOVED', `${id} (${workspaceScopeLabel})`);
                if (apiConnected) {
                  apiClient.deleteAdminCategory(id, scopedHostelId).catch((err) => handleApiError('Remove category', err));
                }
              }}
            />
          )}

          {activeTab === 'riders' && (
            <RidersPanel
              riders={
                scopedHostelId && activeWorkspaceHostel
                  ? riders.filter((r) => (r.assignedHostelCode || '').toUpperCase() === activeWorkspaceHostel.hostelCode.toUpperCase())
                  : riders
              }
              hostelCodes={hostels.map((h) => h.hostelCode)}
              {...(activeWorkspaceHostel?.hostelCode ? { defaultHostelCode: activeWorkspaceHostel.hostelCode } : {})}
              riderPortalUrl={riderPortalUrl}
              onCreate={async (input) => {
                if (apiConnected) {
                  try {
                    const res = await apiClient.createAdminRider({ ...input, isActive: true, isOnline: true });
                    setRiders((prev) => [res.rider, ...prev]);
                    addAudit('RIDER_CREATED', `${input.displayName} (@${res.rider.username ?? input.username}, ${input.assignedHostelCode})`);
                    showNotice('success', `Runner ${input.displayName} (${res.rider.username ?? input.username}) onboarded for ${input.assignedHostelCode}.`);
                    return res.rider;
                  } catch (err) {
                    handleApiError('Add rider', err);
                    return undefined;
                  }
                }
                const temp: AdminRiderView = {
                  id: `rider-${Date.now()}`,
                  displayName: input.displayName,
                  phone: input.phone,
                  username: input.username,
                  staffCode: `NB-${input.assignedHostelCode.replace(/[^A-Z0-9]/g, '')}`,
                  hasPasscode: true,
                  vehicleType: input.vehicleType,
                  assignedHostelCode: input.assignedHostelCode,
                  isActive: true,
                  isOnline: true,
                  activeDeliveriesCount: 0,
                };
                setRiders((prev) => [temp, ...prev]);
                addAudit('RIDER_CREATED', `${input.displayName} (@${input.username}, ${input.assignedHostelCode})`);
                showNotice('success', `Runner ${input.displayName} onboarded.`);
                return temp;
              }}
              onUpdate={async (id, patch) => {
                const { passcode: nextPasscode, ...restPatch } = patch;
                setRiders((prev) =>
                  prev.map((r) =>
                    r.id === id
                      ? { ...r, ...restPatch, hasPasscode: nextPasscode ? true : Boolean(r.hasPasscode) }
                      : r,
                  ),
                );
                addAudit('RIDER_UPDATED', `${id} (${patch.assignedHostelCode ?? (patch.passcode ? 'passcode_reset' : 'status')})`);
                if (apiConnected) {
                  try {
                    await apiClient.updateAdminRider(id, patch);
                    showNotice('success', patch.passcode ? 'Rider passcode updated cleanly.' : 'Rider record updated.');
                  } catch (err) {
                    handleApiError('Update rider', err);
                  }
                }
              }}
            />
          )}

          {activeTab === 'coupons' && (
            <CouponsPanel
              scopeLabel={workspaceScopeLabel}
              coupons={coupons}
              onCreate={(input) => {
                const { applyToAllHostels, ...couponPayload } = input;
                const targetHostelId = scopedHostelId && !applyToAllHostels ? scopedHostelId : null;
                const temp: AdminCouponView = {
                  id: `cp-${Date.now()}`,
                  hostelId: targetHostelId,
                  code: couponPayload.code,
                  discountType: couponPayload.discountType,
                  discountValue: couponPayload.discountValue,
                  maxDiscountPaise: couponPayload.maxDiscountPaise,
                  minOrderPaise: couponPayload.minOrderPaise,
                  firstOrderOnly: couponPayload.firstOrderOnly,
                  maxRedemptionsTotal: 1000,
                  startsAt: new Date().toISOString(),
                  endsAt: new Date(Date.now() + couponPayload.daysValid * 86400000).toISOString(),
                  isActive: true,
                };
                const next = [temp, ...coupons.filter((c) => c.code !== couponPayload.code)];
                setCoupons(next);
                try { localStorage.setItem('nb_coupons_v1', JSON.stringify(next)); } catch { /* ignore */ }
                addAudit('COUPON_SAVED', `${couponPayload.code} (${targetHostelId ? activeWorkspaceHostel?.hostelCode : 'Global'})`);
                showNotice('success', `Coupon ${couponPayload.code} saved.`);
                if (apiConnected) {
                  apiClient
                    .createAdminCoupon({ ...couponPayload, isActive: true, ...(targetHostelId ? { hostelId: targetHostelId } : {}) })
                    .then((res) => {
                      const synced = next.map((c) => (c.code === couponPayload.code ? res.coupon : c));
                      setCoupons(synced);
                      try { localStorage.setItem('nb_coupons_v1', JSON.stringify(synced)); } catch { /* ignore */ }
                    })
                    .catch((err) => handleApiError('Save coupon', err));
                }
              }}
              onToggle={(id, isActive) => {
                const next = coupons.map((c) => (c.id === id ? { ...c, isActive } : c));
                setCoupons(next);
                try { localStorage.setItem('nb_coupons_v1', JSON.stringify(next)); } catch { /* ignore */ }
                addAudit('COUPON_TOGGLED', `${id} -> ${isActive ? 'ACTIVE' : 'PAUSED'}`);
                if (apiConnected) {
                  apiClient.updateAdminCoupon(id, { isActive }).catch((err) => handleApiError('Update coupon', err));
                }
              }}
              onDelete={(id) => {
                const next = coupons.filter((c) => c.id !== id);
                setCoupons(next);
                try { localStorage.setItem('nb_coupons_v1', JSON.stringify(next)); } catch { /* ignore */ }
                addAudit('COUPON_DELETED', id);
                if (apiConnected) {
                  apiClient.deleteAdminCoupon(id).catch((err) => handleApiError('Delete coupon', err));
                }
              }}
            />
          )}

          {activeTab === 'reports' && (
            <ReportsPanel
              scopeLabel={workspaceScopeLabel}
              orders={orders}
              topProducts={topProducts}
              hostelBreakdown={(scopedHostelId && activeWorkspaceHostel ? [activeWorkspaceHostel] : hostels).map((h) => {
                const ho = orders.filter((o) => o.hostelCode === h.hostelCode && o.status !== 'CANCELLED');
                return {
                  hostelCode: h.hostelCode,
                  hostelName: h.hostelName,
                  orderCount: ho.length,
                  gmvPaise: ho.reduce((s, o) => s + o.totalPayablePaise, 0),
                };
              })}
              onExportCsv={() => {
                const rows = [
                  ['OrderNumber', 'Hostel', 'Block', 'Room', 'Status', 'Payment', 'TotalINR', 'CreatedAt'],
                  ...orders.map((o) => [
                    o.orderNumber,
                    o.hostelCode,
                    o.blockCode,
                    o.roomNumber,
                    o.status,
                    o.paymentMethod,
                    (o.totalPayablePaise / 100).toFixed(2),
                    o.createdAt,
                  ]),
                ];
                const csv = rows.map((r) => r.map((v) => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                const codeSlug = activeWorkspaceHostel?.hostelCode.toLowerCase().replace(/[^a-z0-9]/g, '') || 'all';
                a.download = `nightbite-${codeSlug}-orders-${new Date().toISOString().slice(0, 10)}.csv`;
                a.click();
                URL.revokeObjectURL(url);
                addAudit('REPORT_CSV_EXPORTED', `${workspaceScopeLabel}: ${orders.length} order(s)`);
              }}
            />
          )}

          {activeTab === 'settings' && (
            <StoreSettingsSection
              scopeLabel={workspaceScopeLabel}
              availabilityMode={availabilityMode}
              manualReason={manualReason}
              isOpenNow={liveStoreStatus.isOpenNow}
              statusLabel={liveStoreStatus.statusLabel}
              weeklyHours={weeklyHours}
              deliveryFeePaise={deliveryFeePaise}
              processingFeePaise={processingFeePaise}
              minOrderPaise={minOrderPaise}
              commissionBps={commissionBps}
              maintenanceMode={maintenanceMode}
              campusSuspended={campusSuspended}
              adminTheme={adminTheme}
              pollIntervalSec={pollIntervalSec}
              soundAlertsEnabled={soundAlertsEnabled}
              onChangeManualReason={setManualReason}
              onChangeAvailabilityMode={(mode) => {
                const clearingLock = mode === 'MANUAL_OPEN';
                setAvailabilityMode(mode);
                if (clearingLock) {
                  setMaintenanceMode(false);
                  setCampusSuspended(false);
                }
                persistAdminConfig({
                  availabilityMode: mode,
                  manualReason,
                  ...(clearingLock ? { maintenanceMode: false, campusSuspended: false } : {}),
                });
                addAudit('STORE_AVAILABILITY_UPDATED', `${workspaceScopeLabel}: ${mode}${manualReason ? ` · ${manualReason}` : ''}`);
                showNotice(
                  'success',
                  mode === 'MANUAL_OPEN'
                    ? `Store opened LIVE (${workspaceScopeLabel}).`
                    : `Store availability mode updated to ${mode} (${workspaceScopeLabel}).`,
                );
                if (apiConnected) {
                  apiClient
                    .updateAdminStoreAvailability({ mode, manualReason, hostelId: scopedHostelId ?? null })
                    .then((res) => {
                      if (res.storeConfig) {
                        setAvailabilityMode(res.storeConfig.availabilityMode);
                        setMaintenanceMode(res.storeConfig.maintenanceMode);
                        setCampusSuspended(res.storeConfig.campusSuspended);
                        setWeeklyHours(res.storeConfig.weeklyHours);
                      }
                    })
                    .catch((err) => handleApiError('Update availability mode', err));
                }
              }}
              onRefreshStatus={() => void refreshStoreStatusFromApi()}
              onChangeWeeklyHours={(nextHours) => {
                setWeeklyHours(nextHours);
              }}
              onSaveWeeklyHours={(days) => {
                setWeeklyHours(days);
                persistAdminConfig({ weeklyHours: days });
                addAudit('OPERATING_HOURS_UPDATED', `${workspaceScopeLabel}: ${days.filter((d) => d.isActive).length}/7 active days saved (IST)`);
                showNotice('success', `Weekly operating hours saved (${workspaceScopeLabel}).`);
                if (apiConnected) {
                  apiClient
                    .updateAdminWeeklyHours(
                      days.map((d) => ({
                        dayOfWeek: d.dayOfWeek,
                        isActive: d.isActive,
                        opensAt: d.opensAt,
                        closesAt: d.closesAt,
                      })),
                      scopedHostelId,
                    )
                    .catch((err) => handleApiError('Save weekly operating hours', err));
                }
              }}
              onChangeDeliveryFeePaise={setDeliveryFeePaise}
              onChangeProcessingFeePaise={setProcessingFeePaise}
              onChangeMinOrderPaise={setMinOrderPaise}
              onChangeCommissionBps={setCommissionBps}
              onSaveCharges={() => {
                persistAdminConfig({ deliveryFeePaise, processingFeePaise, commissionBps });
                addAudit('FEE_CONFIG_UPDATED', `${workspaceScopeLabel}: Delivery ₹${(deliveryFeePaise / 100).toFixed(0)} · Processing ₹${(processingFeePaise / 100).toFixed(0)} · Min ₹${(minOrderPaise / 100).toFixed(0)}`);
                showNotice('success', `Fee settings saved (${workspaceScopeLabel}): Delivery ₹${(deliveryFeePaise / 100).toFixed(0)} + Processing ₹${(processingFeePaise / 100).toFixed(0)}.`);
              }}
              onToggleMaintenance={() => {
                const nextVal = !maintenanceMode;
                setMaintenanceMode(nextVal);
                persistAdminConfig({ maintenanceMode: nextVal });
                addAudit('MAINTENANCE_MODE_TOGGLED', `${workspaceScopeLabel} Maintenance Mode: ${nextVal ? 'ACTIVE' : 'OFF'}`);
                showNotice(nextVal ? 'error' : 'success', `Maintenance Mode ${nextVal ? 'ENABLED' : 'DISABLED'} (${workspaceScopeLabel}).`);
              }}
              onToggleCampusSuspended={() => {
                const nextVal = !campusSuspended;
                setCampusSuspended(nextVal);
                persistAdminConfig({ campusSuspended: nextVal });
                addAudit('CAMPUS_SUSPENSION_TOGGLED', `${workspaceScopeLabel} Suspended: ${nextVal ? 'YES' : 'NO'}`);
                showNotice(nextVal ? 'error' : 'success', `Service Suspension ${nextVal ? 'ACTIVE' : 'CLEARED'} (${workspaceScopeLabel}).`);
              }}
              onChangeAdminTheme={(nextTheme) => {
                setAdminTheme(nextTheme);
                try { localStorage.setItem('nb_admin_theme_v1', nextTheme); } catch { /* ignore */ }
              }}
              onChangePollIntervalSec={setPollIntervalSec}
              onToggleSoundAlerts={() => setSoundAlertsEnabled((v) => !v)}
            />
          )}

          {activeTab === 'audit' && (
            <AuditLogsPanel
              logs={auditLogs}
              onSync={() => {
                if (!apiConnected) {
                  showNotice('info', 'API offline (Local Preview): showing local session audit events.');
                  return;
                }
                apiClient
                  .getAdminAuditLogs(scopedHostelId)
                  .then((r) => {
                    setAuditLogs(
                      r.auditLogs.map((l) => ({
                        id: String(l.id ?? Date.now()),
                        timestamp: String(l.createdAt ?? new Date().toISOString()),
                        action: String(l.action ?? 'ACTION'),
                        detail: `${String(l.resourceType ?? '')} ${String(l.resourceId ?? '')}`.trim(),
                      })),
                    );
                    showNotice('success', `Synced ${r.auditLogs.length} audit log(s) for ${workspaceScopeLabel}.`);
                  })
                  .catch((err) => handleApiError('Failed to fetch audit logs', err));
              }}
            />
          )}
        </div>
      </div>

      {newOrderToast && (
        <aside
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 w-80 rounded-2xl border-2 border-[#4B3ED4] bg-[#141D38] p-4 text-white shadow-2xl space-y-2.5"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-[#F9BA3E] text-[#141D38]">
                <Bell className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[11px] font-black uppercase tracking-wider text-[#F9BA3E]">New Order Received</p>
                <p className="font-mono text-xs font-extrabold">#{newOrderToast.orderNumber}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setNewOrderToast(null)}
              aria-label="Close new order notification"
              className="text-white/70 hover:text-white text-sm font-black cursor-pointer"
            >
              ×
            </button>
          </div>
          <p className="text-xs text-white/90 font-semibold">
            {newOrderToast.customerName} · {formatHostelRoomAddress(newOrderToast)}
          </p>
          <p className="text-xs text-[#F9BA3E] font-black">
            {newOrderToast.items.reduce((s, i) => s + i.quantity, 0)} item(s) · {formatInrPaise(newOrderToast.totalPayablePaise)}
          </p>
          <div className="flex gap-2 pt-1">
            <NbButton
              size="sm"
              variant="accent"
              className="flex-1"
              onClick={() => {
                setSelectedHostelTab('ALL');
                setOrderStatusFilter('ALL');
                setActiveTab('orders');
                setNewOrderToast(null);
              }}
            >
              View Order
            </NbButton>
            <NbButton size="sm" variant="secondary" onClick={() => setNewOrderToast(null)}>
              Dismiss
            </NbButton>
          </div>
        </aside>
      )}
    </div>
    </div>
  );
}
