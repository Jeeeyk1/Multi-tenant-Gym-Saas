import { expect, test } from '@playwright/test';
import { readFixtures } from '../../global-setup';

test('owner opens the billing page and sees the open invoice', async ({ page }) => {
  const { invoices } = readFixtures();
  await page.goto('/dashboard/billing');
  await expect(page.getByRole('heading', { name: 'Billing', level: 1 })).toBeVisible();
  await expect(page.getByText(/Growth plan/)).toBeVisible();
  await expect(page.getByText(invoices.open)).toBeVisible();
});
