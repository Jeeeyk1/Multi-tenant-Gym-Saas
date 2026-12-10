import { expect, test } from '@playwright/test';
import { readFixtures } from '../../global-setup';

test('owner dismisses one reported message and removes another', async ({ page }) => {
  const { reports } = readFixtures();
  await page.goto('/dashboard/chat/reports');
  await expect(page.getByRole('heading', { name: 'Reported messages', level: 1 })).toBeVisible();

  const keep = page.getByRole('listitem').filter({ hasText: reports.dismiss });
  await keep.getByRole('button', { name: /^Actions for the message from/ }).click();
  await page.getByRole('menuitem', { name: 'Dismiss' }).click();
  await expect(page.getByText('Report dismissed. The message stays.')).toBeVisible();
  await expect(keep).toHaveCount(0);

  const remove = page.getByRole('listitem').filter({ hasText: reports.remove });
  await remove.getByRole('button', { name: /^Actions for the message from/ }).click();
  await page.getByRole('menuitem', { name: 'Remove message' }).click();
  const confirm = page.getByRole('dialog', { name: 'Remove this message?' });
  await confirm.getByRole('button', { name: 'Remove message' }).click();
  await expect(page.getByText('Message removed.')).toBeVisible();
  await expect(remove).toHaveCount(0);
});
