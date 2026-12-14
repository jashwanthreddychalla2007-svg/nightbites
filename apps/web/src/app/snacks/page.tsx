'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Flame, Package, Zap } from 'lucide-react';
import { isCatalogProductAvailable, rankProductsByMerchandising } from '@nightbite/business-rules';
import { formatHostelRoomAddress, formatInrPaise } from '@nightbite/localization';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function SnacksStorePage() {
  const { catalog, roomAddress, banners, storeConfig, addToCart } = useStore();
  const snacks = catalog.filter((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK');
  const topAvailableSnacks = rankProductsByMerchandising(snacks.filter(isCatalogProductAvailable)).slice(0, 4);
  const hostelSnackBanner = banners.find((b) => b.isActive && (!b.ctaHref || b.ctaHref.includes('/snacks')));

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
                Delivering to <strong>{formatHostelRoomAddress(roomAddress)}</strong> · Delivery{' '}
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

      {hostelSnackBanner && (
        <div className="mx-auto max-w-7xl px-4 pt-5">
          <div className="overflow-hidden rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] shadow-xs">
            <img
              src={
                hostelSnackBanner.imageUrl && hostelSnackBanner.imageUrl !== '/images/brand/banner-late-night.svg'
                  ? hostelSnackBanner.imageUrl
                  : '/images/banners/banner-1.svg'
              }
              alt={hostelSnackBanner.title}
              className="aspect-[5/1] min-h-[100px] w-full object-cover"
            />
          </div>
        </div>
      )}

      {topAvailableSnacks.length > 0 && (
        <div className="mx-auto max-w-7xl px-4 pt-5">
          <div className="rounded-2xl border border-[#C7C3F6] bg-[#F8F8FE] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-display font-black text-sm text-[#141D38] flex items-center gap-1.5">
                <Flame className="h-4 w-4 text-[#F9BA3E]" /> Popular in {roomAddress.hostelCode} Right Now
              </span>
              <span className="font-bold text-[#4B3ED4]">Quick 1-tap add</span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {topAvailableSnacks.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-[#E2E5F0] bg-white p-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-[#141D38] truncate">{item.name}</p>
                    <p className="text-[11px] font-bold text-[#4B3ED4]">
                      {formatInrPaise(item.disclosure.sellingPricePaise)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => addToCart(item)}
                    className="shrink-0 rounded-lg bg-[#141D38] px-2.5 py-1.5 text-[11px] font-extrabold text-white hover:bg-[#4B3ED4] cursor-pointer"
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
