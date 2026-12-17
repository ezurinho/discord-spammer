'use strict';

// Round 76: channel tokens and splitting lines over the Discord limit. Both
// helpers read the composer text and the channel context only: no token, no
// API call, no new storage key.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const FENCE = '```';

test('channel tokens fill from the send context and stay literal without one', () => {
  const ID = '123456789012345678';
  assert.equal(
    core.renderTemplate('post in {channel} ({channelid}) {CHANNEL}', { channel: '#general', channelId: ID }, () => 0),
    'post in #general (' + ID + ') #general',
  );
  assert.equal(core.renderTemplate('post in {channel} {channelid}', {}, () => 0), 'post in {channel} {channelid}');
  // Without a name the caller passes the `channel <id>` label as the channel.
  assert.equal(core.renderTemplate('go {channel}', { channel: 'channel ' + ID, channelId: ID }, () => 0), 'go channel ' + ID);
  assert.equal(core.renderMessage('{hi|@everyone} {channel}', { channel: '#general' }, () => 0), 'hi #general');
  assert.equal(core.renderTemplate('{n} {channel} {other}', { index: 2, channel: '#general' }, () => 0), '3 #general {other}');
  assert.equal(core.renderTemplate('{channel}', { channelId: ID }, () => 0), '{channel}');
  assert.equal(core.renderTemplate('{channelid}', { channel: '#general' }, () => 0), '{channelid}');
});

test('splitLongMessages leaves short queues alone and keeps every piece under the limit', () => {
  const short = 'alpha\nbeta';
  const clean = core.splitLongMessages(short, 20);
  assert.equal(clean.split, 0);
  assert.equal(clean.added, 0);
  assert.equal(clean.text, short);
  assert.equal(core.splitLongMessages(null).split, 0);

  const long = 'word '.repeat(12).trim();
  const raw = 'keep\n' + long + '\nend';
  const result = core.splitLongMessages(raw, 20);
  assert.equal(result.split, 1);
  assert.equal(result.limit, 20);
  assert.equal(result.added, result.count - 3);
  const blocks = core.messageBlocks(result.text);
  assert.equal(blocks.length, result.count);
  assert.equal(blocks[0], 'keep');
  assert.equal(blocks[blocks.length - 1], 'end');
  assert.ok(blocks.every((block) => block.length <= 20), 'every block fits the limit');
  assert.equal(blocks.slice(1, -1).join(' ').split(/\s+/).join(' '), long, 'no word is lost');
});

test('splitLongMessages cuts a long word, keeps surrogate pairs whole and defaults to 2000', () => {
  const hard = core.splitLongMessages('a'.repeat(2100));
  assert.equal(hard.limit, core.LIMITS.maxLength);
  assert.equal(hard.count, 2);
  assert.deepEqual(core.messageBlocks(hard.text).map((block) => block.length), [2000, 100]);
  assert.equal(core.splitLongMessages('a'.repeat(2100), 0).count, 2);
  assert.equal(core.splitLongMessages('a'.repeat(2100), 'bad').count, 2);

  const emoji = '\u{1F600}'.repeat(10);
  const parts = core.messageBlocks(core.splitLongMessages(emoji, 5).text);
  assert.ok(parts.length > 1);
  for (const part of parts) {
    assert.ok(part.length <= 5);
    assert.equal(part.length % 2, 0, 'no cut between the halves of a pair');
    assert.equal(part, '\u{1F600}'.repeat(part.length / 2));
  }
  assert.equal(parts.join(''), emoji);
});

test('splitLongMessages closes and reopens fenced blocks around each piece', () => {
  const fenced = FENCE + 'js\n' + 'a'.repeat(30) + '\n' + FENCE;
  const result = core.splitLongMessages(fenced, 25);
  assert.equal(result.split, 1);
  assert.equal(result.count, 2);
  const blocks = core.messageBlocks(result.text);
  assert.equal(blocks.length, 2);
  for (const block of blocks) {
    assert.ok(block.startsWith(FENCE + 'js\n'));
    assert.ok(block.endsWith('\n' + FENCE));
    assert.ok(block.length <= 25, 'fenced piece fits: ' + block.length);
  }
  const inner = blocks.map((block) => block.split('\n').slice(1, -1).join('\n')).join('');
  assert.equal(inner, 'a'.repeat(30));
});

test('queueBoard flags lines over the hard limit without changing the parser error', () => {
  const over = core.queueBoard('ok\n' + 'x'.repeat(2001));
  assert.equal(over.over, 1);
  assert.equal(over.items.length, 2);
  assert.equal(core.queueBoard('ok\n' + 'x'.repeat(2000)).over, 0);
  assert.equal(core.queueBoard('ok').over, 0);
  assert.throws(() => core.parseMessages('x'.repeat(2001)), /longer than 2000/);
});

test('the panel ships channel tokens and the split button', () => {
  assert.equal(pkg.version, '1.20.0');
  assert.match(ui, /const VERSION = '1\.20\.0'/);
  assert.ok(shell.includes('<button data-token="{channel}" type="button"'));
  assert.ok(shell.includes('<button data-token="{channelid}" type="button"'));
  assert.ok(shell.includes('<button data-act="splitLong" type="button" hidden>split over 2000</button>'));
  assert.ok(ui.includes('function splitLongQueue() {'));
  assert.ok(ui.includes('C.splitLongMessages(area.value, C.LIMITS ? C.LIMITS.maxLength : 2000)'));
  assert.ok(ui.includes('refs.queueSplit.hidden = !board.over'));
  assert.ok(ui.includes('splitLongButton.addEventListener(\'click\', splitLongQueue)'));
  assert.ok(ui.includes('channel: sendLabel,'));
  assert.ok(ui.includes('channelId: sendChannel,'));
  assert.ok(ui.includes('channel: firstLabel,'));
  assert.match(built, /@version\s+1\.20\.0/);
  assert.ok(built.includes('data-act="splitLong"'));
  // The split handler touches the composer only: no storage, no network.
  const start = ui.indexOf('function splitLongQueue()');
  const end = ui.indexOf('function exportQueue()', start);
  assert.ok(start > 0 && end > start);
  const bodyText = ui.slice(start, end);
  assert.equal(/fetch\(|localStorage|API\.|saveConfig/.test(bodyText), false);
});

test('docs, package and built bundle agree on 1.20.0', () => {
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.20\.0\b/m);
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes('{channel}'));
  assert.ok(readme.includes('split over 2000'));
  const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');
  assert.ok(verify.includes('## 30. Channel tokens and split long lines (1.19.0)'));
});
