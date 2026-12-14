'use client';

import React from 'react';
import Link from 'next/link';
import { CATEGORIES } from '@/data/catalog';
import { useStore } from '@/components/StoreContext';

export default function CategoriesPage() {
  const { categories, siteMedia } = useStore();
  const list =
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

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 space-y-6">
      <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#141D38]">All Categories</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((c) => (
          <Link
            key={c.slug}
            href={c.slug === 'fresh-meals' ? '/fresh-meals' : `/categories/${c.slug}`}
            className="flex items-center gap-4 rounded-2xl border border-[#E2E5F0] bg-white p-5 hover:border-[#4B3ED4] shadow-xs transition-all"
          >
            <div className="h-16 w-16 shrink-0 rounded-xl bg-[#F4F5FA] p-2 flex items-center justify-center overflow-hidden">
              <img src={c.imageUrl} alt={c.name} className="h-full w-full object-contain" />
            </div>
            <div>
              <span className="rounded-md bg-[#EEEDFC] px-2.5 py-0.5 text-[10px] font-extrabold text-[#4B3ED4]">
                {c.badge}
              </span>
              <h2 className="mt-2 font-display text-lg font-bold text-[#141D38]">{c.name}</h2>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
