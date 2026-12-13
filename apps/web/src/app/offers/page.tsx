'use client';

import React from 'react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function OffersPage() {
  const { catalog } = useStore();
  const discounted = catalog.filter(
    (p) => p.disclosure.sellingPricePaise < p.disclosure.prior30dLowestPaise,
  );
  return (
    <CatalogGridView
      title="Verified Offers & Prior-Price Reductions"
      subtitle="Discounts shown strictly against the lowest 30-day prior price."
      products={discounted}
    />
  );
}
