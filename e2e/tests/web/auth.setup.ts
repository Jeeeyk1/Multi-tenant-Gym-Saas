import * as path from 'node:path';
import { expect, test as setup } from '@playwright/test';
import { signInToWeb } from '../../support/web';

const OWNER_STATE = path.join(__dirname, '../../.state/auth/owner.json');

setup('owner signs in to the web portal', async ({ page }) => {
  await signInToWeb(page, 'Owner');
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Billing' })).toBeVisible();
  await page.context().storageState({ path: OWNER_STATE });
});
