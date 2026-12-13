import React from 'react';
import './globals.css';

export const metadata = { title: 'NIGHTBITE Super Admin Control Center', robots: 'noindex, nofollow' };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-theme="modern">
      <body className="min-h-screen bg-white text-[#181818]">{children}</body>
    </html>
  );
}
