import React from 'react';
import type { Metadata } from 'next';
import { Analytics } from '@vercel/analytics/next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NIGHTBITE Admin & Operations Control Center',
  description: 'Dedicated operations backend for hostels, blocks, catalog SKUs, orders, and settlements.',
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
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Plus+Jakarta+Sans:wght@700;800&display=swap"
        />
      </head>
      <body className="min-h-screen bg-[#FAFAFC] text-[#111827] antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  );
}
