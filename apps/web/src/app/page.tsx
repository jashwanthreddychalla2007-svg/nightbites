'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ShoppingBag, Truck, Zap, Utensils, Sparkles } from 'lucide-react';
import { NbProductCard } from '@nightbite/web-ui';
import { CATEGORIES, HERO_BANNERS } from '@/data/catalog';
import { useStore } from '@/components/StoreContext';
import type { CatalogProductView } from '@nightbite/domain-types';

type VerticalIntent = 'all' | 'fast_stock' | 'fresh_kitchen' | 'budget';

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
        <h3 className="font-display text-base sm:text-lg font-extrabold tracking-tight text-[#111827]">{title}</h3>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollBy(-420)}
              aria-label={`Scroll ${title} left`}
              className="rounded-full border border-[#E5E7EB] bg-white p-1.5 hover:border-[#111827] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(420)}
              aria-label={`Scroll ${title} right`}
              className="rounded-full border border-[#E5E7EB] bg-white p-1.5 hover:border-[#111827] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Link href={seeAllHref} className="text-xs font-extrabold text-[#C2410C] hover:underline">
            See all
          </Link>
        </div>
      </div>

      <div
        ref={scrollerRef}
        className="flex gap-3.5 overflow-x-auto pb-2 snap-x snap-mandatory scroll-smooth"
      >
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
  const { catalog } = useStore();
  const [slideIdx, setSlideIdx] = useState(0);
  const [intent, setIntent] = useState<VerticalIntent>('all');

  const activeBanner = HERO_BANNERS[slideIdx] ?? HERO_BANNERS[0];

  const intentFiltered = catalog.filter((p) => {
    if (intent === 'fast_stock') return p.fulfillmentSource === 'NIGHTBITE_STOCK';
    if (intent === 'fresh_kitchen') return p.fulfillmentSource === 'CANTEEN_FRESH';
    if (intent === 'budget') return p.disclosure.sellingPricePaise <= 5000;
    return true;
  });

  const snacks = intentFiltered.filter((p) => p.categorySlug === 'chips-crisps' || p.categorySlug === 'study-combos');
  const drinksAndNoodles = intentFiltered.filter((p) => p.categorySlug === 'cold-beverages' || p.categorySlug === 'instant-meals');
  const chocolates = intentFiltered.filter((p) => p.categorySlug === 'chocolates-sweets');
  const freshMeals = intentFiltered.filter((p) => p.fulfillmentSource === 'CANTEEN_FRESH');
  const customAdded = intentFiltered.filter(
    (p) =>
      p.categorySlug !== 'chips-crisps' &&
      p.categorySlug !== 'study-combos' &&
      p.categorySlug !== 'cold-beverages' &&
      p.categorySlug !== 'instant-meals' &&
      p.categorySlug !== 'chocolates-sweets' &&
      p.fulfillmentSource !== 'CANTEEN_FRESH',
  );

  return (
    <div className="mx-auto max-w-7xl space-y-7 px-4 pt-5 pb-10">
      {/* 1. Compact White Editorial Promotional Banner Carousel */}
      <section aria-label="Promotional highlights" className="space-y-3">
        <div className="relative overflow-hidden rounded-2xl border border-[#E5E7EB] bg-white shadow-xs">
          <Link href={activeBanner.href} className="block aspect-[5/1] min-h-[115px] w-full">
            <img
              src={activeBanner.imageUrl}
              alt={activeBanner.alt}
              className="h-full w-full object-cover"
            />
          </Link>
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i - 1 + HERO_BANNERS.length) % HERO_BANNERS.length)}
            aria-label="Previous banner"
            className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-[#E5E7EB] bg-white/95 p-1.5 text-[#111827] shadow-xs hover:bg-white cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i + 1) % HERO_BANNERS.length)}
            aria-label="Next banner"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-[#E5E7EB] bg-white/95 p-1.5 text-[#111827] shadow-xs hover:bg-white cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 flex gap-1.5" role="tablist" aria-label="Banner slides">
            {HERO_BANNERS.map((b, idx) => (
              <button
                key={b.id}
                type="button"
                role="tab"
                aria-selected={idx === slideIdx}
                aria-label={`Slide ${idx + 1}`}
                onClick={() => setSlideIdx(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === slideIdx ? 'w-6 bg-[#111827]' : 'w-2 bg-[#D1D5DB]'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Action Buttons + Clean Pill Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="#available-products"
              className="inline-flex h-[42px] items-center gap-2 rounded-xl bg-[#111827] px-5 text-xs font-extrabold tracking-wide text-white hover:bg-[#1F2937]"
            >
              <ShoppingBag className="h-4 w-4 text-[#FB923C]" aria-hidden="true" />
              SHOP NOW
            </a>
            <Link
              href="/orders"
              className="inline-flex h-[42px] items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-5 text-xs font-extrabold tracking-wide text-[#111827] hover:bg-[#F7F8FA]"
            >
              <Truck className="h-4 w-4 text-[#C2410C]" aria-hidden="true" />
              TRACK ORDER
            </Link>
          </div>

          <div role="tablist" aria-label="Storefront verticals" className="flex flex-wrap gap-1.5 text-xs font-bold">
            {[
              { id: 'all' as const, label: 'All Cravings', icon: <Sparkles className="h-3.5 w-3.5" /> },
              { id: 'fast_stock' as const, label: 'Ready Stock', icon: <Zap className="h-3.5 w-3.5" /> },
              { id: 'fresh_kitchen' as const, label: 'Fresh Canteen', icon: <Utensils className="h-3.5 w-3.5" /> },
              { id: 'budget' as const, label: 'Under ₹50', icon: null },
            ].map((pill) => {
              const active = intent === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setIntent(pill.id)}
                  className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 transition-colors cursor-pointer ${
                    active
                      ? pill.id === 'fresh_kitchen'
                        ? 'bg-[#C2410C] text-white'
                        : 'bg-[#111827] text-white'
                      : 'border border-[#E5E7EB] bg-[#F7F8FA] text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  {pill.icon}
                  {pill.label}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Shop by Category (Clean White Tiles) */}
      <section aria-labelledby="cat-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="cat-heading" className="font-display text-lg sm:text-xl font-extrabold text-[#111827]">Shop by Category</h2>
          <Link href="/browse" className="text-xs font-extrabold text-[#C2410C] hover:underline">
            See all
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={`/categories/${cat.slug}`}
              className="group flex flex-col items-center rounded-2xl border border-[#E5E7EB] bg-white p-3 text-center transition-all hover:border-[#111827]/40 hover:shadow-sm"
            >
              <div className="aspect-square w-full overflow-hidden rounded-xl bg-[#F7F8FA] p-2.5 flex items-center justify-center">
                <img src={cat.imageUrl} alt={cat.name} className="h-full w-full object-contain group-hover:scale-105 transition-transform" />
              </div>
              <span className="mt-2 text-[11px] font-extrabold tracking-wide text-[#111827]">
                {cat.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Available Products — White Editorial Product Shelves */}
      <section id="available-products" aria-labelledby="avail-heading" className="space-y-7 pt-2">
        <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-2">
          <h2 id="avail-heading" className="font-display text-lg sm:text-xl font-extrabold text-[#111827]">Available Products</h2>
          <Link href="/browse" className="text-xs font-extrabold text-[#C2410C] hover:underline">
            View full catalog
          </Link>
        </div>

        <CategoryCarouselRow title="CHIPS, PUFFS & COMBOS" seeAllHref="/categories/chips-crisps" products={snacks} />
        <CategoryCarouselRow title="COLD DRINKS & INSTANT CUP NOODLES" seeAllHref="/categories/cold-beverages" products={drinksAndNoodles} />
        <CategoryCarouselRow title="FRESHLY PREPARED CANTEEN MEALS" seeAllHref="/fresh-meals" products={freshMeals} />
        <CategoryCarouselRow title="CHOCOLATES & COOKIES" seeAllHref="/categories/chocolates-sweets" products={chocolates} />
        {customAdded.length > 0 && (
          <CategoryCarouselRow title="NEWLY ADDED IN CAMPUS STORE" seeAllHref="/browse" products={customAdded} />
        )}
      </section>
    </div>
  );
}
