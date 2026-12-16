'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  ClipboardList,
  Eye,
  EyeOff,
  History,
  Home,
  Lock,
  LogOut,
  MapPin,
  Monitor,
  Moon,
  PackageCheck,
  Phone,
  RefreshCw,
  ShieldCheck,
  Store,
  Sun,
  Truck,
  User,
  Wallet,
  X,
} from 'lucide-react';
import { isJwtTokenExpired, isSessionExpiredError, NightbiteApiClient } from '@nightbite/api-client';
import { formatHostelRoomAddress, formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';

type RiderThemeMode = 'light' | 'dark' | 'system';
type RiderTab = 'home' | 'assigned' | 'active' | 'cod' | 'history' | 'profile';

interface RiderProfile {
  id: string;
  displayName: string;
  phone: string;
  username?: string | null;
  staffCode?: string | null;
  vehicleType: string;
  assignedHostelCode: string;
  isOnline: boolean;
}

interface RiderDeliveryTask {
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
}

function isSameIstDay(iso: string | null | undefined): boolean {
  if (!iso) return false;
  try {
    const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
    return fmt.format(new Date(iso)) === fmt.format(new Date());
  } catch {
    return false;
  }
}

interface RiderNotificationItem {
  id: string;
  title: string;
  body: string;
  orderId: string;
  timestamp: string;
  unread: boolean;
}

function parseAddress(note: string | null): { block: string; room: string; payMethod: 'COD' | 'UPI' } {
  const txt = note ?? '';
  const blkMatch = txt.match(/Block\s+([A-Za-z0-9-]+)/i);
  const rmMatch = txt.match(/Room\s+([^·|]+)/i);
  let blk = blkMatch?.[1]?.trim() ?? 'A';
  let rm = rmMatch?.[1]?.trim() ?? 'Gate';
  if (!blkMatch && rmMatch?.[1]) {
    const combined = rmMatch[1].trim().match(/^([A-Za-z]+)\s+(.+)$/);
    if (combined?.[1] && combined[2]) {
      blk = combined[1].toUpperCase();
      rm = combined[2].trim();
    }
  }
  const pay: 'COD' | 'UPI' = txt.match(/Pay:\s*UPI/i) ? 'UPI' : 'COD';
  return { block: blk, room: rm, payMethod: pay };
}

function formatIst(iso: string | null): string {
  if (!iso) return 'Just now';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      timeZone: 'Asia/Kolkata',
      month: 'short',
      day: '2-digit',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return iso;
  }
}

export default function RiderPortalPage() {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

  const [theme, setTheme] = useState<RiderThemeMode>('light');
  const [activeTab, setActiveTab] = useState<RiderTab>('home');
  const [token, setToken] = useState('');
  const [rider, setRider] = useState<RiderProfile | null>(null);
  const [deliveries, setDeliveries] = useState<RiderDeliveryTask[]>([]);
  const [earnings, setEarnings] = useState({ completedCount: 0, totalEarningsPaise: 0 });
  const [identifier, setIdentifier] = useState('');
  const [pinCode, setPinCode] = useState('');
  const [showPin, setShowPin] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [actionNotice, setActionNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [otpDrafts, setOtpDrafts] = useState<Record<string, string>>({});
  const [codCollectedDrafts, setCodCollectedDrafts] = useState<Record<string, boolean>>({});
  const [failDrafts, setFailDrafts] = useState<Record<string, string>>({});
  const [busyTaskIds, setBusyTaskIds] = useState<Record<string, boolean>>({});
  const [detailTask, setDetailTask] = useState<RiderDeliveryTask | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'all' | 'unread'>('all');
  const [notifications, setNotifications] = useState<RiderNotificationItem[]>([]);
  const [storeStatus, setStoreStatus] = useState<{ isOpenNow: boolean; statusLabel: string } | null>(null);
  const seenDeliveryIdsRef = useRef<Set<string> | null>(null);

  const apiClient = useMemo(
    () =>
      new NightbiteApiClient({
        baseUrl: apiBaseUrl,
        getToken: () => token.trim() || null,
      }),
    [apiBaseUrl, token],
  );

  const isDarkUi =
    theme === 'dark' ||
    (theme === 'system' && typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('nb_rider_theme_v1') as RiderThemeMode | null;
      if (savedTheme === 'light' || savedTheme === 'dark' || savedTheme === 'system') setTheme(savedTheme);
      const savedSession = sessionStorage.getItem('nb_rider_session_v1');
      if (savedSession) {
        const parsed = JSON.parse(savedSession) as { token?: string; rider?: RiderProfile };
        if (parsed.token && isJwtTokenExpired(parsed.token)) {
          try { sessionStorage.removeItem('nb_rider_session_v1'); } catch { /* ignore */ }
          setAuthError('Your rider session has expired. Please sign in again.');
        } else if (parsed.token && parsed.rider) {
          setToken(parsed.token);
          setRider(parsed.rider);
        }
      }
    } catch { /* ignore */ }
  }, []);

  const refreshQueue = useCallback(async () => {
    try {
      const cfg = await apiClient.getStoreConfig().catch(() => null);
      if (cfg) {
        setStoreStatus({ isOpenNow: Boolean(cfg.isOpenNow), statusLabel: cfg.isOpenNow ? 'LIVE' : 'CLOSED' });
      }
    } catch { /* ignore */ }
    if (!token) return;
    if (isJwtTokenExpired(token)) {
      setToken('');
      setRider(null);
      setAuthError('Your rider session has expired. Please sign in again.');
      try { sessionStorage.removeItem('nb_rider_session_v1'); } catch { /* ignore */ }
      return;
    }
    try {
      const res = await apiClient.getRiderPortal();
      setRider(res.rider);
      setDeliveries(res.deliveries);
      setEarnings(res.earnings);
      if (detailTask) {
        const updatedDetail = res.deliveries.find((d) => d.id === detailTask.id) ?? null;
        if (updatedDetail) setDetailTask(updatedDetail);
      }

      const prevSet = seenDeliveryIdsRef.current;
      if (prevSet === null) {
        const initialNotifs: RiderNotificationItem[] = res.deliveries
          .filter((d) => d.deliveryStatus !== 'DELIVERED' && d.deliveryStatus !== 'FAILED')
          .slice(0, 6)
          .map((d) => {
            const addr = parseAddress(d.customerNote);
            return {
              id: `init-${d.id}`,
              title: `Assigned • #${d.orderNumber}`,
              body: `Deliver to ${formatHostelRoomAddress({ hostelCode: d.hostelCode, blockCode: addr.block, roomNumber: addr.room })} (${formatInrPaise(d.totalPayablePaise)})`,
              orderId: d.id,
              timestamp: formatIst(d.assignedAt),
              unread: d.deliveryStatus === 'ASSIGNED',
            };
          });
        setNotifications(initialNotifs);
      } else {
        const newlyAdded = res.deliveries.filter((d) => !prevSet.has(d.id));
        if (newlyAdded.length > 0) {
          setNotifications((curr) => [
            ...newlyAdded.map((d) => {
              const addr = parseAddress(d.customerNote);
              return {
                id: `${d.id}-${Date.now()}`,
                title: `New Delivery Assigned • #${d.orderNumber}`,
                body: `Deliver to ${formatHostelRoomAddress({ hostelCode: d.hostelCode, blockCode: addr.block, roomNumber: addr.room })}. Amount: ${formatInrPaise(d.totalPayablePaise)}.`,
                orderId: d.id,
                timestamp: 'Just now',
                unread: true,
              };
            }),
            ...curr,
          ].slice(0, 20));
        }
      }
      seenDeliveryIdsRef.current = new Set(res.deliveries.map((d) => d.id));
    } catch (err) {
      if (isSessionExpiredError(err)) {
        setToken('');
        setRider(null);
        setAuthError('Your rider session has expired. Please sign in again.');
        try { sessionStorage.removeItem('nb_rider_session_v1'); } catch { /* ignore */ }
      }
    }
  }, [apiClient, token, detailTask]);

  useEffect(() => {
    if (!token) return;
    void refreshQueue();
    const timer = setInterval(() => {
      void refreshQueue();
    }, 8000);
    return () => clearInterval(timer);
  }, [token, refreshQueue]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || authBusy) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await apiClient.riderLogin(identifier.trim(), pinCode.trim() || undefined);
      setToken(res.accessToken);
      setRider(res.rider);
      seenDeliveryIdsRef.current = null;
      try {
        sessionStorage.setItem('nb_rider_session_v1', JSON.stringify({ token: res.accessToken, rider: res.rider }));
      } catch { /* ignore */ }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Unable to sign in with that phone number or rider name.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleToggleOnline = async () => {
    if (!rider) return;
    const nextOnline = !rider.isOnline;
    setRider({ ...rider, isOnline: nextOnline });
    try {
      await apiClient.setRiderAvailability(nextOnline);
      setActionNotice({ type: 'success', text: `Shift status updated: ${nextOnline ? 'ONLINE' : 'OFFLINE'}.` });
    } catch (err) {
      setRider({ ...rider, isOnline: !nextOnline });
      setActionNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update availability.' });
    }
  };

  const handleSignOut = () => {
    void apiClient.logout().catch(() => { /* ignore */ });
    setToken('');
    setRider(null);
    setDeliveries([]);
    setNotifications([]);
    seenDeliveryIdsRef.current = null;
    setActionNotice(null);
    setAuthError(null);
    try { sessionStorage.removeItem('nb_rider_session_v1'); } catch { /* ignore */ }
  };

  const updateTheme = (nextTheme: RiderThemeMode) => {
    setTheme(nextTheme);
    try { localStorage.setItem('nb_rider_theme_v1', nextTheme); } catch { /* ignore */ }
  };

  const themeControls = (
    <div
      role="group"
      aria-label="Theme preference"
      className="inline-flex items-center gap-0.5 rounded-full border border-[#E2E5F0] bg-white p-0.5 shadow-xs"
    >
      {([
        { id: 'light', label: 'Light', icon: <Sun className="h-3.5 w-3.5" /> },
        { id: 'dark', label: 'Dark', icon: <Moon className="h-3.5 w-3.5" /> },
        { id: 'system', label: 'Auto', icon: <Monitor className="h-3.5 w-3.5" /> },
      ] as const).map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={theme === item.id}
          onClick={() => updateTheme(item.id)}
          className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-extrabold cursor-pointer transition-colors ${
            theme === item.id ? 'bg-[#141D38] text-[#F9BA3E]' : 'text-[#646E88] hover:text-[#141D38]'
          }`}
        >
          {item.icon}
          <span className="hidden sm:inline">{item.label}</span>
        </button>
      ))}
    </div>
  );

  if (!rider) {
    return (
      <div className={`min-h-screen transition-colors ${isDarkUi ? 'nb-rider-dark' : ''}`}>
        <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10 relative">
          <div className="absolute right-4 top-4">{themeControls}</div>

          <div className="rounded-3xl border border-[#E2E5F0] bg-white p-7 space-y-6 shadow-sm">
            <div className="text-center space-y-2">
              <img src="/images/brand/nightbite-logo-horizontal.svg" alt="Nightbite" className="mx-auto h-12 w-auto object-contain" />
              <h1 className="font-display text-2xl font-black italic tracking-tight text-[#141D38]">
                NIGHTBITE <span className="text-[#4B3ED4]">RIDER</span>
              </h1>
              <p className="text-xs font-semibold text-[#646E88]">
                LPU Hostel Delivery Partner Portal
              </p>
            </div>

            {authError && (
              <div role="alert" className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-bold text-[#DC2626]">
                {authError}
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4 text-sm">
              <div>
                <label htmlFor="rider-identifier" className="block text-xs font-bold mb-1">
                  Username / Staff Code / Phone *
                </label>
                <div className="relative">
                  <User className="h-4 w-4 text-[#646E88] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="rider-identifier"
                    type="text"
                    required
                    autoComplete="username"
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="e.g. bh13.runner1 or +9198XXXXXXXX"
                    className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] pl-10 pr-3 py-2.5 text-sm text-[#141D38] placeholder:text-[#646E88]"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rider-pin" className="block text-xs font-bold mb-1">
                  Shift Passcode *
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#646E88] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="rider-pin"
                    type={showPin ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    placeholder="Enter Admin-assigned passcode"
                    className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] pl-10 pr-10 py-2.5 text-sm text-[#141D38] placeholder:text-[#646E88]"
                  />
                  <button
                    type="button"
                    aria-label={showPin ? 'Hide PIN' : 'Show PIN'}
                    onClick={() => setShowPin((v) => !v)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#646E88] cursor-pointer"
                  >
                    {showPin ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <NbButton type="submit" size="lg" variant="accent" className="w-full font-black uppercase tracking-wider" disabled={authBusy}>
                {authBusy ? 'Signing In...' : 'Sign In'}
              </NbButton>
            </form>

            <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold text-[#646E88] pt-1">
              <ShieldCheck className="h-4 w-4 text-[#15803D]" />
              <span>Authorized DELIVERY_STAFF accounts only.</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isTaskCancelled = (d: RiderDeliveryTask) =>
    d.orderStatus === 'CANCELLED' || d.orderStatus === 'FAILED_REFUNDED';
  const assignedAwaitingPickup = deliveries.filter(
    (d) => !isTaskCancelled(d) && (d.deliveryStatus === 'ASSIGNED' || d.deliveryStatus === 'PICKING_UP'),
  );
  const outForDeliveryList = deliveries.filter(
    (d) => !isTaskCancelled(d) && (d.deliveryStatus === 'OUT_FOR_DELIVERY' || d.deliveryStatus === 'ARRIVED_AT_HANDOVER'),
  );
  const activeRuns = [...assignedAwaitingPickup, ...outForDeliveryList];
  const completedHistory = deliveries.filter(
    (d) => isTaskCancelled(d) || d.deliveryStatus === 'DELIVERED' || d.deliveryStatus === 'FAILED',
  );
  const codTasks = deliveries.filter((d) => parseAddress(d.customerNote).payMethod === 'COD');
  const codCollectedTasks = codTasks.filter((d) => d.paymentStatus === 'CAPTURED');
  const codPendingTasks = codTasks.filter((d) => d.paymentStatus !== 'CAPTURED' && d.deliveryStatus !== 'FAILED');
  const codCollectedTotalPaise = codCollectedTasks.reduce((s, d) => s + d.totalPayablePaise, 0);
  const codTodayTotalPaise = codCollectedTasks
    .filter((d) => isSameIstDay(d.deliveredAt ?? d.assignedAt))
    .reduce((s, d) => s + d.totalPayablePaise, 0);
  const codPendingTotalPaise = codPendingTasks.reduce((s, d) => s + d.totalPayablePaise, 0);
  const unreadNotifsCount = notifications.filter((n) => n.unread).length;
  const visibleNotifications = notifFilter === 'unread' ? notifications.filter((n) => n.unread) : notifications;
  const staffCode = rider.staffCode || `NB-DLV-${rider.id.replace(/[^a-zA-Z0-9]/g, '').slice(0, 6).toUpperCase()}`;

  const navItems: Array<{ id: RiderTab; label: string; badge?: number; icon: React.ReactNode }> = [
    { id: 'home', label: 'Dashboard', icon: <Home className="h-4 w-4" /> },
    { id: 'assigned', label: 'Assigned', badge: assignedAwaitingPickup.length, icon: <ClipboardList className="h-4 w-4" /> },
    { id: 'active', label: 'Active', badge: outForDeliveryList.length, icon: <Truck className="h-4 w-4" /> },
    { id: 'cod', label: 'Pay (COD)', icon: <Wallet className="h-4 w-4" /> },
    { id: 'history', label: 'History', icon: <History className="h-4 w-4" /> },
    { id: 'profile', label: 'Profile', icon: <User className="h-4 w-4" /> },
  ];

  const renderDeliveryCard = (task: RiderDeliveryTask) => {
    const addr = parseAddress(task.customerNote);
    const isCodPending = addr.payMethod === 'COD' && task.paymentStatus !== 'CAPTURED';
    const codChecked = codCollectedDrafts[task.id] ?? isCodPending;
    const isCancelled = isTaskCancelled(task);
    const isBusy = Boolean(busyTaskIds[task.id]);

    return (
      <article key={task.id} className="rounded-2xl border border-[#E2E5F0] bg-white p-4 space-y-3 text-xs shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-display text-base font-black text-[#141D38]">#{task.orderNumber}</span>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                isCancelled
                  ? 'bg-[#FEE2E2] text-[#DC2626]'
                  : task.deliveryStatus === 'DELIVERED'
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'bg-[#EEEDFC] text-[#4B3ED4]'
              }`}
            >
              {isCancelled ? 'CANCELLED' : task.deliveryStatus}
            </span>
            {!isCancelled && task.deliveryStatus === 'ASSIGNED' && (
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                  task.orderStatus === 'READY_FOR_PICKUP'
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {task.orderStatus === 'READY_FOR_PICKUP' ? 'Ready for Pickup ✓' : 'Packing at Desk'}
              </span>
            )}
          </div>
          <span
            className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
              task.paymentStatus === 'CAPTURED'
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : isCodPending
                ? 'bg-[#FEF3C7] text-[#92400E]'
                : 'bg-[#DCFCE7] text-[#15803D]'
            }`}
          >
            {addr.payMethod === 'UPI'
              ? 'Paid Online'
              : isCodPending
              ? `Collect Cash: ${formatInrPaise(task.totalPayablePaise)}`
              : `COD Collected: ${formatInrPaise(task.totalPayablePaise)}`}
          </span>
        </div>

        <div className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-3 space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="font-extrabold text-[#141D38] flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#4B3ED4]" />
              {formatHostelRoomAddress({ hostelCode: task.hostelCode, blockCode: addr.block, roomNumber: addr.room })}
            </p>
            {task.customerPhone && (
              <a
                href={`tel:${task.customerPhone}`}
                className="inline-flex items-center gap-1 rounded-lg bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-extrabold text-[#15803D] hover:bg-[#BBF7D0]"
              >
                <Phone className="h-3 w-3" /> Call
              </a>
            )}
          </div>
          <p className="text-[#475069]">Resident: <strong>{task.customerName}</strong></p>
          <p className="text-[#646E88]">{task.handoverLabel}</p>
          {task.assignmentNote && (
            <p className="text-[#4B3ED4] font-bold">Dispatch Note: {task.assignmentNote}</p>
          )}
        </div>

        {task.items.length > 0 && (
          <p className="text-[#475069]">
            <strong className="text-[#141D38]">{task.items.reduce((s, i) => s + i.quantity, 0)} item(s): </strong>
            {task.items.map((i) => `${i.quantity}× ${i.title}`).join(', ')}
          </p>
        )}

        {!isCancelled && (task.deliveryStatus === 'ASSIGNED' || task.deliveryStatus === 'PICKING_UP') && (
          <div className="flex flex-wrap gap-2">
            <NbButton
              className="flex-1"
              disabled={isBusy}
              onClick={async () => {
                if (busyTaskIds[task.id]) return;
                setBusyTaskIds((prev) => ({ ...prev, [task.id]: true }));
                try {
                  await apiClient.riderConfirmPickup(task.id);
                  setActionNotice({ type: 'success', text: `Picked up #${task.orderNumber} — out for delivery!` });
                  void refreshQueue();
                } catch (err) {
                  setActionNotice({ type: 'error', text: err instanceof Error ? err.message : 'Pickup failed.' });
                } finally {
                  setBusyTaskIds((prev) => ({ ...prev, [task.id]: false }));
                }
              }}
            >
              <PackageCheck className="h-4 w-4 text-[#F9BA3E]" /> {isBusy ? 'Confirming...' : 'Acknowledge & Pick Up'}
            </NbButton>
            <NbButton size="sm" variant="secondary" onClick={() => setDetailTask(task)}>
              Details
            </NbButton>
          </div>
        )}

        {!isCancelled && (task.deliveryStatus === 'OUT_FOR_DELIVERY' || task.deliveryStatus === 'ARRIVED_AT_HANDOVER') && (
          <div className="space-y-3 pt-2 border-t border-[#F3F4F6]">
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (busyTaskIds[task.id]) return;
                const otp = (otpDrafts[task.id] ?? '').trim();
                setBusyTaskIds((prev) => ({ ...prev, [task.id]: true }));
                try {
                  await apiClient.riderCompleteDelivery(task.id, { otp, collectCod: codChecked });
                  setActionNotice({ type: 'success', text: `#${task.orderNumber} delivered cleanly!` });
                  void refreshQueue();
                } catch (err) {
                  setActionNotice({ type: 'error', text: err instanceof Error ? err.message : 'OTP verification failed.' });
                } finally {
                  setBusyTaskIds((prev) => ({ ...prev, [task.id]: false }));
                }
              }}
              className="space-y-2.5"
            >
              <label htmlFor={`otp-${task.id}`} className="block font-extrabold text-[#141D38]">
                Customer 6-Digit Handover OTP
              </label>
              <input
                id={`otp-${task.id}`}
                inputMode="numeric"
                maxLength={6}
                required
                value={otpDrafts[task.id] ?? ''}
                onChange={(e) => setOtpDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))}
                placeholder="000000"
                className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-3 py-2 text-center text-lg font-black tracking-widest"
              />
              {isCodPending && (
                <label className="flex items-center gap-2 font-bold text-[#92400E] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={codChecked}
                    onChange={(e) => setCodCollectedDrafts((prev) => ({ ...prev, [task.id]: e.target.checked }))}
                  />
                  Collected {formatInrPaise(task.totalPayablePaise)} Cash on Delivery
                </label>
              )}
              <div className="flex flex-wrap gap-2">
                <NbButton type="submit" variant="accent" className="flex-1" disabled={isBusy}>
                  <CheckCircle2 className="h-4 w-4" /> {isBusy ? 'Verifying...' : 'Verify OTP & Deliver'}
                </NbButton>
                <NbButton type="button" size="sm" variant="secondary" onClick={() => setDetailTask(task)}>
                  Details
                </NbButton>
              </div>
            </form>

            <div className="flex gap-2 pt-2 border-t border-[#F3F4F6]">
              <input
                value={failDrafts[task.id] ?? ''}
                onChange={(e) => setFailDrafts((prev) => ({ ...prev, [task.id]: e.target.value }))}
                placeholder="Issue reason (e.g. unreachable)"
                className="flex-1 rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-2.5 py-1.5"
              />
              <NbButton
                size="sm"
                variant="danger"
                disabled={isBusy}
                onClick={async () => {
                  if (busyTaskIds[task.id]) return;
                  setBusyTaskIds((prev) => ({ ...prev, [task.id]: true }));
                  try {
                    await apiClient.riderReportFailure(task.id, failDrafts[task.id] || 'Customer unreachable');
                    setActionNotice({ type: 'success', text: `Reported issue for #${task.orderNumber}.` });
                    void refreshQueue();
                  } catch (err) {
                    setActionNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to submit report.' });
                  } finally {
                    setBusyTaskIds((prev) => ({ ...prev, [task.id]: false }));
                  }
                }}
              >
                Report Failed
              </NbButton>
            </div>
          </div>
        )}

        {(isCancelled || task.deliveryStatus === 'DELIVERED' || task.deliveryStatus === 'FAILED') && (
          <div className="flex items-center justify-between pt-2 border-t border-[#F3F4F6]">
            <span className="text-[11px] font-bold text-[#646E88]">
              {task.deliveredAt ? `Completed ${formatIst(task.deliveredAt)}` : 'PII Expired'}
            </span>
            <div className="flex items-center gap-2">
              <span className="font-black text-[#15803D]">+{formatInrPaise(task.riderPayoutPaise)}</span>
              <NbButton size="sm" variant="secondary" onClick={() => setDetailTask(task)}>
                Details
              </NbButton>
            </div>
          </div>
        )}
      </article>
    );
  };

  return (
    <div className={`min-h-screen transition-colors ${isDarkUi ? 'nb-rider-dark' : ''}`}>
      <div className="mx-auto max-w-6xl px-3 sm:px-6 py-4 pb-24 lg:pb-8 grid lg:grid-cols-12 gap-5 items-start">
        <aside className="hidden lg:block lg:col-span-3 sticky top-4 rounded-2xl border border-[#E2E5F0] bg-white p-4 space-y-4 shadow-xs">
          <div className="flex items-center gap-2.5 pb-3 border-b border-[#F3F4F6]">
            <img src="/images/brand/nightbite-logo-compact.svg" alt="Nightbite" className="h-9 w-9 object-contain" />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="rounded bg-[#141D38] px-1.5 py-0.5 text-[10px] font-black text-[#F9BA3E]">RIDER</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold ${
                    rider.isOnline ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#F3F4F6] text-[#646E88]'
                  }`}
                >
                  {rider.isOnline ? 'ONLINE' : 'OFFLINE'}
                </span>
              </div>
              <p className="font-display font-black text-sm text-[#141D38] mt-1 truncate">{rider.displayName}</p>
              <p className="text-[11px] font-semibold text-[#646E88] truncate">{staffCode} · {rider.assignedHostelCode}</p>
            </div>
          </div>

          <nav aria-label="Rider sections" className="space-y-1">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center justify-between rounded-xl px-3 py-2.5 text-xs font-extrabold cursor-pointer transition-colors ${
                  activeTab === item.id ? 'bg-[#141D38] text-white' : 'text-[#475069] hover:bg-[#F4F5FA]'
                }`}
              >
                <span className="flex items-center gap-2.5">{item.icon}{item.label}</span>
                {typeof item.badge === 'number' && item.badge > 0 && (
                  <span className="rounded-full bg-[#4B3ED4] px-2 py-0.5 text-[10px] font-black text-white">{item.badge}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="pt-3 border-t border-[#F3F4F6] space-y-2.5">
            {themeControls}
            <NbButton size="sm" variant="secondary" className="w-full" onClick={() => void refreshQueue()}>
              <RefreshCw className="h-3.5 w-3.5" /> Refresh Data
            </NbButton>
            <NbButton size="sm" variant="danger" className="w-full" onClick={handleSignOut}>
              <LogOut className="h-3.5 w-3.5" /> Sign Out
            </NbButton>
          </div>
        </aside>

        <main className="lg:col-span-9 space-y-4">
          <header className="rounded-2xl border border-[#E2E5F0] bg-white p-3.5 sm:p-4 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <img src="/images/brand/nightbite-logo-compact.svg" alt="Nightbite" className="h-8 w-8 object-contain shrink-0 lg:hidden" />
              <span className="rounded bg-[#141D38] px-2 py-0.5 text-[10px] font-black text-[#F9BA3E] shrink-0">RIDER</span>
              <span className="font-display text-sm sm:text-base font-black text-[#141D38] truncate">
                {rider.displayName} · {rider.assignedHostelCode}
              </span>
              {storeStatus && (
                <span
                  role="status"
                  aria-label={`Store status ${storeStatus.statusLabel}`}
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-black shrink-0 ${
                    storeStatus.isOpenNow
                      ? 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
                      : 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                  }`}
                >
                  <Store className="h-3 w-3" />
                  {storeStatus.statusLabel}
                </span>
              )}
            </div>

            <div className="relative flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-label="Open rider notifications"
                onClick={() => setNotificationsOpen((v) => !v)}
                className="relative inline-flex items-center gap-1 rounded-xl border border-[#C7C3F6] bg-[#EEEDFC] px-2.5 py-1.5 text-xs font-extrabold text-[#4B3ED4] cursor-pointer"
              >
                <Bell className="h-3.5 w-3.5" />
                <span>{unreadNotifsCount}</span>
              </button>

              {notificationsOpen && (
                <div className="fixed sm:absolute right-3 left-3 sm:left-auto sm:right-0 top-16 sm:top-11 z-50 sm:w-80 rounded-2xl border border-[#E2E5F0] bg-white p-3.5 shadow-xl text-xs space-y-2.5">
                  <div className="flex items-center justify-between font-black text-[#141D38]">
                    <span>Rider Alerts</span>
                    <button
                      type="button"
                      onClick={() => setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })))}
                      className="text-[11px] text-[#4B3ED4] hover:underline cursor-pointer"
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setNotifFilter('all')}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold cursor-pointer ${
                        notifFilter === 'all' ? 'bg-[#141D38] text-[#F9BA3E]' : 'bg-[#F4F5FA] text-[#646E88]'
                      }`}
                    >
                      All ({notifications.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotifFilter('unread')}
                      className={`rounded-full px-2.5 py-1 text-[10px] font-extrabold cursor-pointer ${
                        notifFilter === 'unread' ? 'bg-[#141D38] text-[#F9BA3E]' : 'bg-[#F4F5FA] text-[#646E88]'
                      }`}
                    >
                      Unread ({unreadNotifsCount})
                    </button>
                  </div>
                  {visibleNotifications.length === 0 ? (
                    <p className="text-[#646E88] py-2">
                      {notifFilter === 'unread' ? 'All alerts have been read.' : 'No rider notifications yet.'}
                    </p>
                  ) : (
                    <div className="max-h-60 overflow-y-auto divide-y divide-[#F3F4F6]">
                      {visibleNotifications.map((n) => (
                        <button
                          key={n.id}
                          type="button"
                          onClick={() => {
                            const target = deliveries.find((d) => d.id === n.orderId);
                            if (target) setDetailTask(target);
                            setNotifications((prev) => prev.map((x) => (x.id === n.id ? { ...x, unread: false } : x)));
                            setNotificationsOpen(false);
                          }}
                          className="w-full text-left py-2 space-y-0.5 hover:bg-[#F8F9FC] cursor-pointer"
                        >
                          <p className="font-extrabold text-[#141D38] flex items-center gap-1.5">
                            {n.unread && <span className="h-2 w-2 rounded-full bg-[#16A34A] shrink-0" />}
                            {n.title}
                          </p>
                          <p className="text-[#646E88]">{n.body}</p>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="lg:hidden">{themeControls}</div>

              <NbButton size="sm" variant={rider.isOnline ? 'primary' : 'secondary'} onClick={() => void handleToggleOnline()}>
                {rider.isOnline ? '● Online' : 'Offline'}
              </NbButton>

              <NbButton size="sm" variant="secondary" aria-label="Refresh deliveries" onClick={() => void refreshQueue()}>
                <RefreshCw className="h-3.5 w-3.5" />
              </NbButton>
            </div>
          </header>

          {actionNotice && (
            <div
              role="status"
              className={`rounded-2xl border px-4 py-3 text-xs font-bold ${
                actionNotice.type === 'error'
                  ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                  : 'border-[#BBF7D0] bg-[#F0FDF4] text-[#15803D]'
              }`}
            >
              {actionNotice.text}
            </div>
          )}

          {activeTab === 'home' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('assigned')}
                  className="text-left rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs hover:border-[#4B3ED4] cursor-pointer"
                >
                  <p className="text-[11px] font-bold text-[#646E88]">Assigned Pickup</p>
                  <p className="font-display text-2xl font-black text-[#141D38] mt-1">{assignedAwaitingPickup.length}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('active')}
                  className="text-left rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs hover:border-[#4B3ED4] cursor-pointer"
                >
                  <p className="text-[11px] font-bold text-[#646E88]">Out for Delivery</p>
                  <p className="font-display text-2xl font-black text-[#4B3ED4] mt-1">{outForDeliveryList.length}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('history')}
                  className="text-left rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs hover:border-[#4B3ED4] cursor-pointer"
                >
                  <p className="text-[11px] font-bold text-[#646E88]">Completed</p>
                  <p className="font-display text-2xl font-black text-[#15803D] mt-1">{earnings.completedCount}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('cod')}
                  className="text-left rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs hover:border-[#4B3ED4] cursor-pointer"
                >
                  <p className="text-[11px] font-bold text-[#646E88]">COD Today</p>
                  <p className="font-display text-2xl font-black text-[#141D38] mt-1">{formatInrPaise(codTodayTotalPaise)}</p>
                  <p className="text-[10px] font-semibold text-[#646E88] mt-0.5">
                    Pending: {formatInrPaise(codPendingTotalPaise)} · Total: {formatInrPaise(codCollectedTotalPaise)}
                  </p>
                </button>
              </div>

              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-black text-[#141D38]">Active Delivery Queue ({activeRuns.length})</h2>
                <button type="button" onClick={() => setActiveTab('assigned')} className="text-xs font-extrabold text-[#4B3ED4] hover:underline cursor-pointer">
                  View all →
                </button>
              </div>

              {activeRuns.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-8 text-center text-xs text-[#646E88] shadow-xs space-y-1.5">
                  <p className="font-bold text-sm text-[#141D38]">No active deliveries assigned right now.</p>
                  <p>Stay <strong>Online</strong> — Admin assignments for {rider.assignedHostelCode} appear here automatically.</p>
                </div>
              ) : (
                <div className="space-y-3">{activeRuns.map(renderDeliveryCard)}</div>
              )}
            </div>
          )}

          {activeTab === 'assigned' && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-black text-[#141D38]">Assigned — Awaiting Pickup ({assignedAwaitingPickup.length})</h2>
              {assignedAwaitingPickup.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-8 text-center text-xs text-[#646E88] shadow-xs">
                  No orders awaiting hub pickup right now.
                </div>
              ) : (
                assignedAwaitingPickup.map(renderDeliveryCard)
              )}
            </div>
          )}

          {activeTab === 'active' && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-black text-[#141D38]">Active Deliveries ({outForDeliveryList.length})</h2>
              {outForDeliveryList.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-8 text-center text-xs text-[#646E88] shadow-xs">
                  No deliveries currently out on hostel runs.
                </div>
              ) : (
                outForDeliveryList.map(renderDeliveryCard)
              )}
            </div>
          )}

          {activeTab === 'cod' && (
            <div className="space-y-4">
              <h2 className="font-display text-lg font-black text-[#141D38]">Pay on Delivery (COD) Ledger</h2>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-bold text-[#646E88]">Collected Today</p>
                  <p className="font-display text-2xl font-black text-[#15803D] mt-1">{formatInrPaise(codTodayTotalPaise)}</p>
                  <p className="text-[11px] text-[#646E88]">IST daily cycle</p>
                </div>
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-bold text-[#646E88]">Total COD Collected</p>
                  <p className="font-display text-2xl font-black text-[#141D38] mt-1">{formatInrPaise(codCollectedTotalPaise)}</p>
                  <p className="text-[11px] text-[#646E88]">{codCollectedTasks.length} verified order(s)</p>
                </div>
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-bold text-[#646E88]">Pending Collection</p>
                  <p className="font-display text-2xl font-black text-[#92400E] mt-1">{formatInrPaise(codPendingTotalPaise)}</p>
                  <p className="text-[11px] text-[#646E88]">{codPendingTasks.length} open COD order(s)</p>
                </div>
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs">
                  <p className="text-[11px] font-bold text-[#646E88]">Runner Delivery Payout</p>
                  <p className="font-display text-2xl font-black text-[#4B3ED4] mt-1">{formatInrPaise(earnings.totalEarningsPaise)}</p>
                  <p className="text-[11px] text-[#646E88]">{earnings.completedCount} completed run(s)</p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs space-y-2.5 text-xs">
                <h3 className="font-display text-sm font-black text-[#141D38]">
                  Pending Collection ({codPendingTasks.length})
                </h3>
                {codPendingTasks.length === 0 ? (
                  <p className="text-[#646E88] py-2">No pending room cash collections right now.</p>
                ) : (
                  <div className="divide-y divide-[#F3F4F6]">
                    {codPendingTasks.map((t) => {
                      const addr = parseAddress(t.customerNote);
                      return (
                        <div key={t.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-extrabold text-[#141D38]">
                              #{t.orderNumber} · {formatHostelRoomAddress({ hostelCode: t.hostelCode, blockCode: addr.block, roomNumber: addr.room })}
                            </p>
                            <p className="text-[#646E88]">{t.customerName} · Collect {formatInrPaise(t.totalPayablePaise)}</p>
                          </div>
                          <NbButton size="sm" variant="secondary" onClick={() => setDetailTask(t)}>
                            Open Order →
                          </NbButton>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-[#E2E5F0] bg-white overflow-x-auto shadow-xs text-xs">
                <div className="px-4 py-3 border-b border-[#E2E5F0] flex items-center justify-between">
                  <h3 className="font-display text-sm font-black text-[#141D38]">
                    Verified Collection History ({codCollectedTasks.length})
                  </h3>
                </div>
                <table className="w-full text-left">
                  <thead className="border-b border-[#E2E5F0] bg-[#F8F9FC]">
                    <tr>
                      <th className="p-3">Order #</th>
                      <th className="p-3">Customer &amp; Room</th>
                      <th className="p-3">Collected</th>
                      <th className="p-3">Recorded At</th>
                      <th className="p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3F4F6]">
                    {codCollectedTasks.length === 0 ? (
                      <tr><td colSpan={5} className="p-6 text-center text-[#646E88]">No verified COD collections yet.</td></tr>
                    ) : (
                      codCollectedTasks.map((t) => {
                        const addr = parseAddress(t.customerNote);
                        return (
                          <tr key={t.id}>
                            <td className="p-3">
                              <button
                                type="button"
                                onClick={() => setDetailTask(t)}
                                className="font-mono font-bold text-[#4B3ED4] hover:underline cursor-pointer"
                              >
                                #{t.orderNumber}
                              </button>
                            </td>
                            <td className="p-3">{t.customerName} · {t.hostelCode} {addr.block}-{addr.room}</td>
                            <td className="p-3 font-black">{formatInrPaise(t.totalPayablePaise)}</td>
                            <td className="p-3 text-[#646E88]">{formatIst(t.deliveredAt ?? t.assignedAt)}</td>
                            <td className="p-3">
                              <span className="rounded px-2 py-0.5 text-[10px] font-extrabold bg-[#DCFCE7] text-[#15803D]">
                                VERIFIED
                              </span>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-3">
              <h2 className="font-display text-lg font-black text-[#141D38]">Delivery History ({completedHistory.length})</h2>
              {completedHistory.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E5F0] bg-white p-8 text-center text-xs text-[#646E88] shadow-xs">
                  No completed or closed deliveries yet.
                </div>
              ) : (
                completedHistory.map(renderDeliveryCard)
              )}
            </div>
          )}

          {activeTab === 'profile' && (
            <div className="space-y-4 text-xs">
              <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-4 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="font-display text-xl font-black text-[#141D38]">{rider.displayName}</h2>
                      <span className="rounded-md bg-[#EEEDFC] px-2 py-0.5 text-[10px] font-black text-[#4B3ED4]">
                        {staffCode}
                      </span>
                    </div>
                    <p className="text-[#646E88] mt-0.5">
                      {rider.phone || 'Verified Rider'} · {rider.vehicleType} · DELIVERY_STAFF
                    </p>
                  </div>
                  <NbButton size="sm" variant="danger" onClick={handleSignOut}>
                    <LogOut className="h-3.5 w-3.5" /> Sign Out
                  </NbButton>
                </div>

                <div className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-extrabold text-[#141D38]">
                      Staff Code: {staffCode} · Assigned Hostel: {rider.assignedHostelCode}
                    </p>
                    <p className="text-[#646E88]">Toggle availability when starting or ending your hostel shift.</p>
                  </div>
                  <NbButton variant={rider.isOnline ? 'primary' : 'secondary'} onClick={() => void handleToggleOnline()}>
                    {rider.isOnline ? 'ONLINE (Tap to Go Offline)' : 'OFFLINE (Tap to Go Online)'}
                  </NbButton>
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-black text-[#141D38]">Delivery Performance Metrics</h3>
                    <NbButton size="sm" variant="secondary" onClick={() => void refreshQueue()}>
                      <RefreshCw className="h-3.5 w-3.5" /> Sync
                    </NbButton>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-[#E2E5F0] p-3">
                      <p className="text-[#646E88] font-bold">Active Orders</p>
                      <p className="font-display text-lg font-black text-[#4B3ED4]">{activeRuns.length}</p>
                    </div>
                    <div className="rounded-xl border border-[#E2E5F0] p-3">
                      <p className="text-[#646E88] font-bold">Completed Runs</p>
                      <p className="font-display text-lg font-black text-[#15803D]">{earnings.completedCount}</p>
                    </div>
                    <div className="rounded-xl border border-[#E2E5F0] p-3">
                      <p className="text-[#646E88] font-bold">COD Today</p>
                      <p className="font-display text-lg font-black text-[#141D38]">{formatInrPaise(codTodayTotalPaise)}</p>
                    </div>
                    <div className="rounded-xl border border-[#E2E5F0] p-3">
                      <p className="text-[#646E88] font-bold">Runner Earnings</p>
                      <p className="font-display text-lg font-black text-[#4B3ED4]">{formatInrPaise(earnings.totalEarningsPaise)}</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t border-[#F3F4F6]">
                  <p className="font-display text-sm font-black text-[#141D38]">Appearance &amp; Theme</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {([
                      { id: 'light', title: 'Light Mode', desc: 'Crisp high-contrast day canvas', icon: <Sun className="h-4 w-4" /> },
                      { id: 'dark', title: 'Dark Mode', desc: 'Night-shift eye comfort', icon: <Moon className="h-4 w-4" /> },
                      { id: 'system', title: 'System Default', desc: 'Match device display setting', icon: <Monitor className="h-4 w-4" /> },
                    ] as const).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateTheme(opt.id)}
                        className={`text-left rounded-xl border p-3 cursor-pointer transition-colors ${
                          theme === opt.id ? 'border-[#4B3ED4] bg-[#EEEDFC]/40' : 'border-[#E2E5F0] hover:bg-[#F8F9FC]'
                        }`}
                      >
                        <div className="flex items-center gap-2 font-extrabold text-[#141D38]">
                          {opt.icon}
                          <span>{opt.title}</span>
                        </div>
                        <p className="text-[11px] text-[#646E88] mt-1">{opt.desc}</p>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>

      <nav
        aria-label="Mobile rider tabs"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[#E2E5F0] bg-white px-1 py-1.5 flex items-center justify-around text-[10px] font-bold"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className={`relative flex flex-col items-center gap-0.5 rounded-xl px-2 py-1 cursor-pointer ${
              activeTab === item.id ? 'text-[#4B3ED4]' : 'text-[#646E88]'
            }`}
          >
            {item.icon}
            <span>{item.label}</span>
            {typeof item.badge === 'number' && item.badge > 0 && (
              <span className="absolute -top-0.5 right-0 rounded-full bg-[#4B3ED4] px-1.5 text-[9px] font-black text-white">
                {item.badge}
              </span>
            )}
          </button>
        ))}
      </nav>

      {detailTask && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Delivery details #${detailTask.orderNumber}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 overflow-y-auto"
        >
          <div className="w-full max-w-lg rounded-3xl border border-[#E2E5F0] bg-white p-5 sm:p-6 space-y-4 shadow-xl text-xs max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b border-[#E2E5F0] pb-3 gap-2">
              <div>
                <span className="rounded-md bg-[#EEEDFC] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#4B3ED4]">
                  {detailTask.deliveryStatus}
                </span>
                <h3 className="font-display text-xl font-black text-[#141D38] mt-1">Order #{detailTask.orderNumber}</h3>
                <p className="text-[11px] text-[#646E88]">
                  Placed {formatIst(detailTask.createdAt ?? detailTask.assignedAt)}
                  {detailTask.deliveredAt ? ` · Delivered ${formatIst(detailTask.deliveredAt)}` : ''}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close delivery details"
                onClick={() => setDetailTask(null)}
                className="rounded-lg p-1.5 hover:bg-[#F4F5FA] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <p className="font-extrabold text-[#141D38]">
                  {formatHostelRoomAddress({
                    hostelCode: detailTask.hostelCode,
                    blockCode: parseAddress(detailTask.customerNote).block,
                    roomNumber: parseAddress(detailTask.customerNote).room,
                  })}
                </p>
                {detailTask.customerPhone && (
                  <a
                    href={`tel:${detailTask.customerPhone}`}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#15803D] px-3 py-1 text-[11px] font-extrabold text-white"
                  >
                    <Phone className="h-3 w-3" /> Call Resident
                  </a>
                )}
              </div>
              <p className="text-[#475069]">Resident: <strong>{detailTask.customerName}</strong></p>
              <p className="text-[#646E88]">{detailTask.handoverInstructions}</p>
              {detailTask.assignmentNote && <p className="text-[#4B3ED4] font-bold">Dispatch Note: {detailTask.assignmentNote}</p>}
            </div>

            <div
              className={`rounded-2xl border p-3.5 flex items-center justify-between ${
                detailTask.paymentStatus === 'CAPTURED'
                  ? 'border-[#BBF7D0] bg-[#F0FDF4]'
                  : 'border-[#FDE68A] bg-[#FFFBEB]'
              }`}
            >
              <div>
                <p className="font-extrabold text-[#141D38]">
                  Payment Method: {parseAddress(detailTask.customerNote).payMethod === 'UPI' ? 'Paid Online (UPI)' : 'Pay on Delivery (COD)'}
                </p>
                <p className="text-[11px] text-[#646E88]">
                  {detailTask.paymentStatus === 'CAPTURED'
                    ? `Verified & Collected (${formatInrPaise(detailTask.totalPayablePaise)})`
                    : `Collect ${formatInrPaise(detailTask.totalPayablePaise)} at room handover`}
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-[10px] font-black ${
                  detailTask.paymentStatus === 'CAPTURED' ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEF3C7] text-[#92400E]'
                }`}
              >
                {detailTask.paymentStatus === 'CAPTURED' ? 'VERIFIED' : 'PENDING'}
              </span>
            </div>

            <div className="space-y-1.5">
              <p className="font-extrabold text-[#141D38]">Items ({detailTask.items.length})</p>
              <div className="divide-y divide-[#F3F4F6] rounded-xl border border-[#E2E5F0]">
                {detailTask.items.map((it, idx) => (
                  <div key={`${it.title}-${idx}`} className="px-3 py-2 flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-[#141D38]"><strong>{it.quantity}×</strong> {it.title}</span>
                      <span className="ml-2 text-[10px] text-[#646E88]">
                        ({it.fulfillmentSource === 'CANTEEN_FRESH' ? 'Canteen' : 'Pantry'})
                      </span>
                    </div>
                    {typeof it.lineTotalPaise === 'number' && (
                      <span className="font-bold text-[#141D38]">{formatInrPaise(it.lineTotalPaise)}</span>
                    )}
                  </div>
                ))}
              </div>
              <div className="space-y-1 pt-2 text-[11px] text-[#646E88]">
                {typeof detailTask.subtotalPaise === 'number' && (
                  <div className="flex justify-between">
                    <span>Items Subtotal</span>
                    <span>{formatInrPaise(detailTask.subtotalPaise)}</span>
                  </div>
                )}
                {typeof detailTask.deliveryFeePaise === 'number' && (
                  <div className="flex justify-between">
                    <span>Delivery &amp; Handling</span>
                    <span>{formatInrPaise(detailTask.deliveryFeePaise)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-1 border-t border-[#E2E5F0] font-black text-sm text-[#141D38]">
                  <span>Total Payable ({parseAddress(detailTask.customerNote).payMethod})</span>
                  <span>{formatInrPaise(detailTask.totalPayablePaise)}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <p className="font-extrabold text-[#141D38]">Status History</p>
              <div className="space-y-2 border-l-2 border-[#C7C3F6] pl-3">
                {(detailTask.events && detailTask.events.length > 0
                  ? detailTask.events
                  : [{ eventType: detailTask.deliveryStatus, notes: detailTask.assignmentNote || 'Delivery update recorded', createdAt: detailTask.assignedAt ?? '' }]
                ).map((ev, i) => (
                  <div key={`${ev.eventType}-${i}`} className="space-y-0.5">
                    <p className="font-bold text-[#141D38]">{ev.eventType.replace(/_/g, ' ')}</p>
                    {ev.notes && <p className="text-[#646E88]">{ev.notes}</p>}
                    {ev.createdAt && <p className="text-[10px] text-[#646E88]">{formatIst(ev.createdAt)}</p>}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-[#E2E5F0]">
              <NbButton size="sm" variant="secondary" onClick={() => setDetailTask(null)}>Close</NbButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
