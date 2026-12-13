'use client';

import React from 'react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function CombosPage() {
  const { catalog } = useStore();
  return (
    <CatalogGridView
      title="Study-Session Combos"
      subtitle="Pair ready-stock snacks and beverages with a fresh canteen meal in one cart."
      products={catalog}
    />
  );
}
