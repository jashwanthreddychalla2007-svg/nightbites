'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

export default function RegisterPage() {
  const router = useRouter();
  const { hostels, roomAddress, signInCustomer } = useStore();
  const activeHostels = hostels.filter((h) => h.isServiceable !== false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('+91');
  const [hostelId, setHostelId] = useState(roomAddress.hostelId || activeHostels[0]?.hostelId || '');
  const selectedH = activeHostels.find((h) => h.hostelId === hostelId) ?? activeHostels[0];
  const activeBlocks = (selectedH?.blocks ?? []).filter((b) => b.isActive);
  const [blockCode, setBlockCode] = useState(roomAddress.blockCode || activeBlocks[0]?.code || 'A');
  const [roomNumber, setRoomNumber] = useState('');

  const [marketingOptIn, setMarketingOptIn] = useState(false); // Never preselected
  const [acceptedPolicies, setAcceptedPolicies] = useState(false);

  return (
    <div className="mx-auto max-w-md px-4 py-10 space-y-5">
      <div className="space-y-1">
        <h1 className="font-display text-2xl font-black text-[#111827]">Create NIGHTBITE Account</h1>
        <p className="text-xs text-[#6B7280]">Register with your Hostel, Block &amp; Room Number for 1-tap ordering.</p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!acceptedPolicies || !selectedH) return;
          signInCustomer(
            { provider: 'email', fullName, email, phone },
            {
              hostelId: selectedH.hostelId,
              hostelCode: selectedH.hostelCode,
              hostelName: selectedH.hostelName,
              blockCode,
              roomNumber: roomNumber.trim().toUpperCase(),
              dropPreference: 'ROOM_DOOR',
            },
          );
          router.push('/');
        }}
        className="space-y-4 rounded-3xl border border-[#E5E7EB] bg-white p-6 text-sm shadow-xs"
      >
        <div>
          <label htmlFor="reg-name" className="block text-xs font-bold mb-1">Full Name *</label>
          <input id="reg-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
        </div>
        <div>
          <label htmlFor="reg-email" className="block text-xs font-bold mb-1">Email (Google or Personal) *</label>
          <input id="reg-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
        </div>
        <div>
          <label htmlFor="reg-phone" className="block text-xs font-bold mb-1">Mobile (+91) *</label>
          <input id="reg-phone" type="tel" required pattern="^\+91[6-9]\d{9}$" value={phone} onChange={(e) => setPhone(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div>
            <label htmlFor="reg-h" className="block text-xs font-bold mb-1">Hostel *</label>
            <select
              id="reg-h"
              value={hostelId}
              onChange={(e) => {
                const nextId = e.target.value;
                setHostelId(nextId);
                const nh = activeHostels.find((h) => h.hostelId === nextId);
                setBlockCode(nh?.blocks?.find((b) => b.isActive)?.code ?? 'A');
              }}
              className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-2 py-2 text-xs font-bold"
            >
              {activeHostels.map((h) => <option key={h.hostelId} value={h.hostelId}>{h.hostelCode}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="reg-b" className="block text-xs font-bold mb-1">Block *</label>
            <select id="reg-b" value={blockCode} onChange={(e) => setBlockCode(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-2 py-2 text-xs font-bold">
              {activeBlocks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="reg-r" className="block text-xs font-bold mb-1">Room *</label>
            <input id="reg-r" required value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} placeholder="408" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-2 py-2 text-xs font-bold" />
          </div>
        </div>
        <div>
          <label htmlFor="reg-pass" className="block text-xs font-bold mb-1">Password (min 12 characters) *</label>
          <input id="reg-pass" type="password" minLength={12} required autoComplete="new-password" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2" />
        </div>
        <label className="flex items-start gap-2 text-xs cursor-pointer">
          <input type="checkbox" checked={acceptedPolicies} onChange={(e) => setAcceptedPolicies(e.target.checked)} required className="mt-0.5 h-4 w-4" />
          <span>I accept the <Link href="/terms-and-conditions" className="underline">Terms</Link> and <Link href="/privacy-policy" className="underline">Privacy Policy</Link>.</span>
        </label>
        <label className="flex items-start gap-2 text-xs cursor-pointer">
          <input type="checkbox" checked={marketingOptIn} onChange={(e) => setMarketingOptIn(e.target.checked)} className="mt-0.5 h-4 w-4" />
          <span>Optional: Receive campus offer updates (off by default).</span>
        </label>
        <NbButton type="submit" className="w-full" disabled={!acceptedPolicies}>Create Account &amp; Start Ordering</NbButton>
      </form>
    </div>
  );
}
