import React from 'react';
import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';
import { StoreProvider } from '@/components/StoreContext';
import { Shell } from '@/components/Shell';

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'https://nightbite-ashen.vercel.app'),
  title: 'Nightbite — Every Craving. One Place.',
  description:
    'Campus snacks, cold beverages, and freshly prepared canteen meals delivered directly to approved hostel blocks and rooms.',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: '/images/brand/nightbite-logo-compact.svg',
    apple: '/images/brand/nightbite-logo-primary.svg',
  },
  openGraph: {
    title: 'Nightbite — Every Craving. One Place.',
    description: 'Hostel room snack & campus canteen ordering platform.',
    type: 'website',
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:ital,wght@0,700;0,800;1,800&display=swap"
        />
      </head>
      <body className="bg-white text-[#141D38] antialiased">
        <StoreProvider>
          <Shell>{children}</Shell>
        </StoreProvider>
        <Analytics />
      </body>
    </html>
  );
}
