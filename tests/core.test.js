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

test('parseMessages keeps a fenced multi-line preset as one message', () => {
  const messages = core.parseMessages('one\n```\n╭────╮\n\n╰────╯\n```\ntwo');
  assert.equal(messages.length, 3);
  assert.equal(messages[0], 'one');
  assert.match(messages[1], /^```\n╭────╮/);
  assert.match(messages[1], /╰────╯\n```$/);
  assert.equal(messages[2], 'two');
});

test('parseMessages enforces the message and length limits', () => {
  const many = Array.from({ length: 51 }, (_, i) => 'message ' + i).join('\n');
  assert.throws(() => core.parseMessages(many), /50 messages or fewer/);
  assert.throws(() => core.parseMessages('x'.repeat(2001)), /longer than 2000/);
});

test('the queue board counts each message and warns before the hard limit', () => {
  const board = core.queueBoard('one\ntwo\nthree');
  assert.equal(board.count, 3);
  assert.equal(board.totalChars, 11);
  assert.equal(board.longest, 5);
  assert.equal(board.warnings, 0);
  assert.deepEqual(board.items.map((item) => item.length), [3, 3, 5]);
  assert.equal(board.label, '3 lines · 11 chars');

  const long = core.queueBoard('ok\n' + 'x'.repeat(1801));
  assert.equal(long.warnings, 1);
  assert.equal(long.items[1].long, true);
});

test('the queue board keeps a fenced preset as one row and reports a bad queue', () => {
  const board = core.queueBoard('```\nA\nB\n```\nchange');
  assert.equal(board.count, 2);
  assert.equal(board.items[0].lines, 4);
  const bad = core.queueBoard('x'.repeat(2001));
  assert.match(bad.error, /longer than 2000/);
  assert.equal(bad.count, 1);
  assert.equal(bad.items[0].long, true);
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
  assert.equal(cfg.paceMode, 'legit');
  assert.equal(cfg.legitDelay, 3);
  assert.equal(cfg.dryRun, true);
});

test('repeat 0 queues a batch and keeps cycling until a stop', () => {
  const queue = core.buildQueue({ messages: ['a', 'b'], repeat: 0, maxSends: 5 });
  assert.equal(queue.length, 5);
  assert.deepEqual(queue.map((item) => item.text), ['a', 'b', 'a', 'b', 'a']);
  assert.equal(queue[4].cycle, 2);
  assert.equal(core.normalizeConfig({ repeat: 0 }).repeat, 0);
});

test('rage has no gap and a higher send cap', () => {
  assert.equal(core.nextGap({ paceMode: 'rage', legitDelay: 3 }, 2), 0);
  assert.equal(core.normalizeConfig({ paceMode: 'rage', maxSends: 500 }).maxSends, 500);
  assert.equal(core.normalizeConfig({ paceMode: 'legit', maxSends: 500 }).maxSends, 200);
});

test('the live rate counts sends in real time', () => {
  assert.equal(core.liveRate(10, 1000, 61000), 10);
  assert.equal(core.liveRate(0, 1000, 61000), 0);
  assert.equal(core.liveRate(3, 1000, 11000), 18);
});

test('the window rate uses the real send times and labels its window', () => {
  const burst = core.windowRate([1000, 2000, 3000], 3500, { windowMs: 60000, minSpanMs: 3000 });
  assert.equal(burst.count, 3);
  assert.equal(burst.rate, 60);
  assert.equal(burst.spanMs, 3000);
  assert.equal(burst.windowMs, 60000);

  const slow = core.windowRate([1000, 2000, 3000], 34000);
  assert.equal(slow.count, 3);
  assert.equal(slow.rate, 5);
  assert.equal(slow.spanMs, 33000);

  assert.equal(core.windowRate([1000], 70000).count, 0);
  assert.equal(core.windowRate([], 70000).rate, 0);
});

test('send time trim keeps two minutes and caps the saved list', () => {
  const now = 200000;
  const times = [1000, now - 59000, now - 1000, now + 1];
  assert.deepEqual(core.trimSendTimes(times, now, 120000), [now - 59000, now - 1000]);
  const many = Array.from({ length: 700 }, (_, index) => now - index * 100);
  assert.equal(core.trimSendTimes(many, now, 120000).length, 600);
});

test('a token needs exactly three dot-separated parts', () => {
  assert.equal(core.isToken('aaa.bbb.ccc'), true);
  assert.equal(core.isToken('aaa.bbb'), false);
  assert.equal(core.isToken('aaa.bbb.ccc.ddd'), false);
  assert.equal(core.isToken('aaa bbb.ccc'), false);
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

test('legit delay is exact and adds the planned break', () => {
  const cfg = { legitDelay: 5, typing: false, breakEvery: 4, breakFor: 30 };
  assert.equal(core.nextGap(cfg, 0, fixed(0)), 5000);
  assert.equal(core.nextGap(cfg, 1, fixed(1)), 5000);
  assert.equal(core.nextGap(cfg, 4, fixed(0.5)), 35000);
});

test('estimate and duration are stable', () => {
  const cfg = {
    legitDelay: 10,
    typing: false,
    typeMin: 1000,
    typeMax: 1000,
    breakEvery: 5,
    breakFor: 60,
  };
  assert.equal(core.estimateSeconds(cfg, 6), 110);
  assert.equal(core.formatDuration(115), '1m 55s');
  assert.equal(core.formatDuration(3725), '1h 02m');
});

test('pasted values are cleaned for each field', () => {
  assert.equal(core.cleanPaste('channel', ' 123 456a 789 '), '123456789');
  assert.equal(core.cleanPaste('token', ' abc . def '), 'abc.def');
  assert.equal(core.cleanPaste('message', 'one\r\ntwo\rthree\nfour'), 'one\ntwo\nthree\nfour');
  assert.equal(core.cleanPaste('channel', 'no digits'), '');
});

test('channel parsing blocks direct messages', () => {
  assert.deepEqual(core.channelFromPath('/channels/123/456'), { scope: '123', channel: '456', direct: false });
  assert.equal(core.channelFromPath('/channels/@me/456').direct, true);
  assert.equal(core.channelFromPath('/login'), null);
  assert.equal(core.isDiscordHost('canary.discord.com'), true);
  assert.equal(core.isDiscordHost('discord.com.evil.test'), false);
});

test('the queue budget compares the queue with the run limit and the plan peak', () => {
  const base = { maxSends: 20, repeat: 0, pace: 'legit', delayMs: 3000, mode: 'sequence' };
  const empty = core.runBudget(base, 0);
  assert.equal(empty.state, 'empty');
  assert.equal(empty.label, 'no queue');
  assert.equal(empty.peak, 0);
  const fits = core.runBudget(base, 8);
  assert.equal(fits.state, 'fits');
  assert.equal(fits.limitLabel, '20');
  assert.match(fits.detail, /8 queued · limit 20 · peak/);
  const over = core.runBudget({ ...base, maxSends: 3 }, 8);
  assert.equal(over.state, 'over');
  assert.equal(over.label, 'over limit');
  assert.match(over.detail, /limit 3/);
  const none = core.runBudget({ ...base, maxSends: 0 }, 8);
  assert.equal(none.limitLabel, 'no limit');
});

test('userscript metadata is installable and points at this repo', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  assert.match(source, /\/\/ @match\s+https:\/\/discord\.com\/channels\/\*/);
  assert.match(source, /\/\/ @match\s+https:\/\/\*\.discord\.com\/channels\/\*/);
  assert.match(source, /\/\/ @grant\s+GM\.xmlHttpRequest/);
  // The header version comes from package.json through the build. Reading it
  // here keeps a release from needing a second hard-coded edit.
  assert.match(source, new RegExp('// @version\\s+' + pkg.version.replace(/\./g, '\\.')));
  assert.match(source, /\/\/ @run-at\s+document-start/);
  assert.match(source, /@connect\s+api\.github\.com/);
  assert.match(source, /@connect\s+github\.com/);
  assert.match(source, /@connect\s+release-assets\.githubusercontent\.com/);
  assert.match(source, /@updateURL\s+https:\/\/github\.com\/ezurinho\/discord-spammer\/releases\/latest\/download\/discord-spammer\.meta\.js/);
  assert.match(source, /@downloadURL\s+https:\/\/github\.com\/ezurinho\/discord-spammer\/releases\/latest\/download\/discord-spammer\.user\.js/);
  assert.ok(source.includes('made by ezur'));
});

test('the run receipt summarizes a dry run without the token', () => {
  const receipt = core.runReceipt({
    sent: 2,
    failed: 0,
    startedAt: 1000,
    endedAt: 7000,
    outcome: 'done',
    dryRun: true,
    paceMode: 'legit',
    channel: '#general',
    version: '1.5.0',
  });
  assert.equal(receipt.hasRun, true);
  assert.equal(receipt.label, 'Complete');
  assert.equal(receipt.summary, '2 sent · 0 failed · 6s');
  assert.equal(receipt.rate, 20);
  assert.equal(receipt.stats[0].value, '2');
  assert.match(receipt.text, /Discord Spammer run receipt/);
  assert.match(receipt.text, /Channel: #general/);
  assert.match(receipt.text, /Mode: dry run · legit/);
  assert.match(receipt.text, /Token: not included/);
  assert.ok(!receipt.text.includes('test-token'));
});

test('the run receipt records an error with no sends', () => {
  const receipt = core.runReceipt({
    sent: 0,
    failed: 0,
    outcome: 'error',
    reason: 'Token expired or invalid.',
    dryRun: false,
    paceMode: 'rage',
    channel: 'channel 123456',
    version: '1.5.0',
  });
  assert.equal(receipt.hasRun, true);
  assert.equal(receipt.label, 'Error');
  assert.equal(receipt.summary, 'No sends recorded.');
  assert.match(receipt.reason, /Token expired/);
  assert.match(receipt.text, /Mode: live send · rage/);
});

test('runway plans real sends and marks the breaks', () => {
  const plan = core.runwayPlan({
    messages: ['one'],
    legitDelay: 10,
    typing: false,
    breakEvery: 2,
    breakFor: 30,
    startDelay: 0,
  }, 6);
  assert.deepEqual(plan.ticks.map((tick) => tick.at), [0, 10, 50, 60, 100, 110]);
  assert.deepEqual(plan.ticks.map((tick) => tick.breakBefore), [false, false, true, false, true, false]);
  assert.equal(plan.breaks, 2);
  assert.equal(plan.totalSeconds, 110);
  assert.match(plan.label, /6 sends · ~1m 50s · 2 breaks/);
  assert.equal(core.runwayPlan({ messages: ['one'] }, 0).sends, 0);
});

test('pace counts only the last minute and fills twelve buckets', () => {
  const stats = core.paceStats([30000, 45000, 45500, 99000, 101000], 100000);
  assert.equal(stats.buckets.length, 12);
  assert.equal(stats.count, 3);
  assert.equal(stats.buckets[1].count, 2);
  assert.equal(stats.buckets[11].count, 1);
  assert.equal(stats.peak, 2);
  assert.equal(stats.level, 'ok');
  assert.match(stats.label, /3 in the last 60s/);
});

test('pace excludes a send at the exact window edge and has a calm empty state', () => {
  const stats = core.paceStats([40000], 100000);
  assert.equal(stats.count, 0);
  assert.equal(stats.peak, 0);
  assert.match(stats.label, /No sends/);
  assert.match(stats.detail, /soft cap is 20/);
});

test('pace flags a minute at the local soft cap', () => {
  const times = Array.from({ length: 20 }, (_, index) => 99000 - index * 1000);
  const stats = core.paceStats(times, 100000);
  assert.equal(stats.count, 20);
  assert.equal(stats.level, 'high');
  assert.match(stats.detail, /Slow the queue/);
});

test('planned peak counts sends in any one minute', () => {
  const plan = core.planPeak({ legitDelay: 10, typing: false, breakEvery: 0, startDelay: 0 }, 13);
  assert.equal(plan.sends, 13);
  assert.equal(plan.peak, 6);
  assert.equal(core.planPeak({ legitDelay: 10, typing: false }, 0).peak, 0);
  assert.equal(core.planPeak({ legitDelay: 30, typing: false }, 3).peak, 2);
});

test('hidden tab hold only applies to a run and can be disabled', () => {
  assert.equal(core.shouldHold({ holdHidden: true }, true, 'running'), true);
  assert.equal(core.shouldHold({ holdHidden: true }, true, 'waiting'), true);
  assert.equal(core.shouldHold({ holdHidden: true }, false, 'running'), false);
  assert.equal(core.shouldHold({ holdHidden: true }, true, 'idle'), false);
  assert.equal(core.shouldHold({ holdHidden: false }, true, 'running'), false);
});

test('nextUp names the next line, its length and the pass', () => {
  const one = core.nextUp({ messages: ['alpha', 'bravo'], sent: 0, repeat: 3, limit: 0 });
  assert.equal(one.hasNext, true);
  assert.equal(one.text, 'alpha');
  assert.equal(one.index, 1);
  assert.equal(one.count, 2);
  assert.equal(one.passLabel, '1/3');
  assert.match(one.label, /5 chars · line 1\/2 · pass 1\/3/);

  const wrapped = core.nextUp({ messages: ['alpha', 'bravo'], sent: 2, repeat: 0, limit: 0 });
  assert.equal(wrapped.text, 'alpha');
  assert.equal(wrapped.index, 1);
  assert.equal(wrapped.passLabel, '2');
});

test('nextUp keeps an empty queue and a spent run limit inactive', () => {
  const empty = core.nextUp({ messages: [], sent: 0, repeat: 1, limit: 10 });
  assert.equal(empty.hasNext, false);
  assert.equal(empty.label, 'no next message');
  assert.match(empty.detail, /one message per line/);

  const spent = core.nextUp({ messages: ['alpha'], sent: 4, repeat: 0, limit: 4 });
  assert.equal(spent.hasNext, false);
  assert.equal(spent.label, 'run limit reached');
  assert.match(spent.detail, /Raise the run limit/);
});

test('nextUp keeps the full text and counts its characters', () => {
  const line = '  hello **world**  ';
  const plan = core.nextUp({ messages: [line], sent: 0, repeat: 1, limit: 50 });
  assert.equal(plan.text, line);
  assert.equal(plan.chars, line.length);
  assert.equal(plan.passLabel, '1/1');
});

test('the panel version matches package.json', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
  const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
  assert.match(ui, new RegExp("const VERSION = '" + pkg.version.replace(/\./g, '\\.') + "';"));
});

test('duplicateLines names extra copies and the first pair', () => {
  const one = core.duplicateLines(['alpha', 'bravo', 'alpha']);
  assert.equal(one.count, 1);
  assert.equal(one.first, 3);
  assert.equal(one.firstOf, 1);
  assert.equal(one.label, '1 repeat');
  assert.equal(one.detail, 'Line 3 repeats line 1.');
  const many = core.duplicateLines(['a', 'b', 'a', 'b', 'a']);
  assert.equal(many.count, 3);
  assert.equal(many.first, 3);
});

test('duplicateLines keeps unique and empty queues clean', () => {
  const unique = core.duplicateLines(['one', 'two']);
  assert.equal(unique.count, 0);
  assert.equal(unique.label, 'no repeats');
  assert.equal(unique.detail, 'Every line is different.');
  const empty = core.duplicateLines([]);
  assert.equal(empty.count, 0);
  assert.equal(empty.label, 'no repeats');
});

test('pushHistory keeps the newest runs first and caps the list', () => {
  let list = [];
  for (let i = 1; i <= 7; i += 1) {
    list = core.pushHistory(list, { endedAt: 1000 * i, sent: i, failed: 0, outcome: 'done', dryRun: true });
  }
  assert.equal(list.length, core.HISTORY_MAX);
  assert.equal(list[0].sent, 7);
  assert.equal(list[4].sent, 3);
  assert.equal(list[0].label, 'Complete');
});

test('pushHistory drops bad rows and a null entry adds nothing', () => {
  const bad = [{ endedAt: 0, sent: 4 }, null, 'nope', { endedAt: 5000, sent: -2, failed: 3, outcome: 'error' }];
  const list = core.pushHistory(bad, null);
  assert.equal(list.length, 1);
  assert.equal(list[0].sent, 0);
  assert.equal(list[0].failed, 3);
  assert.equal(list[0].label, 'Error');
  assert.equal(core.pushHistory(null, null).length, 0);
});

test('historyLine is one short row and never carries a token', () => {
  const entry = core.historyEntry({ endedAt: Date.UTC(2026, 11, 14, 14, 2), sent: 3, failed: 0, dryRun: true, token: 'secret' });
  const line = core.historyLine(entry);
  assert.equal(line, '3 sent · 0 failed · dry run · 14:02');
  assert.equal(line.includes('secret'), false);
  assert.equal(core.historyLine({}), '');
});

test('retryQueue keeps the failed lines once, in order and within the queue limits', () => {
  const lines = core.retryQueue(['first', '  ', 'second', 'first', 'x'.repeat(2001), 'third', null]);
  assert.deepEqual(lines, ['first', 'second', 'third']);
  assert.deepEqual(core.retryQueue([]), []);
  assert.deepEqual(core.retryQueue('not a list'), []);
  const many = Array.from({ length: 60 }, (_, i) => 'line ' + i);
  assert.equal(core.retryQueue(many).length, 50);
  assert.equal(core.retryQueue(many, 3).length, 3);
});

test('failLimit defaults to 3 and stays inside 1..10', () => {
  assert.equal(core.normalizeConfig({}).failLimit, 3);
  assert.equal(core.normalizeConfig({ failLimit: 1 }).failLimit, 1);
  assert.equal(core.normalizeConfig({ failLimit: 2 }).failLimit, 2);
  assert.equal(core.normalizeConfig({ failLimit: 10 }).failLimit, 10);
  assert.equal(core.normalizeConfig({ failLimit: 0 }).failLimit, 1);
  assert.equal(core.normalizeConfig({ failLimit: 99 }).failLimit, 10);
  assert.equal(core.normalizeConfig({ failLimit: 'abc' }).failLimit, 1);
  assert.equal(core.normalizeConfig({ failLimit: null }).failLimit, 3);
  assert.equal(core.LIMITS.failLimitMin, 1);
  assert.equal(core.LIMITS.failLimitMax, 10);
});
test('autoPauseEvery defaults to off and stays inside 0..500', () => {
  assert.equal(core.normalizeConfig({}).autoPauseEvery, 0);
  assert.equal(core.normalizeConfig({ autoPauseEvery: 5 }).autoPauseEvery, 5);
  assert.equal(core.normalizeConfig({ autoPauseEvery: 500 }).autoPauseEvery, 500);
  assert.equal(core.normalizeConfig({ autoPauseEvery: 501 }).autoPauseEvery, 500);
  assert.equal(core.normalizeConfig({ autoPauseEvery: -4 }).autoPauseEvery, 0);
  assert.equal(core.normalizeConfig({ autoPauseEvery: '' }).autoPauseEvery, 0);
  assert.equal(core.normalizeConfig({ autoPauseEvery: null }).autoPauseEvery, 0);
  assert.equal(core.LIMITS.autoPauseMax, 500);
});
