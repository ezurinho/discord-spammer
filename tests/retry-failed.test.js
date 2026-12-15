'use strict';

// Retry failed: a failed send is kept by its source line, the receipt offers
// only those lines back to the composer, and the queue board then counts them.
// These checks read the shipped bundle, so a broken wire fails here.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const source = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');

test('the run keeps each failed source line once', () => {
  assert.match(source, /let failedLines = \[\];/);
  assert.match(source, /failedLines = \[\];/, 'a new run clears the failed lines');
  assert.match(source, /failedLines\.push\(item\.text\);/, 'a failed send keeps its source line');
  assert.match(source, /C\.retryQueue\(failedLines\)/, 'the receipt uses the core dedupe');
});

test('the receipt offers retry failed only when a line failed', () => {
  assert.match(source, /data-act="retryFailed"/);
  assert.match(source, /retryButton\.hidden = !count;/);
  assert.match(source, /retryButton\.textContent = 'retry failed · ' \+ count;/);
  assert.match(source, /retryButton\.addEventListener\('click', retryFailed\)/);
});

test('retry failed loads only the failed lines back in the composer', () => {
  assert.match(source, /area\.value = lines\.join\('\\n'\);/);
  assert.match(source, /\[data-tab="compose"\]/);
  assert.match(source, /Press Start to retry\./);
  const lines = core.retryQueue(['one', 'two', 'one', '']);
  assert.equal(lines.join('\n'), 'one\ntwo');
});
