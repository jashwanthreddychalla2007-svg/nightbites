'use client';

import React from 'react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function FreshMealsPage() {
  const { catalog } = useStore();
  const meals = catalog.filter((p) => p.fulfillmentSource === 'CANTEEN_FRESH');
  return (
    <CatalogGridView
      title="Freshly Prepared Canteen Meals"
      subtitle="Prepared fresh to order by approved campus canteen partners."
      products={meals}
    />
  );
}
