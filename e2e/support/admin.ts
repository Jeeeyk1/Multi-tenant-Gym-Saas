import { expect, type Page } from '@playwright/test';
import { Secret, TOTP } from 'otpauth';

/** Same settings as the API's TotpAdapter: SHA1, 6 digits, 30 seconds. */
export function totpCode(secret: string, at = Date.now()): string {
  return new TOTP({ secret: Secret.fromBase32(secret), algorithm: 'SHA1', digits: 6, period: 30 }).generate({
    timestamp: at,
  });
}

export async function enterAdminPassword(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password').fill(password);
  await page.getByRole('button', { name: 'Continue' }).click();
}

/**
 * The first sign-in of a new admin: turns on the authenticator with the key the page shows (as someone who can't
 * scan the QR code would), saves the backup codes and lands on the console. Returns the key for later codes.
 */
export async function enrolAdminAuthenticator(page: Page): Promise<string> {
  await expect(page.getByRole('heading', { name: 'Set up your authenticator' })).toBeVisible();
  const secret = (await page.getByTestId('mfa-setup-key').innerText()).replace(/\s+/g, '');
  await page.getByLabel('Enter the 6-digit code the app shows').fill(totpCode(secret));
  await page.getByRole('button', { name: 'Turn on authenticator' }).click();

  await expect(page.getByRole('heading', { name: 'Save your backup codes' })).toBeVisible();
  await page.getByLabel("I've saved these codes").check();
  await page.getByRole('button', { name: 'Continue to the console' }).click();
  return secret;
}
