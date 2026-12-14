'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ChefHat, Clock } from 'lucide-react';
import { formatHostelRoomAddress } from '@nightbite/localization';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function FreshMealsPage() {
  const { catalog, storeConfig, roomAddress } = useStore();
  const meals = catalog.filter((p) => p.fulfillmentSource === 'CANTEEN_FRESH');

  return (
    <div>
      <div className="border-b border-[#E2E5F0] bg-[#F8F9FC]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-4 text-xs">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-[#4B3ED4] text-white">
              <ChefHat className="h-4 w-4" />
            </span>
            <div>
              <p className="font-display font-black text-sm text-[#141D38] flex items-center gap-2">
                Order from Canteen · {roomAddress.hostelCode}
                <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                  storeConfig.canteenAccepting ? 'bg-[#F0FDF4] text-[#15803D]' : 'bg-[#FEF2F2] text-[#DC2626]'
                }`}>
                  <Clock className="h-3 w-3" /> {storeConfig.canteenAccepting ? 'Kitchen Open (~14 Min Prep)' : 'Kitchen Paused'}
                </span>
              </p>
              <p className="text-[#646E88]">
                Freshly prepared meals delivered to <strong>{formatHostelRoomAddress(roomAddress)}</strong>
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
        title="Order from Canteen"
        subtitle="Cooked fresh to order by campus canteen kitchens with custom spice & cutlery preferences."
        products={meals}
        hideSourceFilter
        hideCategoryPills
      />
    </div>
  );
}
