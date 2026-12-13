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
      <h1 className="font-display text-2xl font-extrabold">Display &amp; Language</h1>
      <div className="rounded-2xl border border-[#E2E8F0] bg-[#F4F6FB] p-6 space-y-4">
        <div>
          <h2 className="font-bold text-sm mb-2">Active Design System</h2>
          <span className="inline-flex items-center rounded-lg bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#0C831F]">
            NIGHTBITE Quick-Commerce Light
          </span>
          <p className="mt-2 text-xs text-[#6B7280]">Unified single-theme daylight interface across storefront, portals, and checkout.</p>
        </div>
        <div className="pt-4 border-t border-[var(--nb-border)]">
          <label htmlFor="locale-select" className="block font-bold text-sm mb-2">Language</label>
          <select
            id="locale-select"
            value={locale}
            onChange={(e) => setLocale(e.target.value as SupportedLocale)}
            className="rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-3 py-2 text-sm"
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
