'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { NbProductCard } from '@nightbite/web-ui';
import { isCatalogProductAvailable, rankProductsByMerchandising } from '@nightbite/business-rules';
import type { CatalogProductView } from '@nightbite/domain-types';
import { useStore } from './StoreContext';
import { CATEGORIES } from '@/data/catalog';

export function CatalogGridView({
  title,
  subtitle,
  products,
  hideSourceFilter = false,
  hideCategoryPills = false,
  inlineCategoryFilter = false,
  excludeCategorySlugs = [],
}: {
  title: string;
  subtitle?: string;
  products: CatalogProductView[];
  hideSourceFilter?: boolean;
  hideCategoryPills?: boolean;
  inlineCategoryFilter?: boolean;
  excludeCategorySlugs?: string[];
}) {
  const { categories, cartItems, addToCart, decrementFromCart, favorites, toggleFavorite } = useStore();
  const [dietary, setDietary] = useState<'ALL' | 'VEG' | 'VEGAN'>('ALL');
  const [source, setSource] = useState<'ALL' | 'NIGHTBITE_STOCK' | 'CANTEEN_FRESH'>('ALL');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [inPageQuery, setInPageQuery] = useState('');
  const [sortBy, setSortBy] = useState<'relevance' | 'price_asc' | 'price_desc' | 'prep_asc'>('relevance');

  const visibleCategories = (categories.length > 0 ? categories : CATEGORIES).filter(
    (c) => !excludeCategorySlugs.includes(c.slug),
  );

  const filtered = useMemo(() => {
    const q = inPageQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      if (dietary !== 'ALL' && p.dietaryType !== dietary) return false;
      if (!hideSourceFilter && source !== 'ALL' && p.fulfillmentSource !== source) return false;
      if (inlineCategoryFilter && selectedCategory !== 'ALL' && p.categorySlug !== selectedCategory) return false;
      if (inStockOnly && !isCatalogProductAvailable(p)) return false;
      if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q) && !p.categoryName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    const byAvailabilityFirst = (a: CatalogProductView, b: CatalogProductView) =>
      (isCatalogProductAvailable(b) ? 1 : 0) - (isCatalogProductAvailable(a) ? 1 : 0);

    if (sortBy === 'price_asc') {
      return [...list].sort(
        (a, b) => byAvailabilityFirst(a, b) || a.disclosure.sellingPricePaise - b.disclosure.sellingPricePaise,
      );
    }
    if (sortBy === 'price_desc') {
      return [...list].sort(
        (a, b) => byAvailabilityFirst(a, b) || b.disclosure.sellingPricePaise - a.disclosure.sellingPricePaise,
      );
    }
    if (sortBy === 'prep_asc') {
      return [...list].sort((a, b) => byAvailabilityFirst(a, b) || a.prepTimeMinutes - b.prepTimeMinutes);
    }
    return rankProductsByMerchandising(list);
  }, [products, dietary, source, sortBy, hideSourceFilter, inlineCategoryFilter, selectedCategory, inStockOnly, inPageQuery]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-7 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E2E5F0] pb-4">
        <div>
          <span className="inline-flex items-center gap-1 rounded-md bg-[#EEEDFC] px-2 py-0.5 text-[10px] font-extrabold text-[#4B3ED4]">
            <Sparkles className="h-3 w-3" /> {filtered.length} PRODUCTS AVAILABLE
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-[#141D38] mt-1">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-[#475069]">{subtitle}</p>}
        </div>

        {!hideCategoryPills && (
          <div className="flex flex-wrap gap-1.5 text-xs">
            {inlineCategoryFilter ? (
              <>
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className={`rounded-full px-3 py-1.5 font-bold cursor-pointer transition-colors ${
                    selectedCategory === 'ALL'
                      ? 'bg-[#141D38] text-white'
                      : 'border border-[#E2E5F0] bg-white text-[#141D38] hover:border-[#4B3ED4]'
                  }`}
                >
                  All
                </button>
                {visibleCategories.map((c) => (
                  <button
                    key={c.slug}
                    type="button"
                    onClick={() => setSelectedCategory(c.slug)}
                    className={`rounded-full px-3 py-1.5 font-bold cursor-pointer transition-colors ${
                      selectedCategory === c.slug
                        ? 'bg-[#4B3ED4] text-white'
                        : 'border border-[#E2E5F0] bg-[#F4F5FA] text-[#475069] hover:border-[#4B3ED4] hover:text-[#4B3ED4]'
                    }`}
                  >
                    {c.name}
                  </button>
                ))}
              </>
            ) : (
              <>
                <Link href="/browse" className="rounded-full border border-[#E2E5F0] bg-white px-3 py-1.5 font-bold text-[#141D38] hover:border-[#4B3ED4]">
                  All
                </Link>
                {visibleCategories.map((c) => (
                  <Link
                    key={c.slug}
                    href={`/categories/${c.slug}`}
                    className="rounded-full border border-[#E2E5F0] bg-[#F4F5FA] px-3 py-1.5 font-bold text-[#475069] hover:border-[#4B3ED4] hover:text-[#4B3ED4]"
                  >
                    {c.name}
                  </Link>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-3 text-xs">
        <div className="flex flex-1 min-w-[180px] items-center gap-2 rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-1.5">
          <Search className="h-3.5 w-3.5 text-[#646E88] shrink-0" />
          <input
            type="search"
            value={inPageQuery}
            onChange={(e) => setInPageQuery(e.target.value)}
            placeholder={`Search in ${title}...`}
            aria-label={`Search in ${title}`}
            className="w-full bg-transparent text-xs text-[#141D38] placeholder:text-[#646E88] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setInStockOnly((v) => !v)}
          className={`rounded-lg px-2.5 py-1.5 font-bold cursor-pointer transition-colors ${
            inStockOnly ? 'bg-[#15803D] text-white' : 'border border-[#E2E5F0] bg-white text-[#475069] hover:text-[#141D38]'
          }`}
        >
          {inStockOnly ? '✓ In Stock Only' : 'In Stock Only'}
        </button>

        <div className="flex items-center gap-1.5">
          <SlidersHorizontal className="h-3.5 w-3.5 text-[#4B3ED4]" />
          <span className="font-bold text-[#475069]">Diet:</span>
          {(['ALL', 'VEG', 'VEGAN'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDietary(d)}
              className={`rounded-lg px-2.5 py-1.5 font-bold cursor-pointer transition-colors ${
                dietary === d ? 'bg-[#141D38] text-white' : 'border border-[#E2E5F0] bg-white text-[#475069] hover:text-[#141D38]'
              }`}
            >
              {d}
            </button>
          ))}
        </div>

        {!hideSourceFilter && (
          <div className="flex items-center gap-1.5">
            <span className="font-bold text-[#475069]">Source:</span>
            {(['ALL', 'NIGHTBITE_STOCK', 'CANTEEN_FRESH'] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSource(s)}
                className={`rounded-lg px-2.5 py-1.5 font-bold cursor-pointer transition-colors ${
                  source === s
                    ? s === 'CANTEEN_FRESH'
                      ? 'bg-[#4B3ED4] text-white'
                      : 'bg-[#141D38] text-white'
                    : 'border border-[#E2E5F0] bg-white text-[#475069] hover:text-[#141D38]'
                }`}
              >
                {s === 'ALL' ? 'All' : s === 'NIGHTBITE_STOCK' ? 'Ready Stock' : 'Fresh Canteen'}
              </button>
            ))}
          </div>
        )}

        <label className="ml-auto flex items-center gap-2">
          <span className="font-bold text-[#475069]">Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-1.5 font-bold text-[#141D38]"
          >
            <option value="relevance">Popular &amp; Top Selling</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="prep_asc">Fastest Ready</option>
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-10 text-center space-y-2">
          <p className="font-display text-base font-extrabold text-[#141D38]">No matching products found</p>
          <p className="text-xs text-[#646E88]">Try clearing dietary/source filters or check back after restock.</p>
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
              isFavorite={favorites.includes(p.id)}
              onToggleFavorite={(prod) => toggleFavorite(prod.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
