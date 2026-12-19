'use strict';

// Round 88: local wall-clock time of the next send. Pure config math: no
// token, no network and no DOM, so every case can be pinned to an exact now.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');

const at = (h, m) => new Date(2026, 11, 19, h, m, 0, 0).getTime();

test('nextSendClock uses the start delay when no start time or window is set', () => {
  const out = core.nextSendClock({ startDelay: 5, startAt: '', windowFrom: '', windowTo: '' }, at(14, 30));
  assert.equal(out.kind, 'delay');
  assert.equal(out.text, 'next send 14:31');
});

test('nextSendClock rolls a passed start time to tomorrow', () => {
  const out = core.nextSendClock({ startAt: '09:15' }, at(14, 30));
  assert.equal(out.kind, 'start-at');
  assert.equal(out.text, 'next send 09:15');
  assert.equal(new Date(out.at).getDate(), 20);
});

test('nextSendClock uses a future start time today', () => {
  const out = core.nextSendClock({ startAt: '21:30' }, at(14, 30));
  assert.equal(out.text, 'next send 21:30');
  assert.equal(new Date(out.at).getDate(), 19);
});

test('nextSendClock names the window start when the send window is closed', () => {
  const out = core.nextSendClock({ windowFrom: '20:00', windowTo: '23:00', startDelay: 3 }, at(14, 30));
  assert.equal(out.kind, 'window');
  assert.equal(out.text, 'next send 20:00 (window opens 20:00)');
});

test('nextSendClock falls back to the delay inside an open window and overnight wrap', () => {
  const inside = core.nextSendClock({ windowFrom: '08:00', windowTo: '18:00', startDelay: 3 }, at(14, 30));
  assert.equal(inside.kind, 'delay');
  assert.equal(inside.text, 'next send 14:31');
  const overnight = core.nextSendClock({ windowFrom: '22:00', windowTo: '06:00', startDelay: 3 }, at(23, 0));
  assert.equal(overnight.kind, 'delay');
  const closed = core.nextSendClock({ windowFrom: '22:00', windowTo: '06:00', startDelay: 3 }, at(14, 30));
  assert.equal(closed.kind, 'window');
  assert.equal(closed.text, 'next send 22:00 (window opens 22:00)');
});

test('nextSendClock handles a missing now without throwing', () => {
  const out = core.nextSendClock({ startDelay: 2 }, undefined);
  assert.match(out.text, /^next send \d{2}:\d{2}$/);
});

test('the panel shell carries the nextSend line', () => {
  assert.match(shell, /id="nextSend"/);
});
