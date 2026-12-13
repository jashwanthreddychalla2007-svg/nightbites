'use client';

import React, { useMemo, useState } from 'react';
import { NbProductCard } from '@nightbite/web-ui';
import type { CatalogProductView } from '@nightbite/domain-types';
import { useStore } from './StoreContext';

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
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-[var(--nb-text-secondary)]">{subtitle}</p>}
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-3 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="font-bold text-[var(--nb-text-muted)]">Dietary:</span>
          {(['ALL', 'VEG', 'VEGAN'] as const).map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDietary(d)}
              className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                dietary === d ? 'bg-[var(--nb-primary)] text-[var(--nb-on-primary)]' : 'bg-[var(--nb-bg)] text-[var(--nb-text-secondary)]'
              }`}
            >
              {d}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="font-bold text-[var(--nb-text-muted)]">Source:</span>
          {(['ALL', 'NIGHTBITE_STOCK', 'CANTEEN_FRESH'] as const).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSource(s)}
              className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                source === s ? 'bg-[var(--nb-primary)] text-[var(--nb-on-primary)]' : 'bg-[var(--nb-bg)] text-[var(--nb-text-secondary)]'
              }`}
            >
              {s === 'ALL' ? 'All' : s === 'NIGHTBITE_STOCK' ? 'Ready Stock' : 'Fresh Canteen'}
            </button>
          ))}
        </div>

        <label className="ml-auto flex items-center gap-2">
          <span className="font-bold text-[var(--nb-text-muted)]">Sort:</span>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="rounded-lg border border-[var(--nb-border)] bg-[var(--nb-bg)] px-2.5 py-1 font-semibold"
          >
            <option value="relevance">Relevance</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
            <option value="prep_asc">Fastest Ready</option>
          </select>
        </label>
      </div>

      {filtered.length === 0 ? (
        <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-8 text-center">
          <p className="font-bold">No matching products found.</p>
          <p className="mt-1 text-xs text-[var(--nb-text-muted)]">Try clearing filters or searching for chips, coffee, Maggi, or paneer wrap.</p>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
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
