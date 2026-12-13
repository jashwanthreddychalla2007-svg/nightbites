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
  brandYellow: string;
  onBrandYellow: string;
  cafePlum: string;
  cafeTint: string;
  accent: string;
  onAccent: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  success: string;
  warning: string;
  danger: string;
  vegGreen: string;
}

/**
 * Blinkit & Zepto Inspired Quick-Commerce Daylight Design System
 * Clean #FFFFFF canvas, #F4F6FB cool trays, #0C831F action green, #F8CB46 speed yellow, #4C1D95 canteen plum.
 */
export const QUICK_COMMERCE_THEME: NightbiteThemePalette = {
  mode: 'modern',
  bg: '#FFFFFF',
  bgElevated: '#F8FAFC',
  surface: '#F4F6FB',
  surfaceHover: '#E9EEF6',
  border: '#E2E8F0',
  primary: '#0C831F', // 4.97:1 contrast with #FFFFFF text (WCAG AA)
  onPrimary: '#FFFFFF',
  primaryLink: '#0C831F',
  brandYellow: '#F8CB46', // 12.1:1 contrast with #181818 text (WCAG AAA)
  onBrandYellow: '#181818',
  cafePlum: '#4C1D95',
  cafeTint: '#F5F3FF',
  accent: '#FEF3C7',
  onAccent: '#181818',
  textPrimary: '#181818',
  textSecondary: '#4B5563',
  textMuted: '#6B7280',
  success: '#0C831F',
  warning: '#B45309',
  danger: '#DC2626',
  vegGreen: '#0C831F',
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
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  pill: 9999,
} as const;
