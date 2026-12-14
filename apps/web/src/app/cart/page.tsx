'use client';

import React, { useMemo } from 'react';
import Link from 'next/link';
import { NbButton } from '@nightbite/web-ui';
import { selectCartCrossSellRecommendations } from '@nightbite/business-rules';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

export default function CartPage() {
  const { catalog, customerSession, cartItems, pricing, roomAddress, addToCart, decrementFromCart } = useStore();
  const crossSellItems = useMemo(
    () => selectCartCrossSellRecommendations({ catalog, cartItems, limit: 4 }),
    [catalog, cartItems],
  );
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between border-b border-[#E2E5F0] pb-4">
        <div>
          <h1 className="font-display text-2xl font-black text-[#141D38]">Shopping Bag</h1>
          <p className="text-xs text-[#646E88]">
            {roomAddress.hostelCode} · Block {roomAddress.blockCode} {roomAddress.roomNumber ? `· Room ${roomAddress.roomNumber}` : ''}
          </p>
        </div>
        <Link href="/snacks" className="text-xs font-bold text-[#4B3ED4] hover:underline">Add more snacks →</Link>
      </div>

      {cartItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-10 text-center space-y-3">
          <p className="font-bold text-[#141D38]">Your cart is empty.</p>
          <div className="flex justify-center gap-2">
            <Link href="/snacks"><NbButton>Our Snacks</NbButton></Link>
            <Link href="/fresh-meals"><NbButton variant="accent">Campus Canteen</NbButton></Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-3">
            {cartItems.map((item) => (
              <div key={item.variantId} className="flex items-center justify-between rounded-2xl border border-[#E2E5F0] bg-white p-4 shadow-xs">
                <div>
                  <p className="font-bold text-sm text-[#141D38]">{item.title}</p>
                  <p className="text-xs text-[#646E88]">
                    {item.fulfillmentSource === 'CANTEEN_FRESH' ? 'Campus Canteen' : 'Our Snacks'} · {formatInrPaise(item.unitPricePaise)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <NbButton size="sm" variant="secondary" onClick={() => decrementFromCart(item.variantId)}>−</NbButton>
                  <span className="text-sm font-black text-[#141D38]">{item.quantity}</span>
                  <NbButton
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const found = catalog.find((p) => p.variantId === item.variantId);
                      if (found) addToCart(found);
                    }}
                  >
                    +
                  </NbButton>
                </div>
              </div>
            ))}

            {crossSellItems.length > 0 && (
              <section aria-label="Popular add-ons" className="rounded-2xl border border-[#E2E5F0] bg-[#F8F9FC] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm font-black text-[#141D38]">Popular Add-Ons to Complete Your Bag</h2>
                    <p className="text-[11px] text-[#646E88]">Top-selling &amp; customer-favorite in-stock items compatible with your order</p>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  {crossSellItems.map((p) => {
                    const sold = p.unitsSold30d ?? 0;
                    const likes = p.likesCount ?? 0;
                    const badge = sold > 0 ? `${sold} ordered` : likes > 0 ? `${likes} liked` : p.categoryName;
                    return (
                      <div key={p.id} className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E5F0] bg-white p-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <img src={p.imageUrl} alt={p.name} className="h-12 w-12 shrink-0 rounded-lg bg-[#F4F5FA] p-1 object-contain" />
                          <div className="min-w-0">
                            <Link href={`/products/${p.slug}`} className="block truncate text-xs font-extrabold text-[#141D38] hover:text-[#4B3ED4]">
                              {p.name}
                            </Link>
                            <p className="text-[10px] font-bold text-[#646E88]">
                              {badge} · {formatInrPaise(p.disclosure.sellingPricePaise)}
                            </p>
                          </div>
                        </div>
                        <NbButton size="sm" variant="secondary" onClick={() => addToCart(p)}>
                          + Add
                        </NbButton>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </div>
          {pricing && (
            <div className="rounded-2xl border border-[#E2E5F0] bg-white p-5 space-y-2.5 text-sm h-fit shadow-xs">
              <h2 className="font-display font-black text-base text-[#141D38]">Bill Summary</h2>
              <div className="flex justify-between text-[#475069]"><span>Subtotal</span><span>{formatInrPaise(pricing.subtotalPaise)}</span></div>
              <div className="flex justify-between text-[#475069]"><span>Delivery Charges ({roomAddress.hostelCode})</span><span>{formatInrPaise(pricing.deliveryFeePaise)}</span></div>
              <div className="flex justify-between text-[#475069]"><span>Processing Fee</span><span>{formatInrPaise(pricing.processingFeePaise ?? 0)}</span></div>
              <div className="flex justify-between font-black text-base pt-2 border-t border-[#E2E5F0] text-[#141D38]">
                <span>Total</span><span>{formatInrPaise(pricing.totalPayablePaise)}</span>
              </div>
              <Link href={customerSession.isSignedIn ? '/checkout' : '/login?next=/checkout'} className="block pt-2">
                <NbButton className="w-full" size="lg">
                  {customerSession.isSignedIn ? 'Proceed to Checkout' : 'Sign in with Google to Order →'}
                </NbButton>
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
