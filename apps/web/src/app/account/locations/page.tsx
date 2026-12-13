'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { NbButton } from '@nightbite/web-ui';
import { PILOT_CAMPUS } from '@/data/catalog';
import { useStore } from '@/components/StoreContext';

export default function SavedLocationsPage() {
  const router = useRouter();
  const { hostels, roomAddress, setRoomAddress } = useStore();
  const activeHostels = hostels.filter((h) => h.isServiceable !== false);

  const [hostelId, setHostelId] = useState(roomAddress.hostelId || activeHostels[0]?.hostelId || '');
  const selectedH = activeHostels.find((h) => h.hostelId === hostelId) ?? activeHostels[0];
  const activeBlocks = (selectedH?.blocks ?? []).filter((b) => b.isActive);
  const [blockCode, setBlockCode] = useState(roomAddress.blockCode || activeBlocks[0]?.code || 'A');
  const [roomNumber, setRoomNumber] = useState(roomAddress.roomNumber);
  const [dropPreference, setDropPreference] = useState(roomAddress.dropPreference);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl font-black text-[#111827]">Your Hostel, Block &amp; Room Address</h1>
        <p className="text-xs text-[#6B7280] mt-1">
          {PILOT_CAMPUS.campusName} · Hostels and blocks are managed live by Admin without requiring GPS permission.
        </p>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!selectedH) return;
          setRoomAddress({
            hostelId: selectedH.hostelId,
            hostelCode: selectedH.hostelCode,
            hostelName: selectedH.hostelName,
            blockCode,
            roomNumber: roomNumber.trim().toUpperCase(),
            dropPreference,
          });
          router.back();
        }}
        className="rounded-2xl border border-[#E5E7EB] bg-white p-6 space-y-4 shadow-xs text-sm"
      >
        <div className="grid gap-3 sm:grid-cols-2">
          {activeHostels.map((h) => {
            const active = hostelId === h.hostelId;
            return (
              <button
                key={h.hostelId}
                type="button"
                onClick={() => {
                  setHostelId(h.hostelId);
                  setBlockCode(h.blocks?.find((b) => b.isActive)?.code ?? 'A');
                }}
                className={`text-left rounded-2xl border p-4 cursor-pointer transition-colors ${
                  active ? 'border-[#C2410C] bg-[#FFF7ED]' : 'border-[#E5E7EB] bg-[#FAFAFC] hover:border-[#111827]'
                }`}
              >
                <p className="font-display font-extrabold text-[#111827]">{h.hostelCode} — {h.hostelName}</p>
                <p className="text-xs text-[#4B5563] mt-1">
                  Blocks: {(h.blocks ?? []).filter((b) => b.isActive).map((b) => b.code).join(', ')}
                </p>
                <p className="text-[11px] font-bold text-[#15803D] mt-1">
                  {h.roomDeliveryAuthorized ? 'Room Delivery Active' : 'Gate Counter Handover'}
                </p>
              </button>
            );
          })}
        </div>

        <div className="grid gap-4 sm:grid-cols-2 pt-2">
          <div>
            <label htmlFor="loc-block" className="block text-xs font-bold mb-1">Block</label>
            <select id="loc-block" value={blockCode} onChange={(e) => setBlockCode(e.target.value)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 font-semibold">
              {activeBlocks.map((b) => <option key={b.code} value={b.code}>{b.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="loc-room" className="block text-xs font-bold mb-1">Room Number *</label>
            <input id="loc-room" required value={roomNumber} onChange={(e) => setRoomNumber(e.target.value)} placeholder="e.g. 408" className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 font-semibold" />
          </div>
        </div>

        <div>
          <label htmlFor="loc-pref" className="block text-xs font-bold mb-1">Drop Preference</label>
          <select id="loc-pref" value={dropPreference} onChange={(e) => setDropPreference(e.target.value as typeof dropPreference)} className="w-full rounded-xl border border-[#E5E7EB] bg-[#F7F8FA] px-3 py-2.5 text-xs font-semibold">
            <option value="ROOM_DOOR">Deliver to Hostel Room Door</option>
            <option value="CALL_ON_ARRIVAL">Call on Arrival</option>
            <option value="BLOCK_LOBBY">Meet at Block Lobby</option>
          </select>
        </div>

        <NbButton type="submit" size="lg" className="w-full">Save Room Address</NbButton>
      </form>
    </div>
  );
}
