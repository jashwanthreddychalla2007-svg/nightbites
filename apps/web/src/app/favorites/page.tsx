'use client';

import React from 'react';
import Link from 'next/link';
import { Heart } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function FavoritesPage() {
  const { catalog, favorites } = useStore();
  const list = catalog.filter((p) => favorites.includes(p.id));

  if (list.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#FEF2F2]">
          <Heart className="h-6 w-6 text-[#DC2626]" />
        </div>
        <h1 className="font-display text-2xl font-black text-[#141D38]">No Saved Favorites Yet</h1>
        <p className="text-xs text-[#646E88]">
          Tap Save on any packaged snack or fresh canteen meal to keep it handy for late-night study sessions.
        </p>
        <div className="flex justify-center gap-2">
          <Link href="/snacks"><NbButton>Explore Our Snacks</NbButton></Link>
          <Link href="/fresh-meals"><NbButton variant="accent">Order from Canteen</NbButton></Link>
        </div>
      </div>
    );
  }

  return <CatalogGridView title="Saved Favorites" subtitle="Synced across your signed-in sessions." products={list} />;
}
