'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Eye,
  Lock,
  PackageCheck,
  RefreshCw,
  Search,
  Truck,
  UserCheck,
  X,
  XCircle,
} from 'lucide-react';
import { formatHostelRoomAddress, formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import type {
  AdminRiderView,
  CustomerOrderStatus,
  FulfillmentSource,
  HostelDeliveryPoint,
} from '@nightbite/domain-types';

export interface AdminOrderView {
  orderId: string;
  orderNumber: string;
  createdAt: string;
  status: CustomerOrderStatus;
  paymentStatus: string;
  hostelCode: string;
  hostelName: string;
  blockCode: string;
  roomNumber: string;
  customerName: string;
  customerContact: string;
  paymentMethod: 'COD' | 'UPI_ONLINE';
  totalPayablePaise: number;
  deliveryFeePaise: number;
  handoverOtpPreview?: string | undefined;
  deliveryStatus?: string | undefined;
  assignedRiderId?: string | undefined;
  assignedRiderName?: string | undefined;
  assignedRiderPhone?: string | undefined;
  items: Array<{
    title: string;
    quantity: number;
    unitPricePaise: number;
    fulfillmentSource: FulfillmentSource;
  }>;
}

const STATUS_LABELS: Record<CustomerOrderStatus, string> = {
  PAYMENT_PENDING: 'Payment Pending',
  CONFIRMED: 'Order Placed',
  IN_PREPARATION: 'Preparing',
  READY_FOR_PICKUP: 'Ready for Pickup',
  OUT_FOR_DELIVERY: 'Out for Delivery',
  DELIVERED: 'Delivered',
  CANCELLED: 'Cancelled',
  FAILED_REFUNDED: 'Failed / Refunded',
};

function formatIstTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: '2-digit',
      day: '2-digit',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

function getOrderAgeMinutes(iso: string): number {
  const ts = new Date(iso).getTime();
  if (!Number.isFinite(ts)) return 0;
  return Math.max(0, Math.round((Date.now() - ts) / 60000));
}

export function AdminOrdersPanel({
  orders,
  hostels,
  riders,
  selectedHostelTab,
  setSelectedHostelTab,
  orderStatusFilter,
  setOrderStatusFilter,
  riderPortalUrl,
  onRefresh,
  onUpdateStatus,
  onAssignRider,
}: {
  orders: AdminOrderView[];
  hostels: HostelDeliveryPoint[];
  riders: AdminRiderView[];
  selectedHostelTab: string;
  setSelectedHostelTab: (val: string) => void;
  orderStatusFilter: string;
  setOrderStatusFilter: (val: string) => void;
  riderPortalUrl?: string;
  onRefresh: () => void;
  onUpdateStatus: (order: AdminOrderView, nextStatus: 'READY_FOR_PICKUP' | 'CANCELLED') => Promise<void> | void;
  onAssignRider: (orderIdOrNumber: string, riderIdentifier: string, productSku?: string, note?: string) => Promise<void> | void;
  onMarkPaymentCollected?: (order: AdminOrderView) => void;
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [manualRider, setManualRider] = useState('');
  const [manualProductSku, setManualProductSku] = useState('');
  const [manualOrderKey, setManualOrderKey] = useState('');
  const [manualNote, setManualNote] = useState('');
  const [manualAssignError, setManualAssignError] = useState<string | null>(null);
  const [assignBusy, setAssignBusy] = useState(false);
  const [detailOrder, setDetailOrder] = useState<AdminOrderView | null>(null);

  // One-click in-flight & client-side lock guards so clicked options can never be clicked twice.
  const [openMenuKey, setOpenMenuKey] = useState<string | null>(null);
  const [busyActions, setBusyActions] = useState<Record<string, boolean>>({});
  const [lockedReadyIds, setLockedReadyIds] = useState<Record<string, boolean>>({});
  const [lockedCancelIds, setLockedCancelIds] = useState<Record<string, boolean>>({});
  const [lockedAssignIds, setLockedAssignIds] = useState<Record<string, boolean>>({});
  const panelRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!openMenuKey) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-nb-dropdown-root="true"]')) return;
      setOpenMenuKey(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenMenuKey(null);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openMenuKey]);

  const activeRiders = useMemo(() => riders.filter((r) => r.isActive), [riders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((o) => {
      if (selectedHostelTab !== 'ALL' && o.hostelCode !== selectedHostelTab) return false;
      if (orderStatusFilter !== 'ALL' && o.status !== orderStatusFilter) return false;
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.orderId.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerContact.toLowerCase().includes(q) ||
        o.hostelCode.toLowerCase().includes(q) ||
        o.blockCode.toLowerCase().includes(q) ||
        o.roomNumber.toLowerCase().includes(q) ||
        (o.assignedRiderName ?? '').toLowerCase().includes(q)
      );
    });
  }, [orders, selectedHostelTab, orderStatusFilter, searchQuery]);

  const groupedByHostel = useMemo(() => {
    const map = new Map<string, AdminOrderView[]>();
    for (const o of filteredOrders) {
      const list = map.get(o.hostelCode) ?? [];
      list.push(o);
      map.set(o.hostelCode, list);
    }
    return Array.from(map.entries());
  }, [filteredOrders]);

  const triggerOrderAction = async (order: AdminOrderView, action: 'READY_FOR_PICKUP' | 'CANCELLED') => {
    const lockKey = `${order.orderId}:${action}`;
    if (busyActions[lockKey]) return;
    if (action === 'READY_FOR_PICKUP') {
      if (lockedReadyIds[order.orderId] || !['PAYMENT_PENDING', 'CONFIRMED', 'IN_PREPARATION'].includes(order.status)) {
        return;
      }
      setLockedReadyIds((prev) => ({ ...prev, [order.orderId]: true }));
    } else {
      if (lockedCancelIds[order.orderId] || ['DELIVERED', 'CANCELLED', 'FAILED_REFUNDED'].includes(order.status)) {
        return;
      }
      setLockedCancelIds((prev) => ({ ...prev, [order.orderId]: true }));
    }

    setOpenMenuKey(null);
    setBusyActions((prev) => ({ ...prev, [lockKey]: true }));
    try {
      await onUpdateStatus(order, action);
    } catch {
      if (action === 'READY_FOR_PICKUP') {
        setLockedReadyIds((prev) => ({ ...prev, [order.orderId]: false }));
      } else {
        setLockedCancelIds((prev) => ({ ...prev, [order.orderId]: false }));
      }
    } finally {
      setBusyActions((prev) => ({ ...prev, [lockKey]: false }));
    }
  };

  const triggerAssignRider = async (order: AdminOrderView, riderId: string) => {
    const lockKey = `${order.orderId}:ASSIGN`;
    const alreadyAssigned =
      Boolean(order.assignedRiderId && order.deliveryStatus !== 'FAILED') ||
      Boolean(lockedAssignIds[order.orderId]);
    if (
      busyActions[lockKey] ||
      alreadyAssigned ||
      ['DELIVERED', 'CANCELLED', 'FAILED_REFUNDED'].includes(order.status)
    ) {
      return;
    }

    setOpenMenuKey(null);
    setLockedAssignIds((prev) => ({ ...prev, [order.orderId]: true }));
    setBusyActions((prev) => ({ ...prev, [lockKey]: true }));
    try {
      await onAssignRider(order.orderId, riderId);
    } catch {
      setLockedAssignIds((prev) => ({ ...prev, [order.orderId]: false }));
    } finally {
      setBusyActions((prev) => ({ ...prev, [lockKey]: false }));
    }
  };

  const handleManualAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualAssignError(null);
    if (!manualRider.trim() || !manualOrderKey.trim() || assignBusy) return;

    const matchedOrder = orders.find(
      (o) =>
        o.orderId.toLowerCase() === manualOrderKey.trim().toLowerCase() ||
        o.orderNumber.toLowerCase() === manualOrderKey.trim().toLowerCase(),
    );
    if (matchedOrder) {
      if (['DELIVERED', 'CANCELLED', 'FAILED_REFUNDED'].includes(matchedOrder.status)) {
        setManualAssignError(`Order #${matchedOrder.orderNumber} is ${STATUS_LABELS[matchedOrder.status]} and locked.`);
        return;
      }
      if (matchedOrder.assignedRiderId && matchedOrder.deliveryStatus !== 'FAILED') {
        setManualAssignError(
          `Order #${matchedOrder.orderNumber} already has ${matchedOrder.assignedRiderName ?? 'a rider'} assigned and locked.`,
        );
        return;
      }
    }

    setAssignBusy(true);
    try {
      await onAssignRider(
        manualOrderKey.trim(),
        manualRider.trim(),
        manualProductSku.trim() || undefined,
        manualNote.trim() || undefined,
      );
      if (matchedOrder) {
        setLockedAssignIds((prev) => ({ ...prev, [matchedOrder.orderId]: true }));
      }
      setManualOrderKey('');
      setManualProductSku('');
      setManualNote('');
    } finally {
      setAssignBusy(false);
    }
  };

  return (
    <section ref={panelRef} className="space-y-4">
      <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-black text-[#141D38]">Order Management</h2>
            <p className="text-xs text-[#646E88]">
              Mark orders Ready for Pickup, assign delivery riders, or cancel orders. Pickup and Delivered status update directly from the Rider app.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[#646E88] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search order # / customer / hostel..."
                className="w-56 sm:w-64 rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <select
              aria-label="Filter by order status"
              value={orderStatusFilter}
              onChange={(e) => setOrderStatusFilter(e.target.value)}
              className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-1.5 text-xs font-bold"
            >
              <option value="ALL">All Statuses ({orders.length})</option>
              <option value="CONFIRMED">Order Placed</option>
              <option value="READY_FOR_PICKUP">Ready for Pickup</option>
              <option value="OUT_FOR_DELIVERY">Out for Delivery (Rider)</option>
              <option value="DELIVERED">Delivered (Rider)</option>
              <option value="CANCELLED">Cancelled</option>
            </select>
            <NbButton size="sm" variant="secondary" onClick={onRefresh}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh
            </NbButton>
            {riderPortalUrl && (
              <a
                href={riderPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-[34px] items-center gap-1.5 rounded-xl bg-[#EEEDFC] border border-[#C7C3F6] px-3 text-xs font-extrabold text-[#4B3ED4] hover:bg-[#E0DEFA]"
              >
                <Truck className="h-3.5 w-3.5" /> Rider Portal →
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-3">
            <p className="text-[#646E88] font-semibold">Active Queue</p>
            <p className="text-lg font-black text-[#141D38]">{orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length}</p>
          </div>
          <div className="rounded-xl border border-[#FDE68A] bg-[#FEFCE8] p-3">
            <p className="text-[#B45309] font-semibold">Unassigned Runner</p>
            <p className="text-lg font-black text-[#B45309]">{orders.filter((o) => !o.assignedRiderId && o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length}</p>
          </div>
          <div className="rounded-xl border border-[#C7C3F6] bg-[#EEEDFC] p-3">
            <p className="text-[#4B3ED4] font-semibold">Out for Delivery</p>
            <p className="text-lg font-black text-[#4B3ED4]">{orders.filter((o) => o.status === 'OUT_FOR_DELIVERY').length}</p>
          </div>
          <div className="rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3">
            <p className="text-[#15803D] font-semibold">Delivered by Rider</p>
            <p className="text-lg font-black text-[#15803D]">{orders.filter((o) => o.status === 'DELIVERED').length}</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5 text-xs font-bold pt-2 border-t border-[#F3F4F6]">
          <button
            type="button"
            onClick={() => setSelectedHostelTab('ALL')}
            className={`rounded-lg px-3 py-1.5 cursor-pointer ${
              selectedHostelTab === 'ALL' ? 'bg-[#141D38] text-white' : 'bg-[#F4F5FA] text-[#475069]'
            }`}
          >
            All Hostels ({orders.length})
          </button>
          {hostels.map((h) => (
            <button
              key={h.hostelId}
              type="button"
              onClick={() => setSelectedHostelTab(h.hostelCode)}
              className={`rounded-lg px-3 py-1.5 cursor-pointer ${
                selectedHostelTab === h.hostelCode ? 'bg-[#4B3ED4] text-white' : 'bg-[#EEEDFC] text-[#4B3ED4]'
              }`}
            >
              {h.hostelCode} ({orders.filter((o) => o.hostelCode === h.hostelCode).length})
            </button>
          ))}
        </div>
      </div>

      <form
        onSubmit={handleManualAssign}
        className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-3 shadow-xs text-xs"
      >
        <div>
          <h3 className="font-display text-sm font-black uppercase tracking-wider text-[#141D38]">
            Quick Rider Assignment
          </h3>
          <p className="text-[#646E88] mt-0.5">
            Assign an active rider once per order by Rider name/phone/ID and Order #. Locked automatically after assignment.
          </p>
        </div>
        {manualAssignError && (
          <div role="alert" className="rounded-xl border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 font-bold text-[#DC2626]">
            {manualAssignError}
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-3">
          <div>
            <label htmlFor="ma-rider" className="block font-bold mb-1">Delivery Boy ID / Name / Phone *</label>
            <input
              id="ma-rider"
              list="nb-riders-datalist"
              required
              value={manualRider}
              onChange={(e) => setManualRider(e.target.value)}
              placeholder="Select rider or type name/phone"
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-2"
            />
            <datalist id="nb-riders-datalist">
              {activeRiders.map((r) => (
                <option key={r.id} value={r.displayName}>
                  {r.displayName} ({r.phone || r.assignedHostelCode})
                </option>
              ))}
            </datalist>
          </div>
          <div>
            <label htmlFor="ma-sku" className="block font-bold mb-1">Product ID / SKU (Optional)</label>
            <input
              id="ma-sku"
              value={manualProductSku}
              onChange={(e) => setManualProductSku(e.target.value)}
              placeholder="e.g. NB-SNK-001"
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-2"
            />
          </div>
          <div>
            <label htmlFor="ma-order" className="block font-bold mb-1">Order # or UUID *</label>
            <input
              id="ma-order"
              required
              value={manualOrderKey}
              onChange={(e) => setManualOrderKey(e.target.value)}
              placeholder="e.g. NB-123456"
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-2 font-mono"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <label htmlFor="ma-note" className="block font-bold mb-1">Assignment Note (Optional)</label>
            <input
              id="ma-note"
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Optional delivery instructions for rider"
              className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-2"
            />
          </div>
          <NbButton
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => {
              setManualRider('');
              setManualProductSku('');
              setManualOrderKey('');
              setManualNote('');
              setManualAssignError(null);
            }}
          >
            Clear
          </NbButton>
          <NbButton type="submit" size="sm" variant="accent" disabled={assignBusy}>
            <UserCheck className="h-3.5 w-3.5" />
            {assignBusy ? 'Assigning...' : 'Assign Delivery Boy'}
          </NbButton>
        </div>
      </form>

      {groupedByHostel.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E5F0] bg-white p-10 text-center text-sm text-[#646E88] shadow-xs">
          No matching orders found. Incoming student orders appear here grouped by Hostel &amp; Block with real-time notifications.
        </div>
      ) : (
        groupedByHostel.map(([code, hostelOrders]) => (
          <div key={code} className="rounded-2xl border border-[#E2E5F0] bg-white shadow-xs">
            <div className="bg-[#F8F9FC] border-b border-[#E2E5F0] rounded-t-2xl px-5 py-3 flex justify-between items-center">
              <span className="font-display font-black text-sm text-[#141D38]">
                {code} · {hostelOrders.length} Order(s)
              </span>
              <span className="text-[11px] font-bold text-[#646E88]">
                {hostelOrders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length} Active
              </span>
            </div>

            <div className="divide-y divide-[#F3F4F6]">
              {hostelOrders.map((o) => {
                const isCodPending = o.paymentMethod === 'COD' && o.paymentStatus !== 'CAPTURED';
                const ageMins = getOrderAgeMinutes(o.createdAt);
                const isTerminal = o.status === 'DELIVERED' || o.status === 'CANCELLED' || o.status === 'FAILED_REFUNDED';
                const isActiveOrder = !isTerminal;
                const isSlaDelayed = isActiveOrder && ageMins >= 15;
                const statusBadgeStyle =
                  o.status === 'DELIVERED'
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : o.status === 'CANCELLED' || o.status === 'FAILED_REFUNDED'
                    ? 'bg-[#FEE2E2] text-[#DC2626]'
                    : o.status === 'OUT_FOR_DELIVERY'
                    ? 'bg-[#EEEDFC] text-[#4B3ED4]'
                    : o.status === 'READY_FOR_PICKUP'
                    ? 'bg-[#E0F2FE] text-[#0369A1]'
                    : 'bg-[#FEF7E6] text-[#B45309]';

                const isReadyLocked =
                  Boolean(lockedReadyIds[o.orderId]) ||
                  !['PAYMENT_PENDING', 'CONFIRMED', 'IN_PREPARATION'].includes(o.status);
                const isCancelLocked = Boolean(lockedCancelIds[o.orderId]) || isTerminal;
                const isActionFullyLocked = isReadyLocked && isCancelLocked;
                const isActionBusy =
                  Boolean(busyActions[`${o.orderId}:READY_FOR_PICKUP`]) ||
                  Boolean(busyActions[`${o.orderId}:CANCELLED`]);

                const hasAssignedRider = Boolean(o.assignedRiderId && o.deliveryStatus !== 'FAILED');
                const isAssignLocked =
                  hasAssignedRider || Boolean(lockedAssignIds[o.orderId]) || isTerminal;
                const isAssignBusy = Boolean(busyActions[`${o.orderId}:ASSIGN`]);

                const actionMenuId = `${o.orderId}:action`;
                const riderMenuId = `${o.orderId}:rider`;

                const sortedRiders = [...activeRiders].sort((a, b) => {
                  const aMatch = a.assignedHostelCode === 'ALL' || a.assignedHostelCode === o.hostelCode ? 0 : 1;
                  const bMatch = b.assignedHostelCode === 'ALL' || b.assignedHostelCode === o.hostelCode ? 0 : 1;
                  return aMatch - bMatch;
                });

                const actionTriggerLabel =
                  o.status === 'DELIVERED'
                    ? 'Delivered (Rider)'
                    : o.status === 'CANCELLED'
                    ? 'Cancelled'
                    : o.status === 'OUT_FOR_DELIVERY'
                    ? 'Out for Delivery'
                    : o.status === 'READY_FOR_PICKUP' || isReadyLocked
                    ? 'Ready for Pickup'
                    : 'Order Action';

                return (
                  <div key={o.orderId} className="p-4 space-y-3 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-display font-black text-sm text-[#141D38]">#{o.orderNumber}</span>
                          <span className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${statusBadgeStyle}`}>
                            {STATUS_LABELS[o.status] ?? o.status}
                          </span>
                          {isActiveOrder && (
                            <span
                              className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                                isSlaDelayed
                                  ? 'bg-[#FEF2F2] border border-[#FECACA] text-[#DC2626] animate-pulse'
                                  : 'bg-[#F4F5FA] text-[#475069]'
                              }`}
                            >
                              {ageMins < 1 ? 'Just now' : `${ageMins}m ago`}{isSlaDelayed ? ' · SLA ALERT' : ''}
                            </span>
                          )}
                          <span
                            className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                              isCodPending
                                ? 'bg-[#FEF3C7] text-[#92400E]'
                                : 'bg-[#DCFCE7] text-[#15803D]'
                            }`}
                          >
                            {o.paymentMethod === 'UPI_ONLINE'
                              ? 'Paid Online (UPI)'
                              : isCodPending
                              ? 'Pay on Delivery - Pending Collection'
                              : `Pay on Delivery - Collected ${formatInrPaise(o.totalPayablePaise)}`}
                          </span>
                          {o.assignedRiderName && (
                            <span className="rounded-md bg-[#EEEDFC] border border-[#C7C3F6] px-2 py-0.5 text-[10px] font-extrabold text-[#4B3ED4]">
                              Rider: {o.assignedRiderName} ({o.deliveryStatus ?? 'ASSIGNED'})
                            </span>
                          )}
                        </div>
                        <p className="font-bold text-[#475069]">
                          {o.customerName} · {o.customerContact} · {formatHostelRoomAddress(o)}
                          {o.handoverOtpPreview ? ` · OTP: ${o.handoverOtpPreview}` : ''}
                        </p>
                        {Array.isArray(o.items) && o.items.length > 0 && (
                          <p className="text-[#141D38] font-medium">
                            {o.items.map((i) => `${i.quantity}× ${i.title}`).join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="text-right shrink-0 space-y-1">
                        <p className="font-display text-base font-black text-[#141D38]">
                          {formatInrPaise(o.totalPayablePaise)}
                        </p>
                        <p className="text-[11px] text-[#646E88]">{formatIstTimestamp(o.createdAt)}</p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F3F4F6]">
                      <div className="flex flex-wrap items-center gap-2">
                        {/* Chevron Order Action Dropdown (Ready for Pickup / Cancel Order — one-click locked) */}
                        <div className="relative" data-nb-dropdown-root="true">
                          {isActionFullyLocked ? (
                            <button
                              type="button"
                              disabled
                              aria-disabled="true"
                              title="Order action locked"
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold cursor-not-allowed opacity-80 ${
                                o.status === 'DELIVERED'
                                  ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                                  : 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                              }`}
                            >
                              <Lock className="h-3 w-3" />
                              <span>{actionTriggerLabel}</span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isActionBusy}
                                aria-haspopup="menu"
                                aria-expanded={openMenuKey === actionMenuId}
                                onClick={() => setOpenMenuKey((curr) => (curr === actionMenuId ? null : actionMenuId))}
                                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                                  o.status === 'READY_FOR_PICKUP' || isReadyLocked
                                    ? 'bg-[#E0F2FE] text-[#0369A1] border border-[#BAE6FD] hover:bg-[#BAE6FD]/60'
                                    : o.status === 'OUT_FOR_DELIVERY'
                                    ? 'bg-[#EEEDFC] text-[#4B3ED4] border border-[#C7C3F6] hover:bg-[#E0DEFA]'
                                    : 'bg-[#141D38] text-white hover:bg-[#1E2A50]'
                                }`}
                              >
                                <span>{isActionBusy ? 'Updating...' : actionTriggerLabel}</span>
                                <ChevronDown className={`h-3.5 w-3.5 transition-transform ${openMenuKey === actionMenuId ? 'rotate-180' : ''}`} />
                              </button>

                              {openMenuKey === actionMenuId && (
                                <div
                                  role="menu"
                                  aria-label={`Order actions for #${o.orderNumber}`}
                                  className="absolute left-0 top-full z-30 mt-1.5 w-56 rounded-xl border border-[#E2E5F0] bg-white p-1.5 shadow-lg space-y-1"
                                >
                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={isReadyLocked || isActionBusy}
                                    aria-disabled={isReadyLocked}
                                    onClick={() => void triggerOrderAction(o, 'READY_FOR_PICKUP')}
                                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                                      isReadyLocked
                                        ? 'bg-[#F0FDF4] text-[#15803D] opacity-75 cursor-not-allowed'
                                        : 'text-[#141D38] hover:bg-[#EEEDFC] hover:text-[#4B3ED4] cursor-pointer'
                                    }`}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <PackageCheck className="h-3.5 w-3.5" />
                                      Ready for Pickup
                                    </span>
                                    {isReadyLocked && (
                                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-[#15803D]">
                                        <Check className="h-3 w-3" /> Locked
                                      </span>
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    role="menuitem"
                                    disabled={isCancelLocked || isActionBusy}
                                    aria-disabled={isCancelLocked}
                                    onClick={() => void triggerOrderAction(o, 'CANCELLED')}
                                    className={`w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold transition-colors ${
                                      isCancelLocked
                                        ? 'bg-[#FEF2F2] text-[#DC2626] opacity-70 cursor-not-allowed'
                                        : 'text-[#DC2626] hover:bg-[#FEF2F2] cursor-pointer'
                                    }`}
                                  >
                                    <span className="inline-flex items-center gap-1.5">
                                      <XCircle className="h-3.5 w-3.5" />
                                      Cancel Order
                                    </span>
                                    {isCancelLocked && <Lock className="h-3 w-3" />}
                                  </button>
                                </div>
                              )}
                            </>
                          )}
                        </div>

                        {/* Chevron Assign Rider Dropdown (One-click locked once assigned) */}
                        <div className="relative" data-nb-dropdown-root="true">
                          {isAssignLocked ? (
                            <button
                              type="button"
                              disabled
                              aria-disabled="true"
                              title={
                                hasAssignedRider
                                  ? `Rider locked: ${o.assignedRiderName}`
                                  : 'Rider assignment unavailable'
                              }
                              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold cursor-not-allowed ${
                                hasAssignedRider
                                  ? 'border-[#C7C3F6] bg-[#EEEDFC] text-[#4B3ED4]'
                                  : 'border-[#E2E5F0] bg-[#F8F9FC] text-[#94A3B8]'
                              }`}
                            >
                              <Lock className="h-3 w-3" />
                              <span>
                                {hasAssignedRider
                                  ? `Assigned: ${o.assignedRiderName ?? 'Rider'}`
                                  : 'Assign Locked'}
                              </span>
                            </button>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={isAssignBusy}
                                aria-haspopup="menu"
                                aria-expanded={openMenuKey === riderMenuId}
                                onClick={() => setOpenMenuKey((curr) => (curr === riderMenuId ? null : riderMenuId))}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-1.5 text-xs font-bold text-[#141D38] hover:border-[#4B3ED4] hover:bg-[#EEEDFC]/60 transition-colors cursor-pointer"
                              >
                                <Truck className="h-3.5 w-3.5 text-[#4B3ED4]" />
                                <span>{isAssignBusy ? 'Assigning...' : 'Assign Rider'}</span>
                                <ChevronDown className={`h-3.5 w-3.5 text-[#646E88] transition-transform ${openMenuKey === riderMenuId ? 'rotate-180' : ''}`} />
                              </button>

                              {openMenuKey === riderMenuId && (
                                <div
                                  role="menu"
                                  aria-label={`Select rider for #${o.orderNumber}`}
                                  className="absolute left-0 top-full z-30 mt-1.5 max-h-60 w-64 overflow-y-auto rounded-xl border border-[#E2E5F0] bg-white p-1.5 shadow-lg space-y-1"
                                >
                                  {sortedRiders.length === 0 ? (
                                    <p className="px-2.5 py-2 text-[11px] font-semibold text-[#646E88]">
                                      No active riders available. Add one in Delivery Staff.
                                    </p>
                                  ) : (
                                    sortedRiders.map((r) => {
                                      const isHostelMatch =
                                        r.assignedHostelCode === 'ALL' || r.assignedHostelCode === o.hostelCode;
                                      return (
                                        <button
                                          key={r.id}
                                          type="button"
                                          role="menuitem"
                                          disabled={isAssignLocked || isAssignBusy}
                                          onClick={() => void triggerAssignRider(o, r.id)}
                                          className="w-full flex items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left text-xs font-bold text-[#141D38] hover:bg-[#EEEDFC] hover:text-[#4B3ED4] cursor-pointer transition-colors"
                                        >
                                          <span className="truncate">
                                            {r.displayName}
                                            <span className="ml-1 text-[10px] font-semibold text-[#646E88]">
                                              ({r.assignedHostelCode})
                                            </span>
                                          </span>
                                          <span className="shrink-0 flex items-center gap-1">
                                            {isHostelMatch && (
                                              <span className="rounded bg-[#DCFCE7] px-1.5 py-0.5 text-[9px] font-extrabold text-[#15803D]">
                                                Hostel
                                              </span>
                                            )}
                                            <span
                                              className={`h-2 w-2 rounded-full ${
                                                r.isOnline ? 'bg-[#22C55E]' : 'bg-[#CBD5E1]'
                                              }`}
                                              title={r.isOnline ? 'Online' : 'Offline'}
                                            />
                                          </span>
                                        </button>
                                      );
                                    })
                                  )}
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <NbButton
                          size="sm"
                          variant="secondary"
                          onClick={() => {
                            if (!isAssignLocked) setManualOrderKey(o.orderNumber);
                            setDetailOrder(o);
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" /> View Details
                        </NbButton>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))
      )}

      {detailOrder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Order ${detailOrder.orderNumber} details`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#E2E5F0] bg-white p-6 space-y-4 shadow-xl text-xs">
            <div className="flex items-center justify-between border-b border-[#E2E5F0] pb-3">
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#4B3ED4]">Order Snapshot</p>
                <h3 className="font-display text-xl font-black text-[#141D38]">#{detailOrder.orderNumber}</h3>
              </div>
              <button
                type="button"
                aria-label="Close order details"
                onClick={() => setDetailOrder(null)}
                className="rounded-lg p-1.5 hover:bg-[#F4F5FA] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-3.5">
              <div>
                <p className="font-bold text-[#646E88]">CUSTOMER</p>
                <p className="font-extrabold text-[#141D38]">{detailOrder.customerName}</p>
                <p className="text-[#475069]">{detailOrder.customerContact}</p>
              </div>
              <div>
                <p className="font-bold text-[#646E88]">HOSTEL &amp; ROOM</p>
                <p className="font-extrabold text-[#141D38]">
                  {formatHostelRoomAddress(detailOrder)}
                </p>
                <p className="text-[#475069]">OTP: {detailOrder.handoverOtpPreview ?? 'N/A'}</p>
              </div>
              <div>
                <p className="font-bold text-[#646E88]">PAYMENT</p>
                <p className="font-extrabold text-[#141D38]">
                  {detailOrder.paymentMethod === 'UPI_ONLINE' ? 'Paid Online (UPI)' : `COD (${detailOrder.paymentStatus})`}
                </p>
              </div>
              <div>
                <p className="font-bold text-[#646E88]">ASSIGNED RIDER</p>
                <p className="font-extrabold text-[#141D38]">
                  {detailOrder.assignedRiderName
                    ? `${detailOrder.assignedRiderName} (${detailOrder.deliveryStatus ?? 'ASSIGNED'})`
                    : 'Not Assigned Yet'}
                </p>
                {detailOrder.assignedRiderPhone && <p className="text-[#475069]">{detailOrder.assignedRiderPhone}</p>}
              </div>
            </div>

            <div className="space-y-1.5">
              <p className="font-extrabold text-[#141D38]">Items ({detailOrder.items.length})</p>
              <div className="divide-y divide-[#F3F4F6] rounded-xl border border-[#E2E5F0]">
                {detailOrder.items.map((item, idx) => (
                  <div key={`${item.title}-${idx}`} className="flex items-center justify-between px-3 py-2">
                    <span>
                      <strong>{item.quantity}×</strong> {item.title}{' '}
                      <span className="text-[10px] text-[#646E88]">
                        ({item.fulfillmentSource === 'CANTEEN_FRESH' ? 'Canteen' : 'Snacks Pantry'})
                      </span>
                    </span>
                    <span className="font-bold">{formatInrPaise(item.unitPricePaise * item.quantity)}</span>
                  </div>
                ))}
              </div>
              <div className="flex justify-between items-center pt-2 font-black text-sm text-[#141D38]">
                <span>Total Payable</span>
                <span>{formatInrPaise(detailOrder.totalPayablePaise)}</span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E5F0]">
              {!['DELIVERED', 'CANCELLED', 'FAILED_REFUNDED'].includes(detailOrder.status) &&
                !lockedCancelIds[detailOrder.orderId] && (
                  <NbButton
                    size="sm"
                    variant="danger"
                    onClick={() => {
                      void triggerOrderAction(detailOrder, 'CANCELLED');
                      setDetailOrder(null);
                    }}
                  >
                    <XCircle className="h-3.5 w-3.5" /> Cancel Order
                  </NbButton>
                )}
              <NbButton size="sm" onClick={() => setDetailOrder(null)}>Done</NbButton>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
