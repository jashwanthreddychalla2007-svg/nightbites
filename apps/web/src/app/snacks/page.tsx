'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Package, Zap } from 'lucide-react';
import { formatHostelRoomAddress } from '@nightbite/localization';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function SnacksStorePage() {
  const { catalog, roomAddress } = useStore();
  const snacks = catalog.filter((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK');

  return (
    <div>
      <div className="border-b border-[#E2E5F0] bg-[#F8F9FC]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#141D38] text-white">
              <Package className="h-4 w-4 text-[#F9BA3E]" />
            </span>
            <div>
              <p className="font-display font-black text-sm text-[#141D38] flex items-center gap-2">
                Nightbite Snacks · {roomAddress.hostelCode} Pantry
                <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF7E6] border border-[#FDE09B] px-2 py-0.5 text-[10px] font-extrabold text-[#141D38]">
                  <Zap className="h-3 w-3 text-[#4B3ED4]" /> 10–15 Min Room Drop
                </span>
              </p>
              <p className="text-[#646E88]">
                Delivering to <strong>{formatHostelRoomAddress(roomAddress)}</strong>
              </p>
            </div>
          </div>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E5F0] bg-white px-3.5 py-2 font-bold text-[#141D38] hover:border-[#4B3ED4] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Options
          </Link>
        </div>
      </div>

      <CatalogGridView
        title="Nightbite Snacks"
        subtitle={`Chips, cold beverages, chocolates, cup noodles & pantry essentials stocked in ${roomAddress.hostelCode}.`}
        products={snacks}
        hideSourceFilter
        inlineCategoryFilter
        excludeCategorySlugs={['fresh-meals']}
      />
    </div>
  );
}
