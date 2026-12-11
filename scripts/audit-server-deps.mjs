#!/usr/bin/env node
/**
 * Blocking dependency audit for the code that runs on our servers: the API and the web and admin
 * Next.js servers. Fails (exit 1) on any high or critical advisory reachable from apps/api, apps/web or
 * apps/admin production dependencies. Mobile and landing advisories are reported by the full,
 * non-blocking `pnpm audit --prod` step instead.
 *
 *   node scripts/audit-server-deps.mjs
 */
import { execFileSync } from 'node:child_process';

const SERVER_APPS = ['apps/api', 'apps/web', 'apps/admin'];
const BLOCKING = new Set(['high', 'critical']);

let raw;
try {
  raw = execFileSync('pnpm', ['audit', '--prod', '--json'], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
} catch (err) {
  // pnpm audit exits non-zero when it finds anything; the JSON is still on stdout.
  raw = err.stdout;
  if (!raw) throw err;
}

const report = JSON.parse(raw);
const blocking = [];
for (const advisory of Object.values(report.advisories ?? {})) {
  if (!BLOCKING.has(advisory.severity)) continue;
  for (const finding of advisory.findings ?? []) {
    const path = (finding.paths ?? []).find((p) => SERVER_APPS.includes(p.split('>')[0].trim()));
    if (!path) continue;
    blocking.push(`${advisory.severity.padEnd(8)} ${advisory.github_advisory_id ?? advisory.id}  ${advisory.module_name}@${finding.version} (fixed in ${advisory.patched_versions})\n         via ${path}`);
    break;
  }
}

if (blocking.length > 0) {
  console.error(`High or critical advisories in server dependencies (${blocking.length}):\n`);
  console.error(blocking.join('\n'));
  console.error('\nUpgrade the package or add a pnpm override in the root package.json.');
  process.exit(1);
}
console.log(`No high or critical advisories in ${SERVER_APPS.join(', ')} production dependencies.`);
