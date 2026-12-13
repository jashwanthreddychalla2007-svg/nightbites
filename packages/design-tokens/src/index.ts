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
 * NIGHTBITE Signature Daylight White Design System
 * Clean #FFFFFF canvas, #F7F8FA gallery trays, #111827 obsidian primary ink, #C2410C warm ember accent.
 */
export const QUICK_COMMERCE_THEME: NightbiteThemePalette = {
  mode: 'modern',
  bg: '#FFFFFF',
  bgElevated: '#FAFAFC',
  surface: '#F7F8FA',
  surfaceHover: '#EFF1F5',
  border: '#E5E7EB',
  primary: '#111827', // 17.4:1 contrast with #FFFFFF (WCAG AAA)
  onPrimary: '#FFFFFF',
  primaryLink: '#C2410C', // 5.81:1 contrast with #FFFFFF (WCAG AA)
  brandEmber: '#C2410C',
  onBrandEmber: '#FFFFFF',
  accentTint: '#FFF7ED',
  textPrimary: '#111827',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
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
