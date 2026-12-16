'use client';

import React, { Suspense, useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Building2, CheckCircle2, DoorClosed, Lock, RefreshCw, ShieldAlert, UserCheck } from 'lucide-react';
import { NightbiteApiClient } from '@nightbite/api-client';
import { formatHostelRoomAddress } from '@nightbite/localization';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    const jsonText = new TextDecoder().decode(bytes);
    return JSON.parse(jsonText) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function GoogleLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextParam = searchParams.get('next');
  const expiredParam = searchParams.get('expired') === '1';
  const nextPath = nextParam || '/';

  const { hostels, roomAddress, customerSession, isProfileComplete, sessionExpired, siteMedia, signInCustomer, signOutCustomer } = useStore();
  const activeHostels = hostels.filter((h) => h.isServiceable !== false);

  const [fullName, setFullName] = useState(customerSession.fullName || '');
  const [phoneNumber, setPhoneNumber] = useState(
    customerSession.phone ? customerSession.phone.replace(/^\+91/, '') : '',
  );
  const [googleEmail, setGoogleEmail] = useState(customerSession.email || '');
  const [verifiedAccessToken, setVerifiedAccessToken] = useState<string>('');
  const [oauthVerified, setOauthVerified] = useState(false);
  const [editingDetails, setEditingDetails] = useState(false);
  const [oauthError, setOauthError] = useState<string | null>(null);
  const [showDemoForm, setShowDemoForm] = useState(false);
  const [demoEmail, setDemoEmail] = useState('');
  const [demoPasscode, setDemoPasscode] = useState('');
  const [demoBusy, setDemoBusy] = useState(false);

  const [hostelId, setHostelId] = useState('');
  const selectedH = activeHostels.find((h) => h.hostelId === hostelId);
  const activeBlocks = (selectedH?.blocks ?? []).filter((b) => b.isActive);
  const [blockCode, setBlockCode] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [dropPreference, setDropPreference] = useState<'ROOM_DOOR' | 'CALL_ON_ARRIVAL' | 'BLOCK_LOBBY' | ''>('');

  useEffect(() => {
    if (customerSession.isSignedIn && !isProfileComplete && !oauthVerified) {
      setGoogleEmail((prev) => prev || customerSession.email || '');
      setFullName((prev) => prev || customerSession.fullName || '');
      if (customerSession.phone && !phoneNumber) {
        setPhoneNumber(customerSession.phone.replace(/^\+91/, ''));
      }
      setOauthVerified(true);
    }
  }, [customerSession.isSignedIn, customerSession.email, customerSession.fullName, customerSession.phone, isProfileComplete, oauthVerified, phoneNumber]);

  const rawGoogleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? '';
  const rawSupabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? '';
  const hasGoogleClientId = Boolean(rawGoogleClientId && !rawGoogleClientId.includes('REPLACE_WITH'));
  const hasSupabaseUrl = Boolean(rawSupabaseUrl && !rawSupabaseUrl.includes('YOUR_PROJECT_REF'));
  const isGoogleOAuthLinked = hasGoogleClientId || hasSupabaseUrl;

  const completeVerifiedGoogleLogin = useCallback(async (rawToken: string) => {
    const claims = decodeJwtPayload(rawToken);
    const emailClaim = claims && typeof claims.email === 'string' ? claims.email : '';
    const userMeta = claims?.user_metadata as Record<string, unknown> | undefined;
    const nameClaim =
      (claims && typeof claims.name === 'string' && claims.name) ||
      (typeof userMeta?.full_name === 'string' && userMeta.full_name) ||
      emailClaim.split('@')[0] ||
      'Google User';

    if (!emailClaim) {
      setOauthError('Google Sign-In did not return an email address. Please allow email access.');
      return;
    }

    setOauthError(null);
    setGoogleEmail(emailClaim);
    setFullName(nameClaim);
    const shouldPreserve =
      typeof window !== 'undefined' &&
      sessionStorage.getItem('nb_relogin_preserve') === '1' &&
      (!customerSession.email || customerSession.email.toLowerCase() === emailClaim.toLowerCase());
    if (shouldPreserve && roomAddress.hostelId && roomAddress.blockCode && roomAddress.roomNumber.trim()) {
      setHostelId(roomAddress.hostelId);
      setBlockCode(roomAddress.blockCode);
      setRoomNumber(roomAddress.roomNumber);
      setDropPreference(roomAddress.dropPreference || 'ROOM_DOOR');
      if (customerSession.phone) {
        setPhoneNumber(customerSession.phone.replace(/^\+91/, ''));
      }
    } else {
      setHostelId('');
      setBlockCode('');
      setRoomNumber('');
      setDropPreference('');
    }
    setOauthVerified(true);

    const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL;
    if (apiBase && !apiBase.includes('localhost:4000')) {
      try {
        const client = new NightbiteApiClient({ baseUrl: apiBase });
        const authRes = await client.verifyGoogleLogin(rawToken);
        if (authRes.accessToken) {
          setVerifiedAccessToken(authRes.accessToken);
        }
      } catch (err) {
        setOauthError(err instanceof Error ? err.message : 'Unable to verify Google login with server. Please try again.');
      }
    }
  }, [customerSession.email, customerSession.phone, roomAddress.blockCode, roomAddress.dropPreference, roomAddress.hostelId, roomAddress.roomNumber]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const queryErr = searchParams.get('error_description') || searchParams.get('error');
    const hashParams = window.location.hash ? new URLSearchParams(window.location.hash.slice(1)) : null;
    const hashErr = hashParams?.get('error_description') || hashParams?.get('error');

    if (queryErr || hashErr) {
      setOauthError(`Google Sign-In failed: ${decodeURIComponent(queryErr || hashErr || 'Access denied')}`);
      window.history.replaceState(null, '', window.location.pathname + (nextParam ? `?next=${encodeURIComponent(nextParam)}` : ''));
      return;
    }

    const token = hashParams?.get('id_token') || hashParams?.get('access_token');
    if (!token) return;

    window.history.replaceState(null, '', window.location.pathname + (nextParam ? `?next=${encodeURIComponent(nextParam)}` : ''));
    void completeVerifiedGoogleLogin(token);
  }, [completeVerifiedGoogleLogin, nextParam, searchParams]);

  const launchAccountChooserRedirect = () => {
    setOauthError(null);
    if (typeof window !== 'undefined') {
      sessionStorage.setItem('nb_post_login_next', nextPath);
    }

    if (hasGoogleClientId) {
      const redirectUri = `${window.location.origin}/login`;
      const nonce = crypto.randomUUID();
      const params = new URLSearchParams({
        client_id: rawGoogleClientId,
        redirect_uri: redirectUri,
        response_type: 'id_token',
        scope: 'openid email profile',
        nonce,
        prompt: 'select_account',
      });
      window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
      return;
    }

    if (hasSupabaseUrl) {
      const redirectTo = `${window.location.origin}/login${nextPath !== '/' ? `?next=${encodeURIComponent(nextPath)}` : ''}`;
      window.location.href = `${rawSupabaseUrl.replace(/\/$/, '')}/auth/v1/authorize?provider=google&prompt=select_account&redirect_to=${encodeURIComponent(redirectTo)}`;
    }
  };

  const handleSaveAddressAndFinish = (e: React.FormEvent) => {
    e.preventDefault();
    setOauthError(null);
    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setOauthError('Please enter your full name (at least 2 characters).');
      return;
    }
    const cleanDigits = phoneNumber.replace(/\D/g, '').slice(-10);
    if (!/^[6-9]\d{9}$/.test(cleanDigits)) {
      setOauthError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!selectedH || !blockCode || !roomNumber.trim() || !dropPreference) {
      setOauthError('Please choose your Hostel, Block, Room Number, and Drop Preference to continue.');
      return;
    }

    const roomPayload = {
      hostelId: selectedH.hostelId,
      hostelCode: selectedH.hostelCode,
      hostelName: selectedH.hostelName,
      blockCode,
      roomNumber: roomNumber.trim().toUpperCase(),
      dropPreference,
    };

    const storedNext = (typeof window !== 'undefined' && sessionStorage.getItem('nb_post_login_next')) || nextPath;
    if (typeof window !== 'undefined') {
      sessionStorage.removeItem('nb_post_login_next');
      sessionStorage.removeItem('nb_relogin_preserve');
    }

    setEditingDetails(false);
    signInCustomer(
      {
        provider: 'google',
        fullName: trimmedName,
        email: (googleEmail.trim() || customerSession.email || '').trim(),
        phone: `+91${cleanDigits}`,
        accessToken: verifiedAccessToken || customerSession.accessToken || undefined,
      },
      roomPayload,
    );
    router.push(storedNext);
  };

  if (customerSession.isSignedIn && isProfileComplete && !editingDetails && !sessionExpired && !expiredParam) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-3xl border border-[#E2E5F0] bg-white p-7 space-y-5 shadow-sm text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F0FDF4]">
            <UserCheck className="h-6 w-6 text-[#15803D]" />
          </div>
          <h1 className="font-display text-2xl font-black text-[#141D38]">Ready to Order</h1>
          <div className="text-xs text-[#475069] space-y-0.5">
            <p className="font-extrabold text-[#141D38] text-sm">{customerSession.fullName}</p>
            <p>{customerSession.phone} · {customerSession.email}</p>
          </div>
          <div className="rounded-2xl border border-[#E2E5F0] bg-[#F4F5FA] p-4 text-xs text-left space-y-1">
            <p className="font-bold text-[#646E88]">ACTIVE HOSTEL &amp; ROOM</p>
            <p className="font-black text-sm text-[#141D38]">
              {formatHostelRoomAddress({
                hostelCode: roomAddress.hostelCode,
                blockCode: roomAddress.blockCode,
                roomNumber: roomAddress.roomNumber,
                emptyRoomLabel: 'Room Pending',
              })}
            </p>
            <button
              type="button"
              onClick={() => {
                setFullName(customerSession.fullName || '');
                setPhoneNumber(customerSession.phone ? customerSession.phone.replace(/^\+91/, '') : '');
                setGoogleEmail(customerSession.email || '');
                setHostelId(roomAddress.hostelId || '');
                setBlockCode(roomAddress.blockCode || '');
                setRoomNumber(roomAddress.roomNumber || '');
                setDropPreference(roomAddress.dropPreference || 'ROOM_DOOR');
                setOauthVerified(true);
                setEditingDetails(true);
              }}
              className="text-[#4B3ED4] font-bold hover:underline inline-block pt-1 cursor-pointer"
            >
              Update Name, Number or Hostel Details →
            </button>
          </div>
          <div className="flex flex-col gap-2">
            <Link href="/"><NbButton size="lg" className="w-full">Open {roomAddress.hostelCode} Ordering Store →</NbButton></Link>
            {isGoogleOAuthLinked && (
              <NbButton
                size="sm"
                variant="secondary"
                onClick={() => {
                  signOutCustomer();
                  launchAccountChooserRedirect();
                }}
              >
                <RefreshCw className="h-3.5 w-3.5" /> Switch Google Account
              </NbButton>
            )}
            <NbButton
              size="sm"
              variant="secondary"
              onClick={() => {
                setOauthVerified(false);
                setEditingDetails(false);
                setVerifiedAccessToken('');
                setPhoneNumber('');
                setHostelId('');
                setBlockCode('');
                setRoomNumber('');
                setDropPreference('');
                signOutCustomer();
              }}
            >
              Sign Out
            </NbButton>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="rounded-3xl border border-[#E2E5F0] bg-white p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="text-center space-y-2">
          <img src={siteMedia.horizontalLogoUrl} alt="Nightbite" className="mx-auto h-12 w-auto object-contain" />
          <span className="inline-flex items-center gap-1 rounded-full bg-[#EEEDFC] border border-[#C7C3F6] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4B3ED4]">
            <Lock className="h-3 w-3" /> GOOGLE LOGIN REQUIRED TO PLACE ORDERS
          </span>
          <h1 className="font-display text-2xl font-black tracking-tight text-[#141D38] pt-1">
            {oauthVerified ? 'Enter Your Details & Hostel' : 'Sign In to Order'}
          </h1>
          <p className="text-xs font-semibold text-[#646E88]">
            {oauthVerified
              ? 'Enter your name, mobile number, and hostel details to open your hostel ordering storefront.'
              : 'Login is required first. Then enter your name, mobile number, and hostel room details.'}
          </p>
        </div>

        {(expiredParam || sessionExpired) && !oauthVerified && (
          <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-[#FDE68A] bg-[#FEFCE8] p-3.5 text-xs font-bold text-[#92400E]">
            <RefreshCw className="h-4 w-4 shrink-0 mt-0.5 text-[#B45309]" />
            <div className="space-y-1">
              <p className="font-extrabold text-[#B45309]">Session Expired — Re-login Required</p>
              <p>Your previous session expired. Sign in again to continue — your cart and hostel room details are saved.</p>
            </div>
          </div>
        )}

        {oauthError && (
          <div role="alert" className="flex items-start gap-2.5 rounded-2xl border border-[#FECACA] bg-[#FEF2F2] p-3.5 text-xs font-bold text-[#DC2626]">
            <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{oauthError}</span>
          </div>
        )}
        {!oauthVerified ? (
          <div className="space-y-4">
            {!isGoogleOAuthLinked ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!fullName.trim() || !googleEmail.trim()) return;
                  setOauthVerified(true);
                }}
                className="space-y-3 rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 text-sm"
              >
                <p className="text-xs font-extrabold text-[#141D38]">GOOGLE ACCOUNT DETAILS</p>
                <div>
                  <label htmlFor="g-name" className="block text-xs font-bold text-[#141D38] mb-1">Full Name *</label>
                  <input id="g-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Aarav Sharma" className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2.5 text-sm" />
                </div>
                <div>
                  <label htmlFor="g-email" className="block text-xs font-bold text-[#141D38] mb-1">Google Email (@gmail.com) *</label>
                  <input id="g-email" type="email" required value={googleEmail} onChange={(e) => setGoogleEmail(e.target.value)} placeholder="student@gmail.com" className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2.5 text-sm" />
                </div>
                <NbButton type="submit" size="lg" className="w-full">
                  Continue with Google
                </NbButton>
              </form>
            ) : (
              <div className="space-y-3 flex flex-col items-center">
                <NbButton type="button" size="lg" className="w-full" onClick={launchAccountChooserRedirect}>
                  <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
                  </svg>
                  Continue with Google
                </NbButton>

                <button
                  type="button"
                  onClick={() => {
                    setShowDemoForm((v) => !v);
                    setOauthError(null);
                  }}
                  className="text-xs font-bold text-[#646E88] hover:text-[#4B3ED4] cursor-pointer pt-1"
                >
                  {showDemoForm ? 'Hide QA / Demo Customer Sign-In' : 'QA / Store Reviewer Demo Sign-In →'}
                </button>

                {showDemoForm && (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      if (!demoEmail.trim() || !demoPasscode.trim() || demoBusy) return;
                      const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL ?? 'http://localhost:4000/api/v1';
                      setDemoBusy(true);
                      setOauthError(null);
                      try {
                        const client = new NightbiteApiClient({ baseUrl: apiBase });
                        const res = await client.demoCustomerLogin({
                          email: demoEmail.trim(),
                          passcode: demoPasscode.trim(),
                        });
                        setGoogleEmail(res.user.email);
                        setFullName(res.user.fullName);
                        setVerifiedAccessToken(res.accessToken);
                        const shouldPreserve =
                          typeof window !== 'undefined' &&
                          sessionStorage.getItem('nb_relogin_preserve') === '1' &&
                          (!customerSession.email || customerSession.email.toLowerCase() === res.user.email.toLowerCase());
                        if (shouldPreserve && roomAddress.hostelId && roomAddress.blockCode && roomAddress.roomNumber.trim()) {
                          setHostelId(roomAddress.hostelId);
                          setBlockCode(roomAddress.blockCode);
                          setRoomNumber(roomAddress.roomNumber);
                          setDropPreference(roomAddress.dropPreference || 'ROOM_DOOR');
                          if (customerSession.phone) setPhoneNumber(customerSession.phone.replace(/^\+91/, ''));
                        } else {
                          setHostelId('');
                          setBlockCode('');
                          setRoomNumber('');
                          setDropPreference('');
                        }
                        setOauthVerified(true);
                      } catch (err) {
                        setOauthError(err instanceof Error ? err.message : 'Demo customer sign-in failed.');
                      } finally {
                        setDemoBusy(false);
                      }
                    }}
                    className="w-full space-y-3 rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 text-left text-xs"
                  >
                    <p className="font-extrabold text-[#141D38]">QA / DEMO CUSTOMER ACCESS</p>
                    <div>
                      <label htmlFor="demo-cust-email" className="block font-bold mb-1">Demo Customer Email *</label>
                      <input
                        id="demo-cust-email"
                        type="email"
                        required
                        value={demoEmail}
                        onChange={(e) => setDemoEmail(e.target.value)}
                        placeholder="demo-customer@nightbite.in"
                        className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2 text-sm text-[#141D38]"
                      />
                    </div>
                    <div>
                      <label htmlFor="demo-cust-pass" className="block font-bold mb-1">Demo Access Passcode *</label>
                      <input
                        id="demo-cust-pass"
                        type="password"
                        required
                        value={demoPasscode}
                        onChange={(e) => setDemoPasscode(e.target.value)}
                        placeholder="Enter demo passcode"
                        className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2 text-sm text-[#141D38]"
                      />
                    </div>
                    <NbButton type="submit" variant="secondary" className="w-full" disabled={demoBusy}>
                      {demoBusy ? 'Verifying...' : 'Verify Demo Customer Account'}
                    </NbButton>
                  </form>
                )}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSaveAddressAndFinish} className="space-y-5 text-sm">
            <div className="flex items-center justify-between gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs font-bold text-[#15803D]">
              <span className="flex items-center gap-2 truncate">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span className="truncate">{fullName} ({googleEmail})</span>
              </span>
              {isGoogleOAuthLinked && (
                <button
                  type="button"
                  onClick={launchAccountChooserRedirect}
                  className="shrink-0 underline font-extrabold text-[#141D38] cursor-pointer"
                >
                  Switch Account
                </button>
              )}
            </div>

            <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 space-y-3">
              <p className="text-xs font-extrabold text-[#141D38] flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-[#4B3ED4]" /> YOUR NAME &amp; CONTACT NUMBER
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="login-fullname" className="block text-xs font-bold text-[#141D38] mb-1">Full Name *</label>
                  <input
                    id="login-fullname"
                    required
                    minLength={2}
                    maxLength={80}
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2.5 text-xs font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="login-phone" className="block text-xs font-bold text-[#141D38] mb-1">Mobile / WhatsApp Number *</label>
                  <input
                    id="login-phone"
                    type="tel"
                    inputMode="numeric"
                    required
                    maxLength={14}
                    value={phoneNumber}
                    onChange={(e) => setPhoneNumber(e.target.value)}
                    placeholder="10-digit number (e.g. 9876543210)"
                    className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2.5 text-xs font-bold"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 space-y-3">
              <p className="text-xs font-extrabold text-[#141D38] flex items-center gap-1.5">
                <Building2 className="h-4 w-4 text-[#4B3ED4]" /> SELECT HOSTEL, BLOCK &amp; ROOM NO
              </p>
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="login-hostel" className="block text-xs font-bold text-[#141D38] mb-1">Hostel *</label>
                  <select
                    id="login-hostel"
                    required
                    value={hostelId}
                    onChange={(e) => {
                      setHostelId(e.target.value);
                      setBlockCode('');
                    }}
                    className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2.5 text-xs font-bold"
                  >
                    <option value="">— Select Hostel —</option>
                    {activeHostels.map((h) => (
                      <option key={h.hostelId} value={h.hostelId}>
                        {h.hostelCode} — {h.hostelName}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="login-block" className="block text-xs font-bold text-[#141D38] mb-1">Block *</label>
                  <select
                    id="login-block"
                    required
                    disabled={!selectedH}
                    value={blockCode}
                    onChange={(e) => setBlockCode(e.target.value)}
                    className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2.5 text-xs font-bold disabled:opacity-50"
                  >
                    <option value="">{selectedH ? '— Select Block —' : 'Choose hostel first'}</option>
                    {activeBlocks.map((b) => (
                      <option key={b.code} value={b.code}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="login-room" className="block text-xs font-bold text-[#141D38] mb-1">Room Number *</label>
                  <div className="flex items-center rounded-xl border border-[#E2E5F0] bg-white px-3">
                    <DoorClosed className="h-3.5 w-3.5 text-[#646E88] mr-2 shrink-0" />
                    <input
                      id="login-room"
                      required
                      maxLength={12}
                      value={roomNumber}
                      onChange={(e) => setRoomNumber(e.target.value)}
                      placeholder="Enter room no (e.g. 408)"
                      className="w-full bg-transparent py-2.5 text-xs font-bold focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="login-drop" className="block text-xs font-bold text-[#141D38] mb-1">Drop Preference *</label>
                  <select
                    id="login-drop"
                    required
                    value={dropPreference}
                    onChange={(e) => setDropPreference(e.target.value as typeof dropPreference)}
                    className="w-full rounded-xl border border-[#E2E5F0] bg-white px-3 py-2.5 text-xs font-bold"
                  >
                    <option value="">— Select Drop Option —</option>
                    <option value="ROOM_DOOR">Room Door Delivery</option>
                    <option value="CALL_ON_ARRIVAL">Call on Arrival</option>
                    <option value="BLOCK_LOBBY">Block Lobby</option>
                  </select>
                </div>
              </div>
            </div>

            <NbButton type="submit" size="lg" className="w-full">
              Open My Hostel Storefront →
            </NbButton>
          </form>
        )}

        <p className="text-center text-[11px] text-[#646E88] pt-2 border-t border-[#E2E5F0]">
          Customer authentication uses Google Sign-In exclusively with Hostel, Block &amp; Room verification.
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-md px-4 py-12 text-center text-sm">Loading Google Sign-In...</div>}>
      <GoogleLoginContent />
    </Suspense>
  );
}
