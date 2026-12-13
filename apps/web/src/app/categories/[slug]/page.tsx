'use client';

import React, { use } from 'react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';
import { CATEGORIES } from '@/data/catalog';

export default function CategoryDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { catalog } = useStore();
  const category = CATEGORIES.find((c) => c.slug === slug);
  const products = catalog.filter((p) => p.categorySlug === slug);

  return (
    <CatalogGridView
      title={category?.name ?? 'Category'}
      subtitle="Available for selected LPU BH-13 service zone."
      products={products}
    />
  );
}
