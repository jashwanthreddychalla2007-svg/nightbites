'use client';

import React from 'react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function OffersPage() {
  const { catalog } = useStore();
  const discounted = catalog.filter(
    (p) => p.disclosure.sellingPricePaise < Math.max(p.disclosure.prior30dLowestPaise, p.disclosure.mrpPaise),
  );
  return (
    <CatalogGridView
      title="Campus Offers & Savings"
      subtitle="Live savings compared against MRP and prior 30-day prices."
      products={discounted}
    />
  );
}
