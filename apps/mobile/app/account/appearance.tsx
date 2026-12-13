import React from 'react';
import { MobilePrimaryButton } from '@nightbite/mobile-ui';
import { ScreenShell } from '../../src/components/ScreenShell';
import { useMobileApp } from '../../src/theme/MobileAppContext';

export default function MobileAppearanceScreen() {
  const { palette, setThemeMode } = useMobileApp();
  return (
    <ScreenShell title="Appearance" subtitle="NIGHTBITE Signature White Theme">
      <MobilePrimaryButton label="Daylight White (#FFFFFF / #111827 / #C2410C)" theme={palette} onPress={() => setThemeMode('modern')} />
    </ScreenShell>
  );
}
