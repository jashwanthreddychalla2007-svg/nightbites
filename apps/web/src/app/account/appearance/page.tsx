'use client';

import React from 'react';
import type { SupportedLocale } from '@nightbite/domain-types';
import { useStore } from '@/components/StoreContext';

export default function AppearancePage() {
  const { locale, setLocale } = useStore();
  const locales: Array<{ id: SupportedLocale; label: string }> = [
    { id: 'en-IN', label: 'English (India)' },
    { id: 'hi-IN', label: 'हिन्दी (Hindi — Prepared)' },
    { id: 'te-IN', label: 'తెలుగు (Telugu — Prepared)' },
    { id: 'pa-IN', label: 'ਪੰਜਾਬੀ (Punjabi — Prepared)' },
  ];

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-6">
      <h1 className="font-display text-2xl font-black text-[#141D38]">Display &amp; Language</h1>
      <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-6 space-y-4">
        <div>
          <h2 className="font-bold text-sm mb-2 text-[#141D38]">Active Theme</h2>
          <span className="inline-flex items-center rounded-lg bg-[#EEEDFC] border border-[#C7C3F6] px-3 py-1 text-xs font-extrabold text-[#4B3ED4]">
            NIGHTBITE Signature White Theme
          </span>
          <p className="mt-2 text-xs text-[#646E88]">Unified crisp white interface (#FFFFFF / #141D38 / #4B3ED4) active across storefront, dashboards, and checkout.</p>
        </div>
        <div className="pt-4 border-t border-[#E2E5F0]">
          <label htmlFor="locale-select" className="block font-bold text-sm mb-2 text-[#141D38]">Language</label>
          <select
            id="locale-select"
            value={locale}
            onChange={(e) => setLocale(e.target.value as SupportedLocale)}
            className="rounded-xl border border-[#E2E5F0] bg-white px-3 py-2 text-sm text-[#141D38]"
          >
            {locales.map((l) => (
              <option key={l.id} value={l.id}>{l.label}</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}
