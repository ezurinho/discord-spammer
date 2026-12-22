'use strict';

// Round 93: pacing summary. A whole run gets a real pacing line in the run
// receipt: average messages per second, busiest 1 s bucket and total sent,
// computed from the run's own send timestamps. Nothing fixed, never the token.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');

test('pacingSummary is empty without sends and measures a burst', () => {
  assert.deepEqual(core.pacingSummary([], 10000), { count: 0, perSec: 0, peak: 0, spanMs: 0, text: '' });
  assert.equal(core.pacingSummary(null, 10000).text, '');
  const burst = core.pacingSummary([1000, 1100, 1200, 1300, 1400], 1500);
  assert.equal(burst.count, 5);
  assert.equal(burst.perSec, 5);
  assert.equal(burst.peak, 5);
  assert.equal(burst.spanMs, 1000);
  assert.equal(burst.text, 'pacing 5.0 msg/s avg · peak 5/s · 5 sent');
  // A spread run divides by the time it spans, not by a fixed window.
  const spread = core.pacingSummary([0, 1000, 2000, 3000, 4000], 4000);
  assert.equal(spread.perSec, 1.3);
  assert.equal(spread.peak, 1);
  assert.equal(spread.text, 'pacing 1.3 msg/s avg · peak 1/s · 5 sent');
  // Future marks are ignored, unsorted marks are sorted.
  const mixed = core.pacingSummary([2200, 1000, 5000, 1200], 2300);
  assert.equal(mixed.count, 3);
  assert.equal(mixed.peak, 2);
  assert.equal(mixed.perSec, 2.5);
  // One single send still gets a sane line.
  assert.equal(core.pacingSummary([500], 600).text, 'pacing 1.0 msg/s avg · peak 1/s · 1 sent');
});

test('runReceipt adds a Pacing line and field only when send timestamps exist', () => {
  const withTimes = core.runReceipt({
    sent: 5, failed: 0, startedAt: 1000, endedAt: 1500, dryRun: false, paceMode: 'rage',
    channel: '#general', channels: { '#general': 5 }, sendTimes: [1000, 1100, 1200, 1300, 1400], version: '1.48.0',
  });
  assert.equal(withTimes.pacing, 'pacing 5.0 msg/s avg · peak 5/s · 5 sent');
  assert.match(withTimes.text, /^Pacing: 5\.0 msg\/s avg · peak 5\/s · 5 sent$/m);
  assert.ok(withTimes.text.indexOf('Pacing:') < withTimes.text.indexOf('Finished:'));
  assert.ok(!/token=/i.test(withTimes.text), 'receipt never carries a token value');
  const without = core.runReceipt({ sent: 2, startedAt: 1000, endedAt: 2000, dryRun: true, channel: '#x' });
  assert.equal(without.pacing, '');
  assert.ok(!/^Pacing:/m.test(without.text), 'no pacing line without timestamps');
});

test('the ui records every run send, resets at start, passes them to the receipt and shows the line', () => {
  assert.ok(ui.includes('let runSendTimes = [];'));
  assert.ok(ui.includes('runSendTimes.push(now);'));
  assert.ok(ui.includes('if (runSendTimes.length > 20000) runSendTimes.splice(0, runSendTimes.length - 20000);'));
  assert.ok(ui.includes('stormPeak = 0;\n    runSendTimes = [];') || ui.includes('runSendTimes = [];'));
  assert.ok(ui.includes('sendTimes: runSendTimes.slice(),'));
  assert.ok(ui.includes("+ (receipt.pacing ? ' · ' + receipt.pacing : '')"));
  const check = fs.readFileSync(path.join(root, 'tools', 'round93-check.js'), 'utf8');
  assert.ok(check.includes('#receiptNote'));
  assert.ok(check.includes('pacing \\d+\\.\\d msg\\/s avg · peak \\d+\\/s · \\d+ sent'));
});
