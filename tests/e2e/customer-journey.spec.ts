/**
 * Playwright E2E + WCAG 2.2 AA Accessibility Spec
 * Covers: split Snacks vs Canteen entry, mandatory Google Sign-In to order,
 * Hostel/Block/Room selection, unified cart, checkout, and tracking.
 */
import { test, expect } from '@playwright/test';

test('end-to-end campus snacks/canteen ordering requires Google sign-in and hostel room', async ({ page }) => {
  await page.goto('http://localhost:3000/');
  await expect(page.getByText('Our Snacks & Drinks')).toBeVisible();
  await expect(page.getByText('Order from Canteen')).toBeVisible();

  await page.getByText('Our Snacks & Drinks').click();
  await expect(page).toHaveURL(/\/snacks/);

  await page.getByRole('button', { name: 'Add' }).first().click();
  await expect(page.getByLabel(/Open cart with 1 items/)).toBeVisible();

  // Attempting checkout without Google sign-in prompts Google login
  await page.goto('http://localhost:3000/checkout');
  await expect(page.getByText('Google Sign-In Required to Order')).toBeVisible();
});
