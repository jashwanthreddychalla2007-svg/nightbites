'use client';

import React from 'react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function BrowsePage() {
  const { catalog } = useStore();
  return (
    <CatalogGridView
      title="Browse All Campus Cravings"
      subtitle="Unified catalogue combining NIGHTBITE-owned snacks and freshly prepared canteen meals."
      products={catalog}
    />
  );
}
