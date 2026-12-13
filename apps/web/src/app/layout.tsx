import React from 'react';
import type { Metadata } from 'next';
import './globals.css';
import { StoreProvider } from '@/components/StoreContext';
import { Shell } from '@/components/Shell';

export const metadata: Metadata = {
  title: 'NIGHTBITE — Every Craving. One Place.',
  description:
    '15-minute campus snacks, chilled beverages, and freshly prepared canteen meals delivered to approved hostel handover points.',
  manifest: '/manifest.webmanifest',
  openGraph: {
    title: 'NIGHTBITE — Every Craving. One Place.',
    description: 'Campus food, snacks, and convenience marketplace (LPU BH13 Pilot Configuration).',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-theme="modern" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@700;800&display=swap"
        />
      </head>
      <body className="bg-white text-[#181818] antialiased">
        <StoreProvider>
          <Shell>{children}</Shell>
        </StoreProvider>
      </body>
    </html>
  );
}
