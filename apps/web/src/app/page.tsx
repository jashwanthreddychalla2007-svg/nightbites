'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Package,
  ShieldCheck,
  Sparkles,
  Truck,
  Utensils,
} from 'lucide-react';
import { NbProductCard } from '@nightbite/web-ui';
import { isCatalogProductAvailable, rankProductsByMerchandising } from '@nightbite/business-rules';
import { formatHostelRoomAddress } from '@nightbite/localization';
import { CATEGORIES, HERO_BANNERS } from '@/data/catalog';
import { useStore } from '@/components/StoreContext';
import type { CatalogProductView } from '@nightbite/domain-types';

function CategoryCarouselRow({
  title,
  seeAllHref,
  products,
}: {
  title: string;
  seeAllHref: string;
  products: CatalogProductView[];
}) {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const { cartItems, addToCart, decrementFromCart } = useStore();

  if (products.length === 0) return null;

  const scrollBy = (offset: number) => {
    scrollerRef.current?.scrollBy({ left: offset, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#141D38]">{title}</h3>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollBy(-420)}
              aria-label={`Scroll ${title} left`}
              className="rounded-full border border-[#E2E5F0] bg-white p-1.5 hover:border-[#141D38] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(420)}
              aria-label={`Scroll ${title} right`}
              className="rounded-full border border-[#E2E5F0] bg-white p-1.5 hover:border-[#141D38] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Link href={seeAllHref} className="text-xs font-extrabold text-[#4B3ED4] hover:underline">
            See all →
          </Link>
        </div>
      </div>

      <div ref={scrollerRef} className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth">
        {products.map((product) => (
          <div key={product.variantId} className="w-[168px] sm:w-[192px] lg:w-[208px] shrink-0 snap-start">
            <NbProductCard
              product={product}
              quantityInCart={cartItems.find((i) => i.variantId === product.variantId)?.quantity ?? 0}
              onAdd={addToCart}
              onDecrement={decrementFromCart}
              href={`/products/${product.slug}`}
            />
          </div>
        ))}
      </div>
    </section>
  );
}

export default function HomePage() {
  const { catalog, roomAddress, customerSession, storeConfig, banners, categories, siteMedia, orders, trendingIds } = useStore();
  const [slideIdx, setSlideIdx] = useState(0);

  const categoryCards =
    categories.length > 0
      ? categories.map((c) => {
          const fallback = CATEGORIES.find((x) => x.slug === c.slug);
          return {
            slug: c.slug,
            name: c.name,
            badge: fallback?.badge ?? 'Campus Pick',
            imageUrl: siteMedia.categoryImages[c.slug] ?? fallback?.imageUrl ?? '/images/products/chips.svg',
          };
        })
      : CATEGORIES.map((c) => ({
          ...c,
          imageUrl: siteMedia.categoryImages[c.slug] ?? c.imageUrl,
        }));

  const carouselSlides = banners.length > 0
    ? banners.map((b) => ({
        href: b.ctaHref || '/snacks',
        imageUrl: b.imageUrl && b.imageUrl !== '/images/brand/banner-late-night.svg' ? b.imageUrl : '/images/banners/banner-1.svg',
        alt: `${b.title} — ${b.subtitle}`,
      }))
    : HERO_BANNERS;
  const safeSlideIdx = slideIdx % carouselSlides.length;
  const activeBanner = carouselSlides[safeSlideIdx] ?? carouselSlides[0]!;
  const ourSnacks = rankProductsByMerchandising(catalog.filter((p) => p.fulfillmentSource === 'NIGHTBITE_STOCK'));
  const canteenMeals = rankProductsByMerchandising(catalog.filter((p) => p.fulfillmentSource === 'CANTEEN_FRESH'));
  const budgetUnder49 = rankProductsByMerchandising(
    catalog.filter((p) => isCatalogProductAvailable(p) && p.disclosure.sellingPricePaise <= 4900),
  );
  const availableRanked = rankProductsByMerchandising(catalog.filter(isCatalogProductAvailable));
  const buyAgainItems = customerSession.isSignedIn
    ? Array.from(
        new Set(
          orders
            .flatMap((o) => o.items)
            .map((i) => catalog.find((p) => p.variantId === i.variantId || p.variants?.some((v) => v.variantId === i.variantId) || p.name === i.title)?.id)
            .filter((id): id is string => Boolean(id)),
        ),
      )
        .map((id) => catalog.find((p) => p.id === id))
        .filter((p): p is CatalogProductView => Boolean(p))
    : [];
  const trendingCandidates =
    trendingIds.length > 0
      ? trendingIds
          .map((id) => catalog.find((p) => p.id === id))
          .filter((p): p is CatalogProductView => Boolean(p))
          .filter(isCatalogProductAvailable)
      : [];
  const trendingSeen = new Set(trendingCandidates.map((p) => p.id));
  const trendingProducts = rankProductsByMerchandising([
    ...trendingCandidates,
    ...availableRanked.filter((p) => !trendingSeen.has(p.id)),
  ]).slice(0, 6);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 pt-4 pb-12">
      <section aria-label="Campus highlights" className="relative overflow-hidden rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] shadow-xs">
        <Link href={activeBanner.href} className="block aspect-[5/1] min-h-[120px] w-full">
          <img src={activeBanner.imageUrl} alt={activeBanner.alt} className="h-full w-full object-cover" />
        </Link>
        {carouselSlides.length > 1 && (
          <div className="absolute bottom-3 right-3 flex items-center gap-1.5 rounded-full border border-[#E2E5F0] bg-white/95 px-2 py-1 shadow-xs">
            <button
              type="button"
              onClick={() => setSlideIdx((i) => (i - 1 + carouselSlides.length) % carouselSlides.length)}
              aria-label="Previous banner"
              className="rounded-full p-1 text-[#141D38] transition-colors hover:bg-[#F3F4F8] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <div className="flex items-center gap-1 px-1">
              {carouselSlides.map((_, idx) => (
                <button
                  key={`banner-dot-${idx}`}
                  type="button"
                  onClick={() => setSlideIdx(idx)}
                  aria-label={`Go to banner ${idx + 1}`}
                  className={`h-1.5 rounded-full transition-all cursor-pointer ${
                    idx === slideIdx % carouselSlides.length ? 'w-4 bg-[#4B3ED4]' : 'w-1.5 bg-[#C7C3F6]'
                  }`}
                />
              ))}
            </div>
            <button
              type="button"
              onClick={() => setSlideIdx((i) => (i + 1) % carouselSlides.length)}
              aria-label="Next banner"
              className="rounded-full p-1 text-[#141D38] transition-colors hover:bg-[#F3F4F8] cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] px-4 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <MapPin className="h-4 w-4 text-[#4B3ED4]" />
          <span className="font-bold text-[#141D38]">
            Delivering to:{' '}
            {formatHostelRoomAddress({
              hostelCode: roomAddress.hostelCode,
              blockCode: roomAddress.blockCode,
              roomNumber: roomAddress.roomNumber,
              emptyRoomLabel: 'Select Room',
            })}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-black ${
              storeConfig.isOpenNow ? 'bg-[#DCFCE7] text-[#15803D]' : 'bg-[#FEE2E2] text-[#DC2626]'
            }`}
          >
            {storeConfig.isOpenNow ? `LIVE · ${storeConfig.activeWindowLabel} IST` : `CLOSED · ${storeConfig.activeWindowLabel} IST`}
          </span>
          {!customerSession.isSignedIn && (
            <Link href="/login" className="rounded-lg bg-[#EEEDFC] border border-[#C7C3F6] px-2.5 py-0.5 font-extrabold text-[#4B3ED4] hover:bg-[#4B3ED4] hover:text-white transition-colors">
              Sign in &amp; Set Room No →
            </Link>
          )}
        </div>
        <div className="flex items-center gap-4 text-[11px] font-bold text-[#475069]">
          <span className="flex items-center gap-1"><ShieldCheck className="h-3.5 w-3.5 text-[#15803D]" /> OTP Room Drop</span>
          <span className="flex items-center gap-1"><Clock className="h-3.5 w-3.5 text-[#4B3ED4]" /> Cash on Delivery &amp; UPI</span>
        </div>
      </section>
      <section aria-label="Choose Storefront" className="grid gap-4 md:grid-cols-2">
        <Link
          href="/snacks"
          className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[#E2E5F0] bg-white p-6 shadow-xs transition-all hover:border-[#4B3ED4] hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#141D38] px-3 py-1 text-[10px] font-extrabold tracking-wider text-white">
                <Package className="h-3 w-3 text-[#F9BA3E]" /> NIGHTBITE PANTRY · {ourSnacks.length} ITEMS
              </span>
              <h1 className="font-display text-2xl sm:text-3xl font-black text-[#141D38]">
                Our Snacks &amp; Drinks
              </h1>
              <p className="text-xs sm:text-sm text-[#475069] max-w-md">
                Chips, cold brew coffee, chocolates, cup noodles &amp; biscuits stocked in our campus pantry. Ready for instant room drop in 10–15 mins.
              </p>
            </div>
            <img src={siteMedia.snacksPortalImageUrl} alt="Our Snacks and Drinks" className="h-20 w-20 sm:h-24 sm:w-24 object-contain shrink-0 transition-transform group-hover:scale-105" />
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-[#ECEEF6] pt-4 text-xs font-extrabold text-[#141D38]">
            <span className="text-[#15803D]">In Stock · Instant Dispatch</span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#141D38] px-4 py-2 text-white group-hover:bg-[#4B3ED4] transition-colors">
              Open Our Snacks <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </Link>

        <Link
          href="/fresh-meals"
          className="group relative flex flex-col justify-between overflow-hidden rounded-3xl border border-[#C7C3F6] bg-[#F8F8FE] p-6 shadow-xs transition-all hover:border-[#4B3ED4] hover:shadow-md"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#EEEDFC] border border-[#C7C3F6] px-3 py-1 text-[10px] font-extrabold tracking-wider text-[#4B3ED4]">
                <ChefHat className="h-3 w-3" /> CAMPUS KITCHEN · {canteenMeals.length} ITEMS
              </span>
              <h2 className="font-display text-2xl sm:text-3xl font-black text-[#141D38]">
                Order from Canteen
              </h2>
              <p className="text-xs sm:text-sm text-[#475069] max-w-md">
                Hot paneer wraps, double-cheese masala Maggi &amp; freshly prepared hostel canteen meals cooked on order with spice choices.
              </p>
            </div>
            <img src={siteMedia.canteenPortalImageUrl} alt="Campus Canteen Fresh Meals" className="h-20 w-20 sm:h-24 sm:w-24 object-contain shrink-0 transition-transform group-hover:scale-105" />
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-[#C7C3F6]/50 pt-4 text-xs font-extrabold">
            <span className={storeConfig.canteenAccepting ? 'text-[#15803D]' : 'text-[#DC2626]'}>
              {storeConfig.canteenAccepting ? 'Kitchen Open · ~14 Min Prep' : 'Kitchen Temporarily Paused'}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-xl bg-[#4B3ED4] px-4 py-2 text-white group-hover:bg-[#3D31B8] transition-colors">
              Order Fresh Meals <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </div>
        </Link>
      </section>
      <section aria-labelledby="cat-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="cat-heading" className="font-display text-lg sm:text-xl font-extrabold text-[#141D38]">Browse by Category</h2>
          <Link href="/browse" className="text-xs font-extrabold text-[#4B3ED4] hover:underline">
            View all products
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {categoryCards.map((cat) => (
            <Link
              key={cat.slug}
              href={cat.slug === 'fresh-meals' ? '/fresh-meals' : `/categories/${cat.slug}`}
              className="group flex flex-col items-center rounded-2xl border border-[#E2E5F0] bg-white p-3 text-center transition-all hover:border-[#4B3ED4]/45 hover:shadow-sm"
            >
              <div className="aspect-square w-full overflow-hidden rounded-xl bg-[#F4F5FA] p-2.5 flex items-center justify-center">
                <img src={cat.imageUrl} alt={cat.name} className="h-full w-full object-contain group-hover:scale-105 transition-transform" />
              </div>
              <span className="mt-2 text-[11px] font-extrabold tracking-wide text-[#141D38]">{cat.name}</span>
              <span className="text-[10px] font-semibold text-[#646E88]">{cat.badge}</span>
            </Link>
          ))}
        </div>
      </section>

      <div className="space-y-8 pt-2">
        {buyAgainItems.length > 0 && (
          <CategoryCarouselRow title="BUY AGAIN · QUICK REORDER" seeAllHref="/orders" products={buyAgainItems} />
        )}
        <CategoryCarouselRow title="TRENDING ON CAMPUS" seeAllHref="/browse" products={trendingProducts} />
        {budgetUnder49.length > 0 && (
          <CategoryCarouselRow title="STUDENT BUDGET · UNDER ₹49" seeAllHref="/offers" products={budgetUnder49} />
        )}
        <CategoryCarouselRow title="OUR SNACKS & BEVERAGES (NIGHTBITE PANTRY)" seeAllHref="/snacks" products={ourSnacks} />
        <CategoryCarouselRow title="ORDER FROM CAMPUS CANTEEN (COOKED FRESH)" seeAllHref="/fresh-meals" products={canteenMeals} />
      </div>
    </div>
  );
}
