'use client';

import React from 'react';
import type { CatalogProductView } from '@nightbite/domain-types';
import { computeCompliantDiscountBadge } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'accent';
  size?: 'sm' | 'md' | 'lg';
}

export function NbButton({ variant = 'primary', size = 'md', className = '', children, ...props }: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#4B3ED4] disabled:opacity-50 disabled:pointer-events-none cursor-pointer';
  const variants = {
    primary: 'bg-[#141D38] text-white hover:bg-[#1E2A50] shadow-xs',
    accent: 'bg-[#4B3ED4] text-white hover:bg-[#3D31B8] shadow-xs',
    secondary: 'bg-white text-[#141D38] border border-[#E2E5F0] hover:bg-[#F4F5FA]',
    ghost: 'bg-transparent text-[#141D38] hover:bg-[#F4F5FA]',
    danger: 'bg-[#DC2626] text-white hover:bg-[#B91C1C]',
  };
  const sizes = {
    sm: 'min-h-[34px] px-3 text-xs',
    md: 'min-h-[42px] px-4 text-sm',
    lg: 'min-h-[46px] px-6 text-sm',
  };
  return (
    <button className={`${base} ${variants[variant]} ${sizes[size]} ${className}`} {...props}>
      {children}
    </button>
  );
}

export function NbProductCard({
  product,
  quantityInCart,
  onAdd,
  onDecrement,
  href,
  isFavorite = false,
  onToggleFavorite,
}: {
  product: CatalogProductView;
  quantityInCart: number;
  onAdd: (product: CatalogProductView) => void;
  onDecrement: (variantId: string) => void;
  href: string;
  isFavorite?: boolean;
  onToggleFavorite?: (product: CatalogProductView) => void;
}) {
  const discount = computeCompliantDiscountBadge(
    product.disclosure.sellingPricePaise,
    product.disclosure.prior30dLowestPaise,
  );
  const isFresh = product.fulfillmentSource === 'CANTEEN_FRESH';
  const isOutOfStock = !product.inStock || (product.availableQty !== null && product.availableQty <= 0);
  const lowStock = !isOutOfStock && product.availableQty !== null && product.availableQty > 0 && product.availableQty <= 5;
  const soldCount = product.unitsSold30d ?? 0;
  const likesCount = product.likesCount ?? 0;
  const packVariantsCount = product.variants?.length ?? 0;
  const hasRealRating = typeof product.avgRating === 'number' && (product.reviewCount ?? 0) > 0;
  const socialProofBadge = !isOutOfStock
    ? hasRealRating
      ? `★ ${product.avgRating!.toFixed(1)}`
      : soldCount >= 3
        ? `Bestseller · ${soldCount}`
        : soldCount > 0
          ? `${soldCount} sold`
          : likesCount > 0
            ? `♥ ${likesCount}`
            : null
    : null;

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-[#E2E5F0] bg-white p-3 shadow-[0_1px_2px_rgba(20,29,56,0.04)] transition-all hover:border-[#4B3ED4]/45 hover:shadow-md">
      <div>
        <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#F4F5FA] p-3 flex items-center justify-center">
          <a href={href} className="block h-full w-full flex items-center justify-center rounded-xl focus-visible:outline-2 focus-visible:outline-[#4B3ED4]">
            <img
              src={product.imageUrl}
              alt={product.name}
              className={`h-full w-full object-contain transition-transform duration-200 group-hover:scale-105 ${
                isOutOfStock ? 'opacity-50 grayscale-[35%]' : ''
              }`}
              loading="lazy"
            />
          </a>
          {socialProofBadge && (
            <span className="absolute top-2 left-2 rounded-md border border-[#E2E5F0] bg-white/95 px-1.5 py-0.5 text-[10px] font-extrabold text-[#141D38] shadow-xs pointer-events-none">
              {socialProofBadge}
            </span>
          )}
          {onToggleFavorite && (
            <button
              type="button"
              onClick={() => onToggleFavorite(product)}
              aria-label={isFavorite ? `Remove ${product.name} from favorites` : `Save ${product.name} to favorites`}
              className={`absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full border text-xs shadow-xs cursor-pointer transition-colors ${
                isFavorite
                  ? 'border-[#FECACA] bg-[#FEF2F2] text-[#DC2626]'
                  : 'border-[#E2E5F0] bg-white/90 text-[#646E88] hover:text-[#DC2626]'
              }`}
            >
              {isFavorite ? '♥' : '♡'}
            </button>
          )}
          {isOutOfStock && (
            <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#141D38]/92 px-2.5 py-1 text-[10px] font-black tracking-wider text-white shadow-xs pointer-events-none">
              OUT OF STOCK
            </span>
          )}
          {!isOutOfStock && packVariantsCount > 1 && (
            <span className="absolute bottom-2 left-2 rounded-md bg-[#141D38]/85 px-1.5 py-0.5 text-[9px] font-extrabold text-white pointer-events-none">
              +{packVariantsCount} sizes
            </span>
          )}
          {product.isSponsored && (
            <span className="absolute bottom-2 right-2 rounded-md bg-[#FEF7E6] border border-[#FDE09B] px-1.5 py-0.5 text-[10px] font-bold text-[#141D38] pointer-events-none">
              Ad
            </span>
          )}
        </div>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
          <div className="flex items-center gap-1">
            <span className="rounded bg-[#F4F5FA] px-1.5 py-0.5 text-[#475069]">
              {isFresh ? `${product.prepTimeMinutes} MINS` : '15 MINS'}
            </span>
            {isOutOfStock ? (
              <span className="rounded bg-[#FEF2F2] border border-[#FECACA] px-1.5 py-0.5 font-extrabold text-[#DC2626]">
                Out of Stock
              </span>
            ) : lowStock ? (
              <span className="rounded bg-[#FEF2F2] border border-[#FECACA] px-1.5 py-0.5 font-extrabold text-[#DC2626]">
                {product.availableQty} left
              </span>
            ) : null}
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 ${
              isFresh ? 'bg-[#EEEDFC] text-[#4B3ED4]' : 'bg-[#F0FDF4] text-[#15803D]'
            }`}
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            {isFresh ? 'FRESH' : product.dietaryType}
          </span>
        </div>

        <a href={href} className="mt-1.5 block">
          <h3 className="line-clamp-2 min-h-[2.25rem] text-xs sm:text-[13px] font-bold leading-snug text-[#141D38] group-hover:text-[#4B3ED4]">
            {product.name}
          </h3>
        </a>

        <p className="mt-0.5 truncate text-[11px] text-[#646E88]">
          {product.disclosure.packQuantity} · {product.disclosure.unitPriceDisplay}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[#ECEEF6]">
        <div className="leading-tight">
          <span className="block text-sm font-black text-[#141D38]">
            {formatInrPaise(product.disclosure.sellingPricePaise)}
          </span>
          {discount.hasGenuineReduction && (
            <div className="mt-0.5 flex items-center gap-1">
              <span className="text-[11px] line-through text-[#9CA3AF]">
                {formatInrPaise(discount.referencePriorPricePaise)}
              </span>
              <span className="rounded bg-[#F9BA3E] px-1 py-0.5 text-[9px] font-black text-[#141D38]">
                {discount.percentOff}% OFF
              </span>
            </div>
          )}
        </div>

        {isOutOfStock ? (
          <button
            type="button"
            disabled
            aria-label={`${product.name} is out of stock`}
            className="min-h-[34px] rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 py-1 text-[11px] font-extrabold text-[#DC2626] cursor-not-allowed"
          >
            Out of Stock
          </button>
        ) : quantityInCart === 0 ? (
          <button
            type="button"
            onClick={() => onAdd(product)}
            className="min-h-[34px] rounded-lg border border-[#4B3ED4]/35 bg-[#EEEDFC] px-4 text-xs font-extrabold text-[#4B3ED4] hover:bg-[#4B3ED4] hover:text-white transition-colors cursor-pointer"
          >
            Add
          </button>
        ) : (
          <div className="inline-flex items-center rounded-lg bg-[#4B3ED4] text-white shadow-xs">
            <button
              type="button"
              aria-label={`Decrease quantity of ${product.name}`}
              onClick={() => onDecrement(product.variantId)}
              className="min-h-[34px] min-w-[28px] text-xs font-black cursor-pointer"
            >
              −
            </button>
            <span className="px-1.5 text-xs font-black" aria-live="polite">
              {quantityInCart}
            </span>
            <button
              type="button"
              aria-label={`Increase quantity of ${product.name}`}
              onClick={() => onAdd(product)}
              className="min-h-[34px] min-w-[28px] text-xs font-black cursor-pointer"
            >
              +
            </button>
          </div>
        )}
      </div>
    </article>
  );
}

export function NbSkeletonCard() {
  return (
    <div className="animate-pulse rounded-2xl border border-[#E2E5F0] bg-white p-3" aria-hidden="true">
      <div className="aspect-square w-full rounded-xl bg-[#F4F5FA]" />
      <div className="mt-2.5 h-3 w-1/3 rounded bg-[#F4F5FA]" />
      <div className="mt-2 h-4 w-3/4 rounded bg-[#F4F5FA]" />
      <div className="mt-3 h-8 w-full rounded-lg bg-[#F4F5FA]" />
    </div>
  );
}
