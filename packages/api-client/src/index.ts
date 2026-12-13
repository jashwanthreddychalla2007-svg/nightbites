import type { CampusLocationSummary, CatalogProductView, HostelDeliveryPoint } from '@nightbite/domain-types';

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
      const errBody = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
      throw new Error(errBody?.error?.message ?? `HTTP_${res.status}`);
    }
    return (await res.json()) as T;
  }

  getCampuses() {
    return this.request<{ campuses: CampusLocationSummary[] }>('/campuses');
  }

  getHostels(campusId?: string) {
    const qs = campusId ? `?campusId=${encodeURIComponent(campusId)}` : '';
    return this.request<{ hostels: HostelDeliveryPoint[] }>(`/hostels${qs}`);
  }

  getProducts(params: { campusId?: string; category?: string; dietary?: string; source?: string } = {}) {
    const sp = new URLSearchParams();
    if (params.campusId) sp.set('campusId', params.campusId);
    if (params.category) sp.set('category', params.category);
    if (params.dietary) sp.set('dietary', params.dietary);
    if (params.source) sp.set('source', params.source);
    const qs = sp.toString();
    return this.request<{ products: CatalogProductView[] }>(`/products${qs ? `?${qs}` : ''}`);
  }

  searchCatalog(campusId: string, query: string, dietary?: string) {
    const sp = new URLSearchParams({ campusId, q: query });
    if (dietary) sp.set('dietary', dietary);
    return this.request<{ results: Array<{ catalog_item_id: string; name: string; slug?: string }> }>(`/search?${sp.toString()}`);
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

  cancelOrder(orderId: string, reason: string) {
    return this.request<{ cancelled: boolean; refundRequired: boolean }>(`/orders/${orderId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  }

  getOrderInvoice(orderId: string) {
    return this.request<{ order: Record<string, unknown>; invoices: Array<Record<string, unknown>> }>(`/orders/${orderId}/invoice`);
  }

  createSupportTicket(body: { orderId?: string; category: string; subject: string; message: string }) {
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

  getAdminProducts() {
    return this.request<{ products: Array<Record<string, unknown>> }>('/admin/products');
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

  getAdminOrders(hostelCode?: string) {
    const qs = hostelCode ? `?hostelCode=${encodeURIComponent(hostelCode)}` : '';
    return this.request<{ orders: Array<Record<string, unknown>> }>(`/admin/orders${qs}`);
  }

  updateAdminOrderStatus(orderId: string, status: string, reason?: string) {
    return this.request<{ updated: boolean; orderId: string; status: string }>(`/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status, reason }),
    });
  }

  getAdminSupportTickets() {
    return this.request<{ tickets: Array<Record<string, unknown>> }>('/admin/support-tickets');
  }

  updateAdminSupportTicket(ticketId: string, status: 'ACKNOWLEDGED' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED') {
    return this.request<{ updated: boolean }>(`/admin/support-tickets/${ticketId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  }

  getAdminAnalytics() {
    return this.request<{ analytics: Record<string, unknown>; isTestEnvironment: boolean }>('/admin/analytics');
  }

  getAdminAuditLogs() {
    return this.request<{ auditLogs: Array<Record<string, unknown>> }>('/admin/audit-logs');
  }

  getStoreConfig() {
    return this.request<{
      deliveryFeePaise: number;
      processingFeePaise: number;
      commissionBps: number;
      maintenanceMode: boolean;
      campusSuspended: boolean;
    }>('/store-config');
  }

  updateAdminSetting(key: string, value: Record<string, unknown>) {
    return this.request<{ updated: boolean }>(`/admin/settings/${encodeURIComponent(key)}`, {
      method: 'PUT',
      body: JSON.stringify({ value }),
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
}
