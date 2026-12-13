'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Building2, CheckCircle2, DoorClosed, Lock, ShieldAlert, UserCheck } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

function decodeJwtPayload(token: string): Record<string, unknown> | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 3 || !parts[1]) return null;
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
    return JSON.parse(atob(padded)) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function GoogleLoginContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/';

  const { hostels, roomAddress, customerSession, signInCustomer, signOutCustomer } = useStore();
  const activeHostels = hostels.filter((h) => h.isServiceable !== false);

  const [fullName, setFullName] = useState(customerSession.fullName || '');
  const [googleEmail, setGoogleEmail] = useState(customerSession.email || '');
  const [oauthVerified, setOauthVerified] = useState(false);

  // Required Hostel -> Block -> Room No fields
  const [hostelId, setHostelId] = useState(roomAddress.hostelId || activeHostels[0]?.hostelId || '');
  const selectedH = activeHostels.find((h) => h.hostelId === hostelId) ?? activeHostels[0];
  const activeBlocks = (selectedH?.blocks ?? []).filter((b) => b.isActive);
  const [blockCode, setBlockCode] = useState(roomAddress.blockCode || activeBlocks[0]?.code || 'A');
  const [roomNumber, setRoomNumber] = useState(roomAddress.roomNumber || '');
  const [dropPreference, setDropPreference] = useState(roomAddress.dropPreference || 'ROOM_DOOR');

  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const isGoogleOAuthLinked = Boolean(
    (googleClientId && !googleClientId.includes('REPLACE_WITH')) ||
      (supabaseUrl && !supabaseUrl.includes('YOUR_PROJECT_REF')),
  );

  // Handle Google OAuth / Supabase callback tokens in URL hash (#id_token= or #access_token=)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.location.hash) return;
    const hashParams = new URLSearchParams(window.location.hash.slice(1));
    const token = hashParams.get('id_token') || hashParams.get('access_token');
    if (!token) return;
    const claims = decodeJwtPayload(token);
    if (!claims) return;

    const emailClaim = typeof claims.email === 'string' ? claims.email : '';
    const userMeta = claims.user_metadata as Record<string, unknown> | undefined;
    const nameClaim =
      (typeof claims.name === 'string' && claims.name) ||
      (typeof userMeta?.full_name === 'string' && userMeta.full_name) ||
      emailClaim.split('@')[0] ||
      'Google User';

    if (emailClaim) {
      setGoogleEmail(emailClaim);
      setFullName(nameClaim);
      setOauthVerified(true);

      // Clean sensitive hash token out of URL bar immediately
      window.history.replaceState(null, '', window.location.pathname + window.location.search);

      // If student already saved a room number before OAuth redirect, finish sign-in right away
      const savedRoomRaw = localStorage.getItem('nb_room_address_v2');
      if (savedRoomRaw) {
        try {
          const savedRoom = JSON.parse(savedRoomRaw) as typeof roomAddress;
          if (savedRoom.roomNumber?.trim()) {
            signInCustomer(
              { provider: 'google', fullName: nameClaim, email: emailClaim, phone: '' },
              savedRoom,
            );
            router.push(nextPath);
          }
        } catch {
          // Wait for user to confirm room number below
        }
      }
    }
  }, [nextPath, router, signInCustomer]);

  const handleLaunchGoogleOAuth = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedH || !roomNumber.trim()) return;

    const roomPayload = {
      hostelId: selectedH.hostelId,
      hostelCode: selectedH.hostelCode,
      hostelName: selectedH.hostelName,
      blockCode: blockCode || activeBlocks[0]?.code || 'A',
      roomNumber: roomNumber.trim().toUpperCase(),
      dropPreference,
    };

    // Persist selected Hostel / Block / Room before external Google redirect
    localStorage.setItem('nb_room_address_v2', JSON.stringify(roomPayload));

    if (supabaseUrl && !supabaseUrl.includes('YOUR_PROJECT_REF') && !oauthVerified) {
      const redirectTo = `${window.location.origin}/login${nextPath !== '/' ? `?next=${encodeURIComponent(nextPath)}` : ''}`;
      window.location.href = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
      return;
    }

    if (googleClientId && !googleClientId.includes('REPLACE_WITH') && !oauthVerified) {
      const redirectUri = `${window.location.origin}/login`;
      const nonce = crypto.randomUUID();
      const params = new URLSearchParams({
        client_id: googleClientId,
        redirect_uri: redirectUri,
        response_type: 'id_token',
        scope: 'openid email profile',
        nonce,
        prompt: 'select_account',
      });
      window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
      return;
    }

    // Either returned from Google OAuth (oauthVerified=true) or local preview before Vercel OAuth keys are connected
    signInCustomer(
      {
        provider: 'google',
        fullName: fullName.trim() || googleEmail.split('@')[0] || 'Student',
        email: googleEmail.trim(),
        phone: '',
      },
      roomPayload,
    );
    router.push(nextPath);
  };

  if (customerSession.isSignedIn) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-3xl border border-[#E5E7EB] bg-white p-7 space-y-5 shadow-sm text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F0FDF4]">
            <UserCheck className="h-6 w-6 text-[#15803D]" />
          </div>
          <h1 className="font-display text-2xl font-black text-[#111827]">Signed In with Google</h1>
          <p className="text-xs text-[#4B5563]">
            <strong>{customerSession.fullName}</strong> · {customerSession.email}
          </p>
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F7F8FA] p-4 text-xs text-left space-y-1">
            <p className="font-bold text-[#6B7280]">DELIVERY HOSTEL, BLOCK &amp; ROOM</p>
            <p className="font-black text-sm text-[#111827]">
              {roomAddress.hostelCode} · Block {roomAddress.blockCode} · Room {roomAddress.roomNumber}
            </p>
            <Link href="/account/locations" className="text-[#C2410C] font-bold hover:underline inline-block pt-1">
              Edit Hostel / Room →
            </Link>
          </div>
          <div className="flex flex-col gap-2">
            <Link href="/snacks"><NbButton size="lg" className="w-full">Shop Our Snacks</NbButton></Link>
            <Link href="/fresh-meals"><NbButton size="lg" variant="accent" className="w-full">Order from Canteen</NbButton></Link>
            <NbButton size="sm" variant="secondary" onClick={signOutCustomer}>Sign Out</NbButton>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="rounded-3xl border border-[#E5E7EB] bg-white p-6 sm:p-8 space-y-6 shadow-sm">
        <div className="text-center space-y-1.5">
          <img src="/images/brand/nightbite-logo-compact.svg" alt="NIGHTBITE" className="mx-auto h-12 w-12 rounded-2xl shadow-xs" />
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF7ED] border border-[#FDBA74] px-2.5 py-0.5 text-[10px] font-extrabold text-[#C2410C]">
            <Lock className="h-3 w-3" /> GOOGLE LOGIN REQUIRED TO PLACE ORDERS
          </span>
          <h1 className="font-display text-2xl font-black tracking-tight text-[#111827] pt-1">
            Sign In with Google
          </h1>
          <p className="text-xs font-semibold text-[#6B7280]">
            Select your Hostel, Block &amp; Room Number, then sign in with your Google account.
          </p>
        </div>

        {!isGoogleOAuthLinked && (
          <div className="flex items-start gap-2.5 rounded-2xl border border-[#FDBA74] bg-[#FFFBF7] p-3.5 text-xs text-[#4B5563]">
            <ShieldAlert className="h-4 w-4 text-[#C2410C] shrink-0 mt-0.5" />
            <div>
              <p className="font-extrabold text-[#111827]">Live Google OAuth Keys Not Linked Yet</p>
              <p className="mt-0.5">
                Add <code className="font-mono font-bold">NEXT_PUBLIC_GOOGLE_CLIENT_ID</code> or <code className="font-mono font-bold">NEXT_PUBLIC_SUPABASE_URL</code> in Vercel Environment Variables to launch Google&apos;s official account chooser. Temporary Google session entry is shown below until keys are added.
              </p>
            </div>
          </div>
        )}

        {oauthVerified && (
          <div className="flex items-center gap-2 rounded-xl border border-[#BBF7D0] bg-[#F0FDF4] p-3 text-xs font-bold text-[#15803D]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            Google Account Verified ({googleEmail}). Confirm your Room Number below to finish.
          </div>
        )}

        <form onSubmit={handleLaunchGoogleOAuth} className="space-y-5 text-sm">
          {/* Mandatory Hostel, Block & Room */}
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC] p-4 space-y-3">
            <p className="text-xs font-extrabold text-[#111827] flex items-center gap-1.5">
              <Building2 className="h-4 w-4 text-[#C2410C]" /> STEP 1 · SELECT HOSTEL, BLOCK &amp; ROOM NO
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="login-hostel" className="block text-xs font-bold text-[#111827] mb-1">Hostel *</label>
                <select
                  id="login-hostel"
                  required
                  value={hostelId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setHostelId(nextId);
                    const nextH = activeHostels.find((h) => h.hostelId === nextId);
                    setBlockCode(nextH?.blocks?.find((b) => b.isActive)?.code ?? 'A');
                  }}
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-xs font-bold"
                >
                  {activeHostels.map((h) => (
                    <option key={h.hostelId} value={h.hostelId}>
                      {h.hostelCode} — {h.hostelName}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="login-block" className="block text-xs font-bold text-[#111827] mb-1">Block *</label>
                <select
                  id="login-block"
                  required
                  value={blockCode}
                  onChange={(e) => setBlockCode(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-xs font-bold"
                >
                  {activeBlocks.map((b) => (
                    <option key={b.code} value={b.code}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="login-room" className="block text-xs font-bold text-[#111827] mb-1">Room Number *</label>
                <div className="flex items-center rounded-xl border border-[#E5E7EB] bg-white px-3">
                  <DoorClosed className="h-3.5 w-3.5 text-[#6B7280] mr-2 shrink-0" />
                  <input
                    id="login-room"
                    required
                    maxLength={12}
                    value={roomNumber}
                    onChange={(e) => setRoomNumber(e.target.value)}
                    placeholder="e.g. 408"
                    className="w-full bg-transparent py-2.5 text-xs font-bold focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="login-drop" className="block text-xs font-bold text-[#111827] mb-1">Drop Preference</label>
                <select
                  id="login-drop"
                  value={dropPreference}
                  onChange={(e) => setDropPreference(e.target.value as typeof dropPreference)}
                  className="w-full rounded-xl border border-[#E5E7EB] bg-white px-3 py-2.5 text-xs font-bold"
                >
                  <option value="ROOM_DOOR">Room Door Delivery</option>
                  <option value="CALL_ON_ARRIVAL">Call on Arrival</option>
                  <option value="BLOCK_LOBBY">Block Lobby</option>
                </select>
              </div>
            </div>
          </div>

          {!isGoogleOAuthLinked && !oauthVerified && (
            <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-4">
              <p className="text-xs font-extrabold text-[#111827]">STEP 2 · GOOGLE ACCOUNT DETAILS</p>
              <div>
                <label htmlFor="g-name" className="block text-xs font-bold text-[#111827] mb-1">Full Name *</label>
                <input id="g-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Aarav Sharma" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 text-sm" />
              </div>
              <div>
                <label htmlFor="g-email" className="block text-xs font-bold text-[#111827] mb-1">Google Email (@gmail.com) *</label>
                <input id="g-email" type="email" required value={googleEmail} onChange={(e) => setGoogleEmail(e.target.value)} placeholder="student@gmail.com" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 text-sm" />
              </div>
            </div>
          )}

          <NbButton type="submit" size="lg" className="w-full">
            <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
              <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z" />
            </svg>
            {oauthVerified ? 'Save Room & Start Ordering' : 'Continue with Google'}
          </NbButton>
        </form>

        <p className="text-center text-[11px] text-[#6B7280] pt-2 border-t border-[#E5E7EB]">
          Customer authentication uses Google Sign-In exclusively. Staff/Owners use the <Link href="/owner" className="font-bold text-[#111827] hover:underline">Admin Console</Link>.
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
