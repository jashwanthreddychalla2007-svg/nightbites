'use client';

import React, { useRef, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight, ShoppingBag, Truck } from 'lucide-react';
import { NbProductCard } from '@nightbite/web-ui';
import { CATEGORIES, HERO_BANNERS, SYNTHETIC_DEMO_CATALOG } from '@/data/catalog';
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

  const scrollBy = (offset: number) => {
    scrollerRef.current?.scrollBy({ left: offset, behavior: 'smooth' });
  };

  return (
    <section className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-display text-base sm:text-lg font-extrabold tracking-tight">{title}</h3>
        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1">
            <button
              type="button"
              onClick={() => scrollBy(-420)}
              aria-label={`Scroll ${title} left`}
              className="rounded-full border border-[var(--nb-border)] bg-[var(--nb-surface)] p-1.5 hover:border-[var(--nb-primary)] cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(420)}
              aria-label={`Scroll ${title} right`}
              className="rounded-full border border-[var(--nb-border)] bg-[var(--nb-surface)] p-1.5 hover:border-[var(--nb-primary)] cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <Link href={seeAllHref} className="text-xs font-bold text-[var(--nb-primary-link)] hover:underline">
            see all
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
  const [slideIdx, setSlideIdx] = useState(0);

  const activeBanner = HERO_BANNERS[slideIdx] ?? HERO_BANNERS[0];

  const snacks = SYNTHETIC_DEMO_CATALOG.filter((p) => p.categorySlug === 'chips-crisps' || p.categorySlug === 'study-combos');
  const drinksAndNoodles = SYNTHETIC_DEMO_CATALOG.filter((p) => p.categorySlug === 'cold-beverages' || p.categorySlug === 'instant-meals');
  const chocolates = SYNTHETIC_DEMO_CATALOG.filter((p) => p.categorySlug === 'chocolates-sweets');
  const freshMeals = SYNTHETIC_DEMO_CATALOG.filter((p) => p.fulfillmentSource === 'CANTEEN_FRESH');

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 pt-5 pb-8">
      {/* 1. Compact 5:1 Promotional Banner Carousel */}
      <section aria-label="Promotional highlights" className="space-y-3">
        <div className="relative overflow-hidden rounded-xl sm:rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)]">
          <Link href={activeBanner.href} className="block aspect-[5/1] min-h-[110px] w-full">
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
            className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white hover:bg-black/75 cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setSlideIdx((i) => (i + 1) % HERO_BANNERS.length)}
            aria-label="Next banner"
            className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-black/50 p-1.5 text-white hover:bg-black/75 cursor-pointer"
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
                  idx === slideIdx ? 'w-6 bg-[var(--nb-primary)]' : 'w-2 bg-white/60'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Quick Actions Bar (SHOP NOW + TRACK ORDER) */}
        <div className="flex flex-wrap items-center gap-3">
          <a
            href="#available-products"
            className="inline-flex h-[44px] items-center gap-2 rounded-xl bg-[var(--nb-primary)] px-5 text-xs font-extrabold tracking-wide text-[var(--nb-on-primary)] hover:brightness-105"
          >
            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
            SHOP NOW
          </a>
          <Link
            href="/orders"
            className="inline-flex h-[44px] items-center gap-2 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-bg)] px-5 text-xs font-extrabold tracking-wide hover:bg-[var(--nb-surface)]"
          >
            <Truck className="h-4 w-4 text-[var(--nb-primary)]" aria-hidden="true" />
            TRACK ORDER
          </Link>
        </div>
      </section>

      {/* 2. Shop by Category (3 cols mobile -> 6 cols desktop, compact square-ish cards) */}
      <section aria-labelledby="cat-heading" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 id="cat-heading" className="font-display text-lg sm:text-xl font-extrabold">Shop by Category</h2>
          <Link href="/browse" className="text-xs font-bold text-[var(--nb-primary-link)] hover:underline">
            see all
          </Link>
        </div>
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-6">
          {CATEGORIES.map((cat) => (
            <Link
              key={cat.slug}
              href={`/categories/${cat.slug}`}
              className="group flex flex-col items-center rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-3 text-center transition-colors hover:border-[var(--nb-primary)]"
            >
              <div className="aspect-square w-full overflow-hidden rounded-xl bg-[var(--nb-surface)] p-2 flex items-center justify-center">
                <img src={cat.imageUrl} alt={cat.name} className="h-full w-full object-contain group-hover:scale-105 transition-transform" />
              </div>
              <span className="mt-2 text-[11px] font-extrabold tracking-wide text-[var(--nb-text)]">
                {cat.name}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* 3. Available Products — Horizontal Category Shelves */}
      <section id="available-products" aria-labelledby="avail-heading" className="space-y-7 pt-2">
        <div className="flex items-center justify-between border-b border-[var(--nb-border)] pb-2">
          <h2 id="avail-heading" className="font-display text-lg sm:text-xl font-extrabold">Available Products</h2>
          <Link href="/browse" className="text-xs font-bold text-[var(--nb-primary-link)] hover:underline">
            view full catalog
          </Link>
        </div>

        <CategoryCarouselRow title="CHIPS, PUFFS & COMBOS" seeAllHref="/categories/chips-crisps" products={snacks} />
        <CategoryCarouselRow title="COLD DRINKS & INSTANT CUP NOODLES" seeAllHref="/categories/cold-beverages" products={drinksAndNoodles} />
        <CategoryCarouselRow title="FRESHLY PREPARED CANTEEN MEALS" seeAllHref="/fresh-meals" products={freshMeals} />
        <CategoryCarouselRow title="CHOCOLATES & COOKIES" seeAllHref="/categories/chocolates-sweets" products={chocolates} />
      </section>
    </div>
  );
}
