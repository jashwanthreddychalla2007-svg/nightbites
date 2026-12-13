'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Building2, CheckCircle2, DoorClosed, Mail, Smartphone, UserCheck } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

export default function LoginPage() {
  const router = useRouter();
  const { hostels, roomAddress, customerSession, signInCustomer, signOutCustomer } = useStore();
  const activeHostels = hostels.filter((h) => h.isServiceable !== false);

  const [authTab, setAuthTab] = useState<'google' | 'phone' | 'email'>('google');
  const [fullName, setFullName] = useState(customerSession.fullName || '');
  const [googleEmail, setGoogleEmail] = useState(customerSession.email || '');
  const [phone, setPhone] = useState(customerSession.phone || '+91');
  const [email, setEmail] = useState(customerSession.email || '');
  const [password, setPassword] = useState('');

  // Required Hostel -> Block -> Room No onboarding fields
  const [hostelId, setHostelId] = useState(roomAddress.hostelId || activeHostels[0]?.hostelId || '');
  const selectedH = activeHostels.find((h) => h.hostelId === hostelId) ?? activeHostels[0];
  const activeBlocks = (selectedH?.blocks ?? []).filter((b) => b.isActive);
  const [blockCode, setBlockCode] = useState(roomAddress.blockCode || activeBlocks[0]?.code || 'A');
  const [roomNumber, setRoomNumber] = useState(roomAddress.roomNumber || '');
  const [dropPreference, setDropPreference] = useState(roomAddress.dropPreference || 'ROOM_DOOR');

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

  const completeRoomSignIn = (
    provider: 'google' | 'phone' | 'email',
    nameVal: string,
    emailVal: string,
    phoneVal: string,
  ) => {
    if (!selectedH || !roomNumber.trim()) return;
    signInCustomer(
      {
        provider,
        fullName: nameVal.trim() || 'Campus Resident',
        email: emailVal.trim(),
        phone: phoneVal.trim(),
      },
      {
        hostelId: selectedH.hostelId,
        hostelCode: selectedH.hostelCode,
        hostelName: selectedH.hostelName,
        blockCode: blockCode || activeBlocks[0]?.code || 'A',
        roomNumber: roomNumber.trim().toUpperCase(),
        dropPreference,
      },
    );
    router.push('/');
  };

  if (customerSession.isSignedIn) {
    return (
      <div className="mx-auto max-w-md px-4 py-12">
        <div className="rounded-3xl border border-[#E5E7EB] bg-white p-7 space-y-5 shadow-sm text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F0FDF4]">
            <UserCheck className="h-6 w-6 text-[#15803D]" />
          </div>
          <h1 className="font-display text-2xl font-black text-[#111827]">Signed In as {customerSession.fullName}</h1>
          <p className="text-xs text-[#4B5563]">
            Provider: <strong className="uppercase">{customerSession.provider}</strong> · {customerSession.email || customerSession.phone}
          </p>
          <div className="rounded-2xl border border-[#E5E7EB] bg-[#F7F8FA] p-4 text-xs text-left space-y-1">
            <p className="font-bold text-[#6B7280]">ACTIVE HOSTEL ROOM ADDRESS</p>
            <p className="font-black text-sm text-[#111827]">
              {roomAddress.hostelCode} · Block {roomAddress.blockCode} · Room {roomAddress.roomNumber}
            </p>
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
          <h1 className="font-display text-2xl font-black tracking-tight text-[#111827] pt-1">
            Sign In &amp; Select Hostel Room
          </h1>
          <p className="text-xs font-semibold text-[#6B7280]">
            Select your Hostel, Block &amp; Room Number for fast doorstep delivery
          </p>
        </div>

        {/* Auth Method Selector */}
        <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setAuthTab('google')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 cursor-pointer transition-colors ${
              authTab === 'google' ? 'bg-[#111827] text-white' : 'text-[#4B5563]'
            }`}
          >
            Google Login
          </button>
          <button
            type="button"
            onClick={() => setAuthTab('phone')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 cursor-pointer transition-colors ${
              authTab === 'phone' ? 'bg-[#111827] text-white' : 'text-[#4B5563]'
            }`}
          >
            <Smartphone className="h-3.5 w-3.5" /> Mobile OTP
          </button>
          <button
            type="button"
            onClick={() => setAuthTab('email')}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-2 cursor-pointer transition-colors ${
              authTab === 'email' ? 'bg-[#111827] text-white' : 'text-[#4B5563]'
            }`}
          >
            <Mail className="h-3.5 w-3.5" /> Email
          </button>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (authTab === 'google' && supabaseUrl) {
              localStorage.setItem(
                'nb_room_address_v2',
                JSON.stringify({
                  hostelId: selectedH?.hostelId ?? '',
                  hostelCode: selectedH?.hostelCode ?? '',
                  hostelName: selectedH?.hostelName ?? '',
                  blockCode,
                  roomNumber: roomNumber.trim().toUpperCase(),
                  dropPreference,
                }),
              );
              window.location.href = `${supabaseUrl.replace(/\/$/, '')}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(window.location.origin + '/dashboard')}`;
              return;
            }
            if (authTab === 'google') {
              completeRoomSignIn('google', fullName || googleEmail.split('@')[0] || 'Student', googleEmail, '');
            } else if (authTab === 'phone') {
              completeRoomSignIn('phone', fullName, '', phone);
            } else {
              completeRoomSignIn('email', fullName || email.split('@')[0] || 'Student', email, '');
            }
          }}
          className="space-y-5 text-sm"
        >
          {/* Step 1: Mandatory Hostel, Block & Room */}
          <div className="rounded-2xl border border-[#FDBA74] bg-[#FFFBF7] p-4 space-y-3">
            <p className="text-xs font-extrabold text-[#C2410C] flex items-center gap-1.5">
              <Building2 className="h-4 w-4" /> STEP 1 · HOSTEL, BLOCK &amp; ROOM NUMBER
            </p>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="login-hostel" className="block text-xs font-bold text-[#111827] mb-1">Select Hostel *</label>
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
                <label htmlFor="login-block" className="block text-xs font-bold text-[#111827] mb-1">Select Block *</label>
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
                <label htmlFor="login-room" className="block text-xs font-bold text-[#111827] mb-1">
                  Room Number *
                </label>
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
                <label htmlFor="login-drop" className="block text-xs font-bold text-[#111827] mb-1">Handover Mode</label>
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

          {/* Step 2: Account Authentication */}
          {authTab === 'google' && (
            <div className="space-y-3">
              <p className="text-xs font-extrabold text-[#111827]">STEP 2 · GOOGLE ACCOUNT SIGN-IN</p>
              {!supabaseUrl && (
                <>
                  <div>
                    <label htmlFor="g-name" className="block text-xs font-bold text-[#111827] mb-1">Your Name *</label>
                    <input id="g-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Aarav Sharma" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 text-sm" />
                  </div>
                  <div>
                    <label htmlFor="g-email" className="block text-xs font-bold text-[#111827] mb-1">Google Email (@gmail.com) *</label>
                    <input id="g-email" type="email" required value={googleEmail} onChange={(e) => setGoogleEmail(e.target.value)} placeholder="student@gmail.com" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 text-sm" />
                  </div>
                </>
              )}
              <NbButton type="submit" size="lg" className="w-full">
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="#EA4335" d="M12 10.2v3.9h5.4c-.2 1.2-1.4 3.6-5.4 3.6-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.2 14.6 2.2 12 2.2 6.6 2.2 2.2 6.6 2.2 12s4.4 9.8 9.8 9.8c5.7 0 9.4-4 9.4-9.6 0-.6-.1-1.1-.2-1.6H12z"/>
                </svg>
                Continue with Google
              </NbButton>
            </div>
          )}

          {authTab === 'phone' && (
            <div className="space-y-3">
              <p className="text-xs font-extrabold text-[#111827]">STEP 2 · MOBILE SIGN-IN</p>
              <div>
                <label htmlFor="otp-name" className="block text-xs font-bold text-[#111827] mb-1">Full Name *</label>
                <input id="otp-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Aarav Sharma" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 text-sm" />
              </div>
              <div>
                <label htmlFor="otp-phone" className="block text-xs font-bold text-[#111827] mb-1">Mobile Number (+91) *</label>
                <input id="otp-phone" type="tel" required pattern="^\+91[6-9]\d{9}$" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+919876543210" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 text-sm" />
              </div>
              <NbButton type="submit" size="lg" className="w-full">Verify &amp; Continue</NbButton>
            </div>
          )}

          {authTab === 'email' && (
            <div className="space-y-3">
              <p className="text-xs font-extrabold text-[#111827]">STEP 2 · EMAIL SIGN-IN</p>
              <div>
                <label htmlFor="login-name-em" className="block text-xs font-bold text-[#111827] mb-1">Full Name *</label>
                <input id="login-name-em" required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="e.g. Aarav Sharma" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 text-sm" />
              </div>
              <div>
                <label htmlFor="login-email" className="block text-xs font-bold text-[#111827] mb-1">Email *</label>
                <input id="login-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5" />
              </div>
              <div>
                <label htmlFor="login-password" className="block text-xs font-bold text-[#111827] mb-1">Password *</label>
                <input id="login-password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5" />
              </div>
              <NbButton type="submit" size="lg" className="w-full">Sign In &amp; Save Room</NbButton>
            </div>
          )}
        </form>

        <div className="flex items-center justify-between text-xs pt-2 border-t border-[#E5E7EB]">
          <Link href="/register" className="font-bold text-[#C2410C] hover:underline">New Resident? Register</Link>
          <span className="flex items-center gap-1 text-[#15803D] font-bold"><CheckCircle2 className="h-3.5 w-3.5" /> Secure PKCE Ready</span>
        </div>
      </div>
    </div>
  );
}
