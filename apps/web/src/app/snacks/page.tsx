'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight, Package, Utensils, Zap } from 'lucide-react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function SnacksStorePage() {
  const { catalog, roomAddress } = useStore();
  const snacks = catalog.filter((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK');

  return (
    <div>
      <div className="border-b border-[#E5E7EB] bg-[#FAFAFC]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#111827] text-white">
              <Package className="h-4 w-4 text-[#FB923C]" />
            </span>
            <div>
              <p className="font-display font-black text-sm text-[#111827] flex items-center gap-2">
                NIGHTBITE Pantry · Our Snacks
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FFF7ED] border border-[#FDBA74] px-2 py-0.5 text-[10px] font-extrabold text-[#C2410C]">
                  <Zap className="h-3 w-3" /> 10–15 Min Room Drop
                </span>
              </p>
              <p className="text-[#6B7280]">
                Delivering to <strong>{roomAddress.hostelCode} · Block {roomAddress.blockCode}{roomAddress.roomNumber ? ` · Room ${roomAddress.roomNumber}` : ''}</strong>
              </p>
            </div>
          </div>
          <Link
            href="/fresh-meals"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3.5 py-2 font-bold text-[#111827] hover:border-[#C2410C]"
          >
            <Utensils className="h-3.5 w-3.5 text-[#C2410C]" />
            Switch to Order from Canteen
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>

      <CatalogGridView
        title="NIGHTBITE Snacks & Drinks"
        subtitle="Chips, cold beverages, chocolates, cup noodles & study combos dispatched straight from our campus store."
        products={snacks}
      />
    </div>
  );
}
