'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { SlidersHorizontal, Sparkles } from 'lucide-react';
import { NbProductCard } from '@nightbite/web-ui';
import type { CatalogProductView } from '@nightbite/domain-types';
import { useStore } from './StoreContext';
import { CATEGORIES } from '@/data/catalog';

export function CatalogGridView({
  title,
  subtitle,
  products,
}: {
  title: string;
  subtitle?: string;
  products: CatalogProductView[];
}) {
  const { cartItems, addToCart, decrementFromCart } = useStore();
  const [dietary, setDietary] = useState<'ALL' | 'VEG' | 'VEGAN'>('ALL');
  const [source, setSource] = useState<'ALL' | 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH'>('ALL');
  const [sortBy, setSortBy] = useState<'relevance' | 'price_asc' | 'price_desc' | 'prep_asc'>('relevance');

  const filtered = useMemo(() => {
    const list = products.filter((p) => {
      if (dietary !== 'ALL' && p.dietaryType !== dietary) return false;
      if (source !== 'ALL' && p.fulfillmentSource !== source) return false;
      return true;
    });
    if (sortBy === 'price_asc') return [...list].sort((a, b) => a.disclosure.sellingPricePaise - b.disclosure.sellingPricePaise);
    if (sortBy === 'price_desc') return [...list].sort((a, b) => b.disclosure.sellingPricePaise - a.disclosure.sellingPricePaise);
    if (sortBy === 'prep_asc') return [...list].sort((a, b) => a.prepTimeMinutes - b.prepTimeMinutes);
    return list;
  }, [products, dietary, source, sortBy]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E8F0] pb-4">
        <div>
          <span className="inline-flex items-center gap-1 rounded-md bg-[#F0FDF4] px-2 py-0.5 text-[10px] font-extrabold text-[#0C831F]">
            <Sparkles className="h-3 w-3" /> {filtered.length} PRODUCTS AVAILABLE
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-[#181818] mt-1">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-[#4B5563]">{subtitle}</p>}
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap gap-1.5 text-xs">
          <Link href="/browse" className="rounded-full border border-[#E2E8F0] bg-white px-3 py-1.5 font-bold text-[#181818] hover:border-[#0C831F]">
            All
          </Link>
          {CATEGORIES.map((c) => (
            <Link
              key={c.slug}
              href={`/categories/${c.slug}`}
              className="rounded-full border border-[#E2E8F0] bg-[#F4F6FB] px-3 py-1.5 font-bold text-[#4B5563] hover:border-[#0C831F] hover:text-[#181818]"
            >
              {c.name}
            </Link>
          ))}
        </div>
      </div>

      {/* Filter & Sort Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-3 text-xs">
        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#0C831F]" />
          <span className="font-bold text-[#4B5563]">Diet:</span>
          {(['ALL', 'VEG', 'VEGAN'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDietary(d)}
              className={`rounded-lg px-2.5 py-1.5 font-bold cursor-pointer transition-colors ${
                dietary === d ? 'bg-[#0C831F] text-white' : 'border border-[#E2E8F0] bg-white text-[#4B5563] hover:text-[#181818]'
              }`}
            >
              {d}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-bold text-[#4B5563]">Source:</span>
          {(['ALL', 'NIGHTBITE_STOCK', 'CANTEEN_FRESH'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSource(s)}
              className={`rounded-lg px-2.5 py-1.5 font-bold cursor-pointer transition-colors ${
                source === s
                  ? s === 'CANTEEN_FRESH'
                    ? 'bg-[#4C1D95] text-white'
                    : 'bg-[#181818] text-white'
                  : 'border border-[#E2E8F0] bg-white text-[#4B5563] hover:text-[#181818]'
              }`}
            >
              {s === 'ALL' ? 'All' : s === 'NIGHTBITE_STOCK' ? '15-Min Stock' : 'Fresh Canteen'}
            </button>
          ))}
        </div>

        <label className="ml-auto flex items-center gap-2">
          <span className="font-bold text-[#4B5563]">Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-[#E2E8F0] bg-white px-2.5 py-1.5 font-bold text-[#181818]"
          >
            <option value="relevance">Relevance</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="prep_asc">Fastest Ready</option>
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E8F0] bg-[#F8FAFC] p-10 text-center space-y-2">
          <p className="font-display text-base font-extrabold text-[#181818]">No matching products found</p>
          <p className="text-xs text-[#6B7280]">Try clearing dietary/source filters or check back after restock.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {filtered.map((p) => (
            <NbProductCard
              key={p.variantId}
              product={p}
              quantityInCart={cartItems.find((i) => i.variantId === p.variantId)?.quantity ?? 0}
              onAdd={addToCart}
              onDecrement={decrementFromCart}
              href={`/products/${p.slug}`}
            />
          ))}
        </div>
      )}
    </div>
  );
}
