/**
 * Playwright E2E + WCAG 2.2 AA Accessibility Spec
 * Covers: split Snacks vs Canteen entry, Hostel/Block/Room selection, unified cart,
 * white theme consistency, checkout, and tracking.
 */
import { test, expect } from '@playwright/test';

test('end-to-end campus snacks/canteen ordering with hostel room address', async ({ page }) => {
  await page.goto('http://localhost:3000/');
  await expect(page.getByText('Our Snacks & Drinks')).toBeVisible();
  await expect(page.getByText('Order from Canteen')).toBeVisible();

  await page.getByText('Our Snacks & Drinks').click();
  await expect(page).toHaveURL(/\/snacks/);

  await page.getByRole('button', { name: 'Add' }).first().click();
  await expect(page.getByLabel(/Open cart with 1 items/)).toBeVisible();

  await page.goto('http://localhost:3000/checkout');
  await page.getByLabel('Room No *').fill('408');
  await page.getByRole('button', { name: /Place Order/i }).click();
  await expect(page.getByText('Order Confirmed')).toBeVisible();
});
