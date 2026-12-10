import * as path from 'node:path';
import { defineConfig, devices } from '@playwright/test';
import { REPO_ROOT, URLS } from './support/env';
import { adminEnv, apiEnv, webEnv } from './support/servers';

const CI = !!process.env.CI;
const AUTH_DIR = path.join(__dirname, '.state/auth');

/**
 * Smoke tests for the web staff portal and the admin console against a real API and a throwaway database.
 * Prepare and build first (`pnpm --filter @gym-saas/e2e test:full` does all three); see
 * docs/03-engineering/e2e-testing.md.
 */
export default defineConfig({
  testDir: './tests',
  // The flows share one gym's data (members, the reports queue); run them one at a time.
  fullyParallel: false,
  workers: 1,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 45_000,
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  globalSetup: './global-setup.ts',
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
  },
  projects: [
    { name: 'web-setup', testMatch: /web\/auth\.setup\.ts/, use: { baseURL: URLS.web } },
    {
      name: 'web',
      testDir: './tests/web',
      testIgnore: /auth\.setup\.ts/,
      dependencies: ['web-setup'],
      use: { ...devices['Desktop Chrome'], baseURL: URLS.web, storageState: path.join(AUTH_DIR, 'owner.json') },
    },
    {
      name: 'admin',
      testDir: './tests/admin',
      use: { ...devices['Desktop Chrome'], baseURL: URLS.admin },
    },
  ],
  webServer: [
    {
      command: 'node dist/main.js',
      cwd: path.join(REPO_ROOT, 'apps/api'),
      url: `${URLS.api}/api/v1/health`,
      env: apiEnv(),
      reuseExistingServer: !CI,
      timeout: 60_000,
      stdout: 'ignore',
      stderr: 'pipe',
    },
    {
      command: `pnpm exec next start --port ${new URL(URLS.web).port}`,
      cwd: path.join(REPO_ROOT, 'apps/web'),
      url: `${URLS.web}/api/health`,
      env: webEnv(),
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      command: `pnpm exec next start --port ${new URL(URLS.admin).port}`,
      cwd: path.join(REPO_ROOT, 'apps/admin'),
      url: `${URLS.admin}/api/health`,
      env: adminEnv(),
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
  ],
});
