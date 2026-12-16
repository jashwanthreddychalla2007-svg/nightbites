import type {
  AdminBannerView,
  AdminCategoryView,
  AdminCouponView,
  AdminRiderView,
  CampusLocationSummary,
  CatalogProductView,
  HostelDeliveryPoint,
  HostelStockAllocationRow,
  SiteMediaConfig,
  StoreAvailabilityMode,
  StoreConfigResponse,
  WeeklyOperatingDay,
} from '@nightbite/domain-types';

export class NightbiteApiError extends Error {
  readonly status: number;
  readonly code?: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'NightbiteApiError';
    this.status = status;
    this.code = code;
  }
}

export function isSessionExpiredError(err: unknown): boolean {
  if (err instanceof NightbiteApiError) {
    if (err.status === 401) return true;
    if (err.code && ['TOKEN_EXPIRED', 'INVALID_TOKEN', 'AUTH_REQUIRED'].includes(err.code)) {
      return true;
    }
  }
  const msg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  return /Session has expired|Authentication is required|Invalid token|Malformed authentication token|token signature|jwt expired/i.test(
    msg,
  );
}

export function isJwtTokenExpired(token: string | null | undefined, skewMs = 5000): boolean {
  if (!token || typeof token !== 'string') return false;
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return true;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const jsonText = new TextDecoder().decode(Uint8Array.from(atob(padded), (c) => c.charCodeAt(0)));
    const payload = JSON.parse(jsonText) as { exp?: number };
    if (typeof payload.exp !== 'number') return false;
    return payload.exp * 1000 <= Date.now() + skewMs;
  } catch {
    return true;
  }
}

export interface NightbiteClientOptions {
  baseUrl: string;
  getToken?: () => Promise<string | null> | string | null;
}

export class NightbiteApiClient {
  constructor(private readonly options: NightbiteClientOptions) {}

  private async request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await this.options.getToken?.();
    const headers = new Headers(init.headers);
    headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const res = await fetch(`${this.options.baseUrl.replace(/\/$/, '')}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
    if (!res.ok) {
      const errBody = (await res.json().catch(() => null)) as
        | { error?: { code?: string; message?: string }; message?: string; code?: string }
        | null;
      const msg = errBody?.error?.message ?? errBody?.message ?? `HTTP_${res.status}`;
      const code = errBody?.error?.code ?? errBody?.code;
      throw new NightbiteApiError(msg, res.status, code);
    }
    return (await res.json()) as T;
  }

  getCampuses() {
    return this.request<{ campuses: CampusLocationSummary[] }>('/campuses');
  }

  logout() {
    return this.request<{ loggedOut: boolean }>('/auth/logout', { method: 'POST' });
  }

  logoutAll() {
    return this.request<{ revoked: boolean }>('/auth/logout-all', { method: 'POST' });
  }

  getHostels(campusId?: string) {
    const qs = campusId ? `?campusId=${encodeURIComponent(campusId)}` : '';
    return this.request<{ hostels: HostelDeliveryPoint[] }>(`/hostels${qs}`);
  }

  getProducts(params: { campusId?: string; hostelId?: string; category?: string; dietary?: string; source?: string } = {}) {
    const sp = new URLSearchParams();
    if (params.campusId) sp.set('campusId', params.campusId);
    if (params.hostelId) sp.set('hostelId', params.hostelId);
    if (params.category) sp.set('category', params.category);
    if (params.dietary) sp.set('dietary', params.dietary);
    if (params.source) sp.set('source', params.source);
    const qs = sp.toString();
    return this.request<{ products: CatalogProductView[] }>(`/products${qs ? `?${qs}` : ''}`);
  }

  searchCatalog(campusId: string | undefined, query: string, dietary?: string) {
    const sp = new URLSearchParams({ q: query });
    if (campusId) sp.set('campusId', campusId);
    if (dietary) sp.set('dietary', dietary);
    return this.request<{
      results: Array<{
        catalog_item_id: string;
        name: string;
        slug?: string;
        sku?: string;
        rank_score?: number;
      }>;
    }>(`/search?${sp.toString()}`);
  }

  getHighlights(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ trendingIds: string[]; source: string }>(`/highlights${qs}`);
  }

  getProductReviews(slug: string) {
    return this.request<{
      avgRating: number | null;
      reviewCount: number;
      reviews: Array<{ id: string; rating: number; comment: string | null; reviewerLabel: string; createdAt: string }>;
    }>(`/products/${encodeURIComponent(slug)}/reviews`);
  }

  getFavorites() {
    return this.request<{ favorites: Array<{ id: string; slug: string; name: string }> }>('/favorites');
  }

  addFavorite(catalogItemId: string) {
    return this.request<{ saved: boolean }>(`/favorites/${encodeURIComponent(catalogItemId)}`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  removeFavorite(catalogItemId: string) {
    return this.request<{ removed: boolean }>(`/favorites/${encodeURIComponent(catalogItemId)}`, {
      method: 'DELETE',
    });
  }

  addToCart(body: { campusId: string; variantId: string; quantity: number; customizations?: Record<string, string> }) {
    return this.request<{ added: boolean; cartId: string; pickupPointCount: number }>('/cart/items', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  applyCoupon(couponCode: string) {
    return this.request<{ applied: boolean; couponCode: string; discountPaise: number }>('/cart/coupon', {
      method: 'POST',
      body: JSON.stringify({ couponCode }),
    });
  }

  checkout(body: {
    campusId: string;
    hostelId: string;
    deliveryLocationId: string;
    couponCode?: string;
    paymentProvider: 'razorpay' | 'cashfree' | 'sandbox_mock';
    idempotencyKey: string;
    customerNote?: string;
  }) {
    return this.request<{
      orderId: string;
      orderNumber: string;
      providerOrderId: string;
      amountPaise: number;
      testMode: boolean;
    }>('/orders/checkout', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  getMyOrders() {
    return this.request<{ orders: Array<Record<string, unknown>> }>('/orders');
  }

  submitCustomerOrder(body: {
    items: Array<{ variantId: string; sku?: string; quantity: number; customizations?: Record<string, string> }>;
    hostelId?: string;
    hostelCode?: string;
    blockCode?: string;
    roomNumber?: string;
    dropPreference?: string;
    couponCode?: string | null;
    paymentMethod: 'COD' | 'UPI';
    deliverySlot?: string;
    note?: string;
  }) {
    return this.request<{
      orderId: string;
      orderNumber: string;
      status: string;
      createdAt: string;
      handoverOtp: string;
      hostelId: string;
      hostelCode: string;
      hostelName: string;
      blockCode: string;
      roomNumber: string;
      dropPreference: string;
      deliveryLocationLabel: string;
      paymentMethod: 'COD' | 'UPI';
      pricing: {
        currency: 'INR';
        subtotalPaise: number;
        discountPaise: number;
        taxPaise: number;
        deliveryFeePaise: number;
        processingFeePaise: number;
        totalPayablePaise: number;
        pickupPointCount: number;
        partnerIds: string[];
      };
      items: Array<Record<string, unknown>>;
    }>('/orders/submit', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  cancelOrder(orderId: string, reason: string) {
    return this.request<{ cancelled: boolean; refundRequired: boolean }>(`/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  getOrderInvoice(orderId: string) {
    return this.request<{
      order: Record<string, unknown>;
      items: Array<Record<string, unknown>>;
      sellers: Array<Record<string, unknown>>;
      invoices: Array<Record<string, unknown>>;
    }>(`/orders/${encodeURIComponent(orderId)}/invoice`);
  }

  submitOrderReview(orderId: string, body: { rating: number; comment?: string }) {
    return this.request<{ submitted: boolean; reviewCount: number }>(`/orders/${encodeURIComponent(orderId)}/review`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  createPaymentIntent(orderId: string) {
    return this.request<{
      configured: boolean;
      provider: string;
      keyId?: string;
      providerOrderId?: string;
      amountPaise: number;
      currency: string;
      orderNumber: string;
      message?: string;
    }>(`/payments/orders/${encodeURIComponent(orderId)}/create-intent`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  verifyPaymentSignature(body: {
    orderId: string;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
  }) {
    return this.request<{ verified: boolean; orderId: string; status: string }>('/payments/verify-signature', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  switchOrderToCod(orderId: string) {
    return this.request<{ switched: boolean; orderId: string; paymentMethod: 'COD' }>(
      `/payments/orders/${encodeURIComponent(orderId)}/switch-to-cod`,
      { method: 'POST', body: JSON.stringify({}) },
    );
  }

  getMySupportTickets() {
    return this.request<{ tickets: Array<Record<string, unknown>> }>('/support/tickets');
  }

  createSupportTicket(body: { orderId?: string; orderNumber?: string; category: string; subject: string; message: string }) {
    return this.request<{ ticketId: string; ticketNumber: string }>('/support/tickets', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  requestAccountDeletion(body: { confirmationPhrase: 'DELETE MY NIGHTBITE ACCOUNT'; channel: 'web_authenticated' | 'web_external' | 'android_app' }) {
    return this.request<{ deleted: boolean; message: string }>('/privacy/account-deletion', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  getAdminProducts(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ products: Array<Record<string, unknown>> }>(`/admin/products${qs}`);
  }

  getAdminInventoryMatrix() {
    return this.request<{ rows: HostelStockAllocationRow[] }>('/admin/inventory/matrix');
  }

  transferAdminStock(body: {
    variantId: string;
    fromHostelId: string;
    toHostelId: string;
    quantity: number;
    reason?: string;
  }) {
    return this.request<{ transferred: boolean; quantity: number }>('/admin/inventory/transfer', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  createAdminProduct(body: Record<string, unknown>) {
    return this.request<{ created: boolean; productId: string; variantId: string; slug: string }>('/admin/products', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  updateAdminProduct(productId: string, body: Record<string, unknown>) {
    return this.request<{ updated: boolean; productId: string }>(`/admin/products/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  deleteAdminProduct(productId: string) {
    return this.request<{ removed: boolean; productId: string }>(`/admin/products/${productId}`, {
      method: 'DELETE',
    });
  }

  getAdminHostels() {
    return this.request<{ hostels: HostelDeliveryPoint[] }>('/admin/hostels');
  }

  createAdminHostel(body: Record<string, unknown>) {
    return this.request<{ created: boolean; hostelId: string; hostelCode: string }>('/admin/hostels', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  addAdminHostelBlock(hostelId: string, body: { code: string; name: string; isActive: boolean }) {
    return this.request<{ added: boolean; blockId: string }>(`/admin/hostels/${hostelId}/blocks`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  toggleAdminHostelBlock(hostelId: string, blockId: string, isActive: boolean) {
    return this.request<{ updated: boolean }>(`/admin/hostels/${hostelId}/blocks/${blockId}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    });
  }

  deleteAdminHostelBlock(hostelId: string, blockId: string) {
    return this.request<{ removed: boolean }>(`/admin/hostels/${hostelId}/blocks/${blockId}`, {
      method: 'DELETE',
    });
  }

  updateAdminHostel(hostelId: string, body: { isServiceable?: boolean; roomDeliveryAuthorized?: boolean }) {
    return this.request<{ updated: boolean }>(`/admin/hostels/${hostelId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  getAdminOrders(hostelCode?: string, hostelId?: string) {
    const sp = new URLSearchParams();
    if (hostelCode) sp.set('hostelCode', hostelCode);
    if (hostelId) sp.set('hostelId', hostelId);
    const qs = sp.toString();
    return this.request<{ orders: Array<Record<string, unknown>> }>(`/admin/orders${qs ? `?${qs}` : ''}`);
  }

  updateAdminOrderStatus(orderId: string, status: string, reason?: string) {
    return this.request<{ updated: boolean; orderId: string; status: string }>(`/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    });
  }

  assignAdminOrderRider(
    orderIdOrNumber: string,
    body: { riderIdentifier: string; productSku?: string; note?: string },
  ) {
    return this.request<{
      assigned: boolean;
      orderId: string;
      riderId: string;
      riderName: string;
      deliveryStatus: string;
    }>(`/admin/orders/${encodeURIComponent(orderIdOrNumber)}/assign-rider`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  updateAdminOrderPayment(orderId: string, paymentStatus: 'CAPTURED' | 'AUTHORIZED' | 'REFUNDED') {
    return this.request<{ updated: boolean; orderId: string; paymentStatus: string }>(
      `/admin/orders/${encodeURIComponent(orderId)}/payment`,
      {
        method: 'PATCH',
        body: JSON.stringify({ paymentStatus }),
      },
    );
  }

  getAdminSupportTickets(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ tickets: Array<Record<string, unknown>> }>(`/admin/support-tickets${qs}`);
  }

  updateAdminSupportTicket(ticketId: string, status: 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED') {
    return this.request<{ updated: boolean }>(`/admin/support-tickets/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  getAdminAnalytics(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ analytics: Record<string, unknown>; isTestEnvironment: boolean }>(`/admin/analytics${qs}`);
  }

  getAdminAuditLogs(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ auditLogs: Array<Record<string, unknown>> }>(`/admin/audit-logs${qs}`);
  }

  getStoreConfig(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<StoreConfigResponse>(`/store-config${qs}`);
  }

  getAdminStoreSettings(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ storeConfig: StoreConfigResponse }>(`/admin/store-settings${qs}`);
  }

  updateAdminHostelStoreSettings(hostelId: string, body: Record<string, unknown>) {
    return this.request<{ updated: boolean; storeConfig: StoreConfigResponse }>(
      `/admin/store-settings/hostels/${encodeURIComponent(hostelId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(body),
      },
    );
  }

  getBanners(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ banners: AdminBannerView[] }>(`/banners${qs}`);
  }

  getCategories(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ categories: AdminCategoryView[] }>(`/categories${qs}`);
  }

  getActiveCoupons(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ coupons: AdminCouponView[] }>(`/coupons/active${qs}`);
  }

  updateAdminStoreAvailability(body: { mode: StoreAvailabilityMode; manualReason?: string; hostelId?: string | null }) {
    return this.request<{ updated: boolean; storeConfig: StoreConfigResponse }>('/admin/store-settings/availability', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  updateAdminWeeklyHours(
    days: Array<Pick<WeeklyOperatingDay, 'dayOfWeek' | 'isActive' | 'opensAt' | 'closesAt'>>,
    hostelId?: string | null,
  ) {
    return this.request<{ updated: boolean; storeConfig: StoreConfigResponse }>('/admin/store-settings/operating-hours', {
      method: 'PUT',
      body: JSON.stringify({ days, ...(hostelId ? { hostelId } : {}) }),
    });
  }

  getAdminBanners(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ banners: AdminBannerView[] }>(`/admin/banners${qs}`);
  }

  createAdminBanner(body: Record<string, unknown>) {
    return this.request<{ created: boolean; banner: AdminBannerView }>('/admin/banners', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  updateAdminBanner(bannerId: string, body: Record<string, unknown>) {
    return this.request<{ updated: boolean }>(`/admin/banners/${bannerId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  deleteAdminBanner(bannerId: string) {
    return this.request<{ removed: boolean }>(`/admin/banners/${bannerId}`, {
      method: 'DELETE',
    });
  }

  getAdminCategories(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ categories: AdminCategoryView[] }>(`/admin/categories${qs}`);
  }

  createAdminCategory(body: Record<string, unknown>) {
    return this.request<{ created: boolean; category: AdminCategoryView }>('/admin/categories', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  updateAdminCategory(categoryId: string, body: Record<string, unknown>) {
    return this.request<{ updated: boolean }>(`/admin/categories/${categoryId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  deleteAdminCategory(categoryId: string, hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ removed: boolean }>(`/admin/categories/${categoryId}${qs}`, {
      method: 'DELETE',
    });
  }

  getAdminCoupons(hostelId?: string) {
    const qs = hostelId ? `?hostelId=${encodeURIComponent(hostelId)}` : '';
    return this.request<{ coupons: AdminCouponView[] }>(`/admin/coupons${qs}`);
  }

  createAdminCoupon(body: Record<string, unknown>) {
    return this.request<{ created: boolean; coupon: AdminCouponView }>('/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  updateAdminCoupon(couponId: string, body: Record<string, unknown>) {
    return this.request<{ updated: boolean }>(`/admin/coupons/${couponId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  deleteAdminCoupon(couponId: string) {
    return this.request<{ removed: boolean }>(`/admin/coupons/${couponId}`, {
      method: 'DELETE',
    });
  }

  getAdminRiders() {
    return this.request<{ riders: AdminRiderView[] }>('/admin/riders');
  }

  createAdminRider(body: Record<string, unknown>) {
    return this.request<{ created: boolean; rider: AdminRiderView }>('/admin/riders', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  updateAdminRider(riderId: string, body: Record<string, unknown>) {
    return this.request<{ updated: boolean }>(`/admin/riders/${riderId}`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  updateAdminSetting(key: string, value: Record<string, unknown>) {
    return this.request<{ updated: boolean }>(`/admin/settings/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
    });
  }

  getSiteMedia() {
    return this.request<{ siteMedia: SiteMediaConfig }>('/site-media');
  }

  updateAdminSiteMedia(body: SiteMediaConfig) {
    return this.request<{ updated: boolean; siteMedia: SiteMediaConfig }>('/admin/site-media', {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  verifyGoogleLogin(idToken: string) {
    return this.request<{
      verified: boolean;
      accessToken: string;
      user: { id: string; email: string; fullName: string };
    }>('/auth/google-verify', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
  }

  getMyProfile() {
    return this.request<{
      profile: {
        id: string;
        email: string;
        phone_e164: string | null;
        full_name: string | null;
      } | null;
      roles: string[];
    }>('/auth/me');
  }

  updateMyProfile(body: { fullName?: string; phoneE164?: string }) {
    return this.request<{ updated: boolean }>('/auth/me', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  verifyAdminGoogleLogin(idToken: string) {
    return this.request<{
      verified: boolean;
      accessToken: string;
      user: { id: string; email: string; fullName: string; roles: string[] };
    }>('/auth/admin-google-verify', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
  }

  adminPasswordLogin(body: { email: string; passcode: string }) {
    return this.request<{
      verified: boolean;
      accessToken: string;
      user: { id: string; email: string; fullName: string; roles: string[] };
    }>('/auth/admin-login', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  demoCustomerLogin(body: { email: string; passcode: string }) {
    return this.request<{
      verified: boolean;
      accessToken: string;
      user: { id: string; email: string; fullName: string };
    }>('/auth/demo-customer-login', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  riderLogin(identifier: string, passcode?: string) {
    return this.request<{
      verified: boolean;
      accessToken: string;
      rider: {
        id: string;
        displayName: string;
        phone: string;
        username?: string | null;
        staffCode?: string | null;
        vehicleType: string;
        assignedHostelCode: string;
        isOnline: boolean;
      };
    }>('/auth/rider-login', {
      method: 'POST',
      body: JSON.stringify({ identifier, passcode }),
    });
  }

  getRiderPortal() {
    return this.request<{
      rider: {
        id: string;
        displayName: string;
        phone: string;
        username?: string | null;
        staffCode?: string | null;
        vehicleType: string;
        assignedHostelCode: string;
        isOnline: boolean;
      };
      deliveries: Array<{
        id: string;
        orderId: string;
        orderNumber: string;
        deliveryStatus: string;
        orderStatus: string;
        paymentStatus: string;
        totalPayablePaise: number;
        subtotalPaise?: number;
        deliveryFeePaise?: number;
        riderPayoutPaise: number;
        customerNote: string | null;
        hostelCode: string;
        hostelName: string;
        handoverLabel: string;
        handoverInstructions: string;
        createdAt?: string | null;
        assignedAt: string | null;
        deliveredAt: string | null;
        customerName: string;
        customerPhone?: string | null;
        assignmentNote: string;
        events?: Array<{ eventType: string; notes: string; createdAt: string }>;
        items: Array<{
          title: string;
          quantity: number;
          unitPricePaise?: number;
          lineTotalPaise?: number;
          fulfillmentSource: string;
        }>;
      }>;
      earnings: { completedCount: number; totalEarningsPaise: number };
    }>('/deliveries/rider/portal');
  }

  setRiderAvailability(isOnline: boolean) {
    return this.request<{ updated: boolean; isOnline: boolean }>('/deliveries/rider/availability', {
      method: 'POST',
      body: JSON.stringify({ isOnline }),
    });
  }

  riderConfirmPickup(deliveryId: string) {
    return this.request<{ outForDelivery: boolean }>(`/deliveries/${encodeURIComponent(deliveryId)}/pickup`, {
      method: 'POST',
      body: JSON.stringify({}),
    });
  }

  riderCompleteDelivery(deliveryId: string, body: { otp: string; collectCod?: boolean }) {
    return this.request<{ delivered: boolean; orderId: string }>(`/deliveries/${encodeURIComponent(deliveryId)}/complete`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }

  riderReportFailure(deliveryId: string, reason: string) {
    return this.request<{ failed: boolean }>(`/deliveries/${encodeURIComponent(deliveryId)}/fail`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  addAdminProductVariant(
    productId: string,
    body: {
      label: string;
      packQuantity: string;
      mrpPaise: number;
      sellingPricePaise: number;
      netWeightValue: number;
      netWeightUnit: 'g' | 'kg' | 'ml' | 'l' | 'pcs';
      initialStockQty: number;
    },
  ) {
    return this.request<{ created: boolean; variantId: string }>(`/admin/products/${encodeURIComponent(productId)}/variants`, {
      method: 'POST',
      body: JSON.stringify(body),
    });
  }
}
