'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut, RefreshCw } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

const LINKS = [
  { href: '/account/profile', title: 'Profile', desc: 'Name and verified contact details' },
  { href: '/account/locations', title: 'Saved Locations', desc: 'Manual campus and hostel handover point' },
  { href: '/account/appearance', title: 'Appearance & Language', desc: 'Signature White Theme & English/Hindi/Telugu/Punjabi' },
  { href: '/account/notifications', title: 'Notification Preferences', desc: 'Separate transactional and optional marketing alerts' },
  { href: '/account/privacy', title: 'Privacy Dashboard (DPDP)', desc: 'Consent controls, data export, and correction requests' },
  { href: '/account/security', title: 'Security Settings', desc: 'Session revocation and logout from all devices' },
  { href: '/account/delete', title: 'Delete Account', desc: 'Permanent account & personal data deletion' },
  { href: '/orders', title: 'Order History', desc: 'View past and active orders' },
  { href: '/support/tickets', title: 'Support Tickets', desc: '48-hour grievance acknowledgement SLA' },
];

export default function AccountPage() {
  const router = useRouter();
  const { customerSession, sessionExpired, signOutCustomer } = useStore();

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">Account &amp; Privacy Center</h1>
          <p className="text-xs text-[var(--nb-text-muted)]">
            {customerSession.isSignedIn
              ? `Signed in as ${customerSession.fullName} (${customerSession.email || customerSession.phone})`
              : 'Manage preferences, campus handover points, and DPDP data rights.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {sessionExpired && (
            <Link href="/login?expired=1&next=/account">
              <NbButton size="sm">
                <RefreshCw className="h-3.5 w-3.5" /> Re-login Session
              </NbButton>
            </Link>
          )}
          {customerSession.isSignedIn ? (
            <NbButton
              size="sm"
              variant="danger"
              onClick={() => {
                signOutCustomer();
                router.push('/login');
              }}
            >
              <LogOut className="h-3.5 w-3.5" /> Log Out Account
            </NbButton>
          ) : (
            <Link href="/login">
              <NbButton size="sm">Sign In / Register</NbButton>
            </Link>
          )}
        </div>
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
