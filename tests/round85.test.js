'use strict';

// Round 85: send timeline. timeline() in core.js runs one schedule with the
// saved timing and names how many sends land in each of the first minutes and
// when the run ends. Local math and UI wiring only: no token read, no API call.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

test('timeline counts sends per minute with the default config', () => {
  const r = core.timeline({}, 0);
  assert.equal(r.sends, 3);
  assert.ok(r.minutes.length >= 1 && r.minutes.length <= 5);
  assert.equal(r.minutes.reduce((a, b) => a + b, 0), r.sends);
  assert.ok(r.endSeconds > 0);
  assert.match(r.text, /^timeline 0:00 \d+ sends/);
  assert.match(r.text, / \u00b7 ends \d+:\d\d$/);
});

test('timeline follows a slower gap and a shorter cap', () => {
  const slow = core.timeline({ legitDelay: 20, repeat: 0, maxSends: 30 }, 0);
  const fast = core.timeline({ legitDelay: 4, repeat: 0, maxSends: 30 }, 0);
  assert.ok(slow.endSeconds > fast.endSeconds, 'a slower gap ends later');
  assert.ok(fast.minutes[0] > slow.minutes[0], 'a faster gap sends more in minute 0');
  const one = core.timeline({ repeat: 1, messages: ['one'], maxSends: 1 }, 0);
  assert.equal(one.sends, 1);
  assert.equal(one.minutes[0], 1);
  assert.deepEqual(one.minutes, [1]);
  assert.match(one.text, / 0:00 1 send \u00b7 ends 0:00$/);
});

test('timeline handles a start delay and a single send', () => {
  const delayed = core.timeline({ startDelay: 90, maxSends: 2, repeat: 1, messages: ['a', 'b'] }, 0);
  assert.equal(delayed.minutes[0], 0, 'nothing lands in the first minute');
  assert.equal(delayed.minutes[1], 2, 'both sends land in the second minute');
  assert.equal(delayed.minutes.reduce((a, b) => a + b, 0), 2);
});

test('the panel ships the timeline line and the wiring', () => {
  assert.ok(shell.includes('id="timeline"'));
  assert.match(shell, /\.timeline \{ margin: 2px 0 0;/);
  assert.ok(ui.includes('C.timeline(config).text'));
  assert.ok(ui.includes("timeline: $('#timeline')"));
  assert.match(built, /@version\s+1\.31\.0/);
  assert.ok(built.includes('id="timeline"'));
});

test('the timeline line never reads the token', () => {
  const start = ui.indexOf('C.timeline(config).text');
  const line = ui.slice(start - 120, start + 80);
  assert.ok(start > 0);
  assert.equal(/apiToken|apiState\.token|fetch\(/.test(line), false, 'the timeline line is local');
});
