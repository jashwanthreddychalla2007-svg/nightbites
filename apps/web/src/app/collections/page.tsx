'use client';

import React from 'react';
import { CatalogGridView } from '@/components/CatalogGridView';
import { useStore } from '@/components/StoreContext';

export default function CollectionsPage() {
  const { catalog } = useStore();
  return <CatalogGridView title="Study-Session & Campus Collections" products={catalog} />;
}
