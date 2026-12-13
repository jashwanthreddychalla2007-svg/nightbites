import React from 'react';
import Link from 'next/link';
import { NbButton } from '@nightbite/web-ui';

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
      <span className="inline-block rounded-full bg-[#FFF7ED] border border-[#FDBA74] px-3 py-1 text-xs font-extrabold text-[#C2410C]">
        404 · PAGE NOT FOUND
      </span>
      <h1 className="font-display text-3xl font-black text-[#111827]">We couldn&apos;t find that page</h1>
      <p className="text-sm text-[#4B5563]">
        Browse NIGHTBITE Pantry Snacks or order fresh meals from Campus Canteen.
      </p>
      <div className="flex justify-center gap-3 pt-2">
        <Link href="/snacks"><NbButton>Our Snacks</NbButton></Link>
        <Link href="/fresh-meals"><NbButton variant="accent">Campus Canteen</NbButton></Link>
      </div>
    </div>
  );
}
