'use client';

import React, { use } from 'react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';
import { CATEGORIES } from '@/data/catalog';

export default function CategoryDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { catalog, categories, selectedHostel } = useStore();
  const category = categories.find((c) => c.slug === slug) ?? CATEGORIES.find((c) => c.slug === slug);
  const products = catalog.filter((p) => p.categorySlug === slug);

  return (
    <CatalogGridView
      title={category?.name ?? slug.replace(/-/g, ' ').toUpperCase()}
      subtitle={`Available for delivery to ${selectedHostel.hostelName}.`}
      products={products}
    />
  );
}
