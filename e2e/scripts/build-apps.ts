/**
 * Builds the API, web and admin for the e2e servers. The web bundle compiles in NEXT_PUBLIC_API_URL, so it is
 * built against the suite's API port. Shared packages and the Prisma client must be built/generated first
 * (CI does both; locally they usually already are).
 */
import { execFileSync } from 'node:child_process';
import { REPO_ROOT } from '../support/env';
import { adminEnv, webEnv } from '../support/servers';

function build(filter: string, env: Record<string, string> = {}): void {
  console.log(`Building ${filter}`);
  execFileSync('pnpm', ['--filter', filter, 'build'], {
    cwd: REPO_ROOT,
    env: { ...process.env, ...env, NODE_ENV: 'production' },
    stdio: ['ignore', 'ignore', 'inherit'],
  });
}

build('@gym-saas/api');
build('@gym-saas/web', webEnv());
build('@gym-saas/admin', adminEnv());
console.log('Builds done');
