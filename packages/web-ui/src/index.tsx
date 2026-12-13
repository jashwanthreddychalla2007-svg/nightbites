'use client';

import React from 'react';
import type { CatalogProductView } from '@nightbite/domain-types';
import { computeCompliantDiscountBadge } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md' | 'lg';
}

export function NbButton({ variant = 'primary', size = 'md', className = '', children, ...props }: ButtonProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-xl font-bold transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--nb-focus-ring)] disabled:opacity-50 disabled:pointer-events-none cursor-pointer';
  const variants = {
    primary: 'bg-[#0C831F] text-white hover:bg-[#0A6E1A] shadow-xs',
    secondary: 'bg-white text-[#181818] border border-[#E2E8F0] hover:bg-[#F4F6FB]',
    ghost: 'bg-transparent text-[#181818] hover:bg-[#F4F6FB]',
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
  const lowStock = product.availableQty !== null && product.availableQty > 0 && product.availableQty <= 5;

  return (
    <article className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all hover:border-[#0C831F]/60 hover:shadow-sm">
      <div>
        <a href={href} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-[#0C831F]">
          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#F4F6FB] p-3 flex items-center justify-center">
            <img
              src={product.imageUrl}
              alt={product.name}
              className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
              loading="lazy"
            />
            {discount.hasGenuineReduction && (
              <span className="absolute left-2 top-2 rounded-md bg-[#2563EB] px-1.5 py-0.5 text-[10px] font-extrabold text-white">
                {discount.percentOff}% OFF
              </span>
            )}
            {lowStock && (
              <span className="absolute right-2 top-2 rounded-md bg-[#FEF2F2] border border-[#FECACA] px-1.5 py-0.5 text-[10px] font-extrabold text-[#DC2626]">
                Only {product.availableQty} left
              </span>
            )}
            {product.isSponsored && (
              <span className="absolute bottom-2 right-2 rounded-md bg-[#FEF3C7] px-1.5 py-0.5 text-[10px] font-bold text-[#181818]">
                Ad
              </span>
            )}
          </div>
        </a>

        <div className="mt-2.5 flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wide">
          <span className="inline-flex items-center gap-1 rounded-md bg-[#F4F6FB] px-1.5 py-0.5 text-[#181818]">
            {isFresh ? `${product.prepTimeMinutes + 10} MINS` : '15 MINS'}
          </span>
          <span
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 ${
              isFresh ? 'bg-[#F5F3FF] text-[#4C1D95]' : 'bg-[#F0FDF4] text-[#0C831F]'
            }`}
          >
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />
            {isFresh ? 'FRESH' : product.dietaryType}
          </span>
        </div>

        <a href={href} className="mt-1.5 block">
          <h3 className="line-clamp-2 min-h-[2.25rem] text-xs sm:text-[13px] font-bold leading-snug text-[#181818] group-hover:text-[#0C831F]">
            {product.name}
          </h3>
        </a>

        <p className="mt-0.5 truncate text-[11px] text-[#6B7280]">
          {product.disclosure.packQuantity} · {product.disclosure.unitPriceDisplay}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[#F1F5F9]">
        <div className="leading-tight">
          <span className="block text-sm font-black text-[#181818]">
            {formatInrPaise(product.disclosure.sellingPricePaise)}
          </span>
          {discount.hasGenuineReduction && (
            <span className="text-[11px] line-through text-[#9CA3AF]">
              {formatInrPaise(discount.referencePriorPricePaise)}
            </span>
          )}
        </div>

        {!product.inStock ? (
          <span className="rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-1.5 text-xs font-bold text-[#9CA3AF]">
            Out
          </span>
        ) : quantityInCart === 0 ? (
          <button
            type="button"
            onClick={() => onAdd(product)}
            className="min-h-[34px] rounded-lg border border-[#0C831F] bg-[#F0FDF4] px-4 text-xs font-extrabold text-[#0C831F] hover:bg-[#0C831F] hover:text-white transition-colors cursor-pointer"
          >
            ADD
          </button>
        ) : (
          <div className="inline-flex items-center rounded-lg bg-[#0C831F] text-white shadow-xs">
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
    <div className="animate-pulse rounded-2xl border border-[#E2E8F0] bg-white p-3" aria-hidden="true">
      <div className="aspect-square w-full rounded-xl bg-[#F4F6FB]" />
      <div className="mt-2.5 h-3 w-1/3 rounded bg-[#F4F6FB]" />
      <div className="mt-2 h-4 w-3/4 rounded bg-[#F4F6FB]" />
      <div className="mt-3 h-8 w-full rounded-lg bg-[#F4F6FB]" />
    </div>
  );
}
