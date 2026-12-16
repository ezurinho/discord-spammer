'use strict';

// Round 73: channel rotation. One queue, several channel IDs, each send moves
// to the next channel and wraps. The helpers read local strings only: no token,
// no API.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const doctor = require('../src/doctor.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

const A = '123456789012345678';
const B = '234567890123456789';
const C = '345678901234567890';

test('parseChannelList keeps valid IDs, splits on any separator and dedupes', () => {
  assert.deepEqual(core.parseChannelList(`${A}, ${B}`), [A, B]);
  assert.deepEqual(core.parseChannelList(`${A}\n${B};${C}`), [A, B, C]);
  assert.deepEqual(core.parseChannelList(`channel ${A} and ${B}`), [A, B]);
  assert.deepEqual(core.parseChannelList(`${A} ${A}, ${B}`), [A, B]);
  assert.deepEqual(core.parseChannelList(''), []);
  assert.deepEqual(core.parseChannelList(null), []);
  assert.deepEqual(core.parseChannelList('not an id 12345'), []);
  // A paste of junk cannot grow an unbounded rotation.
  const many = [];
  for (let i = 0; i < core.LIMITS.maxTargets + 5; i += 1) {
    many.push('12345678901234' + String(100 + i));
  }
  assert.equal(core.parseChannelList(many.join(',')).length, core.LIMITS.maxTargets);
});

test('targetList puts the primary first and never repeats a channel', () => {
  assert.deepEqual(core.targetList(A, `${A}, ${B}`), [A, B]);
  assert.deepEqual(core.targetList(A, ''), [A]);
  assert.deepEqual(core.targetList('', `${B}`), [B]);
  assert.deepEqual(core.targetList('bad', `${B}, ${C}`), [B, C]);
  assert.deepEqual(core.targetList('', ''), []);
  const cap = core.targetList(A, core.parseChannelList(
    Array.from({ length: 20 }, (_, i) => '12345678901234' + String(200 + i)).join(','),
  ).join(','));
  assert.equal(cap.length, core.LIMITS.maxTargets);
  assert.equal(cap[0], A);
});

test('targetAt walks the rotation and wraps both ways', () => {
  const list = [A, B, C];
  assert.equal(core.targetAt(list, 0), A);
  assert.equal(core.targetAt(list, 1), B);
  assert.equal(core.targetAt(list, 2), C);
  assert.equal(core.targetAt(list, 3), A);
  assert.equal(core.targetAt(list, 7), B);
  assert.equal(core.targetAt(list, -1), C);
  assert.equal(core.targetAt(list, 'x'), A);
  assert.equal(core.targetAt([], 3), '');
  assert.equal(core.targetAt(null, 1), '');
  assert.equal(core.targetAt([A], 9), A);
});

test('rotationText names the count only when there is something to rotate', () => {
  assert.equal(core.rotationText(3), '3 channels');
  assert.equal(core.rotationText(2), '2 channels');
  assert.equal(core.rotationText(1), '');
  assert.equal(core.rotationText(0), '');
  assert.equal(core.rotationText('bad'), '');
});

test('a paste of channel IDs keeps separators and drops words', () => {
  assert.equal(core.cleanPaste('channels', `${A} and ${B}`).replace(/\s+/g, ' ').trim(), `${A} ${B}`);
  assert.equal(core.cleanPaste('channels', `${A}, ${B}`), `${A}, ${B}`);
});

test('preflight names the rotation and leaves a single channel alone', () => {
  const cfg = { messages: ['one', 'two'], repeat: 1, maxSends: 30, dryRun: true };
  const one = core.preflight({ ...cfg }, { now: 1000, channels: 1 });
  assert.equal(one.detail.includes('rotate'), false);
  const three = core.preflight({ ...cfg }, { now: 1000, channels: 3 });
  assert.equal(three.channels, 3);
  assert.ok(three.detail.includes('sends rotate over 3 channels'));
  assert.equal(three.notes.length, 1);
  assert.equal(three.label, '1 note');
});

test('the doctor names a rotated send channel', () => {
  const saved = {
    version: '1.16.0',
    userscript: 'Tampermonkey 5.3.0',
    browser: { ua: 'Mozilla/5.0 Chrome/143.0.0.0 Safari/537.36' },
    channel: { label: '#general', direct: false },
    api: { channelId: A, hasToken: true, name: 'general', direct: false, channels: 3 },
    config: { messages: ['one', 'two'], maxSends: 30, dryRun: true },
    pace: { count: 4, planPeak: 6, cap: 20, level: 'ok' },
    budget: { count: 2, limit: 30, peak: 6, state: 'fits', label: 'fits', detail: '2 queued · limit 30 · peak 6/min' },
    nextUp: { hasNext: true, text: 'one', chars: 3, index: 1, count: 2, pass: 1, passTotal: 0, passLabel: '1' },
    repeats: { count: 0, first: 0, firstOf: 0, label: 'no repeats', detail: 'Every line is different.' },
    lastError: null,
    latest: { tag: 'v1.16.0', checkedAt: '2026-12-16T00:00:00.000Z' },
  };
  const row = doctor.buildReport(saved).rows.find((item) => item.key === 'channel');
  assert.equal(row.value, '3 channels');
  assert.match(row.detail, /rotates to the next of the 3 channels/);
  const single = doctor.buildReport({ ...saved, api: { ...saved.api, channels: 1 } })
    .rows.find((item) => item.key === 'channel');
  assert.equal(single.detail.includes('rotates'), false);
});

test('the receipt carries the rotation name and never the token', () => {
  const receipt = core.runReceipt({
    sent: 4, failed: 0, outcome: 'done', dryRun: true,
    channel: 'channel ' + A + ' + 2 more', version: '1.16.0',
  });
  assert.match(receipt.text, new RegExp('Channel: channel ' + A + ' \\+ 2 more'));
  assert.match(receipt.text, /Token: not included/);
});

test('the panel ships the extra channels field and the rotation wiring', () => {
  assert.equal(pkg.version, '1.16.0');
  assert.match(ui, /const VERSION = '1\.16\.0'/);
  assert.match(shell, /id="apiExtra"/);
  assert.match(shell, /EXTRA CHANNELS/);
  assert.match(ui, /C\.targetList/);
  assert.match(ui, /C\.targetAt/);
  assert.match(ui, /extraChannels/);
  assert.match(ui, /sends rotate over|rotates over/);
  assert.match(built, /@version\s+1\.16\.0/);
  assert.match(built, /id="apiExtra"/);
});
