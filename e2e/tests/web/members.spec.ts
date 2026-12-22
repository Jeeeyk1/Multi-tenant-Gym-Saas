import { expect, test } from '@playwright/test';
import { readFixtures } from '../../global-setup';
import { uniquePerson } from '../../support/web';

// One new member goes through registration, a check-in and a renewal, in that order.
test.describe.configure({ mode: 'serial' });

const member = uniquePerson('Member');
let memberUrl = '';

test('owner registers a member', async ({ page }) => {
  await page.goto('/dashboard/members');
  // The page prefetches every sidebar and member link on load; a click made while those are in flight can be
  // dropped by the router on CI, so wait for the network to settle and retry the click until the form shows.
  await page.waitForLoadState('networkidle');
  await expect(async () => {
    await page.getByRole('link', { name: 'Register member' }).click();
    await expect(page.getByRole('heading', { name: 'Register member', level: 1 })).toBeVisible({ timeout: 3_000 });
  }).toPass({ timeout: 20_000 });

  await page.getByLabel('Full name').fill(member.fullName);
  await page.getByLabel('Email').fill(member.email);
  // The run's own plan: the seeded plan's fixed id fails the API's UUID check (docs/qa/runs/2026-12-10-web-admin.md).
  await page.getByLabel('Membership plan').selectOption({ label: readFixtures().plan.label });
  await page.getByRole('button', { name: 'Register member' }).click();

  await expect(page).toHaveURL(/\/dashboard\/members\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { name: member.fullName, level: 1 })).toBeVisible();
  await expect(page.getByText(member.email)).toBeVisible();
  memberUrl = page.url();

  await page.goto('/dashboard/members');
  await page.getByRole('searchbox', { name: /Search by name/ }).fill(member.email);
  await expect(page.getByRole('link', { name: member.fullName })).toBeVisible();
});

test('owner checks the member in', async ({ page }) => {
  await page.goto('/dashboard/check-ins');
  await page.getByRole('banner').getByRole('button', { name: 'Check in member' }).click();

  const dialog = page.getByRole('dialog', { name: 'Check in member' });
  await dialog.getByRole('searchbox', { name: 'Search members' }).fill(member.email);
  await dialog.getByRole('button', { name: new RegExp(member.fullName) }).click();
  await expect(page.getByText(`${member.fullName} checked in.`)).toBeVisible();

  await expect(page.getByRole('region', { name: /In the gym now/ }).getByText(member.fullName)).toBeVisible();
});

test('owner renews the membership', async ({ page }) => {
  test.skip(!memberUrl, 'needs the member registered above');
  await page.goto(memberUrl);
  await page.getByRole('button', { name: 'Renew', exact: true }).click();

  const dialog = page.getByRole('dialog', { name: 'Renew membership' });
  await dialog.getByLabel(/Amount paid/).fill('1500');
  await dialog.getByLabel(/Payment method/).fill('Cash');
  await dialog.getByRole('button', { name: 'Confirm renewal' }).click();
  await expect(dialog.getByRole('status').getByText('Renewed')).toBeVisible();

  await page.reload();
  const history = page.getByRole('region', { name: 'Renewal history' });
  await expect(history).toBeVisible();
  await expect(history.getByText('No renewals yet')).toHaveCount(0);

  // A renewed member is no longer due, so the payment shows on the History tab.
  await page.goto('/dashboard/renewals?tab=history');
  await expect(page.getByText(member.fullName).first()).toBeVisible();
});
