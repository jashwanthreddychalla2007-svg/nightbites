'use client';

import React from 'react';
import type { CatalogProductView, ThemeMode } from '@nightbite/domain-types';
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
    primary: 'bg-[var(--nb-primary)] text-[var(--nb-on-primary)] hover:brightness-105 shadow-xs',
    secondary: 'bg-[var(--nb-surface)] text-[var(--nb-text)] border border-[var(--nb-border)] hover:bg-[var(--nb-surface-hover)]',
    ghost: 'bg-transparent text-[var(--nb-text)] hover:bg-[var(--nb-surface)]',
    danger: 'bg-[var(--nb-danger)] text-white hover:brightness-105',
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

export function NbThemeSwitcher({
  theme,
  onChange,
}: {
  theme: ThemeMode;
  onChange: (next: ThemeMode) => void;
}) {
  const options: Array<{ id: ThemeMode; label: string }> = [
    { id: 'modern', label: 'Light' },
    { id: 'midnight', label: 'Midnight' },
    { id: 'system', label: 'Auto' },
  ];
  return (
    <div
      role="group"
      aria-label="Appearance theme"
      className="inline-flex rounded-xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-0.5"
    >
      {options.map((opt) => {
        const active = theme === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.id)}
            className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
              active
                ? 'bg-[var(--nb-primary)] text-[var(--nb-on-primary)]'
                : 'text-[var(--nb-text-secondary)] hover:text-[var(--nb-text)]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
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
    <article className="group flex flex-col justify-between rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-3 transition-all hover:border-[var(--nb-primary)]">
      <div>
        <a href={href} className="block rounded-xl focus-visible:outline-2 focus-visible:outline-[var(--nb-focus-ring)]">
          <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[var(--nb-surface)] p-3 flex items-center justify-center">
            <img
              src={product.imageUrl}
              alt={product.name}
              className="h-full w-full object-contain transition-transform duration-200 group-hover:scale-105"
              loading="lazy"
            />
            {lowStock && (
              <span className="absolute left-2 top-2 rounded-md bg-[var(--nb-warning)] px-1.5 py-0.5 text-[10px] font-extrabold text-[#101010]">
                Only {product.availableQty} left
              </span>
            )}
            {product.isSponsored && (
              <span className="absolute right-2 top-2 rounded-md bg-[var(--nb-accent)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--nb-on-accent)]">
                Sponsored
              </span>
            )}
          </div>
        </a>

        <div className="mt-2.5 flex items-center justify-between gap-1 text-[10px] font-bold uppercase tracking-wide text-[var(--nb-text-muted)]">
          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--nb-surface)] px-1.5 py-0.5 text-[var(--nb-text)]">
            {isFresh ? `${product.prepTimeMinutes + 10} MINS` : '15 MINS'}
          </span>
          <span className="inline-flex items-center gap-1 text-[var(--nb-veg)]">
            <span className="inline-block h-2 w-2 rounded-xs bg-current" aria-hidden="true" />
            {product.dietaryType}
          </span>
        </div>

        <a href={href} className="mt-1.5 block">
          <h3 className="line-clamp-2 min-h-[2.25rem] text-xs sm:text-sm font-bold leading-snug text-[var(--nb-text)] group-hover:text-[var(--nb-primary-link)]">
            {product.name}
          </h3>
        </a>

        <p className="mt-0.5 truncate text-[11px] text-[var(--nb-text-muted)]">
          {product.disclosure.packQuantity} · {product.disclosure.unitPriceDisplay}
        </p>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2 pt-2 border-t border-[var(--nb-border)]/70">
        <div className="leading-tight">
          <span className="block text-sm font-black text-[var(--nb-text)]">
            {formatInrPaise(product.disclosure.sellingPricePaise)}
          </span>
          {discount.hasGenuineReduction && (
            <span className="text-[11px] line-through text-[var(--nb-text-muted)]">
              {formatInrPaise(discount.referencePriorPricePaise)}
            </span>
          )}
        </div>

        {!product.inStock ? (
          <span className="rounded-lg border border-[var(--nb-border)] bg-[var(--nb-surface)] px-3 py-1.5 text-xs font-bold text-[var(--nb-text-muted)]">
            Out
          </span>
        ) : quantityInCart === 0 ? (
          <button
            type="button"
            onClick={() => onAdd(product)}
            className="min-h-[34px] rounded-lg border border-[var(--nb-primary)] bg-[var(--nb-primary)]/12 px-3.5 text-xs font-extrabold text-[var(--nb-primary-link)] hover:bg-[var(--nb-primary)] hover:text-[var(--nb-on-primary)] transition-colors cursor-pointer"
          >
            ADD
          </button>
        ) : (
          <div className="inline-flex items-center rounded-lg bg-[var(--nb-primary)] text-[var(--nb-on-primary)]">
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
    <div className="animate-pulse rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-bg)] p-3" aria-hidden="true">
      <div className="aspect-square w-full rounded-xl bg-[var(--nb-surface)]" />
      <div className="mt-2.5 h-3 w-1/3 rounded bg-[var(--nb-surface)]" />
      <div className="mt-2 h-4 w-3/4 rounded bg-[var(--nb-surface)]" />
      <div className="mt-3 h-8 w-full rounded-lg bg-[var(--nb-surface)]" />
    </div>
  );
}
