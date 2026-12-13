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
    'inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#C2410C] disabled:opacity-50 disabled:pointer-events-none cursor-pointer';
  const variants = {
    primary: 'bg-[#111827] text-white hover:bg-[#1F2937] shadow-xs',
    accent: 'bg-[#C2410C] text-white hover:bg-[#9A3412] shadow-xs',
    secondary: 'bg-white text-[#111827] border border-[#E5E7EB] hover:bg-[#F7F8FA]',
    ghost: 'bg-transparent text-[#111827] hover:bg-[#F7F8FA]',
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
}: {
  product: CatalogProductView;
  quantityInCart: number;
  onAdd: (product: CatalogProductView) => void;
  onDecrement: (variantId: string) => void;
  href: string;
}) {
  const discount = computeCompliantDiscountBadge(
    product.disclosure.sellingPricePaise,
    product.disclosure.prior30dLowestPaise,
  );
  const isFresh = product.fulfillmentSource === 'CANTEEN_FRESH';
  const isOutOfStock = !product.inStock || (product.availableQty !== null && product.availableQty <= 0);
  const lowStock = !isOutOfStock && product.availableQty !== null && product.availableQty > 0 && product.availableQty <= 5;

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-[#E5E7EB] bg-white p-3 shadow-[0_1px_2px_rgba(17,24,39,0.04)] transition-all hover:border-[#111827]/35 hover:shadow-md">
      <div>
        <a href={href} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-[#C2410C]">
          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#F7F8FA] p-3 flex items-center justify-center">
            <img
              src={product.imageUrl}
              alt={product.name}
              className={`h-full w-full object-contain transition-transform duration-200 group-hover:scale-105 ${
                isOutOfStock ? 'opacity-50 grayscale-[35%]' : ''
              }`}
              loading="lazy"
            />
            {isOutOfStock && (
              <span className="absolute bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#111827]/90 px-2.5 py-1 text-[10px] font-black tracking-wider text-white shadow-xs">
                OUT OF STOCK
              </span>
            )}
            {product.isSponsored && (
              <span className="absolute bottom-2 right-2 rounded-md bg-[#FFF7ED] px-1.5 py-0.5 text-[10px] font-bold text-[#C2410C]">
                Ad
              </span>
            )}
          </div>
        </a>

        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold">
          <div className="flex items-center gap-1">
            <span className="rounded bg-[#F7F8FA] px-1.5 py-0.5 text-[#4B5563]">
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
              isFresh ? 'bg-[#FFF7ED] text-[#C2410C]' : 'bg-[#F0FDF4] text-[#15803D]'
            }`}
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            {isFresh ? 'FRESH' : product.dietaryType}
          </span>
        </div>

        <a href={href} className="mt-1.5 block">
          <h3 className="line-clamp-2 min-h-[2.25rem] text-xs sm:text-[13px] font-bold leading-snug text-[#111827] group-hover:text-[#C2410C]">
            {product.name}
          </h3>
        </a>

        <p className="mt-0.5 truncate text-[11px] text-[#6B7280]">
          {product.disclosure.packQuantity} · {product.disclosure.unitPriceDisplay}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[#F3F4F6]">
        <div className="leading-tight">
          <span className="block text-sm font-black text-[#111827]">
            {formatInrPaise(product.disclosure.sellingPricePaise)}
          </span>
          {discount.hasGenuineReduction && (
            <div className="mt-0.5 flex items-center gap-1">
              <span className="text-[11px] line-through text-[#9CA3AF]">
                {formatInrPaise(discount.referencePriorPricePaise)}
              </span>
              <span className="rounded bg-[#111827] px-1 py-0.5 text-[9px] font-extrabold text-white">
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
            className="min-h-[34px] rounded-lg border border-[#C2410C]/40 bg-[#FFF7ED] px-4 text-xs font-extrabold text-[#C2410C] hover:bg-[#C2410C] hover:text-white transition-colors cursor-pointer"
          >
            Add
          </button>
        ) : (
          <div className="inline-flex items-center rounded-lg bg-[#111827] text-white shadow-xs">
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
    <div className="animate-pulse rounded-2xl border border-[#E5E7EB] bg-white p-3" aria-hidden="true">
      <div className="aspect-square w-full rounded-xl bg-[#F7F8FA]" />
      <div className="mt-2.5 h-3 w-1/3 rounded bg-[#F7F8FA]" />
      <div className="mt-2 h-4 w-3/4 rounded bg-[#F7F8FA]" />
      <div className="mt-3 h-8 w-full rounded-lg bg-[#F7F8FA]" />
    </div>
  );
}
