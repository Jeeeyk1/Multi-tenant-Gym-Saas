import { expect, test } from '@playwright/test';
import { signInToWeb } from '../../support/web';

// Signs in as front-desk staff in a fresh browser, without the owner's session.
test.use({ storageState: { cookies: [], origins: [] } });

test('staff sign in and are refused the owner-only pages', async ({ page }) => {
  await signInToWeb(page, 'Staff');
  await expect(page).toHaveURL(/\/dashboard$/);

  const nav = page.getByRole('navigation', { name: 'Main' });
  await expect(nav.getByRole('link', { name: 'Members' })).toBeVisible();
  for (const link of ['Billing', 'Staff', 'Settings']) {
    await expect(nav.getByRole('link', { name: link })).toHaveCount(0);
  }

  // Typing the address doesn't help either: each page sends staff back to the dashboard.
  for (const path of ['/dashboard/billing', '/dashboard/staff', '/dashboard/settings']) {
    await page.goto(path);
    await expect(page, `${path} should redirect`).toHaveURL(/\/dashboard$/);
  }
});
