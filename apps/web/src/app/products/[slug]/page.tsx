'use client';

import React, { use, useEffect, useState } from 'react';
import Link from 'next/link';
import { Clock, Heart, ShieldAlert, ShoppingBag, Sparkles, Star, Utensils } from 'lucide-react';
import { NbButton, NbProductCard } from '@nightbite/web-ui';
import { computeCompliantDiscountBadge } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

export default function ProductDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { catalog, cartItems, addToCart, decrementFromCart, favorites, toggleFavorite, setCartOpen, getProductReviews } = useStore();
  const [spiceLevel, setSpiceLevel] = useState<'Mild' | 'Medium' | 'Spicy'>('Medium');
  const [cutlery, setCutlery] = useState<'No Cutlery (Eco)' | 'Include Spoon/Napkin'>('No Cutlery (Eco)');
  const [selectedVariantId, setSelectedVariantId] = useState<string>('');
  const [reviewSummary, setReviewSummary] = useState<{
    avgRating: number | null;
    reviewCount: number;
    reviews: Array<{ id: string; rating: number; comment: string | null; reviewerLabel: string; createdAt: string }>;
  } | null>(null);

  const product = catalog.find((p) => p.slug === slug);
  const productId = product?.id ?? '';
  const defaultVariantId = product?.variantId ?? '';
  const productSlug = product?.slug ?? '';

  useEffect(() => {
    if (!productId) return;
    setSelectedVariantId((curr) => {
      if (curr && product?.variants?.some((v) => v.variantId === curr)) return curr;
      return defaultVariantId;
    });
  }, [productId, defaultVariantId, product?.variants]);

  useEffect(() => {
    if (!productSlug) return;
    let active = true;
    void getProductReviews(productSlug)
      .then((res) => {
        if (active) setReviewSummary(res);
      })
      .catch(() => { /* optional review fetch */ });
    return () => {
      active = false;
    };
  }, [productSlug, getProductReviews]);

  if (!product) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-black text-[#141D38]">Product Not Available</h1>
        <p className="text-sm text-[#475069]">This item may have been removed or paused by the store admin.</p>
        <Link href="/browse"><NbButton>Back to Campus Store</NbButton></Link>
      </div>
    );
  }

  const variants = product.variants && product.variants.length > 0 ? product.variants : [];
  const activeVariant = variants.find((v) => v.variantId === selectedVariantId) ?? variants[0];
  const displayVariantId = activeVariant?.variantId ?? product.variantId;
  const displayPricePaise = activeVariant?.sellingPricePaise ?? product.disclosure.sellingPricePaise;
  const displayMrpPaise = activeVariant?.mrpPaise ?? product.disclosure.mrpPaise;
  const displayPackQty = activeVariant?.packQuantity ?? product.disclosure.packQuantity;
  const displayUnitPrice = activeVariant?.unitPriceDisplay ?? product.disclosure.unitPriceDisplay;
  const displayAvailableQty = activeVariant !== undefined ? activeVariant.availableQty : product.availableQty;
  const displayInStock = activeVariant !== undefined ? activeVariant.inStock : product.inStock;
  const displaySku = activeVariant?.sku ?? product.sku;

  const isFav = favorites.includes(product.id);
  const discount = computeCompliantDiscountBadge(displayPricePaise, product.disclosure.prior30dLowestPaise);
  const isFresh = product.fulfillmentSource === 'CANTEEN_FRESH';
  const isOutOfStock = !displayInStock || (displayAvailableQty !== null && displayAvailableQty <= 0);
  const qtyInCart = cartItems.find((i) => i.variantId === displayVariantId)?.quantity ?? 0;
  const similarProducts = catalog.filter((p) => p.id !== product.id).slice(0, 5);
  const effectiveReviewCount = reviewSummary?.reviewCount ?? product.reviewCount ?? 0;
  const effectiveAvgRating = reviewSummary?.avgRating ?? product.avgRating ?? null;

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 space-y-10">
      <nav aria-label="Breadcrumb" className="text-xs text-[#646E88] flex items-center gap-1.5">
        <Link href="/" className="hover:text-[#4B3ED4] font-semibold">Home</Link>
        <span>/</span>
        <Link href={`/categories/${product.categorySlug}`} className="hover:text-[#4B3ED4] font-semibold">{product.categoryName}</Link>
        <span>/</span>
        <span className="font-bold text-[#141D38] truncate">{product.name}</span>
      </nav>

      <div className="grid gap-8 md:grid-cols-12 items-start">
        <div className="md:col-span-6 relative flex items-center justify-center rounded-3xl border border-[#E2E5F0] bg-[#F4F5FA] p-10 aspect-square max-h-[460px] w-full">
          {discount.hasGenuineReduction && (
            <span className="absolute left-5 top-5 rounded-lg bg-[#141D38] px-2.5 py-1 text-xs font-extrabold text-white">
              {discount.percentOff}% OFF
            </span>
          )}
          <img
            src={product.imageUrl}
            alt={product.name}
            className={`h-full w-full max-h-72 object-contain ${isOutOfStock ? 'opacity-50 grayscale-[35%]' : ''}`}
          />
          {isOutOfStock && (
            <span className="absolute bottom-5 rounded-xl bg-[#141D38]/90 px-4 py-1.5 text-xs font-black tracking-wider text-white">
              OUT OF STOCK
            </span>
          )}
        </div>

        <div className="md:col-span-6 space-y-5">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1 text-xs font-extrabold ${
                  isFresh ? 'bg-[#EEEDFC] text-[#4B3ED4]' : 'bg-[#F0FDF4] text-[#15803D]'
                }`}
              >
                {isFresh ? <Utensils className="h-3.5 w-3.5" /> : <Clock className="h-3.5 w-3.5" />}
                {isFresh ? `Fresh Canteen · ~${product.prepTimeMinutes} mins` : 'Ready Stock · 15 mins'}
              </span>
              {effectiveReviewCount > 0 && effectiveAvgRating !== null && (
                <span className="inline-flex items-center gap-1 rounded-lg bg-[#FEF3C7] px-2.5 py-1 text-xs font-black text-[#B45309]">
                  <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" />
                  {effectiveAvgRating.toFixed(1)} ({effectiveReviewCount})
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={() => toggleFavorite(product.id)}
              aria-label={isFav ? 'Remove from favorites' : 'Save to favorites'}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2E5F0] bg-white px-3 py-2 text-xs font-bold text-[#141D38] hover:border-[#141D38] cursor-pointer"
            >
              <Heart className={`h-4 w-4 ${isFav ? 'fill-[#DC2626] text-[#DC2626]' : 'text-[#475069]'}`} />
              {isFav ? 'Saved' : 'Save'}
            </button>
          </div>

          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-black text-[#141D38] leading-tight">{product.name}</h1>
            <p className="mt-1 text-xs text-[#646E88]">
              {displayPackQty} · SKU <span className="font-mono">{displaySku}</span> · Sold by{' '}
              <strong className="text-[#141D38]">{product.sellerDisplayName}</strong>
            </p>
          </div>

          {variants.length > 1 && (
            <div className="space-y-2 text-xs">
              <p className="font-extrabold text-[#141D38]">Select Pack Size / Variant</p>
              <div className="flex flex-wrap gap-2">
                {variants.map((v) => {
                  const selected = v.variantId === displayVariantId;
                  return (
                    <button
                      key={v.variantId}
                      type="button"
                      onClick={() => setSelectedVariantId(v.variantId)}
                      className={`rounded-xl border px-3.5 py-2 font-bold cursor-pointer transition-colors text-left ${
                        selected
                          ? 'border-[#4B3ED4] bg-[#EEEDFC] text-[#141D38]'
                          : 'border-[#E2E5F0] bg-white text-[#475069] hover:border-[#141D38]'
                      }`}
                    >
                      <span className="block font-extrabold">{v.label}</span>
                      <span className="text-[11px] text-[#4B3ED4]">{formatInrPaise(v.sellingPricePaise)}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 space-y-1.5">
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-black text-[#141D38]">{formatInrPaise(displayPricePaise)}</span>
              <span className="text-xs text-[#646E88] line-through">
                MRP {formatInrPaise(displayMrpPaise)}
              </span>
              <span className="text-[11px] font-semibold text-[#475069]">(Incl. of all taxes)</span>
            </div>
            <p className="text-xs text-[#475069]">
              Unit Price: {displayUnitPrice}
              {discount.hasGenuineReduction && ` · Lowest 30d prior price: ${formatInrPaise(discount.referencePriorPricePaise)}`}
            </p>
            <p className={`text-xs font-extrabold pt-1 ${!isOutOfStock ? 'text-[#15803D]' : 'text-[#DC2626]'}`}>
              {isOutOfStock
                ? 'Out of Stock — Currently Unavailable'
                : displayAvailableQty !== null
                ? `In stock at campus store (${displayAvailableQty} units ready)`
                : 'Prepared fresh to order'}
            </p>
          </div>

          {isFresh && (
            <div className="space-y-3 rounded-2xl border border-[#E2E5F0] bg-white p-4 text-xs">
              <div>
                <p className="font-extrabold text-[#141D38] mb-2">Spice Level</p>
                <div className="flex gap-2">
                  {(['Mild', 'Medium', 'Spicy'] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => setSpiceLevel(lvl)}
                      className={`rounded-xl px-3.5 py-2 font-bold cursor-pointer transition-colors ${
                        spiceLevel === lvl ? 'bg-[#4B3ED4] text-white' : 'border border-[#E2E5F0] bg-[#F4F5FA] text-[#475069]'
                      }`}
                    >
                      {lvl}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="font-extrabold text-[#141D38] mb-2">Cutlery Preference</p>
                <div className="flex gap-2">
                  {(['No Cutlery (Eco)', 'Include Spoon/Napkin'] as const).map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setCutlery(opt)}
                      className={`rounded-xl px-3.5 py-2 font-bold cursor-pointer transition-colors ${
                        cutlery === opt ? 'bg-[#141D38] text-white' : 'border border-[#E2E5F0] bg-[#F4F5FA] text-[#475069]'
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
                  const res = addToCart(product, isFresh ? { spiceLevel, cutlery } : {}, activeVariant);
                  if (res.ok) setCartOpen(true);
                }}
              >
                <ShoppingBag className="h-4 w-4 text-[#F9BA3E]" /> Add to Cart · {formatInrPaise(displayPricePaise)}
              </NbButton>
            ) : (
              <>
                <div className="inline-flex h-[46px] items-center rounded-xl bg-[#141D38] text-white px-2">
                  <button
                    type="button"
                    onClick={() => decrementFromCart(displayVariantId)}
                    aria-label="Decrease quantity"
                    className="h-9 w-9 font-black text-base cursor-pointer"
                  >
                    −
                  </button>
                  <span className="px-4 text-sm font-black">{qtyInCart}</span>
                  <button
                    type="button"
                    onClick={() => addToCart(product, isFresh ? { spiceLevel, cutlery } : {}, activeVariant)}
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

      <section className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-6 space-y-4 text-sm">
        <h2 className="font-display text-lg font-extrabold text-[#141D38] flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-[#4B3ED4]" /> Product Details, Legal Metrology &amp; Food Safety
        </h2>
        <dl className="grid gap-4 sm:grid-cols-3 text-xs">
          <div><dt className="font-bold text-[#646E88]">Generic Name</dt><dd className="font-semibold text-[#141D38]">{product.disclosure.genericName}</dd></div>
          <div><dt className="font-bold text-[#646E88]">Net Quantity</dt><dd className="font-semibold text-[#141D38]">{product.disclosure.netWeightValue}{product.disclosure.netWeightUnit}</dd></div>
          <div><dt className="font-bold text-[#646E88]">Country of Origin</dt><dd className="font-semibold text-[#141D38]">{product.disclosure.countryOfOrigin}</dd></div>
          <div><dt className="font-bold text-[#646E88]">FSSAI License</dt><dd className="font-semibold text-[#141D38]">{product.disclosure.fssaiLicenseNumber}</dd></div>
          <div><dt className="font-bold text-[#646E88]">Manufacturer / Packer</dt><dd className="font-semibold text-[#141D38]">{product.disclosure.manufacturerDetails}</dd></div>
          <div><dt className="font-bold text-[#646E88]">Storage</dt><dd className="font-semibold text-[#141D38]">{product.disclosure.storageRequirements}</dd></div>
        </dl>
        <div className="pt-3 border-t border-[#E2E5F0] text-xs">
          <p className="font-bold text-[#646E88]">Ingredients &amp; Consumer Care ({product.disclosure.consumerCareEmail})</p>
          <p className="mt-1 text-[#141D38]">{product.disclosure.ingredientsText}</p>
        </div>
        {product.disclosure.allergens.length > 0 && (
          <div className="flex items-center gap-2 rounded-xl border border-[#FECACA] bg-[#FEF2F2] p-3 text-xs font-semibold text-[#DC2626]">
            <ShieldAlert className="h-4 w-4 shrink-0" />
            <span>Allergen Information: Contains {product.disclosure.allergens.join(', ')}</span>
          </div>
        )}
      </section>

      {reviewSummary && reviewSummary.reviews.length > 0 && (
        <section className="rounded-2xl border border-[#E2E5F0] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold text-[#141D38]">
              Verified Resident Reviews ({reviewSummary.reviewCount})
            </h2>
            {reviewSummary.avgRating !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#FEF3C7] px-3 py-1 text-xs font-black text-[#B45309]">
                <Star className="h-3.5 w-3.5 fill-[#F59E0B] text-[#F59E0B]" /> {reviewSummary.avgRating.toFixed(1)} / 5
              </span>
            )}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 text-xs">
            {reviewSummary.reviews.map((r) => (
              <div key={r.id} className="rounded-xl border border-[#E2E5F0] bg-[#F8F9FC] p-3.5 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#141D38]">{r.reviewerLabel}</span>
                  <span className="font-black text-[#B45309]">{r.rating} ★</span>
                </div>
                {r.comment && <p className="text-[#475069]">{r.comment}</p>}
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="space-y-4">
        <h2 className="font-display text-lg font-extrabold text-[#141D38]">You Might Also Like</h2>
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
