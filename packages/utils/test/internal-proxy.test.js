// Runs against the compiled output: `pnpm --filter @gym-saas/utils test` builds first.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { internalProxyHeaders, visitorIp } = require('../dist');

const h = (values) => new Headers(values);

test('visitorIp prefers cf-connecting-ip', () => {
  assert.equal(visitorIp(h({ 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '198.51.100.1' })), '203.0.113.7');
});

test('visitorIp never reads x-forwarded-for, which the visitor controls', () => {
  assert.equal(visitorIp(h({ 'x-forwarded-for': ' 198.51.100.1 , 10.0.0.2' })), undefined);
  assert.equal(visitorIp(h({ 'x-forwarded-for': '2001:db8::1' })), undefined);
});

test('visitorIp ignores values that are not IP-shaped', () => {
  assert.equal(visitorIp(h({ 'cf-connecting-ip': 'evil value', 'x-forwarded-for': '198.51.100.1' })), undefined);
  assert.equal(visitorIp(h({ 'cf-connecting-ip': '2001:db8::1' })), '2001:db8::1');
  assert.equal(visitorIp(h({})), undefined);
});

test('internalProxyHeaders is empty without a secret', () => {
  assert.deepEqual(internalProxyHeaders(h({ 'cf-connecting-ip': '203.0.113.7' }), undefined), {});
  assert.deepEqual(internalProxyHeaders(h({ 'cf-connecting-ip': '203.0.113.7' }), '  '), {});
});

test('internalProxyHeaders sends the secret, and the IP when known', () => {
  assert.deepEqual(internalProxyHeaders(h({ 'cf-connecting-ip': '203.0.113.7' }), 's3cret'), {
    'X-FitOps-Internal': 's3cret',
    'X-FitOps-Client-IP': '203.0.113.7',
  });
  assert.deepEqual(internalProxyHeaders(h({}), 's3cret'), { 'X-FitOps-Internal': 's3cret' });
  assert.deepEqual(internalProxyHeaders(h({ 'x-forwarded-for': '198.51.100.1' }), 's3cret'), { 'X-FitOps-Internal': 's3cret' });
  assert.deepEqual(internalProxyHeaders(undefined, 's3cret'), { 'X-FitOps-Internal': 's3cret' });
});
