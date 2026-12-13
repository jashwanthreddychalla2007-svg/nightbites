'use client';

import React from 'react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function FavoritesPage() {
  const { catalog, favorites } = useStore();
  const list = catalog.filter((p) => favorites.includes(p.id));
  return <CatalogGridView title="Saved Favorites" products={list} />;
}
