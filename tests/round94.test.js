'use strict';

// Round 94: stability + error breakdown in the run receipt.
// - 429 reads Retry-After from the JSON body OR the response headers.
// - 5xx and 408 are retryable server errors; 404 stays 'other'.
// - send() aborts a hung request with an AbortController (timeout) and marks
//   network failures as retryable.
// - runReceipt prints `errors: 429 ×3 · 403 ×1` from the run's error counts.
// - The send loop tallies error kinds, pauses on 401 instead of burning the
//   queue, and retries a 5xx twice with the header hint.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../src/api.js');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const CHANNEL = '123456789012345678';
const TOKEN = 'test-token.payload.signature';

test('429 takes retry_after from the body or the Retry-After header', () => {
  const body = api.classify(429, { retry_after: 2.5 });
  assert.equal(body.retryAfter, 2.5);
  const header = api.classify(429, {}, { get: (name) => (name === 'retry-after' ? '4' : null) });
  assert.equal(header.retryAfter, 4);
  assert.equal(header.rateLimited, true);
  const plain = api.classify(429, null, { 'Retry-After': '7' });
  assert.equal(plain.retryAfter, 7);
  // The larger of body and header wins, so a proxy hint is not lost.
  const both = api.classify(429, { retry_after: 1 }, { get: () => '3' });
  assert.equal(both.retryAfter, 3);
  // No hint at all falls back to one second.
  assert.equal(api.classify(429, {}).retryAfter, 1);
  assert.equal(api.headerSeconds(null, 'retry-after'), 0);
  assert.equal(api.headerSeconds({ get: () => 'nope' }, 'retry-after'), 0);
});

test('5xx and 408 are retryable server errors, 404 stays other', () => {
  const down = api.classify(503, {}, { get: (name) => (name === 'retry-after' ? '2' : null) });
  assert.equal(down.ok, false);
  assert.equal(down.kind, '5xx');
  assert.equal(down.serverError, true);
  assert.equal(down.retryable, true);
  assert.equal(down.retryAfter, 2);
  assert.equal(down.error, 'Discord server error (503). Retrying.');
  const slow = api.classify(408, {});
  assert.equal(slow.kind, '5xx');
  assert.equal(slow.retryable, true);
  assert.match(slow.error, /408/);
  const missing = api.classify(404, {});
  assert.equal(missing.kind, 'other');
  assert.equal(Boolean(missing.retryable), false);
  // 429 is still the rate limit path, not a server error.
  assert.equal(Boolean(api.classify(429, {}).serverError), false);
});

test('send() times out a hung request and flags network errors as retryable', async () => {
  let seenSignal = null;
  const hung = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    timeoutMs: 60,
    fetchImpl: (url, options) => new Promise((resolve, reject) => {
      seenSignal = options.signal;
      options.signal.addEventListener('abort', () => {
        const error = new Error('aborted');
        error.name = 'AbortError';
        reject(error);
      });
    }),
  });
  assert.ok(seenSignal, 'send passes an AbortSignal to fetch');
  assert.equal(hung.ok, false);
  assert.equal(hung.kind, 'network');
  assert.equal(hung.retryable, true);
  assert.match(hung.error, /Network timeout after/);
  assert.ok(!JSON.stringify(hung).includes(TOKEN));

  const offline = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    fetchImpl: async () => { throw new Error('offline'); },
  });
  assert.equal(offline.kind, 'network');
  assert.equal(offline.retryable, true);
  assert.equal(offline.error, 'Network error. Check the connection.');

  const headers = { get: (name) => (name === 'retry-after' ? '3' : null) };
  const busy = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    fetchImpl: async () => ({ status: 502, headers, json: async () => ({ message: 'bad gateway' }) }),
  });
  assert.equal(busy.kind, '5xx');
  assert.equal(busy.retryAfter, 3);

  const fine = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    fetchImpl: async () => ({ status: 200, headers, json: async () => ({ id: 'm1' }) }),
  });
  assert.equal(fine.ok, true);
  assert.equal(fine.kind, 'sent');
});

test('errorTally formats the breakdown busiest first and runReceipt prints it', () => {
  assert.equal(core.errorTally({}), '');
  assert.equal(core.errorTally(null), '');
  assert.equal(core.errorTally({ 429: 3, 403: 1, other: 0 }), 'errors: 429 ×3 · 403 ×1');
  assert.equal(core.errorTally({ network: 1, '5xx': 2, '429': 2 }), 'errors: 429 ×2 · 5xx ×2 · network ×1');
  const receipt = core.runReceipt({
    sent: 4, failed: 2, startedAt: 1000, endedAt: 5000, dryRun: false, paceMode: 'legit',
    channel: '#general', channels: { '#general': 4 }, errors: { '429': 3, '403': 1 }, version: '1.49.0',
  });
  assert.equal(receipt.errors, 'errors: 429 ×3 · 403 ×1');
  assert.match(receipt.text, /^Errors: 429 ×3 · 403 ×1$/m);
  assert.ok(receipt.text.indexOf('Errors:') < receipt.text.indexOf('Finished:'));
  assert.ok(!/token=/i.test(receipt.text));
  const plain = core.runReceipt({ sent: 1, startedAt: 1000, endedAt: 2000, dryRun: true, channel: '#x' });
  assert.equal(plain.errors, '');
  assert.ok(!/^Errors:/m.test(plain.text), 'no errors line without counts');
});

test('the send loop tallies error kinds, pauses on 401 and retries 5xx with the hint', () => {
  assert.ok(ui.includes('let runErrors = {};'));
  assert.ok(ui.includes('runErrors = {};'));
  assert.ok(ui.includes("noteError('429');"));
  assert.ok(ui.includes('noteError(kind);'));
  assert.ok(ui.includes('function noteError(kind) {'));
  assert.ok(ui.includes('errors: { ...runErrors },'));
  assert.ok(ui.includes("+ (receipt.errors ? ' · ' + receipt.errors : '')"));
  // 401 pauses the run and waits for Resume on the same line.
  assert.ok(ui.includes("if (kind === '401') {"));
  assert.ok(ui.includes('Token expired or invalid. Update the token in Advanced, then press Resume.'));
  assert.ok(ui.includes('if (!(await holdUntilRunning(id))) return;'));
  // 5xx Retry-After hint caps at 10 s; the backoff doubles 0.8 s -> 1.6 s.
  assert.ok(ui.includes('result.serverError ? Math.min(10000, Math.round((Number(result.retryAfter) || 0) * 1000)) : 0'));
  assert.ok(ui.includes('const retryMs = hint > 0 ? hint : 800 * attempt;'));
  assert.ok(ui.includes("(result.serverError ? ' (5xx)' : result.network ? ' (network)' : '')"));
  const check = fs.readFileSync(path.join(root, 'tools', 'round94-check.js'), 'utf8');
  assert.ok(check.includes('errors: 403 ×1'));
});
