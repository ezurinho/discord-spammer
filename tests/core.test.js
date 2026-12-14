'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const fixed = (value) => () => value;

test('parseMessages keeps one message per line and drops empty lines', () => {
  assert.deepEqual(core.parseMessages('one\n\n two \nthree'), ['one', 'two', 'three']);
  assert.throws(() => core.parseMessages('   '), /at least one/);
});

test('parseMessages enforces the message and length limits', () => {
  const many = Array.from({ length: 51 }, (_, i) => 'message ' + i).join('\n');
  assert.throws(() => core.parseMessages(many), /50 messages or fewer/);
  assert.throws(() => core.parseMessages('x'.repeat(2001)), /longer than 2000/);
});

test('a template cannot put a mass mention back in a message', () => {
  // The queue is cleaned before it runs, and a pick choice is only filled at
  // send time. Discord treats the literal @everyone as a ping.
  assert.equal(core.renderMessage('{pick:@everyone|hello}', {}, fixed(0)), '@ everyone');
  assert.equal(core.renderMessage('{pick:hi|@here}', {}, fixed(0.9)), '@ here');
  assert.equal(core.massMentionCount('@everyone and @Here'), 2);
  assert.equal(core.massMentionCount('@ everyone and @ here'), 0);
});

test('config clamps gaps, typing time, repeat and hard cap', () => {
  const cfg = core.normalizeConfig({
    messages: ['a'],
    minGap: 0,
    maxGap: 1,
    typeMin: 0,
    typeMax: 1,
    repeat: 999,
    maxSends: 9999,
    mode: 'wrong',
  });
  assert.equal(cfg.minGap, 3);
  assert.equal(cfg.maxGap, 3);
  assert.equal(cfg.typeMin, 120);
  assert.equal(cfg.typeMax, 120);
  assert.equal(cfg.repeat, 50);
  assert.equal(cfg.maxSends, 200);
  assert.equal(cfg.mode, 'sequence');
  assert.equal(cfg.dryRun, true);
});

test('mass mentions are stripped before a message enters the queue', () => {
  const queue = core.buildQueue({
    messages: ['hi @everyone', 'ping @here now'],
    repeat: 1,
    maxSends: 5,
  });
  assert.equal(queue[0].text, 'hi @ everyone');
  assert.equal(queue[1].text, 'ping @ here now');
});

test('templates fill counters, date, random digits and picks', () => {
  const text = core.renderTemplate(
    '#{n}/{total} c{cycle} {time} {date} {random} {pick:red|blue}',
    { index: 2, total: 9, cycle: 1, now: new Date(2026, 0, 2, 3, 4, 5) },
    fixed(0),
  );
  assert.equal(text, '#3/9 c2 03:04:05 2026-01-02 1000 red');
});

test('unknown templates stay untouched', () => {
  assert.equal(core.renderTemplate('keep {other} and {pick}', {}, fixed(0)), 'keep {other} and {pick}');
});

test('an infinite queue ignores the finite send limit', () => {
  const queue = core.buildQueue({ messages: ['a', 'b', 'c'], repeat: 3, maxSends: 2, infinite: true }, fixed(0));
  assert.equal(queue.length, 9);
  assert.deepEqual(queue.map((item) => item.text), ['a', 'b', 'c', 'a', 'b', 'c', 'a', 'b', 'c']);
});

test('the infinite flag is off by default and survives a snapshot', () => {
  assert.equal(core.normalizeConfig({}).infinite, false);
  const snapshot = core.snapshotConfig({ infinite: true, maxSends: 2 });
  assert.equal(snapshot.infinite, true);
});

test('the changelog is a short heading and its first bullets', () => {
  const text = '# 1.2.0\n\n- faster queue\n- safer stop\n- new panel\n- extra\n\n## 1.1.0\n- old';
  assert.equal(core.changelogFromText(text), '1.2.0 · faster queue · safer stop · new panel');
  assert.equal(core.changelogFromText(''), '');
});

test('sequence queue repeats in order and stops at maxSends', () => {
  const queue = core.buildQueue({ messages: ['a', 'b'], repeat: 3, maxSends: 4 }, fixed(0));
  assert.deepEqual(queue.map((item) => item.text), ['a', 'b', 'a', 'b']);
  assert.deepEqual(queue.map((item) => item.cycle), [0, 0, 1, 1]);
});

test('shuffle uses every message once per cycle', () => {
  const queue = core.buildQueue({ messages: ['a', 'b', 'c'], mode: 'shuffle', repeat: 2, maxSends: 6 }, fixed(0.4));
  assert.deepEqual(queue.slice(0, 3).map((item) => item.text).sort(), ['a', 'b', 'c']);
  assert.deepEqual(queue.slice(3).map((item) => item.text).sort(), ['a', 'b', 'c']);
});

test('random mode is bounded by repeat and maxSends', () => {
  const queue = core.buildQueue({ messages: ['a', 'b'], mode: 'random', repeat: 2, maxSends: 3 }, fixed(0.9));
  assert.equal(queue.length, 3);
  assert.ok(queue.every((item) => item.text === 'b'));
});

test('nextGap stays in range and adds the planned break', () => {
  const cfg = { minGap: 5, maxGap: 9, breakEvery: 4, breakFor: 30 };
  assert.equal(core.nextGap(cfg, 0, fixed(0)), 5000);
  assert.equal(core.nextGap(cfg, 1, fixed(1)), 9000);
  assert.equal(core.nextGap(cfg, 4, fixed(0.5)), 37000);
});

test('estimate and duration are stable', () => {
  const cfg = {
    minGap: 10,
    maxGap: 10,
    typing: true,
    typeMin: 1000,
    typeMax: 1000,
    breakEvery: 5,
    breakFor: 60,
  };
  assert.equal(core.estimateSeconds(cfg, 6), 115);
  assert.equal(core.formatDuration(115), '1m 55s');
  assert.equal(core.formatDuration(3725), '1h 02m');
});

test('the planned finish names the clock, including the start delay', () => {
  const cfg = { minGap: 10, maxGap: 10, typing: false, startDelay: 600, breakEvery: 0 };
  assert.equal(core.planSeconds(cfg, 4), 630);
  const now = new Date(2026, 0, 2, 23, 55, 0);
  assert.equal(core.finishClock(cfg, 4, now), '00:05 tomorrow');
  const day = new Date(2026, 0, 2, 12, 0, 0);
  assert.equal(core.finishClock(cfg, 4, day), '12:10');
  const far = { ...cfg, startDelay: 0, minGap: 3600, maxGap: 3600 };
  assert.equal(core.finishClock(far, 60, new Date(2026, 0, 3, 22, 0, 0)), '09:00 on 01-06');
});


test('a channel keeps what its last run did', () => {
  assert.equal(core.runSummaryText(null, 0), '');
  assert.equal(core.runSummaryText({ sent: 'x' }, 0), '');
  const now = 10 * 60 * 1000;
  assert.equal(
    core.runSummaryText({ sent: 12, failed: 0, runs: 3, at: now - 65000 }, now),
    '12 sent · 0 failed · 3 runs · 1m 05s ago'
  );
  assert.equal(
    core.runSummaryText({ sent: 2, failed: 1, runs: 1 }, now),
    '2 sent · 1 failed'
  );
  assert.equal(
    core.runSummaryText({ sent: 0, failed: 0, runs: 1, at: now }, now),
    '0 sent · 0 failed'
  );
});

test('channel parsing blocks direct messages', () => {
  assert.deepEqual(core.channelFromPath('/channels/123/456'), { scope: '123', channel: '456', direct: false });
  assert.equal(core.channelFromPath('/channels/@me/456').direct, true);
  assert.equal(core.channelFromPath('/login'), null);
  assert.equal(core.isDiscordHost('canary.discord.com'), true);
  assert.equal(core.isDiscordHost('discord.com.evil.test'), false);
});

test('a run only matches the channel it started in', () => {
  // The first tick can arrive before the page is read: an empty current key
  // must never equal the key of the run.
  assert.equal(core.sameChannel('/channels/1/2', '/channels/1/2'), true);
  assert.equal(core.sameChannel('/channels/1/2', '/channels/1/3'), false);
  assert.equal(core.sameChannel('/channels/1/2', ''), false);
  assert.equal(core.sameChannel('', ''), false);
});

test('a run snapshot keeps the settings it started with', () => {
  // The form stays editable during a run. Turning dry run off used to change
  // the live loop, so the next message went out for real.
  const live = {
    messages: ['one', 'two'],
    dryRun: true,
    maxSends: 2,
    minGap: 10,
    maxGap: 10,
  };
  const snapshot = core.snapshotConfig(live);
  live.dryRun = false;
  live.messages.push('three');
  live.maxSends = 50;
  assert.equal(snapshot.dryRun, true);
  assert.deepEqual(snapshot.messages, ['one', 'two']);
  assert.equal(snapshot.maxSends, 2);
  assert.equal(Object.isFrozen(snapshot), true);
  assert.equal(Object.isFrozen(snapshot.messages), true);
  assert.throws(() => { snapshot.dryRun = false; }, TypeError);
});


test('userscript metadata is installable and points at this repo', () => {
  const pkg = require('../package.json');
  const source = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');
  assert.match(source, /\/\/ @match\s+https:\/\/discord\.com\/channels\/\*/);
  assert.match(source, /\/\/ @grant\s+GM_xmlhttpRequest/);
  assert.match(source, /\/\/ @connect\s+raw\.githubusercontent\.com/);
  assert.match(source, new RegExp('// @version\\s+' + pkg.version.replace(/\./g, '\\.')));
  assert.match(source, /@updateURL\s+https:\/\/raw\.githubusercontent\.com\/ezurinho\/discord-spammer\/main\//);
  assert.ok(source.includes('made by ezur'));
});
