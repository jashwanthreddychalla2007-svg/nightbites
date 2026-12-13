import React from 'react';
import { useRouter } from 'expo-router';
import { MobilePrimaryButton } from '@nightbite/mobile-ui';
import { ScreenShell } from '../../src/components/ScreenShell';
import { useMobileApp } from '../../src/theme/MobileAppContext';

export default function MobileAccountScreen() {
  const router = useRouter();
  const { palette } = useMobileApp();
  const links: Array<{ label: string; route: string }> = [
    { label: 'Profile', route: '/account/profile' },
    { label: 'Appearance & Language', route: '/account/appearance' },
    { label: 'Notifications', route: '/notifications' },
    { label: 'Privacy Controls (DPDP)', route: '/account/privacy' },
    { label: 'Security & Logout All', route: '/account/security' },
    { label: 'Support & Grievances', route: '/account/support' },
    { label: 'Legal Policies', route: '/legal' },
    { label: 'Delete Account', route: '/account/delete' },
  ];

  return (
    <ScreenShell title="Account & Privacy" subtitle="Manage preferences, permissions, and account deletion">
      {links.map((item) => (
        <MobilePrimaryButton
          key={item.route}
          label={item.label}
          theme={palette}
          onPress={() => router.push(item.route as never)}
        />
      ))}
    </ScreenShell>
  );
}
