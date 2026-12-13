'use client';

import React, { Suspense, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

function SearchContent() {
  const searchParams = useSearchParams();
  const initialQ = searchParams.get('q') ?? '';
  const { catalog, recentSearches, recordSearch, clearRecentSearches } = useStore();
  const [query, setQuery] = useState(initialQ);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return catalog;
    return catalog.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.disclosure.ingredientsText.toLowerCase().includes(q),
    );
  }, [catalog, query]);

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
            placeholder="Search products, brands, or ingredients..."
            aria-label="Search query"
            className="flex-1 rounded-xl border border-[var(--nb-border)] bg-[var(--nb-surface)] px-4 py-2.5 text-sm"
          />
          <button
            type="submit"
            className="rounded-xl bg-[var(--nb-primary)] px-5 py-2.5 text-sm font-bold text-[var(--nb-on-primary)] cursor-pointer"
          >
            Search
          </button>
        </form>
        {recentSearches.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[var(--nb-text-muted)]">Recent:</span>
            {recentSearches.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setQuery(item)}
                className="rounded-lg border border-[var(--nb-border)] bg-[var(--nb-surface)] px-2.5 py-1 hover:border-[var(--nb-primary)] cursor-pointer"
              >
                {item}
              </button>
            ))}
            <button type="button" onClick={clearRecentSearches} className="text-[var(--nb-primary-link)] hover:underline cursor-pointer">
              Clear history
            </button>
          </div>
        )}
      </div>
      <CatalogGridView title={query ? `Search results for "${query}"` : 'Search NIGHTBITE'} products={matches} />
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
