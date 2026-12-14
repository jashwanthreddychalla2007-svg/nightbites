'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';
import { isCatalogProductAvailable, rankProductsByMerchandising } from '@nightbite/business-rules';

function SearchContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get('q') ?? '';
  const { catalog, recentSearches, recordSearch, clearRecentSearches, searchCatalogApi } = useStore();
  const [query, setQuery] = useState(initialQ);
  const [priceBand, setPriceBand] = useState<'ALL' | 'UNDER_49' | '50_99' | '100_PLUS'>('ALL');
  const [brandFilter, setBrandFilter] = useState<string>('ALL');
  const [apiMatchIds, setApiMatchIds] = useState<string[] | null>(null);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setApiMatchIds(null);
      return;
    }
    let active = true;
    const t = setTimeout(() => {
      void searchCatalogApi(trimmed).then((ids) => {
        if (active) setApiMatchIds(ids);
      });
    }, 180);
    return () => {
      active = false;
      clearTimeout(t);
    };
  }, [query, searchCatalogApi]);

  const sellers = useMemo(
    () => Array.from(new Set(catalog.map((p) => p.sellerDisplayName))).sort(),
    [catalog],
  );

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const apiSet = new Set(apiMatchIds ?? []);
    const base = !q
      ? catalog
      : catalog.filter(
          (p) =>
            apiSet.has(p.id) ||
            p.name.toLowerCase().includes(q) ||
            p.categoryName.toLowerCase().includes(q) ||
            p.sku.toLowerCase().includes(q) ||
            p.disclosure.ingredientsText.toLowerCase().includes(q),
        );

    return base.filter((p) => {
      if (brandFilter !== 'ALL' && p.sellerDisplayName !== brandFilter) return false;
      const rs = p.disclosure.sellingPricePaise;
      if (priceBand === 'UNDER_49' && rs > 4900) return false;
      if (priceBand === '50_99' && (rs < 5000 || rs > 9900)) return false;
      if (priceBand === '100_PLUS' && rs < 10000) return false;
      return true;
    });
  }, [catalog, query, apiMatchIds, priceBand, brandFilter]);

  const popularFallback = useMemo(
    () => rankProductsByMerchandising(catalog.filter(isCatalogProductAvailable)).slice(0, 4),
    [catalog],
  );

  return (
    <div>
      <div className="mx-auto max-w-7xl px-4 pt-6 space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            recordSearch(query);
          }}
          className="flex gap-2"
        >
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search chips, maggi, wraps, cold coffee (typo-tolerant)..."
            aria-label="Search query"
            className="flex-1 rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] px-4 py-2.5 text-sm text-[#141D38]"
          />
          <button
            type="submit"
            className="rounded-xl bg-[#141D38] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#4B3ED4] cursor-pointer"
          >
            Search
          </button>
        </form>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-bold text-[#646E88]">Price:</span>
          {([
            { id: 'ALL', label: 'Any Price' },
            { id: 'UNDER_49', label: 'Under ₹49' },
            { id: '50_99', label: '₹50 – ₹99' },
            { id: '100_PLUS', label: '₹100+' },
          ] as const).map((b) => (
            <button
              key={b.id}
              type="button"
              onClick={() => setPriceBand(b.id)}
              className={`rounded-lg px-2.5 py-1 font-bold cursor-pointer ${
                priceBand === b.id ? 'bg-[#141D38] text-white' : 'border border-[#E2E5F0] bg-white text-[#475069]'
              }`}
            >
              {b.label}
            </button>
          ))}
          {sellers.length > 1 && (
            <select
              aria-label="Filter by seller"
              value={brandFilter}
              onChange={(e) => setBrandFilter(e.target.value)}
              className="ml-auto rounded-lg border border-[#E2E5F0] bg-white px-2.5 py-1 font-bold text-[#141D38]"
            >
              <option value="ALL">All Kitchens / Brands</option>
              {sellers.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          )}
        </div>

        {recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#646E88]">Recent:</span>
            {recentSearches.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setQuery(item)}
                className="rounded-lg border border-[#E2E5F0] bg-[#F8F9FC] px-2.5 py-1 hover:border-[#4B3ED4] cursor-pointer"
              >
                {item}
              </button>
            ))}
            <button type="button" onClick={clearRecentSearches} className="text-[#4B3ED4] font-bold hover:underline cursor-pointer">
              Clear history
            </button>
          </div>
        )}
      </div>

      <CatalogGridView title={query ? `Search results for "${query}"` : 'Search NIGHTBITE'} products={matches} />

      {matches.length === 0 && popularFallback.length > 0 && (
        <div className="mx-auto max-w-7xl px-4 pb-8 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-black text-[#141D38]">Popular In-Stock Suggestions</h2>
            <Link href="/browse" className="text-xs font-extrabold text-[#4B3ED4] hover:underline">Browse full menu →</Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            {popularFallback.map((p) => (
              <Link key={p.id} href={`/products/${p.slug}`} className="rounded-2xl border border-[#E2E5F0] bg-white p-3 hover:border-[#4B3ED4] space-y-2">
                <img src={p.imageUrl} alt={p.name} className="mx-auto h-16 w-16 object-contain" />
                <p className="font-extrabold text-[#141D38] line-clamp-1">{p.name}</p>
                <p className="text-[#4B3ED4] font-bold">₹{(p.disclosure.sellingPricePaise / 100).toFixed(0)}</p>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-8 text-sm">Loading search...</div>}>
      <SearchContent />
    </Suspense>
  );
}
