import React from 'react';
import type { Metadata } from 'next';
import './globals.css';
import { StoreProvider } from '@/components/StoreContext';
import { Shell } from '@/components/Shell';

export const metadata: Metadata = {
  title: 'NIGHTBITE — Every Craving. One Place.',
  description:
    'Premium campus snacks, beverages, and freshly prepared canteen meals delivered to approved hostel handover points.',
  manifest: '/manifest.webmanifest',
  openGraph: {
    title: 'NIGHTBITE — Every Craving. One Place.',
    description: 'Campus food, snacks, and convenience marketplace (LPU BH13 Pilot Configuration).',
    type: 'website',
  },
};

const ZERO_FLASH_THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('nb_theme')||'midnight';var r=t==='system'?(window.matchMedia('(prefers-color-scheme: light)').matches?'modern':'midnight'):t;document.documentElement.setAttribute('data-theme',r);}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-theme="midnight" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@700;800&display=swap"
        />
        <script dangerouslySetInnerHTML={{ __html: ZERO_FLASH_THEME_SCRIPT }} />
      </head>
      <body>
        <StoreProvider>
          <Shell>{children}</Shell>
        </StoreProvider>
      </body>
    </html>
  );
}
