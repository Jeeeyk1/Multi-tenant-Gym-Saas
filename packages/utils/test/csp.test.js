// Runs against the compiled output: `pnpm --filter @gym-saas/utils test` builds first.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  buildContentSecurityPolicy,
  cspHeaderName,
  generateNonce,
  isLocalHost,
  originOf,
  sentryCspReportUri,
} = require('../dist');

function directives(policy) {
  return Object.fromEntries(
    policy.split('; ').map((part) => {
      const [name, ...values] = part.split(' ');
      return [name, values];
    }),
  );
}

test('production policy: nonce + strict-dynamic, no eval, locked-down defaults', () => {
  const d = directives(buildContentSecurityPolicy({ nonce: 'abc', isDev: false }));
  assert.deepEqual(d['script-src'], ["'self'", "'nonce-abc'", "'strict-dynamic'"]);
  assert.deepEqual(d['default-src'], ["'self'"]);
  assert.deepEqual(d['object-src'], ["'none'"]);
  assert.deepEqual(d['base-uri'], ["'self'"]);
  assert.deepEqual(d['form-action'], ["'self'"]);
  assert.deepEqual(d['frame-ancestors'], ["'none'"]);
  assert.deepEqual(d['connect-src'], ["'self'"]);
  assert.equal(d['upgrade-insecure-requests'], undefined);
  assert.equal(d['report-uri'], undefined);
});

test('development adds unsafe-eval to script-src only', () => {
  const policy = buildContentSecurityPolicy({ nonce: 'abc', isDev: true });
  assert.ok(directives(policy)['script-src'].includes("'unsafe-eval'"));
  assert.equal(policy.match(/unsafe-eval/g).length, 1);
});

test('API URL adds its origin and websocket origin to connect-src', () => {
  const https = directives(buildContentSecurityPolicy({ nonce: 'n', isDev: false, apiUrl: 'https://api.example.test/api/v1' }));
  assert.deepEqual(https['connect-src'], ["'self'", 'https://api.example.test', 'wss://api.example.test']);
  const http = directives(buildContentSecurityPolicy({ nonce: 'n', isDev: false, apiUrl: 'http://localhost:9001/api' }));
  assert.deepEqual(http['connect-src'], ["'self'", 'http://localhost:9001', 'ws://localhost:9001']);
});

test('Sentry DSN adds the ingest origin and a report-uri', () => {
  const d = directives(
    buildContentSecurityPolicy({ nonce: 'n', isDev: false, sentryDsn: 'https://pubkey@o1.ingest.sentry.io/42' }),
  );
  const hosts = d['connect-src'].filter((src) => src.startsWith('https://')).map((src) => new URL(src).host);
  assert.ok(hosts.some((host) => host === 'o1.ingest.sentry.io'));
  assert.deepEqual(d['report-uri'], ['https://o1.ingest.sentry.io/api/42/security/?sentry_key=pubkey']);
});

test('img-src keeps self, data:, blob: and reduces extra URLs to origins, dropping invalid ones', () => {
  const d = directives(
    buildContentSecurityPolicy({
      nonce: 'n',
      isDev: false,
      imgOrigins: ['https://res.cloudinary.com/demo/image', 'not a url', 'javascript:alert(1)'],
    }),
  );
  assert.deepEqual(d['img-src'], ["'self'", 'data:', 'blob:', 'https://res.cloudinary.com']);
});

test('upgrade-insecure-requests and custom frame-ancestors are opt-in', () => {
  const d = directives(
    buildContentSecurityPolicy({ nonce: 'n', isDev: false, upgradeInsecureRequests: true, frameAncestors: ["'self'"] }),
  );
  assert.deepEqual(d['upgrade-insecure-requests'], []);
  assert.deepEqual(d['frame-ancestors'], ["'self'"]);
});

test('cspHeaderName: report-only only for "true"', () => {
  assert.equal(cspHeaderName(undefined), 'Content-Security-Policy');
  assert.equal(cspHeaderName('false'), 'Content-Security-Policy');
  assert.equal(cspHeaderName('1'), 'Content-Security-Policy');
  assert.equal(cspHeaderName(' TRUE '), 'Content-Security-Policy-Report-Only');
});

test('helpers', () => {
  assert.equal(originOf(undefined), undefined);
  assert.equal(originOf('ftp://x.test'), undefined);
  assert.equal(originOf('https://a.test:8443/p?q=1'), 'https://a.test:8443');
  assert.equal(sentryCspReportUri('https://o1.ingest.sentry.io/42'), undefined);
  assert.equal(sentryCspReportUri('garbage'), undefined);
  assert.ok(isLocalHost('localhost:9022'));
  assert.ok(isLocalHost('127.0.0.1'));
  assert.ok(isLocalHost('[::1]:9022'));
  assert.ok(isLocalHost(null));
  assert.ok(!isLocalHost('app.example.test'));
  assert.ok(!isLocalHost('gym.example.test:443'));
  const a = generateNonce();
  assert.match(a, /^[A-Za-z0-9+/]{22}==$/);
  assert.notEqual(a, generateNonce());
});
