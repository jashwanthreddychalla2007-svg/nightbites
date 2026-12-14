'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, ChefHat, Clock, Flame } from 'lucide-react';
import { isCatalogProductAvailable, rankProductsByMerchandising } from '@nightbite/business-rules';
import { formatHostelRoomAddress, formatInrPaise } from '@nightbite/localization';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function FreshMealsPage() {
  const { catalog, storeConfig, roomAddress, addToCart } = useStore();
  const meals = catalog.filter((p) => p.fulfillmentSource === 'CANTEEN_FRESH');
  const hotPicks = rankProductsByMerchandising(meals.filter(isCatalogProductAvailable)).slice(0, 3);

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
                  <Clock className="h-3 w-3" /> {storeConfig.canteenAccepting ? `Kitchen Open (~14 Min · Cap ${storeConfig.canteenCapacity})` : 'Kitchen Paused'}
                </span>
              </p>
              <p className="text-[#646E88]">
                Freshly prepared meals delivered to <strong>{formatHostelRoomAddress(roomAddress)}</strong> · Delivery{' '}
                <strong>{formatInrPaise(storeConfig.deliveryFeePaise)}</strong>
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

      {hotPicks.length > 0 && (
        <div className="mx-auto max-w-7xl px-4 pt-5">
          <div className="rounded-2xl border border-[#C7C3F6] bg-[#F8F8FE] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-black text-sm text-[#141D38] flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-[#4B3ED4]" /> Hot From Kitchen · Popular Canteen Picks
              </span>
              <span className="font-bold text-[#4B3ED4]">Cooked Fresh</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {hotPicks.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E5F0] bg-white p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-[#141D38] truncate">{item.name}</p>
                    <p className="text-[11px] font-bold text-[#4B3ED4]">
                      {formatInrPaise(item.disclosure.sellingPricePaise)} · ~{item.prepTimeMinutes}m prep
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addToCart(item)}
                    className="shrink-0 rounded-lg bg-[#4B3ED4] px-3 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#3D31B8] cursor-pointer"
                  >
                    + Add
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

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
