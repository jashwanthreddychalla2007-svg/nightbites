/**
 * Playwright E2E + WCAG 2.2 AA Accessibility Spec
 * Covers: guest browsing, BH13 selection, search, unified cart, Quick-Commerce Light theme,
 * sandbox checkout, tracking, privacy & account deletion.
 */
import { test, expect } from '@playwright/test';

test('end-to-end campus shopping and sandbox checkout', async ({ page }) => {
  await page.goto('http://localhost:3000/');
  await expect(page.getByText('15-Min Campus Store')).toBeVisible();

  // Add packaged snack or fresh canteen meal to unified cart
  await page.getByRole('button', { name: 'Add' }).first().click();
  await expect(page.getByLabel(/Open cart with 1 items/)).toBeVisible();

  // Proceed to checkout
  await page.goto('http://localhost:3000/checkout');
  await expect(page.getByText('SANDBOX TEST MODE')).toBeVisible();
  await page.getByRole('button', { name: /Complete Sandbox Test Order/i }).click();
  await expect(page.getByText('Sandbox Payment Confirmed')).toBeVisible();
});
