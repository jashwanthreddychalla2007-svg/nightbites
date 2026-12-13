'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { Clock, Heart, ShieldAlert, ShoppingBag, Sparkles, Utensils } from 'lucide-react';
import { NbButton, NbProductCard } from '@nightbite/web-ui';
import { computeCompliantDiscountBadge } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

export default function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { catalog, cartItems, addToCart, decrementFromCart, favorites, toggleFavorite, setCartOpen } = useStore();
  const [spiceLevel, setSpiceLevel] = useState<'Mild' | 'Medium' | 'Spicy'>('Medium');
  const [cutlery, setCutlery] = useState<'No Cutlery (Eco)' | 'Include Spoon/Napkin'>('No Cutlery (Eco)');

  const product = catalog.find((p) => p.slug === slug);

  if (!product) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-black text-[#111827]">Product Not Available</h1>
        <p className="text-sm text-[#4B5563]">This item may have been removed or paused by the store admin.</p>
        <Link href="/browse"><NbButton>Back to Campus Store</NbButton></Link>
      </div>
    );
  }

  const isFav = favorites.includes(product.id);
  const discount = computeCompliantDiscountBadge(
    product.disclosure.sellingPricePaise,
    product.disclosure.prior30dLowestPaise,
  );
  const isFresh = product.fulfillmentSource === 'CANTEEN_FRESH';
  const isOutOfStock = !product.inStock || (product.availableQty !== null && product.availableQty <= 0);
  const qtyInCart = cartItems.find((i) => i.variantId === product.variantId)?.quantity ?? 0;
  const similarProducts = catalog.filter((p) => p.id !== product.id).slice(0, 5);

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 space-y-10">
      <nav aria-label="Breadcrumb" className="text-xs text-[#6B7280] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#C2410C] font-semibold">Home</Link>
        <span>/</span>
        <Link href={`/categories/${product.categorySlug}`} className="hover:text-[#C2410C] font-semibold">{product.categoryName}</Link>
        <span>/</span>
        <span className="font-bold text-[#111827] truncate">{product.name}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-12 items-start">
        <div className="md:col-span-6 relative flex items-center justify-center rounded-3xl border border-[#E5E7EB] bg-[#F7F8FA] p-10 aspect-square max-h-[460px] w-full">
          {discount.hasGenuineReduction && (
            <span className="absolute left-5 top-5 rounded-lg bg-[#111827] px-2.5 py-1 text-xs font-extrabold text-white">
              {discount.percentOff}% OFF
            </span>
          )}
          <img
            src={product.imageUrl}
            alt={product.name}
            className={`h-full w-full max-h-72 object-contain ${isOutOfStock ? 'opacity-50 grayscale-[35%]' : ''}`}
          />
          {isOutOfStock && (
            <span className="absolute bottom-5 rounded-xl bg-[#111827]/90 px-4 py-1.5 text-xs font-black tracking-wider text-white">
              OUT OF STOCK
            </span>
          )}
        </div>

        <div className="md:col-span-6 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-extrabold ${
                isFresh ? 'bg-[#FFF7ED] text-[#C2410C]' : 'bg-[#F0FDF4] text-[#15803D]'
              }`}
            >
              {isFresh ? <Utensils className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
              {isFresh ? `Fresh Canteen · ~${product.prepTimeMinutes} mins` : 'Ready Stock · 15 mins'}
            </span>
            <button
              type="button"
              onClick={() => toggleFavorite(product.id)}
              aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5E7EB] bg-white px-3 py-2 text-xs font-bold text-[#111827] hover:border-[#111827] cursor-pointer"
            >
              <Heart className={`h-4 w-4 ${isFav ? 'fill-[#DC2626] text-[#DC2626]' : 'text-[#4B5563]'}`} />
              {isFav ? 'Saved' : 'Save'}
            </button>
          </div>

          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-[#111827] leading-tight">{product.name}</h1>
            <p className="mt-1 text-xs text-[#6B7280]">
              {product.disclosure.packQuantity} · SKU <span className="font-mono">{product.sku}</span> · Sold by{' '}
              <strong className="text-[#111827]">{product.sellerDisplayName}</strong>
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC] p-4 space-y-1.5">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-black text-[#111827]">{formatInrPaise(product.disclosure.sellingPricePaise)}</span>
              <span className="text-xs text-[#6B7280] line-through">
                MRP {formatInrPaise(product.disclosure.mrpPaise)}
              </span>
              <span className="text-[11px] font-semibold text-[#4B5563]">(Incl. of all taxes)</span>
            </div>
            <p className="text-xs text-[#4B5563]">
              Unit Price: {product.disclosure.unitPriceDisplay}
              {discount.hasGenuineReduction && ` · Lowest 30d prior price: ${formatInrPaise(discount.referencePriorPricePaise)}`}
            </p>
            <p className={`text-xs font-extrabold pt-1 ${!isOutOfStock ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
              {isOutOfStock
                ? 'Out of Stock — Currently Unavailable'
                : product.availableQty !== null
                ? `In stock at campus store (${product.availableQty} units ready)`
                : 'Prepared fresh to order'}
            </p>
          </div>

          {isFresh && (
            <div className="space-y-3 rounded-2xl border border-[#E5E7EB] bg-white p-4 text-xs">
              <div>
                <p className="font-extrabold text-[#111827] mb-2">Spice Level</p>
                <div className="flex gap-2">
                  {(['Mild', 'Medium', 'Spicy'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSpiceLevel(lvl)}
                      className={`rounded-xl px-3.5 py-2 font-bold cursor-pointer transition-colors ${
                        spiceLevel === lvl ? 'bg-[#C2410C] text-white' : 'border border-[#E5E7EB] bg-[#F7F8FA] text-[#4B5563]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-extrabold text-[#111827] mb-2">Cutlery Preference</p>
                <div className="flex gap-2">
                  {(['No Cutlery (Eco)', 'Include Spoon/Napkin'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setCutlery(opt)}
                      className={`rounded-xl px-3.5 py-2 font-bold cursor-pointer transition-colors ${
                        cutlery === opt ? 'bg-[#111827] text-white' : 'border border-[#E5E7EB] bg-[#F7F8FA] text-[#4B5563]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center gap-3 pt-1">
            {isOutOfStock ? (
              <NbButton size="lg" variant="secondary" disabled className="flex-1 border-[#FECACA]! bg-[#FEF2F2]! text-[#DC2626]!">
                Out of Stock
              </NbButton>
            ) : qtyInCart === 0 ? (
              <NbButton
                size="lg"
                className="flex-1"
                onClick={() => {
                  const res = addToCart(product, isFresh ? { spiceLevel, cutlery } : {});
                  if (res.ok) setCartOpen(true);
                }}
              >
                <ShoppingBag className="h-4 w-4 text-[#FB923C]" /> Add to Cart · {formatInrPaise(product.disclosure.sellingPricePaise)}
              </NbButton>
            ) : (
              <>
                <div className="inline-flex h-[46px] items-center rounded-xl bg-[#111827] text-white px-2">
                  <button
                    type="button"
                    onClick={() => decrementFromCart(product.variantId)}
                    aria-label="Decrease quantity"
                    className="h-9 w-9 font-black text-base cursor-pointer"
                  >
                    −
                  </button>
                  <span className="px-4 text-sm font-black">{qtyInCart}</span>
                  <button
                    type="button"
                    onClick={() => addToCart(product, isFresh ? { spiceLevel, cutlery } : {})}
                    aria-label="Increase quantity"
                    className="h-9 w-9 font-black text-base cursor-pointer"
                  >
                    +
                  </button>
                </div>
                <NbButton size="lg" variant="secondary" className="flex-1" onClick={() => setCartOpen(true)}>
                  View Cart &amp; Checkout →
                </NbButton>
              </>
            )}
          </div>
        </div>
      </div>

      <section className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC] p-6 space-y-4 text-sm">
        <h2 className="font-display text-lg font-extrabold text-[#111827] flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#C2410C]" /> Product Details, Legal Metrology &amp; Food Safety
        </h2>
        <dl className="grid gap-4 sm:grid-cols-3 text-xs">
          <div><dt className="font-bold text-[#6B7280]">Generic Name</dt><dd className="font-semibold text-[#111827]">{product.disclosure.genericName}</dd></div>
          <div><dt className="font-bold text-[#6B7280]">Net Quantity</dt><dd className="font-semibold text-[#111827]">{product.disclosure.netWeightValue}{product.disclosure.netWeightUnit}</dd></div>
          <div><dt className="font-bold text-[#6B7280]">Country of Origin</dt><dd className="font-semibold text-[#111827]">{product.disclosure.countryOfOrigin}</dd></div>
          <div><dt className="font-bold text-[#6B7280]">FSSAI License</dt><dd className="font-semibold text-[#111827]">{product.disclosure.fssaiLicenseNumber}</dd></div>
          <div><dt className="font-bold text-[#6B7280]">Manufacturer / Packer</dt><dd className="font-semibold text-[#111827]">{product.disclosure.manufacturerDetails}</dd></div>
          <div><dt className="font-bold text-[#6B7280]">Storage</dt><dd className="font-semibold text-[#111827]">{product.disclosure.storageRequirements}</dd></div>
        </dl>
        <div className="pt-3 border-t border-[#E5E7EB] text-xs">
          <p className="font-bold text-[#6B7280]">Ingredients &amp; Consumer Care ({product.disclosure.consumerCareEmail})</p>
          <p className="mt-1 text-[#111827]">{product.disclosure.ingredientsText}</p>
        </div>
        {product.disclosure.allergens.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-semibold text-[#DC2626]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Allergen Information: Contains {product.disclosure.allergens.join(', ')}</span>
          </div>
        )}
      </section>

      <section className="space-y-4">
        <h2 className="font-display text-lg font-extrabold text-[#111827]">You Might Also Like</h2>
        <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 lg:grid-cols-5">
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
