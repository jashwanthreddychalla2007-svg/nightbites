import type { ThemeMode } from '@nightbite/domain-types';

export interface NightbiteThemePalette {
  mode: Exclude<ThemeMode, 'system'>;
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceHover: string;
  border: string;
  primary: string;
  onPrimary: string;
  primaryLink: string;
  brandEmber: string;
  onBrandEmber: string;
  accentTint: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  success: string;
  warning: string;
  danger: string;
  vegGreen: string;
}

/**
 * Nightbite Signature Daylight White & Indigo-Navy Design System
 * Clean #FFFFFF canvas, #F6F7FB cool surfaces, #141D38 Midnight Navy primary ink,
 * #4B3ED4 Electric Indigo brand accent, and #F9BA3E Moon Gold highlight.
 */
export const QUICK_COMMERCE_THEME: NightbiteThemePalette = {
  mode: 'modern',
  bg: '#FFFFFF',
  bgElevated: '#F8F9FC',
  surface: '#F4F5FA',
  surfaceHover: '#EAEBF5',
  border: '#E2E5F0',
  primary: '#141D38', // Midnight Navy (16.2:1 contrast with #FFFFFF)
  onPrimary: '#FFFFFF',
  primaryLink: '#4B3ED4', // Electric Indigo (7.14:1 contrast with #FFFFFF, WCAG AAA)
  brandEmber: '#4B3ED4',
  onBrandEmber: '#FFFFFF',
  accentTint: '#EEEDFC',
  textPrimary: '#141D38',
  textSecondary: '#475069',
  textMuted: '#646E88',
  success: '#15803D',
  warning: '#B45309',
  danger: '#DC2626',
  vegGreen: '#15803D',
};

export const TYPOGRAPHY_SCALE = {
  fontDisplay: '"Plus Jakarta Sans", "Inter", system-ui, -apple-system, sans-serif',
  fontBody: '"Inter", system-ui, -apple-system, sans-serif',
} as const;

export const SPACING_SCALE = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 48,
} as const;

export const RADII = {
  sm: '0.5rem',
  md: '0.75rem',
  lg: '1rem',
  xl: '1.25rem',
  full: '9999px',
} as const;
