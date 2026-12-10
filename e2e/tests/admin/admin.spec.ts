import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { readFixtures } from '../../global-setup';
import { enrolAdminAuthenticator, enterAdminPassword, totpCode } from '../../support/admin';

// The run's admin is new: the first test turns on the authenticator, the second signs in with a code and the
// rest reuse that session. No retries: a retry would find the authenticator already on.
test.describe.configure({ mode: 'serial', retries: 0 });

let secret = '';
let session: Awaited<ReturnType<BrowserContext['cookies']>> = [];

async function useSession(page: Page): Promise<void> {
  await page.context().addCookies(session);
}

test('admin signs in for the first time and turns on the authenticator', async ({ page }) => {
  const { admin } = readFixtures();
  await enterAdminPassword(page, admin.email, admin.password);
  secret = await enrolAdminAuthenticator(page);
  await expect(page).toHaveURL(/\/dashboard/);

  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/login/);
});

test('admin signs in with an authenticator code and sees the gym list', async ({ page }) => {
  test.skip(!secret, 'needs the authenticator turned on above');
  const { admin } = readFixtures();
  await enterAdminPassword(page, admin.email, admin.password);
  // A code from the next 30-second step: the one that turned the authenticator on is accepted only once.
  await page.getByLabel('6-digit code').fill(totpCode(secret, Date.now() + 30_000));
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/dashboard/);
  session = await page.context().cookies();

  await page.goto('/dashboard/gyms');
  await expect(page.getByRole('heading', { name: 'Gyms', level: 1 })).toBeVisible();
  const row = page.getByRole('row', { name: /Dev Gym DEVGYM Dev Organization/ });
  await expect(row.getByRole('link', { name: 'Open' })).toBeVisible();
});

test('admin verifies a submitted payment', async ({ page }) => {
  test.skip(session.length === 0, 'needs the admin session from above');
  const { invoices } = readFixtures();
  await useSession(page);
  await page.goto('/dashboard/payments');
  await expect(page.getByText(invoices.awaitingVerification)).toBeVisible();

  await page.getByRole('button', { name: `Verify payment for ${invoices.awaitingVerification}` }).click();
  const confirm = page.getByRole('dialog', { name: 'Verify this payment?' });
  await confirm.getByRole('button', { name: 'Verify payment' }).click();
  await expect(page.getByText(invoices.awaitingVerification)).toHaveCount(0);

  await page.goto('/dashboard/invoices');
  const row = page.getByRole('row').filter({ hasText: invoices.awaitingVerification });
  await expect(row.getByText('Paid', { exact: true })).toBeVisible();
});
