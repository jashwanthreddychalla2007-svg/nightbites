'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MapPin,
  Monitor,
  Moon,
  PackageCheck,
  RefreshCw,
  ShieldCheck,
  Sun,
  Truck,
  User,
} from 'lucide-react';
import { NightbiteApiClient } from '@nightbite/api-client';
import { formatInrPaise } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';

type RiderThemeMode = 'light' | 'dark' | 'system';

interface RiderProfile {
  id: string;
  displayName: string;
  phone: string;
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
  riderPayoutPaise: number;
  customerNote: string | null;
  hostelCode: string;
  hostelName: string;
  handoverLabel: string;
  handoverInstructions: string;
  assignedAt: string | null;
  deliveredAt: string | null;
  customerName: string;
  assignmentNote: string;
  items: Array<{ title: string; quantity: number; fulfillmentSource: string }>;
}

function parseAddress(note: string | null): { block: string; room: string; payMethod: 'COD' | 'UPI' } {
  const txt = note ?? '';
  const blk = txt.match(/Block\s+([A-Za-z0-9-]+)/i)?.[1]?.trim() ?? 'A';
  const rm = txt.match(/Room\s+([^·|]+)/i)?.[1]?.trim() ?? 'Gate';
  const pay: 'COD' | 'UPI' = txt.match(/Pay:\s*UPI/i) ? 'UPI' : 'COD';
  return { block: blk, room: rm, payMethod: pay };
}

export default function RiderPortalPage() {
  const apiBaseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';

  const [theme, setTheme] = useState<RiderThemeMode>('light');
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
        if (parsed.token && parsed.rider) {
          setToken(parsed.token);
          setRider(parsed.rider);
        }
      }
    } catch { /* ignore */ }
  }, []);

  const refreshQueue = useCallback(async () => {
    if (!token) return;
    try {
      const res = await apiClient.getRiderPortal();
      setRider(res.rider);
      setDeliveries(res.deliveries);
      setEarnings(res.earnings);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sync rider queue';
      if (/Authentication is required|expired|Invalid token/i.test(msg)) {
        setToken('');
        setRider(null);
        try { sessionStorage.removeItem('nb_rider_session_v1'); } catch { /* ignore */ }
      }
    }
  }, [apiClient, token]);

  useEffect(() => {
    if (!token) return;
    void refreshQueue();
    const timer = setInterval(() => {
      void refreshQueue();
    }, 12000);
    return () => clearInterval(timer);
  }, [token, refreshQueue]);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || authBusy) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      const res = await apiClient.riderLogin(identifier.trim());
      setToken(res.accessToken);
      setRider(res.rider);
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
      setActionNotice({ type: 'success', text: `You are now ${nextOnline ? 'ONLINE' : 'OFFLINE'} for hostel runs.` });
    } catch (err) {
      setRider({ ...rider, isOnline: !nextOnline });
      setActionNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to update availability.' });
    }
  };

  const handleSignOut = () => {
    setToken('');
    setRider(null);
    setDeliveries([]);
    setActionNotice(null);
    try { sessionStorage.removeItem('nb_rider_session_v1'); } catch { /* ignore */ }
  };

  const themeControls = (
    <div
      role="group"
      aria-label="Theme preference"
      className="inline-flex items-center gap-1 rounded-full border border-[#E2E5F0] bg-white p-1 shadow-xs"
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
          onClick={() => {
            setTheme(item.id);
            try { localStorage.setItem('nb_rider_theme_v1', item.id); } catch { /* ignore */ }
          }}
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-extrabold cursor-pointer transition-colors ${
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
                  Phone Number / Rider Name *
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
                    placeholder="e.g. +9198XXXXXXXX or runner name"
                    className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] pl-10 pr-3 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="rider-pin" className="block text-xs font-bold mb-1">
                  Shift PIN / Verification Code (Optional)
                </label>
                <div className="relative">
                  <Lock className="h-4 w-4 text-[#646E88] absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="rider-pin"
                    type={showPin ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={pinCode}
                    onChange={(e) => setPinCode(e.target.value)}
                    placeholder="Enter PIN if assigned"
                    className="w-full rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] pl-10 pr-10 py-2.5 text-sm"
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

  const activeQueue = deliveries.filter((d) => d.deliveryStatus !== 'DELIVERED' && d.deliveryStatus !== 'FAILED');
  const completedQueue = deliveries.filter((d) => d.deliveryStatus === 'DELIVERED');

  return (
    <div className={`min-h-screen transition-colors ${isDarkUi ? 'nb-rider-dark' : ''}`}>
      <main className="mx-auto max-w-lg px-4 py-5 space-y-5 pb-14">
        <header className="rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <img src="/images/brand/nightbite-logo-compact.svg" alt="Nightbite" className="h-9 w-9 object-contain" />
              <div>
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#4B3ED4]">
                  RIDER PORTAL · {rider.assignedHostelCode}
                </p>
                <h1 className="font-display text-lg font-black text-[#141D38]">{rider.displayName}</h1>
              </div>
            </div>
            <div className="flex items-center gap-1.5">
              {themeControls}
              <button
                type="button"
                aria-label="Sign out"
                onClick={handleSignOut}
                className="rounded-xl border border-[#E2E5F0] p-2 text-[#646E88] hover:text-[#DC2626] cursor-pointer"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#F3F4F6] text-xs">
            <span className="font-bold text-[#646E88]">
              {rider.vehicleType} {rider.phone ? `· ${rider.phone}` : ''}
            </span>
            <div className="flex items-center gap-2">
              <NbButton size="sm" variant="secondary" onClick={() => void refreshQueue()}>
                <RefreshCw className="h-3.5 w-3.5" /> Sync
              </NbButton>
              <NbButton size="sm" variant={rider.isOnline ? 'primary' : 'secondary'} onClick={() => void handleToggleOnline()}>
                {rider.isOnline ? '● Online' : 'Offline'}
              </NbButton>
            </div>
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

        <section className="grid grid-cols-3 gap-3">
          <div className="rounded-2xl border border-[#E2E5F0] bg-white p-3.5 shadow-xs">
            <p className="text-[10px] font-bold uppercase text-[#646E88]">Active Runs</p>
            <p className="font-display text-xl font-black text-[#141D38] mt-0.5">{activeQueue.length}</p>
          </div>
          <div className="rounded-2xl border border-[#E2E5F0] bg-white p-3.5 shadow-xs">
            <p className="text-[10px] font-bold uppercase text-[#646E88]">Completed</p>
            <p className="font-display text-xl font-black text-[#15803D] mt-0.5">{earnings.completedCount}</p>
          </div>
          <div className="rounded-2xl border border-[#E2E5F0] bg-white p-3.5 shadow-xs">
            <p className="text-[10px] font-bold uppercase text-[#646E88]">Earnings</p>
            <p className="font-display text-xl font-black text-[#4B3ED4] mt-0.5">{formatInrPaise(earnings.totalEarningsPaise)}</p>
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-base font-black text-[#141D38] flex items-center gap-2">
            <Truck className="h-4 w-4 text-[#4B3ED4]" /> Assigned Hostel Deliveries
          </h2>

          {activeQueue.length === 0 ? (
            <div className="rounded-2xl border border-[#E2E5F0] bg-white p-8 text-center text-xs text-[#646E88] shadow-xs space-y-2">
              <p className="font-bold text-sm text-[#141D38]">No active deliveries assigned right now.</p>
              <p>Keep your status <strong>Online</strong>. When Admin assigns an order, it appears here automatically.</p>
            </div>
          ) : (
            activeQueue.map((task) => {
              const addr = parseAddress(task.customerNote);
              const isCodPending = addr.payMethod === 'COD' && task.paymentStatus !== 'CAPTURED';
              const codChecked = codCollectedDrafts[task.id] ?? isCodPending;

              return (
                <article key={task.id} className="rounded-2xl border border-[#E2E5F0] bg-white p-4 space-y-3 text-xs shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-display text-base font-black text-[#141D38]">#{task.orderNumber}</span>
                      <span className="ml-2 rounded-md bg-[#EEEDFC] px-2 py-0.5 text-[10px] font-extrabold text-[#4B3ED4]">
                        {task.deliveryStatus}
                      </span>
                    </div>
                    <span
                      className={`rounded-md px-2 py-0.5 text-[10px] font-extrabold ${
                        isCodPending ? 'bg-[#FEF3C7] text-[#92400E]' : 'bg-[#DCFCE7] text-[#15803D]'
                      }`}
                    >
                      {isCodPending ? `Collect Cash: ${formatInrPaise(task.totalPayablePaise)}` : 'Paid Online'}
                    </span>
                  </div>

                  <div className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-3 space-y-1">
                    <p className="font-extrabold text-[#141D38] flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5 text-[#4B3ED4]" />
                      {task.hostelCode} · Block {addr.block} · Room {addr.room}
                    </p>
                    <p className="text-[#475069]">Resident: <strong>{task.customerName}</strong></p>
                    <p className="text-[#646E88]">{task.handoverLabel}</p>
                    {task.assignmentNote && (
                      <p className="text-[#4B3ED4] font-bold">Dispatch Note: {task.assignmentNote}</p>
                    )}
                  </div>

                  {task.items.length > 0 && (
                    <div className="text-[#475069]">
                      <strong className="text-[#141D38]">Items: </strong>
                      {task.items.map((i) => `${i.quantity}× ${i.title}`).join(', ')}
                    </div>
                  )}

                  {(task.deliveryStatus === 'ASSIGNED' || task.deliveryStatus === 'PICKING_UP') && (
                    <NbButton
                      className="w-full"
                      onClick={async () => {
                        try {
                          await apiClient.riderConfirmPickup(task.id);
                          setActionNotice({ type: 'success', text: `Picked up #${task.orderNumber} — out for delivery!` });
                          void refreshQueue();
                        } catch (err) {
                          setActionNotice({ type: 'error', text: err instanceof Error ? err.message : 'Pickup failed.' });
                        }
                      }}
                    >
                      <PackageCheck className="h-4 w-4 text-[#F9BA3E]" /> Acknowledge &amp; Confirm Pickup
                    </NbButton>
                  )}

                  {(task.deliveryStatus === 'OUT_FOR_DELIVERY' || task.deliveryStatus === 'ARRIVED_AT_HANDOVER') && (
                    <div className="space-y-3 pt-2 border-t border-[#F3F4F6]">
                      <form
                        onSubmit={async (e) => {
                          e.preventDefault();
                          const otp = (otpDrafts[task.id] ?? '').trim();
                          try {
                            await apiClient.riderCompleteDelivery(task.id, { otp, collectCod: codChecked });
                            setActionNotice({ type: 'success', text: `#${task.orderNumber} delivered cleanly!` });
                            void refreshQueue();
                          } catch (err) {
                            setActionNotice({ type: 'error', text: err instanceof Error ? err.message : 'OTP verification failed.' });
                          }
                        }}
                        className="space-y-2.5"
                      >
                        <label htmlFor={`otp-${task.id}`} className="block font-extrabold text-[#141D38]">
                          Enter Customer 6-Digit Handover OTP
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
                        <NbButton type="submit" variant="accent" className="w-full">
                          <CheckCircle2 className="h-4 w-4" /> Verify OTP &amp; Complete Handover
                        </NbButton>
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
                          onClick={async () => {
                            try {
                              await apiClient.riderReportFailure(task.id, failDrafts[task.id] || 'Customer unreachable');
                              setActionNotice({ type: 'success', text: `Reported issue for #${task.orderNumber}.` });
                              void refreshQueue();
                            } catch (err) {
                              setActionNotice({ type: 'error', text: err instanceof Error ? err.message : 'Failed to submit report.' });
                            }
                          }}
                        >
                          Report Failed
                        </NbButton>
                      </div>
                    </div>
                  )}
                </article>
              );
            })
          )}
        </section>

        {completedQueue.length > 0 && (
          <section className="space-y-2 pt-2">
            <h2 className="font-display text-sm font-black text-[#646E88] uppercase tracking-wider">
              Completed Runs ({completedQueue.length})
            </h2>
            <div className="space-y-2">
              {completedQueue.map((c) => (
                <div key={c.id} className="rounded-xl border border-[#E2E5F0] bg-white px-4 py-3 flex items-center justify-between text-xs shadow-xs">
                  <div>
                    <p className="font-extrabold text-[#141D38]">#{c.orderNumber} · {c.hostelCode}</p>
                    <p className="text-[11px] text-[#646E88]">PII Expired · Handover Verified</p>
                  </div>
                  <span className="font-black text-[#15803D]">+{formatInrPaise(c.riderPayoutPaise)}</span>
                </div>
              ))}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
