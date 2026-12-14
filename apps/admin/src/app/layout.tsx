import React from 'react';
import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Nightbite Admin Operations Center',
  description: 'Dedicated operations backend for hostels, blocks, catalog SKUs, orders, and settlements.',
  icons: {
    icon: '/images/brand/nightbite-logo-compact.svg',
    apple: '/images/brand/nightbite-logo-primary.svg',
  },
  robots: 'noindex, nofollow',
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:ital,wght@0,700;0,800;1,800&display=swap"
        />
        <script src="https://accounts.google.com/gsi/client" async defer />
      </head>
      <body className="min-h-screen bg-[#F8F9FC] text-[#141D38] antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
