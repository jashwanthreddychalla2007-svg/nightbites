'use client';

import React from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  Building2,
  ChefHat,
  Clock,
  MapPin,
  Package,
  ShieldCheck,
} from 'lucide-react';
import { isCatalogProductAvailable } from '@nightbite/business-rules';
import { formatHostelRoomAddress, formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

export default function HomePage() {
  const { catalog, roomAddress, selectedHostel, customerSession, storeConfig, siteMedia } = useStore();

  const ourSnacks = catalog.filter((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK');
  const availableSnacks = ourSnacks.filter(isCatalogProductAvailable);
  const canteenMeals = catalog.filter((p) => p.fulfillmentSource === 'CANTEEN_FRESH');
  const firstName = customerSession.fullName.split(' ')[0] || 'Student';

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:py-12 space-y-6">
      <section className="rounded-2xl border border-[#C7C3F6] bg-[#F8F9FC] p-4 sm:p-5 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEEDFC] px-3 py-1 font-extrabold text-[#4B3ED4]">
            <Building2 className="h-3.5 w-3.5" />
            {roomAddress.hostelCode} · {selectedHostel.hostelName}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-black ${
              storeConfig.isOpenNow ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEE2E2] text-[#DC2626]'
            }`}
          >
            {storeConfig.isOpenNow ? `LIVE · ${storeConfig.activeWindowLabel} IST` : `CLOSED · ${storeConfig.activeWindowLabel} IST`}
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl sm:text-2xl font-black text-[#141D38]">
              Hi {firstName}, choose where to order from
            </h1>
            <p className="mt-1 flex items-center gap-1.5 text-xs font-bold text-[#475069]">
              <MapPin className="h-3.5 w-3.5 text-[#4B3ED4] shrink-0" />
              <span>
                {formatHostelRoomAddress({
                  hostelCode: roomAddress.hostelCode,
                  blockCode: roomAddress.blockCode,
                  roomNumber: roomAddress.roomNumber,
                })}{' '}
                · Delivery {formatInrPaise(storeConfig.deliveryFeePaise)}
              </span>
            </p>
          </div>
          <Link
            href="/login"
            className="rounded-xl border border-[#E2E5F0] bg-white px-3 py-1.5 text-xs font-extrabold text-[#4B3ED4] hover:border-[#4B3ED4] transition-colors"
          >
            Edit Hostel / Details
          </Link>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-[#E2E5F0] text-[11px] font-bold text-[#475069]">
          <span className="flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" /> OTP Room Drop</span>
          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-[#4B3ED4]" /> Cash on Delivery &amp; UPI</span>
        </div>
      </section>

      <section aria-label="Choose Ordering Option" className="flex flex-col gap-5">
        <Link
          href="/snacks"
          className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-[#E2E5F0] bg-white p-6 sm:p-7 shadow-xs transition-all hover:border-[#4B3ED4] hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141D38] px-3 py-1 text-[10px] font-extrabold tracking-wider text-white">
                <Package className="h-3 w-3 text-[#F9BA3E]" /> {roomAddress.hostelCode} PANTRY · {availableSnacks.length} IN STOCK
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-[#141D38]">
                Nightbite Snacks
              </h2>
              <p className="text-xs sm:text-sm text-[#475069] max-w-md">
                Chips, cold drinks, chocolates &amp; instant noodles stocked inside {roomAddress.hostelCode} for fast room drop.
              </p>
            </div>
            <img
              src={siteMedia.snacksPortalImageUrl}
              alt="Nightbite Snacks"
              className="h-20 w-20 sm:h-24 sm:w-24 object-contain shrink-0 transition-transform group-hover:scale-105"
            />
          </div>
          <div className="mt-6 flex items-center justify-between border-t border-[#ECEEF6] pt-4 text-xs font-extrabold text-[#141D38]">
            <span className="text-[#15803D]">10–15 Min Drop to Room {roomAddress.roomNumber}</span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#141D38] px-4 py-2.5 text-white group-hover:bg-[#4B3ED4] transition-colors">
              Open Nightbite Snacks <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </Link>

        <Link
          href="/fresh-meals"
          className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border-2 border-[#C7C3F6] bg-[#F8F8FE] p-6 sm:p-7 shadow-xs transition-all hover:border-[#4B3ED4] hover:shadow-md"
        >
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEEDFC] border border-[#C7C3F6] px-3 py-1 text-[10px] font-extrabold tracking-wider text-[#4B3ED4]">
                <ChefHat className="h-3 w-3" /> CAMPUS CANTEEN · {canteenMeals.length} ITEMS
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-[#141D38]">
                Order from Canteen
              </h2>
              <p className="text-xs sm:text-sm text-[#475069] max-w-md">
                Hot wraps, masala Maggi &amp; freshly cooked canteen meals prepared on order and delivered to {roomAddress.hostelCode}.
              </p>
            </div>
            <img
              src={siteMedia.canteenPortalImageUrl}
              alt="Order from Canteen"
              className="h-20 w-20 sm:h-24 sm:w-24 object-contain shrink-0 transition-transform group-hover:scale-105"
            />
          </div>
          <div className="mt-6 flex items-center justify-between border-t border-[#C7C3F6]/60 pt-4 text-xs font-extrabold">
            <span className={storeConfig.canteenAccepting ? 'text-[#15803D]' : 'text-[#DC2626]'}>
              {storeConfig.canteenAccepting ? 'Kitchen Open · Fresh Prep (~14 Min)' : 'Kitchen Temporarily Paused'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#4B3ED4] px-4 py-2.5 text-white group-hover:bg-[#3D31B8] transition-colors">
              Open Order from Canteen <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </Link>
      </section>
    </div>
  );
}
