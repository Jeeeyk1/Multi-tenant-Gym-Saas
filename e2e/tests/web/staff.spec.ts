import { expect, test } from '@playwright/test';
import { uniquePerson } from '../../support/web';

test('owner invites a staff member', async ({ page }) => {
  const person = uniquePerson('Staff');
  await page.goto('/dashboard/staff');
  await page.getByRole('button', { name: 'Invite staff' }).click();

  const dialog = page.getByRole('dialog', { name: 'Invite to your team' });
  await dialog.getByLabel('Full name').fill(person.fullName);
  await dialog.getByLabel('Email').fill(person.email);
  await dialog.getByRole('radio', { name: /^Staff/ }).check();
  await dialog.getByRole('button', { name: 'Send invite' }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole('listitem').filter({ hasText: person.email });
  await expect(row).toBeVisible();
  await expect(row.getByText('Invite pending')).toBeVisible();
});

test('owner cancels a pending invite', async ({ page }) => {
  const person = uniquePerson('Cancel');
  await page.goto('/dashboard/staff');
  await page.getByRole('button', { name: 'Invite staff' }).click();
  const dialog = page.getByRole('dialog', { name: 'Invite to your team' });
  await dialog.getByLabel('Full name').fill(person.fullName);
  await dialog.getByLabel('Email').fill(person.email);
  await dialog.getByRole('button', { name: 'Send invite' }).click();
  await expect(dialog).toBeHidden();

  const row = page.getByRole('listitem').filter({ hasText: person.email });
  await row.getByRole('button', { name: `Actions for ${person.fullName}` }).click();
  await page.getByRole('menuitem', { name: 'Cancel invite' }).click();
  await page.getByRole('dialog', { name: `Cancel the invite for ${person.fullName}?` }).getByRole('button', { name: 'Cancel invite' }).click();
  await expect(page.getByText(`Invite for ${person.email} cancelled.`)).toBeVisible();
  await expect(row).toHaveCount(0);
});

test('an invitation link that is not valid says so', async ({ page }) => {
  await page.goto(`/staff-invite/accept?token=${'0'.repeat(64)}`);
  await expect(page.getByText('This link isn’t valid')).toBeVisible();
});
