'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { LogOut } from 'lucide-react';
import { NbButton } from '@nightbite/web-ui';
import { useStore } from '@/components/StoreContext';

export default function SecuritySettingsPage() {
  const router = useRouter();
  const { signOutCustomer } = useStore();
  const [revoked, setRevoked] = useState(false);

  return (
    <div className="mx-auto max-w-2xl px-4 py-8 space-y-5">
      <h1 className="font-display text-2xl font-extrabold">Security Settings</h1>
      <div className="rounded-2xl border border-[var(--nb-border)] bg-[var(--nb-surface)] p-6 space-y-4 text-sm">
        <p>Sessions use short-lived tokens, HttpOnly Secure cookies on web, and Keystore-backed storage on Android.</p>
        <div className="flex flex-wrap gap-3">
          <Link href="/login"><NbButton variant="secondary">Re-authenticate Google Account</NbButton></Link>
          <NbButton
            variant="danger"
            onClick={() => {
              signOutCustomer({ revokeAll: true });
              setRevoked(true);
              router.push('/login');
            }}
          >
            <LogOut className="h-4 w-4" /> Log Out From All Devices
          </NbButton>
        </div>
        {revoked && (
          <p className="text-xs font-bold text-[var(--nb-success)]">
            All-device session revoked. Redirecting to sign-in...
          </p>
        )}
      </div>
    </div>
  );
}
