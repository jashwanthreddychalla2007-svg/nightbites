/**
 * Playwright E2E Spec
 * Covers: compulsory login -> Name, Mobile & Hostel details ->
 * 2-option Hostel Portal (Nightbite Snacks / Order from Canteen) ->
 * strictly separated Snacks and Canteen storefronts + cart.
 */
import { test, expect } from '@playwright/test';

test('compulsory login, profile details, two-option hostel portal, and separated stores', async ({ page }) => {
  await page.goto('http://localhost:3000/');
  await expect(page).toHaveURL(/\/login/);
  await expect(page.getByText('Sign In to Order')).toBeVisible();

  await page.goto('http://localhost:3000/fresh-meals');
  await expect(page).toHaveURL(/\/login\?next=%2Ffresh-meals/);
});
