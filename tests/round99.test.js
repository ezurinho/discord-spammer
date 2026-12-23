'use strict';

// Round 99: captcha guard. Discord answers a flagged send with a captcha
// challenge (`captcha_key` plus `captcha_service`, HTTP 400). classify() now
// returns a `captcha` kind, send() carries it, and the run loop pauses at once
// with a notice instead of retrying or counting the line as failed. The
// receipt error breakdown accepts the `captcha` label.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../src/api.js');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const CHANNEL = '123456789012345678';
const TOKEN = 'test-token.payload.signature';

test('a captcha challenge is its own kind, never retryable and never other', () => {
  const array = api.classify(400, { message: 'captcha', code: 0, captcha_key: ['x'], captcha_service: 'hcaptcha' });
  assert.equal(array.ok, false);
  assert.equal(array.kind, 'captcha');
  assert.equal(array.captcha, true);
  assert.equal(array.status, 400);
  assert.equal(array.retryable, undefined);
  assert.equal(array.error, 'Discord asked for a captcha.');
  assert.equal(api.classify(400, { captcha_key: 'key' }).kind, 'captcha', 'string key counts');
  assert.equal(api.classify(400, { captcha_service: 'hcaptcha' }).kind, 'captcha', 'service name counts');
  assert.equal(api.classify(400, { captcha_key: [], captcha_service: '' }).kind, 'other', 'empty fields stay other');
  assert.equal(api.classify(400, { message: 'Invalid Form Body' }).kind, 'other');
  assert.equal(api.classify(429, { captcha_key: ['x'], retry_after: 2 }).kind, '429', 'rate limit wins');
  assert.equal(api.classify(401, { captcha_key: ['x'] }).kind, '401');
  assert.equal(api.captchaChallenge(null), false);
  assert.equal(api.captchaChallenge({ captcha_key: ['x'] }), true);
});

test('send() returns the captcha kind from a 400 captcha reply', async () => {
  const fetchImpl = async () => ({
    status: 400,
    ok: false,
    headers: { get: () => null },
    text: async () => JSON.stringify({ message: 'You need to verify', captcha_key: ['abc'], captcha_service: 'hcaptcha' }),
    json: async () => ({ message: 'You need to verify', captcha_key: ['abc'], captcha_service: 'hcaptcha' }),
  });
  const result = await api.send({ channelId: CHANNEL, token: TOKEN, content: 'hello', fetchImpl });
  assert.equal(result.ok, false);
  assert.equal(result.kind, 'captcha');
  assert.equal(result.captcha, true);
});

test('the send loop pauses on captcha and retries the line on resume', () => {
  assert.match(ui, /const ERROR_KINDS = \[[^\]]*'captcha'/);
  assert.ok(ui.includes("noteError('captcha');"));
  assert.ok(ui.includes("result.kind === 'captcha') break;"), 'the send retry loop never retries a captcha');
  assert.ok(ui.includes("logEntry('err', sendLabel + ' · captcha required · run paused until you solve it in Discord');"));
  assert.ok(ui.includes("setState('paused');"));
  assert.ok(ui.includes("setNotice('Discord asked for a captcha. Solve it in Discord, then press Resume.', 'bad');"));
  const branch = ui.slice(ui.indexOf("if (kind === 'captcha') {"));
  const body = branch.slice(0, branch.indexOf('continue;'));
  assert.ok(body.indexOf('holdUntilRunning(id)') > 0, 'paused run waits for Resume before retrying');
  assert.ok(body.indexOf('failedLines.push') === -1, 'the line is not counted as failed');
  assert.ok(body.indexOf('index += 1') === -1, 'the same line is sent again on Resume');
});

test('the receipt error breakdown carries the captcha label', () => {
  assert.equal(core.errorTally({ captcha: 2, '429': 1 }), 'errors: captcha ×2 · 429 ×1');
});

test('docs, package and built version agree on 1.69.0', () => {
  assert.equal(pkg.version, '1.69.0');
  assert.match(changelog, /^## 1\.43\.0 - 2026-12-21$/m);
  assert.ok(ui.includes("const VERSION = '1.69.0';"));
  assert.ok(readme.includes('Release 1.43.0 adds a **captcha guard**'));
});
