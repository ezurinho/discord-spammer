'use strict';

// Round 91: per-channel sent tally in the run receipt, and the source hooks
// the real send-loop check (tools/round91-check.js) depends on.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');

test('channelTally formats busiest first and caps at four labels', () => {
  assert.equal(core.channelTally({}), '');
  assert.equal(core.channelTally(null), '');
  assert.equal(core.channelTally({ '#a': 0 }), '');
  assert.equal(core.channelTally({ '#general': 12, '#other': 3 }), 'by channel: #general 12 · #other 3');
  assert.equal(core.channelTally({ '#b': 2, '#a': 2 }), 'by channel: #a 2 · #b 2');
  assert.equal(core.channelTally({ a: 1, b: 2, c: 3, d: 4, e: 5, f: 6 }), 'by channel: f 6 · e 5 · d 4 · c 3 · +2 more');
});

test('the receipt text and note carry the by-channel line when tallied', () => {
  const receipt = core.runReceipt({
    sent: 5,
    failed: 0,
    outcome: 'stopped',
    reason: 'You stopped the run.',
    startedAt: 1000,
    endedAt: 5000,
    channels: { '#general': 4, '#other': 1 },
    version: '1.48.0',
  });
  assert.equal(receipt.channels, 'by channel: #general 4 · #other 1');
  assert.match(receipt.text, /By channel: #general 4 · #other 1/);
  const none = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000 });
  assert.equal(none.channels, '');
  assert.ok(!/By channel:/.test(none.text));
});

test('the send loop counts live sends per channel label and the panel shows it', () => {
  assert.ok(ui.includes('let sentByChannel = {};'));
  assert.ok(ui.includes('if (!result.dry) sentByChannel[sendLabel] = (sentByChannel[sendLabel] || 0) + 1;'));
  assert.ok(ui.includes('channels: sentByChannel,'));
  assert.ok(ui.includes("(receipt.channels ? ' · ' + receipt.channels : '')"));
});

test('the real send-loop check exists and covers rage, 429 and legit', () => {
  const check = fs.readFileSync(path.join(root, 'tools', 'round91-check.js'), 'utf8');
  assert.ok(check.includes("pace: 'rage', repeat: 0"));
  assert.ok(check.includes('streak: 22'));
  assert.ok(check.includes("pace: 'legit', repeat: 0"));
  assert.ok(check.includes('postData'));
});
