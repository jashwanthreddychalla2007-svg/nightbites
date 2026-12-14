import { z } from 'zod';

export const uuidSchema = z.string().uuid();
export const phoneE164Schema = z.string().regex(/^\+91[6-9]\d{9}$/, 'Must be a valid Indian E.164 mobile number (+91...)');

export const themePreferenceSchema = z.enum(['midnight', 'modern', 'system']);
export const localeSchema = z.enum(['en-IN', 'hi-IN', 'te-IN', 'pa-IN']);

export const registerSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  fullName: z.string().trim().min(2).max(120),
  phoneE164: phoneE164Schema.optional(),
  acceptedTerms: z.literal(true),
  acceptedPrivacy: z.literal(true),
  marketingOptIn: z.boolean().default(false),
  analyticsOptIn: z.boolean().default(false),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(128),
});

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phoneE164: phoneE164Schema.optional(),
  })
  .strict();

export const updatePreferencesSchema = z
  .object({
    themePreference: themePreferenceSchema.optional(),
    locale: localeSchema.optional(),
    selectedCampusId: uuidSchema.optional(),
    selectedHostelId: uuidSchema.optional(),
    selectedDeliveryLocationId: uuidSchema.optional(),
  })
  .strict();

export const addCartItemSchema = z
  .object({
    campusId: uuidSchema,
    variantId: uuidSchema,
    quantity: z.number().int().min(1).max(25),
    customizations: z.record(z.string().max(64), z.string().max(160)).default({}),
  })
  .strict();

export const applyCouponSchema = z
  .object({
    couponCode: z.string().trim().toUpperCase().min(3).max(32),
  })
  .strict();

export const checkoutCreateOrderSchema = z
  .object({
    campusId: uuidSchema,
    hostelId: uuidSchema,
    deliveryLocationId: uuidSchema,
    couponCode: z.string().trim().toUpperCase().max(32).optional(),
    customerNote: z.string().trim().max(240).optional(),
    paymentProvider: z.enum(['razorpay', 'cashfree', 'sandbox_mock']).default('sandbox_mock'),
    idempotencyKey: z.string().min(16).max(128),
  })
  .strict();

export const cancelOrderSchema = z
  .object({
    reason: z.string().trim().min(3).max(240),
  })
  .strict();

export const verifyDeliveryOtpSchema = z
  .object({
    otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
  })
  .strict();

export const receiveInventoryBatchSchema = z
  .object({
    warehouseId: uuidSchema,
    variantId: uuidSchema,
    supplierId: uuidSchema.optional(),
    batchCode: z.string().trim().min(3).max(64),
    manufacturedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    expiryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    unitCostPaise: z.number().int().nonnegative(),
    quantityReceived: z.number().int().positive().max(10000),
  })
  .strict();

export const createSupportTicketSchema = z
  .object({
    orderId: uuidSchema.optional(),
    orderNumber: z.string().trim().max(40).optional(),
    category: z.enum([
      'DELAYED_ORDER',
      'MISSING_PRODUCT',
      'INCORRECT_PRODUCT',
      'DAMAGED_PRODUCT',
      'FOOD_QUALITY',
      'PAYMENTS',
      'REFUNDS',
      'DELIVERY',
      'ACCOUNT',
      'PRIVACY_REQUEST',
    ]),
    subject: z.string().trim().min(5).max(140),
    message: z.string().trim().min(10).max(2000),
  })
  .strict();

export const accountDeletionRequestSchema = z
  .object({
    confirmationPhrase: z.literal('DELETE MY NIGHTBITE ACCOUNT'),
    channel: z.enum(['web_authenticated', 'web_external', 'android_app']),
    reason: z.string().trim().max(300).optional(),
  })
  .strict();

export const refundRequestSchema = z
  .object({
    orderId: uuidSchema,
    refundType: z.enum(['FULL', 'PARTIAL']),
    amountPaise: z.number().int().positive(),
    reason: z.string().trim().min(5).max(300),
    idempotencyKey: z.string().min(16).max(128),
  })
  .strict();

export const ALLOWED_SUPPORT_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
]);
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export const adminCreateProductSchema = z
  .object({
    sku: z.string().trim().min(3).max(40),
    name: z.string().trim().min(2).max(140),
    genericName: z.string().trim().min(2).max(100),
    categorySlug: z.string().trim().min(2).max(60),
    fulfillmentSource: z.enum(['NIGHTBITE_STOCK', 'CANTEEN_FRESH']),
    dietaryType: z.enum(['VEG', 'VEGAN', 'NON_VEG', 'EGG', 'NA']).default('VEG'),
    packQuantity: z.string().trim().min(1).max(40),
    netWeightValue: z.number().positive().max(10000),
    netWeightUnit: z.enum(['g', 'kg', 'ml', 'l', 'pcs']),
    mrpPaise: z.number().int().positive().max(1000000),
    sellingPricePaise: z.number().int().positive().max(1000000),
    prior30dLowestPaise: z.number().int().positive().max(1000000).optional(),
    prepTimeMinutes: z.number().int().min(0).max(120).default(0),
    initialStockQty: z.number().int().min(0).max(10000).default(20),
    imageUrl: z.string().trim().min(1).max(500000).default('/images/products/chips.svg'),
    ingredientsText: z.string().trim().min(3).max(600),
    countryOfOrigin: z.string().trim().min(2).max(60).default('India'),
    storageRequirements: z.string().trim().min(3).max(200).default('Store in a cool, dry hygienic place.'),
    publicationStatus: z.enum(['DRAFT', 'PUBLISHED']).default('PUBLISHED'),
    hostelId: uuidSchema.nullable().optional(),
  })
  .strict()
  .refine((data) => data.sellingPricePaise <= data.mrpPaise, {
    message: 'Selling price cannot exceed MRP (Legal Metrology rule).',
    path: ['sellingPricePaise'],
  });

export const adminUpdateProductSchema = z
  .object({
    hostelId: uuidSchema.nullable().optional(),
    isEnabledForHostel: z.boolean().optional(),
    hostelSellingPricePaise: z.number().int().positive().max(1000000).nullable().optional(),
    name: z.string().trim().min(2).max(140).optional(),
    genericName: z.string().trim().min(2).max(100).optional(),
    packQuantity: z.string().trim().min(1).max(40).optional(),
    netWeightValue: z.number().positive().max(10000).optional(),
    netWeightUnit: z.enum(['g', 'kg', 'ml', 'l', 'pcs']).optional(),
    dietaryType: z.enum(['VEG', 'VEGAN', 'NON_VEG', 'EGG', 'NA']).optional(),
    prepTimeMinutes: z.number().int().min(0).max(120).optional(),
    imageUrl: z.string().trim().min(1).max(500000).optional(),
    ingredientsText: z.string().trim().min(3).max(600).optional(),
    storageRequirements: z.string().trim().min(3).max(200).optional(),
    countryOfOrigin: z.string().trim().min(2).max(60).optional(),
    sellingPricePaise: z.number().int().positive().max(1000000).optional(),
    mrpPaise: z.number().int().positive().max(1000000).optional(),
    availableQty: z.number().int().min(0).max(10000).nullable().optional(),
    inStock: z.boolean().optional(),
    publicationStatus: z.enum(['DRAFT', 'PUBLISHED', 'OUT_OF_STOCK', 'RECALLED', 'ARCHIVED']).optional(),
  })
  .strict();

export const adminCreateHostelSchema = z
  .object({
    hostelCode: z.string().trim().min(2).max(20),
    hostelName: z.string().trim().min(2).max(120),
    locationLabel: z.string().trim().min(3).max(120).optional(),
    blocks: z.array(z.string().trim().min(1).max(24)).min(1).max(20),
    deliveryFeePaise: z.number().int().min(0).max(50000).default(1500),
    processingFeePaise: z.number().int().min(0).max(50000).default(0),
    minOrderPaise: z.number().int().min(0).max(100000).default(7900),
    estimatedMinutesMin: z.number().int().min(5).max(120).default(12),
    estimatedMinutesMax: z.number().int().min(5).max(120).default(22),
    roomDeliveryAuthorized: z.boolean().default(true),
    cloneFromHostelId: uuidSchema.optional(),
    copyInitialStock: z.boolean().default(false),
  })
  .strict();

export const adminManageBlockSchema = z
  .object({
    code: z.string().trim().min(1).max(24),
    name: z.string().trim().min(1).max(60),
    isActive: z.boolean().default(true),
  })
  .strict();

export const customerRoomAddressSchema = z
  .object({
    hostelId: z.string().min(1).max(80),
    blockCode: z.string().trim().min(1).max(24),
    roomNumber: z.string().trim().min(1).max(16),
    dropPreference: z.enum(['ROOM_DOOR', 'BLOCK_LOBBY', 'CALL_ON_ARRIVAL']).default('ROOM_DOOR'),
  })
  .strict();

const hhmmRegex = /^([01]\d|2[0-3]):[0-5]\d$/;

export const adminUpdateStoreAvailabilitySchema = z
  .object({
    hostelId: uuidSchema.nullable().optional(),
    mode: z.enum(['AUTO', 'MANUAL_OPEN', 'MANUAL_CLOSED']),
    manualReason: z.string().trim().max(200).optional(),
  })
  .strict();

export const adminUpdateWeeklyHoursSchema = z
  .object({
    hostelId: uuidSchema.nullable().optional(),
    days: z
      .array(
        z.object({
          dayOfWeek: z.number().int().min(0).max(6),
          isActive: z.boolean(),
          opensAt: z.string().regex(hhmmRegex, 'Invalid HH:MM opening time'),
          closesAt: z.string().regex(hhmmRegex, 'Invalid HH:MM closing time'),
        }),
      )
      .min(1)
      .max(7),
  })
  .strict();

export const adminHostelStoreSettingsSchema = z
  .object({
    deliveryFeePaise: z.number().int().min(0).max(50000).optional(),
    processingFeePaise: z.number().int().min(0).max(50000).optional(),
    minOrderPaise: z.number().int().min(0).max(100000).optional(),
    commissionBps: z.number().int().min(0).max(5000).optional(),
    canteenAccepting: z.boolean().optional(),
    canteenCapacity: z.number().int().min(0).max(500).optional(),
    maintenanceMode: z.boolean().optional(),
    isServiceable: z.boolean().optional(),
  })
  .strict();

export const adminStockTransferSchema = z
  .object({
    variantId: uuidSchema,
    fromHostelId: uuidSchema,
    toHostelId: uuidSchema,
    quantity: z.number().int().min(1).max(10000),
    reason: z.string().trim().max(200).optional(),
  })
  .strict();

export const adminBannerSchema = z
  .object({
    hostelId: uuidSchema.nullable().optional(),
    title: z.string().trim().min(2).max(120),
    subtitle: z.string().trim().min(2).max(240),
    ctaLabel: z.string().trim().min(1).max(40),
    ctaHref: z.string().trim().min(1).max(120),
    imageUrl: z.string().trim().min(1).max(500000).default('/images/banners/banner-1.svg'),
    sortOrder: z.number().int().min(0).max(999).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const adminCategorySchema = z
  .object({
    hostelId: uuidSchema.nullable().optional(),
    slug: z.string().trim().toLowerCase().regex(/^[a-z0-9-]+$/).min(2).max(60),
    name: z.string().trim().min(2).max(80),
    iconName: z.string().trim().max(40).optional(),
    sortOrder: z.number().int().min(0).max(999).default(0),
    isActive: z.boolean().default(true),
  })
  .strict();

export const adminCouponSchema = z
  .object({
    hostelId: uuidSchema.nullable().optional(),
    code: z.string().trim().toUpperCase().regex(/^[A-Z0-9_-]{3,32}$/),
    discountType: z.enum(['FLAT_PAISE', 'PERCENT_BPS']),
    discountValue: z.number().int().positive().max(100000),
    maxDiscountPaise: z.number().int().positive().max(100000).nullable().optional(),
    minOrderPaise: z.number().int().min(0).max(500000).default(0),
    firstOrderOnly: z.boolean().default(false),
    maxRedemptionsTotal: z.number().int().positive().max(100000).nullable().optional(),
    isActive: z.boolean().default(true),
    daysValid: z.number().int().min(1).max(3650).default(30),
  })
  .strict();

export const adminRiderSchema = z
  .object({
    displayName: z.string().trim().min(2).max(100),
    phone: z.string().trim().min(8).max(20),
    username: z
      .string()
      .trim()
      .min(3)
      .max(40)
      .regex(/^[a-zA-Z0-9._@-]+$/, 'Use letters, numbers, dots, underscores, @ or hyphens.')
      .optional(),
    passcode: z.string().trim().min(6).max(64).optional(),
    staffCode: z.string().trim().min(3).max(32).optional(),
    vehicleType: z.enum(['ON_FOOT', 'BICYCLE', 'SCOOTER']).default('ON_FOOT'),
    assignedHostelCode: z.string().trim().min(2).max(20).default('ALL'),
    isActive: z.boolean().default(true),
    isOnline: z.boolean().default(false),
  })
  .strict();

export const adminSiteMediaSchema = z
  .object({
    compactLogoUrl: z.string().trim().min(1).max(600000),
    horizontalLogoUrl: z.string().trim().min(1).max(600000),
    snacksPortalImageUrl: z.string().trim().min(1).max(600000),
    canteenPortalImageUrl: z.string().trim().min(1).max(600000),
    categoryImages: z.record(z.string().min(1).max(60), z.string().min(1).max(600000)),
  })
  .strict();

export const orderReviewSchema = z
  .object({
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(500).optional(),
  })
  .strict();

export const adminVariantSchema = z
  .object({
    label: z.string().trim().min(1).max(60),
    packQuantity: z.string().trim().min(1).max(40),
    mrpPaise: z.number().int().positive(),
    sellingPricePaise: z.number().int().positive(),
    netWeightValue: z.number().positive().default(100),
    netWeightUnit: z.enum(['g', 'kg', 'ml', 'l', 'pcs']).default('g'),
    initialStockQty: z.number().int().min(0).default(20),
  })
  .strict();
