'use strict';

// Round 95: Discord rate-limit bucket meter (X-RateLimit-Limit / -Remaining /
// -Reset-After on the response headers) shown under the run monitor.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../src/api.js');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');

test('rateInfo reads the bucket headers and ignores missing ones', () => {
  const h = { get: (n) => ({ 'x-ratelimit-limit': '5', 'x-ratelimit-remaining': '3', 'x-ratelimit-reset-after': '0.4' }[n] ?? null) };
  assert.deepEqual(api.rateInfo(h), { limit: 5, remaining: 3, resetAfter: 0.4 });
  assert.equal(api.rateInfo(null), null);
  assert.equal(api.rateInfo({ get: () => null }), null);
  const empty = api.rateInfo({ 'x-ratelimit-remaining': '0', 'X-RateLimit-Limit': '5', 'X-RateLimit-Reset-After': '5' });
  assert.deepEqual(empty, { limit: 5, remaining: 0, resetAfter: 5 });
  // 2xx carries the bucket; 429 and 403 do not.
  assert.equal(api.classify(200, {}, h).rate.limit, 5);
  assert.equal(api.classify(429, {}, h).rate, undefined);
});

test('rateLine formats remaining, empty and ready states', () => {
  const at = 1000;
  assert.equal(core.rateLine(null, at), '');
  assert.equal(core.rateLine({ limit: 5, remaining: 4, resetAfter: 1, at }, at), 'bucket 4/5 · resets 1.0s');
  assert.equal(core.rateLine({ limit: 5, remaining: 0, resetAfter: 5, at }, at), 'bucket empty · resets 5.0s');
  assert.equal(core.rateLine({ limit: 5, remaining: 0, resetAfter: 5, at }, at + 5000), 'bucket 0/5 · ready');
  assert.equal(core.rateLine({ limit: 5, remaining: 5, resetAfter: 0 }, at), 'bucket 5/5 · ready');
});

test('the panel wires the bucket meter and resets it on Start', () => {
  assert.ok(shell.includes('id="bucket"'));
  assert.ok(ui.includes('let rateBucket = null;'));
  assert.ok(ui.includes('function paintBucket() {'));
  assert.ok(ui.includes("rateBucket = {\n              limit: result.rate.limit,"));
  assert.ok(ui.includes('remaining: 0,'));
  assert.ok(ui.includes('rateBucket = null;'));
  assert.ok(ui.includes('paintBucket();'));
});
