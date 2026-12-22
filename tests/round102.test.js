'use strict';

// Audit fixes: stable composer line ids for queue badges, rotation turn only
// advances when a line is really sent, a 429 retry skips the extra nextGap,
// the start notice names the composer parse error, and boot.send honors
// expectedKey.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const api = require('../src/api.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', 'boot.js'), 'utf8');
const A = '123456789012345678';
const B = '234567890123456789';
const C = '345678901234567890';
const fixed = (value) => () => value;

test('buildQueue carries the composer line id through sequence, shuffle and random', () => {
  const seq = core.buildQueue({ messages: ['a', 'b', 'c'], repeat: 2, maxSends: 6 });
  assert.deepEqual(seq.map((item) => item.line), [0, 1, 2, 0, 1, 2]);
  assert.deepEqual(seq.map((item) => item.slot), [0, 1, 2, 3, 4, 5]);

  const shuffled = core.buildQueue({ messages: ['a', 'b', 'c'], mode: 'shuffle', repeat: 2, maxSends: 6 }, fixed(0));
  // fixed(0) rotates the list: [b, c, a] each cycle.
  assert.deepEqual(shuffled.map((item) => item.text), ['b', 'c', 'a', 'b', 'c', 'a']);
  assert.deepEqual(shuffled.map((item) => item.line), [1, 2, 0, 1, 2, 0]);
  for (const item of shuffled) {
    assert.equal(item.text, ['a', 'b', 'c'][item.line], 'line id names the composer row');
  }

  const random = core.buildQueue({ messages: ['a', 'b'], mode: 'random', repeat: 2, maxSends: 4 }, fixed(0.9));
  assert.deepEqual(random.map((item) => item.text), ['b', 'b', 'b', 'b']);
  assert.deepEqual(random.map((item) => item.line), [1, 1, 1, 1]);
});

test('buildQueue keeps duplicate rows distinct and maps stripped mentions to their row', () => {
  const dup = core.buildQueue({ messages: ['same', 'same'], mode: 'shuffle', repeat: 1, maxSends: 2 }, fixed(0));
  assert.deepEqual(dup.map((item) => item.text), ['same', 'same']);
  assert.deepEqual(dup.map((item) => item.line), [1, 0], 'two equal rows keep their own line id');
  const mention = core.buildQueue({ messages: ['hi @everyone', 'plain'], repeat: 1, maxSends: 2 });
  assert.equal(mention[0].text, 'hi @ everyone');
  assert.equal(mention[0].line, 0);
  assert.equal(mention[1].line, 1);
});

test('the board badge reads the composer row, and the run loop keys states by item.line', () => {
  assert.ok(ui.includes('lineStates.get(item.index - 1)'), 'board paints the badge by composer row');
  assert.ok(ui.includes('const slot = Number.isFinite(item.line) ? item.line : index;'), 'run loop uses the stable line id');
  assert.ok(ui.includes("setLineState(item.text, 'sending', slot);"));
  assert.ok(ui.includes("setLineState(item.text, 'skipped repeat', slot);"));
});

test('the rotation turn advances only after a line is sent or spent, never on a skipped repeat', () => {
  const guardAt = ui.indexOf('const guardKey = C.repeatKey(sendChannel, C.normalizeText(text));');
  const skipAt = ui.indexOf("setLineState(item.text, 'skipped repeat', slot);");
  const sendAt = ui.indexOf("setLineState(item.text, 'sending', slot);");
  assert.ok(guardAt > 0 && skipAt > guardAt && sendAt > skipAt);
  const guardBlock = ui.slice(guardAt, sendAt);
  assert.equal(guardBlock.includes('turn += 1'), false, 'no turn bump before or inside the repeat guard');
  const okBlock = ui.slice(ui.indexOf('if (result && result.ok) {'), ui.indexOf('} else if (result && result.rateLimited && !limits.rateLimited) {'));
  assert.ok(okBlock.includes('turn += 1;'), 'a sent line advances the rotation');
  const failBlock = ui.slice(ui.indexOf('// A failed line is spent:'), ui.indexOf('if (limits.failStop && failed >= cfg.failLimit) {'));
  assert.ok(failBlock.includes('turn += 1;'), 'a spent failed line advances the rotation');
});

test('a 429 retry skips the nextGap that would wait on top of retry_after', () => {
  assert.ok(ui.includes('let skipGap = false;'));
  assert.ok(ui.includes('if (index > 0 && !skipGap) {'));
  assert.ok(ui.includes('skipGap = false;'));
  const rateBlock = ui.slice(ui.indexOf('} else if (result && result.rateLimited) {'), ui.indexOf('} else {\n          const kind ='));
  assert.ok(rateBlock.includes('const ok = await wait(API.retryDelayMs(result), id);'));
  assert.ok(rateBlock.includes('skipGap = true;'));
  assert.ok(rateBlock.indexOf('skipGap = true;') < rateBlock.indexOf('continue;'), 'the flag is set before the retry loop continues');
});

test('the start notice names the composer parse error instead of a generic empty queue', () => {
  assert.ok(ui.includes('const board = parsed().board;\n    const candidate = readForm();'));
  assert.ok(ui.includes("setNotice(board.error || 'Add at least one message.', 'bad');"));
});

test('runKeyFor pins the frozen rotation and runKeyAllows checks the send target', () => {
  assert.equal(api.runKeyFor([A, B]), 'api:' + A + ',' + B);
  assert.equal(api.runKeyFor([A, 'bad', B]), 'api:' + A + ',' + B);
  assert.equal(api.runKeyFor(null), 'api:');
  assert.equal(api.runKeyAllows('api:' + A + ',' + B, A), true);
  assert.equal(api.runKeyAllows('api:' + A + ',' + B, B), true);
  assert.equal(api.runKeyAllows('api:' + A + ',' + B, C), false);
  assert.equal(api.runKeyAllows('api:' + A, 'bad'), false);
  assert.equal(api.runKeyAllows('', A), true);
  assert.equal(api.runKeyAllows('/channels/1/2', A), false);
  assert.ok(ui.includes('runKey = API.runKeyFor ? API.runKeyFor(runTargets) : '), 'the run key freezes the rotation list');
});

test('boot.send honors expectedKey for API and page keys', () => {
  assert.ok(boot.includes("expectedKey.indexOf('api:') === 0"));
  assert.ok(boot.includes('API.runKeyAllows(expectedKey, api.channelId)'));
  assert.ok(boot.includes('channel().key === expectedKey'));
  assert.ok(boot.includes("'Channel changed before send. Run stopped.'"));
});
