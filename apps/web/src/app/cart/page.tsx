'use client';

import React from 'react';
import Link from 'next/link';
import { NbButton } from '@nightbite/web-ui';
import { formatInrPaise } from '@nightbite/localization';
import { useStore } from '@/components/StoreContext';

export default function CartPage() {
  const { catalog, customerSession, cartItems, pricing, roomAddress, addToCart, decrementFromCart } = useStore();
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 space-y-6">
      <div className="flex items-center justify-between border-b border-[#E5E7EB] pb-4">
        <div>
          <h1 className="font-display text-2xl font-black text-[#111827]">Shopping Bag</h1>
          <p className="text-xs text-[#6B7280]">
            {roomAddress.hostelCode} · Block {roomAddress.blockCode} {roomAddress.roomNumber ? `· Room ${roomAddress.roomNumber}` : ''}
          </p>
        </div>
        <Link href="/snacks" className="text-xs font-bold text-[#C2410C] hover:underline">Add more snacks →</Link>
      </div>

      {cartItems.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-[#FAFAFC] p-10 text-center space-y-3">
          <p className="font-bold text-[#111827]">Your cart is empty.</p>
          <div className="flex justify-center gap-2">
            <Link href="/snacks"><NbButton>Our Snacks</NbButton></Link>
            <Link href="/fresh-meals"><NbButton variant="accent">Campus Canteen</NbButton></Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-3">
            {cartItems.map((item) => (
              <div key={item.variantId} className="flex items-center justify-between rounded-2xl border border-[#E5E7EB] bg-white p-4 shadow-xs">
                <div>
                  <p className="font-bold text-sm text-[#111827]">{item.title}</p>
                  <p className="text-xs text-[#6B7280]">
                    {item.fulfillmentSource === 'CANTEEN_FRESH' ? 'Campus Canteen' : 'Our Snacks'} · {formatInrPaise(item.unitPricePaise)}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <NbButton size="sm" variant="secondary" onClick={() => decrementFromCart(item.variantId)}>−</NbButton>
                  <span className="text-sm font-black text-[#111827]">{item.quantity}</span>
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
          </div>
          {pricing && (
            <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5 space-y-2.5 text-sm h-fit shadow-xs">
              <h2 className="font-display font-black text-base text-[#111827]">Bill Summary</h2>
              <div className="flex justify-between text-[#4B5563]"><span>Subtotal</span><span>{formatInrPaise(pricing.subtotalPaise)}</span></div>
              <div className="flex justify-between text-[#4B5563]"><span>Delivery Charges ({roomAddress.hostelCode})</span><span>{formatInrPaise(pricing.deliveryFeePaise)}</span></div>
              <div className="flex justify-between text-[#4B5563]"><span>Processing Fee</span><span>{formatInrPaise(pricing.processingFeePaise ?? 0)}</span></div>
              <div className="flex justify-between font-black text-base pt-2 border-t border-[#E5E7EB] text-[#111827]">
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
