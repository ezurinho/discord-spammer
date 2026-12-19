'use strict';

// Round 83: dry-run send estimate. dryRun() in core.js turns the saved timing
// (legit delay, jitter, typing pause, break rule, send window) into one line:
// the send rate per hour, the average gap and the time of the last send in
// the span. Rage mode names the 429 retry_after instead of a rate because
// Discord publishes no fixed per-route send quota. Local math and UI wiring
// only: no token read, no API call.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

test('dryRun estimates the rate from the default timing', () => {
  const r = core.dryRun({});
  assert.equal(r.spanMin, 60);
  assert.equal(r.meanMs, 3875);
  assert.equal(r.perHour, 378);
  assert.equal(r.text, 'dry-run 1h \u00b7 rate ~378 sends \u00b7 cap 30/run \u00b7 avg gap 3.9s \u00b7 last at 59m 42s');
});

test('dryRun follows the delay, the typing pause and the break', () => {
  const plain = core.dryRun({ legitDelay: 3, jitter: 0, typing: false, breakEvery: 0 });
  assert.equal(plain.perHour, 1200);
  assert.equal(plain.text, 'dry-run 1h \u00b7 rate ~1200 sends \u00b7 cap 30/run \u00b7 avg gap 3s \u00b7 last at 59m 57s');

  const slow = core.dryRun({ legitDelay: 10, jitter: 0, typing: false, breakEvery: 0 });
  assert.equal(slow.perHour, 360);
  assert.equal(slow.text, 'dry-run 1h \u00b7 rate ~360 sends \u00b7 cap 30/run \u00b7 avg gap 10s \u00b7 last at 59m 50s');

  const break8 = core.dryRun({ legitDelay: 5, jitter: 0, typing: false, breakEvery: 8, breakFor: 45 });
  // 5000 ms per send plus 45000 / 8 = 5625 ms of break share.
  assert.equal(break8.meanMs, 5000);
  assert.equal(break8.perHour, 338);
  assert.equal(break8.text, 'dry-run 1h \u00b7 rate ~338 sends \u00b7 cap 30/run \u00b7 avg gap 5s \u00b7 last at 59m 41s');

  const wide = core.dryRun({ legitDelay: 1, jitter: 50, typing: false, breakEvery: 0 });
  assert.equal(wide.meanMs, 1250);
  assert.equal(wide.perHour, 2880);
});

test('dryRun cuts the span to a short send window and never goes above maxSends', () => {
  const half = core.dryRun({ legitDelay: 10, jitter: 0, typing: false, breakEvery: 0, windowFrom: '09:00', windowTo: '09:30' });
  assert.equal(half.spanMin, 30);
  assert.equal(half.perHour, 180);
  assert.equal(half.text, 'dry-run 30m \u00b7 rate ~180 sends \u00b7 cap 30/run \u00b7 avg gap 10s \u00b7 last at 29m 50s');

  const overnight = core.dryRun({ legitDelay: 10, jitter: 0, typing: false, breakEvery: 0, windowFrom: '22:00', windowTo: '06:00' });
  assert.equal(overnight.spanMin, 60, 'a long window still shows one hour');

  const tiny = core.dryRun({ legitDelay: 20, jitter: 0, typing: false, breakEvery: 0, maxSends: 200 });
  assert.equal(tiny.perHour, 180);
  assert.equal(tiny.text.includes('cap '), false, 'no cap note when the run cap is above the hourly rate');
  assert.equal(tiny.text, 'dry-run 1h \u00b7 rate ~180 sends \u00b7 avg gap 20s \u00b7 last at 59m 40s');
});

test('dryRun in rage mode names the 429 pace instead of a rate', () => {
  const rage = core.dryRun({ paceMode: 'rage', legitDelay: 3, jitter: 20, typing: true });
  assert.equal(rage.perHour, 0);
  assert.equal(rage.text, 'dry-run 1h \u00b7 rage sends with no gap \u00b7 429 retry_after sets the pace');
});

test('the panel ships the dry-run line and the wiring', () => {
  assert.ok(shell.includes('id="dryRun"'));
  assert.match(shell, /\.dry-run \{ margin: 2px 0 0;/);
  assert.ok(ui.includes('C.dryRun(config).text'));
  assert.ok(ui.includes("dryRunLine: $('#dryRunLine')"));
  assert.match(built, /@version\s+1\.31\.0/);
  assert.ok(built.includes('id="dryRun"'));
});

test('the dry-run line never reads the token', () => {
  const start = ui.indexOf('C.dryRun(config).text');
  const line = ui.slice(start - 120, start + 80);
  assert.ok(start > 0);
  assert.equal(/apiToken|apiState\.token|fetch\(/.test(line), false, 'the dry-run line is local');
});
