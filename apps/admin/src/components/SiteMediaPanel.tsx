'use client';

import React, { useState } from 'react';
import { Camera, RotateCcw, Save } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import type {
  AdminBannerView,
  AdminCategoryView,
  CatalogProductView,
  SiteMediaConfig,
} from '@nightbite/domain-types';
import { BANNER_PRESETS, BRAND_PRESETS, ProductPhotoEditor } from './ProductPhotoEditor';

const DEFAULT_MEDIA: SiteMediaConfig = {
  compactLogoUrl: '/images/brand/nightbite-logo-compact.svg',
  horizontalLogoUrl: '/images/brand/nightbite-logo-horizontal.svg',
  snacksPortalImageUrl: '/images/products/chips.svg',
  canteenPortalImageUrl: '/images/products/wrap.svg',
  categoryImages: {
    'chips-crisps': '/images/products/chips.svg',
    'cold-beverages': '/images/products/coldbrew.svg',
    'instant-meals': '/images/products/noodles.svg',
    'chocolates-sweets': '/images/products/chocolate.svg',
    'fresh-meals': '/images/products/wrap.svg',
    'study-combos': '/images/products/combo.svg',
  },
};

export function SiteMediaPanel({
  siteMedia,
  categories,
  banners,
  products,
  onSaveSiteMedia,
  onUpdateBannerImage,
  onUpdateProductImage,
}: {
  siteMedia: SiteMediaConfig;
  categories: AdminCategoryView[];
  banners: AdminBannerView[];
  products: CatalogProductView[];
  onSaveSiteMedia: (next: SiteMediaConfig) => void;
  onUpdateBannerImage: (bannerId: string, imageUrl: string) => void;
  onUpdateProductImage: (productId: string, imageUrl: string) => void;
}) {
  const [draft, setDraft] = useState<SiteMediaConfig>(siteMedia);
  const [activeSlot, setActiveSlot] = useState<string>('compactLogo');
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const commitDraft = (next: SiteMediaConfig) => {
    setDraft(next);
    onSaveSiteMedia(next);
    setSavedNotice('Site photo updated and synced to storefront.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs">
        <div>
          <h2 className="font-display text-lg font-black text-[#141D38] flex items-center gap-2">
            <Camera className="h-5 w-5 text-[#4B3ED4]" /> Website Photo &amp; Media Studio
          </h2>
          <p className="text-xs text-[#646E88] mt-0.5">
            Change, upload, zoom, pan, or crop every photo across the website — logos, portal cards, categories, banners, and products.
          </p>
        </div>
        <div className="flex gap-2">
          <NbButton
            size="sm"
            variant="secondary"
            onClick={() => commitDraft(DEFAULT_MEDIA)}
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
          </NbButton>
          <NbButton size="sm" variant="accent" onClick={() => commitDraft(draft)}>
            <Save className="h-3.5 w-3.5" /> Save All Site Photos
          </NbButton>
        </div>
      </div>

      {savedNotice && <p className="text-xs font-bold text-[#15803D]">{savedNotice}</p>}
      <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs space-y-4 text-xs">
        <h3 className="font-display text-base font-black text-[#141D38]">1. Brand Logos &amp; Homepage Portal Cards</h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {(
            [
              { key: 'compactLogo', label: 'Compact Header & Footer Icon', url: draft.compactLogoUrl, wide: false },
              { key: 'horizontalLogo', label: 'Login & Admin Horizontal Logo', url: draft.horizontalLogoUrl, wide: true },
              { key: 'snacksCard', label: 'Homepage: Our Snacks Card', url: draft.snacksPortalImageUrl, wide: false },
              { key: 'canteenCard', label: 'Homepage: Canteen Card', url: draft.canteenPortalImageUrl, wide: false },
            ] as const
          ).map((slot) => (
            <button
              key={slot.key}
              type="button"
              onClick={() => setActiveSlot(slot.key)}
              className={`rounded-2xl border p-3 text-left transition-all cursor-pointer ${
                activeSlot === slot.key
                  ? 'border-[#4B3ED4] bg-[#EEEDFC]/40 ring-2 ring-[#4B3ED4]/25'
                  : 'border-[#E2E5F0] bg-[#F8F9FC] hover:border-[#4B3ED4]'
              }`}
            >
              <div className="h-20 w-full rounded-xl border border-[#E2E5F0] bg-white p-2 flex items-center justify-center overflow-hidden">
                <img src={slot.url} alt={slot.label} className="max-h-full max-w-full object-contain" />
              </div>
              <p className="font-extrabold text-[#141D38] mt-2">{slot.label}</p>
              <span className="text-[10px] font-bold text-[#4B3ED4]">Click to adjust photo →</span>
            </button>
          ))}
        </div>

        {activeSlot === 'compactLogo' && (
          <ProductPhotoEditor
            title="Adjust Compact Header & Footer Logo"
            value={draft.compactLogoUrl}
            presets={BRAND_PRESETS}
            onChange={(url) => commitDraft({ ...draft, compactLogoUrl: url })}
          />
        )}
        {activeSlot === 'horizontalLogo' && (
          <ProductPhotoEditor
            title="Adjust Horizontal Login Logo (3:1)"
            aspectPreset="wide"
            value={draft.horizontalLogoUrl}
            presets={BRAND_PRESETS}
            onChange={(url) => commitDraft({ ...draft, horizontalLogoUrl: url })}
          />
        )}
        {activeSlot === 'snacksCard' && (
          <ProductPhotoEditor
            title="Adjust Homepage 'Our Snacks' Card Photo"
            value={draft.snacksPortalImageUrl}
            onChange={(url) => commitDraft({ ...draft, snacksPortalImageUrl: url })}
          />
        )}
        {activeSlot === 'canteenCard' && (
          <ProductPhotoEditor
            title="Adjust Homepage 'Order from Canteen' Card Photo"
            value={draft.canteenPortalImageUrl}
            onChange={(url) => commitDraft({ ...draft, canteenPortalImageUrl: url })}
          />
        )}
      </section>
      <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs space-y-4 text-xs">
        <h3 className="font-display text-base font-black text-[#141D38]">2. Storefront Category Card Photos ({categories.length})</h3>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {categories.map((cat) => {
            const imgUrl = draft.categoryImages[cat.slug] ?? DEFAULT_MEDIA.categoryImages[cat.slug] ?? '/images/products/chips.svg';
            const slotId = `cat:${cat.slug}`;
            return (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setActiveSlot(slotId)}
                className={`rounded-2xl border p-2.5 text-center transition-all cursor-pointer ${
                  activeSlot === slotId ? 'border-[#4B3ED4] bg-[#EEEDFC]/40' : 'border-[#E2E5F0] bg-[#F8F9FC] hover:border-[#4B3ED4]'
                }`}
              >
                <div className="aspect-square rounded-xl bg-white p-2 flex items-center justify-center overflow-hidden border border-[#E2E5F0]">
                  <img src={imgUrl} alt={cat.name} className="h-full w-full object-contain" />
                </div>
                <p className="font-extrabold text-[11px] text-[#141D38] mt-1.5 truncate">{cat.name}</p>
                <span className="text-[10px] text-[#4B3ED4] font-bold">Change photo</span>
              </button>
            );
          })}
        </div>

        {activeSlot.startsWith('cat:') && (() => {
          const slug = activeSlot.slice(4);
          const cat = categories.find((c) => c.slug === slug);
          if (!cat) return null;
          const imgUrl = draft.categoryImages[slug] ?? DEFAULT_MEDIA.categoryImages[slug] ?? '/images/products/chips.svg';
          return (
            <ProductPhotoEditor
              title={`Adjust Category Photo · ${cat.name}`}
              value={imgUrl}
              onChange={(url) =>
                commitDraft({
                  ...draft,
                  categoryImages: { ...draft.categoryImages, [slug]: url },
                })
              }
            />
          );
        })()}
      </section>
      <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs space-y-4 text-xs">
        <h3 className="font-display text-base font-black text-[#141D38]">3. Homepage Hero Banners ({banners.length})</h3>
        <div className="grid gap-3 md:grid-cols-2">
          {banners.map((b) => {
            const slotId = `banner:${b.id}`;
            return (
              <div key={b.id} className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-3 space-y-2">
                <img src={b.imageUrl} alt={b.title} className="aspect-[5/1] w-full rounded-xl object-cover border border-[#E2E5F0]" />
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#141D38] truncate">{b.title}</span>
                  <NbButton size="sm" variant="secondary" onClick={() => setActiveSlot(slotId)}>
                    Adjust Banner Photo
                  </NbButton>
                </div>
              </div>
            );
          })}
        </div>

        {activeSlot.startsWith('banner:') && (() => {
          const id = activeSlot.slice(7);
          const b = banners.find((x) => x.id === id);
          if (!b) return null;
          return (
            <ProductPhotoEditor
              aspectPreset="banner"
              title={`Adjust Banner Photo · ${b.title}`}
              value={b.imageUrl}
              presets={BANNER_PRESETS}
              onChange={(url) => onUpdateBannerImage(b.id, url)}
            />
          );
        })()}
      </section>
      <section className="rounded-2xl border border-[#E2E5F0] bg-white p-5 shadow-xs space-y-4 text-xs">
        <h3 className="font-display text-base font-black text-[#141D38]">4. Store Product Photos ({products.length})</h3>
        <div className="grid gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {products.map((p) => {
            const slotId = `prod:${p.id}`;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setActiveSlot(slotId)}
                className={`rounded-2xl border p-2.5 text-left transition-all cursor-pointer ${
                  activeSlot === slotId ? 'border-[#4B3ED4] bg-[#EEEDFC]/40' : 'border-[#E2E5F0] bg-[#F8F9FC] hover:border-[#4B3ED4]'
                }`}
              >
                <div className="aspect-square rounded-xl bg-white p-2 flex items-center justify-center overflow-hidden border border-[#E2E5F0]">
                  <img src={p.imageUrl} alt={p.name} className="h-full w-full object-contain" />
                </div>
                <p className="font-bold text-[11px] text-[#141D38] mt-1.5 line-clamp-1">{p.name}</p>
                <span className="text-[10px] font-bold text-[#4B3ED4]">Adjust photo</span>
              </button>
            );
          })}
        </div>

        {activeSlot.startsWith('prod:') && (() => {
          const id = activeSlot.slice(5);
          const p = products.find((x) => x.id === id);
          if (!p) return null;
          return (
            <ProductPhotoEditor
              title={`Adjust Product Photo · ${p.name}`}
              value={p.imageUrl}
              onChange={(url) => {
                onUpdateProductImage(p.id, url);
                setSavedNotice(`Updated product photo for ${p.name}.`);
              }}
            />
          );
        })()}
      </section>
    </div>
  );
}
