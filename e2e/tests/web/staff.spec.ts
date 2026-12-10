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
