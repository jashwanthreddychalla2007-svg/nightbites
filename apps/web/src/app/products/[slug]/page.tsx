'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Heart, ShieldAlert } from 'lucide-react';
import { NbButton, NbProductCard } from '@nightbite/web-ui';
import { computeCompliantDiscountBadge } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { SYNTHETIC_DEMO_CATALOG } from '@/data/catalog';
import { useStore } from '@/components/StoreContext';

export default function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const product = SYNTHETIC_DEMO_CATALOG.find((p) => p.slug === slug);
  if (!product) notFound();

  const { cartItems, addToCart, decrementFromCart, favorites, toggleFavorite, setCartOpen } = useStore();
  const [spiceLevel, setSpiceLevel] = useState<'Mild' | 'Medium' | 'Spicy'>('Medium');
  const [cutlery, setCutlery] = useState<'No Cutlery (Eco)' | 'Include Spoon/Napkin'>('No Cutlery (Eco)');

  const isFav = favorites.includes(product.id);
  const discount = computeCompliantDiscountBadge(
    product.disclosure.sellingPricePaise,
    product.disclosure.prior30dLowestPaise,
  );
  const isFresh = product.fulfillmentSource === 'CANTEEN_FRESH';
  const similarProducts = SYNTHETIC_DEMO_CATALOG.filter((p) => p.id !== product.id).slice(0, 4);

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 space-y-10">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="text-xs text-[var(--nb-text-muted)] flex items-center gap-1.5">
        <Link href="/" className="hover:underline">Home</Link>
        <span>/</span>
        <Link href={`/categories/${product.categorySlug}`} className="hover:underline">{product.categoryName}</Link>
        <span>/</span>
        <span className="font-semibold text-[var(--nb-text)]">{product.name}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-2">
        <div className="flex items-center justify-center rounded-3xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-8 aspect-square max-h-[480px] w-full">
          <img src={product.imageUrl} alt={product.name} className="h-full w-full max-h-72 object-contain" />
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="rounded-lg bg-[var(--nb-accent)] px-2.5 py-1 text-xs font-bold text-[var(--nb-on-accent)]">
              {isFresh ? `Freshly Prepared · ~${product.prepTimeMinutes} min` : 'Ready from Stock · 15 mins'}
            </span>
            <button
              type="button"
              onClick={() => toggleFavorite(product.id)}
              aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
              className="rounded-xl border border-[var(--nb-border)] p-2 hover:border-[var(--nb-primary)] cursor-pointer"
            >
              <Heart className={`h-5 w-5 ${isFav ? 'fill-[var(--nb-primary)] text-[var(--nb-primary)]' : ''}`} />
            </button>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">{product.name}</h1>
          <p className="text-xs text-[var(--nb-text-muted)]">
            SKU: {product.sku} · Sold by <strong className="text-[var(--nb-text)]">{product.sellerDisplayName}</strong> · FSSAI: {product.disclosure.fssaiLicenseNumber}
          </p>

          <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 space-y-1">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-black">{formatInrPaise(product.disclosure.sellingPricePaise)}</span>
              <span className="text-xs text-[var(--nb-text-muted)]">
                MRP {formatInrPaise(product.disclosure.mrpPaise)} (Incl. of all taxes)
              </span>
            </div>
            <p className="text-xs text-[var(--nb-text-muted)]">
              {product.disclosure.packQuantity} · Unit Price: {product.disclosure.unitPriceDisplay}
              {discount.hasGenuineReduction && ` · Lowest 30-day prior price: ${formatInrPaise(discount.referencePriorPricePaise)}`}
            </p>
            <p className="text-xs font-bold text-[var(--nb-success)] pt-1">
              {product.availableQty !== null ? `In stock (${product.availableQty} available)` : 'Prepared fresh to order'}
            </p>
          </div>

          {isFresh && (
            <div className="space-y-3 rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-4 text-xs">
              <div>
                <p className="font-bold mb-1.5">Spice Level</p>
                <div className="flex gap-2">
                  {(['Mild', 'Medium', 'Spicy'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSpiceLevel(lvl)}
                      className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                        spiceLevel === lvl ? 'bg-[var(--nb-primary)] text-[var(--nb-on-primary)]' : 'bg-[var(--nb-bg)] text-[var(--nb-text-secondary)]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-bold mb-1.5">Cutlery Preference</p>
                <div className="flex gap-2">
                  {(['No Cutlery (Eco)', 'Include Spoon/Napkin'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setCutlery(opt)}
                      className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer ${
                        cutlery === opt ? 'bg-[var(--nb-primary)] text-[var(--nb-on-primary)]' : 'bg-[var(--nb-bg)] text-[var(--nb-text-secondary)]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <NbButton
            size="lg"
            className="w-full"
            onClick={() => {
              const res = addToCart(product, isFresh ? { spiceLevel, cutlery } : {});
              if (res.ok) setCartOpen(true);
            }}
          >
            Add to Unified Cart
          </NbButton>
        </div>
      </div>

      {/* Mandatory Legal Metrology & Food Safety Disclosures */}
      <section className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 space-y-3 text-sm">
        <h2 className="font-display text-lg font-bold">Product, Legal Metrology &amp; Food Safety Information</h2>
        <dl className="grid gap-3 sm:grid-cols-2 text-xs">
          <div><dt className="font-bold text-[var(--nb-text-muted)]">Generic Name</dt><dd>{product.disclosure.genericName}</dd></div>
          <div><dt className="font-bold text-[var(--nb-text-muted)]">Net Quantity</dt><dd>{product.disclosure.netWeightValue}{product.disclosure.netWeightUnit}</dd></div>
          <div><dt className="font-bold text-[var(--nb-text-muted)]">Country of Origin</dt><dd>{product.disclosure.countryOfOrigin}</dd></div>
          <div><dt className="font-bold text-[var(--nb-text-muted)]">Manufacturer / Packer</dt><dd>{product.disclosure.manufacturerDetails}</dd></div>
          <div><dt className="font-bold text-[var(--nb-text-muted)]">Consumer Care</dt><dd>{product.disclosure.consumerCareEmail} · {product.disclosure.consumerCarePhone}</dd></div>
          <div><dt className="font-bold text-[var(--nb-text-muted)]">Storage Requirements</dt><dd>{product.disclosure.storageRequirements}</dd></div>
        </dl>
        <div className="pt-2 border-t border-[var(--nb-border)] text-xs">
          <p className="font-bold text-[var(--nb-text-muted)]">Ingredients</p>
          <p className="mt-0.5">{product.disclosure.ingredientsText}</p>
        </div>
        {product.disclosure.allergens.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl bg-[var(--nb-bg)] p-3 text-xs text-[var(--nb-warning)]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Allergen Information: Contains {product.disclosure.allergens.join(', ')}</span>
          </div>
        )}
      </section>

      {/* Similar Products */}
      <section className="space-y-4">
        <h2 className="font-display text-lg font-extrabold">Similar Products</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {similarProducts.map((p) => (
            <NbProductCard
              key={p.variantId}
              product={p}
              quantityInCart={cartItems.find((i) => i.variantId === p.variantId)?.quantity ?? 0}
              onAdd={addToCart}
              onDecrement={decrementFromCart}
              href={`/products/${p.slug}`}
            />
          ))}
        </div>
      </section>
    </div>
  );
}
