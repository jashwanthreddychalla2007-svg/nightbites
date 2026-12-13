'use client';

import React from 'react';
import Link from 'next/link';
import { NbButton } from '@nightbite/web-ui';

export default function GlobalWebError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 text-center space-y-4">
      <h1 className="font-display text-2xl font-black text-[#111827]">Something went wrong</h1>
      <p className="text-sm text-[#4B5563]">
        An unexpected error occurred while loading this page. Your cart and saved orders remain intact.
      </p>
      <div className="flex justify-center gap-3">
        <NbButton onClick={() => reset()}>Try Again</NbButton>
        <Link href="/"><NbButton variant="secondary">Return Home</NbButton></Link>
      </div>
    </div>
  );
}
