/**
 * Builds the API, web and admin for the e2e servers. The web bundle compiles in NEXT_PUBLIC_API_URL, so it is
 * built against the suite's API port. Shared packages and the Prisma client must be built/generated first
 * (CI does both; locally they usually already are).
 */
import { execFileSync } from 'node:child_process';
import { REPO_ROOT } from '../support/env';
import { adminEnv, webEnv } from '../support/servers';

// next/font downloads Google Fonts at build time, and CI runners are sometimes refused right after the web build
// fetched the same fonts ("An error occurred in `next/font`"). Retry a failed build after a pause before failing.
const BUILD_ATTEMPTS = 3;
const RETRY_PAUSE_SECONDS = 30;

function build(filter: string, env: Record<string, string> = {}): void {
  for (let attempt = 1; ; attempt++) {
    console.log(`Building ${filter}${attempt > 1 ? ` (attempt ${attempt} of ${BUILD_ATTEMPTS})` : ''}`);
    try {
      execFileSync('pnpm', ['--filter', filter, 'build'], {
        cwd: REPO_ROOT,
        env: { ...process.env, ...env, NODE_ENV: 'production' },
        stdio: ['ignore', 'ignore', 'inherit'],
      });
      return;
    } catch (err) {
      if (attempt >= BUILD_ATTEMPTS) throw err;
      console.log(`Build of ${filter} failed; retrying in ${RETRY_PAUSE_SECONDS} s`);
      execFileSync('sleep', [String(RETRY_PAUSE_SECONDS)]);
    }
  }
}

build('@gym-saas/api');
build('@gym-saas/web', webEnv());
build('@gym-saas/admin', adminEnv());
console.log('Builds done');
