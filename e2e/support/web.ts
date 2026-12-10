import { expect, type Page } from '@playwright/test';
import { DEV_GYM, fixtureLogin, type FixtureRole } from './env';

/** Signs in to the web portal the way staff do: gym code, then email and password. */
export async function signInToWeb(page: Page, role: FixtureRole): Promise<void> {
  const { email, password } = fixtureLogin(role);
  await page.goto('/');
  await page.getByLabel('Code').fill(DEV_GYM.code);
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page).toHaveURL(new RegExp(`/${DEV_GYM.code}/login`, 'i'));
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in' }).click();
}

/** A name and email no earlier run used, so reruns never collide. */
export function uniquePerson(prefix: string): { fullName: string; email: string } {
  const id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
  return { fullName: `${prefix} ${id.toUpperCase()}`, email: `${prefix.toLowerCase()}-${id}@e2e.test` };
}
