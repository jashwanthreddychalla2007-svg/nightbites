import React from 'react';
import { MobilePrimaryButton } from '@nightbite/mobile-ui';
import { ScreenShell } from '../../src/components/ScreenShell';
import { useMobileApp } from '../../src/theme/MobileAppContext';

export default function MobileAppearanceScreen() {
  const { palette, setThemeMode } = useMobileApp();
  return (
    <ScreenShell title="Appearance" subtitle="NIGHTBITE Quick-Commerce Light Palette">
      <MobilePrimaryButton label="Quick-Commerce Light (#FFFFFF / #0C831F)" theme={palette} onPress={() => setThemeMode('modern')} />
    </ScreenShell>
  );
}
