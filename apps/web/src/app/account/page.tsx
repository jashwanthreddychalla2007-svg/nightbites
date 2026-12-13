import React from 'react';
import Link from 'next/link';

const LINKS = [
  { href: '/account/profile', title: 'Profile', desc: 'Name and verified contact details' },
  { href: '/account/locations', title: 'Saved Locations', desc: 'Manual campus and hostel handover point' },
  { href: '/account/appearance', title: 'Appearance & Language', desc: 'Quick-Commerce Light theme & English/Hindi/Telugu/Punjabi' },
  { href: '/account/notifications', title: 'Notification Preferences', desc: 'Separate transactional and optional marketing alerts' },
  { href: '/account/privacy', title: 'Privacy Dashboard (DPDP)', desc: 'Consent controls, data export, and correction requests' },
  { href: '/account/security', title: 'Security Settings', desc: 'Password reset and logout from all devices' },
  { href: '/account/delete', title: 'Delete Account', desc: 'Permanent account & personal data deletion' },
  { href: '/orders', title: 'Order History', desc: 'View past and active orders' },
  { href: '/support/tickets', title: 'Support Tickets', desc: '48-hour grievance acknowledgement SLA' },
];

export default function AccountPage() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Account &amp; Privacy Center</h1>
          <p className="text-xs text-[var(--nb-text-muted)]">Manage preferences, campus handover points, and DPDP data rights.</p>
        </div>
        <Link href="/login" className="rounded-xl bg-[var(--nb-primary)] px-4 py-2 text-xs font-bold text-[var(--nb-on-primary)]">
          Sign In / Register
        </Link>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {LINKS.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-5 hover:border-[var(--nb-primary)]"
          >
            <h2 className="font-display text-base font-bold">{l.title}</h2>
            <p className="mt-1 text-xs text-[var(--nb-text-secondary)]">{l.desc}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
