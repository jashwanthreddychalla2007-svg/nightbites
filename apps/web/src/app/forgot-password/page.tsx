'use client';

import React from 'react';
import Link from 'next/link';
import { NbButton } from '@nightbite/web-ui';

export default function GoogleAccountHelpPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="rounded-3xl border border-[#E2E5F0] bg-white p-6 space-y-4 shadow-xs text-center">
        <h1 className="font-display text-2xl font-black text-[#141D38]">Google Account Recovery</h1>
        <p className="text-xs text-[#475069]">
          NIGHTBITE uses Google Sign-In exclusively for customer accounts and does not store customer passwords. To recover access to your Google account, use Google&apos;s official account recovery.
        </p>
        <div className="flex flex-col gap-2">
          <a
            href="https://accounts.google.com/signin/recovery"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-[42px] items-center justify-center rounded-xl bg-[#141D38] px-4 text-xs font-bold text-white hover:bg-[#1E2A50]"
          >
            Open Google Account Recovery ↗
          </a>
          <Link href="/login"><NbButton variant="secondary" className="w-full">Back to Google Sign-In</NbButton></Link>
        </div>
      </div>
    </div>
  );
}
