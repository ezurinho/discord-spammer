'use strict';

// Round 66: run time cap (stopAfter minutes) and recent channels (the last
// five channel IDs with the name Discord returned), plus the panel contract.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');

test('stopAfter is a bounded minute cap with 0 as off', () => {
  assert.equal(core.DEFAULTS.stopAfter, 0);
  assert.equal(core.LIMITS.stopAfterMax, 1440);
  assert.equal(core.normalizeConfig({}).stopAfter, 0);
  assert.equal(core.normalizeConfig({ stopAfter: '15' }).stopAfter, 15);
  assert.equal(core.normalizeConfig({ stopAfter: 1 }).stopAfter, 1);
  assert.equal(core.normalizeConfig({ stopAfter: 99999 }).stopAfter, 1440);
  assert.equal(core.normalizeConfig({ stopAfter: -5 }).stopAfter, 0);
  assert.equal(core.normalizeConfig({ stopAfter: 'abc' }).stopAfter, 0);
  assert.equal(core.normalizeConfig({ stopAfter: null }).stopAfter, 0);
});

test('stopDeadline and stopReached measure from the real start time', () => {
  const start = 1000000;
  assert.equal(core.stopDeadline(start, 5), start + 300000);
  assert.equal(core.stopDeadline(start, '2'), start + 120000);
  // 0 minutes is off, and an unset start has no deadline.
  assert.equal(core.stopDeadline(start, 0), 0);
  assert.equal(core.stopDeadline(start, -3), 0);
  assert.equal(core.stopDeadline(0, 5), 0);
  assert.equal(core.stopDeadline('bad', 5), 0);
  assert.equal(core.stopReached(start, 5, start + 299999), false);
  assert.equal(core.stopReached(start, 5, start + 300000), true);
  assert.equal(core.stopReached(start, 5, start + 300001), true);
  assert.equal(core.stopReached(start, 0, start + 900000), false);
  assert.equal(core.stopReached(0, 5, start + 900000), false);
});

test('channelEntry keeps a valid channel ID, name and time', () => {
  const entry = core.channelEntry({ id: '123456789012345678', name: '  general  ', at: 1700000000123.4 });
  assert.deepEqual(entry, { id: '123456789012345678', name: 'general', at: 1700000000123 });
  assert.equal(core.channelEntry({ id: '123456789012345678' }).name, '');
  assert.equal(core.channelEntry({ id: '123456789012345678' }).at, 0);
  assert.equal(core.channelEntry({ id: '123456789012345678', at: 'soon' }).at, 0);
  assert.equal(core.channelEntry({ id: '123456789012345678', at: -10 }).at, 0);
  // Too short, too long, non-digits and missing IDs are dropped.
  assert.equal(core.channelEntry({ id: '123' }), null);
  assert.equal(core.channelEntry({ id: '1'.repeat(23) }), null);
  assert.equal(core.channelEntry({ id: 'abc' }), null);
  assert.equal(core.channelEntry(null), null);
  assert.equal(core.channelEntry({}), null);
  // A long name is cut to 80 characters, not stored whole.
  assert.equal(core.channelEntry({ id: '123456789012345678', name: 'n'.repeat(200) }).name.length, 80);
});

test('pushChannel keeps newest first, de-dupes and caps at five', () => {
  const id = (n) => String(n).padStart(18, '1');
  let list = [];
  list = core.pushChannel(list, { id: id(1), name: 'one', at: 10 });
  list = core.pushChannel(list, { id: id(2), name: 'two', at: 20 });
  list = core.pushChannel(list, { id: id(3), name: 'three', at: 30 });
  assert.deepEqual(list.map((row) => row.name), ['three', 'two', 'one']);
  // Using an older channel again moves it to the top without a duplicate.
  list = core.pushChannel(list, { id: id(1), name: 'one', at: 40 });
  assert.deepEqual(list.map((row) => row.name), ['one', 'three', 'two']);
  assert.equal(list.length, 3);
  // A refresh without a name keeps the name the last check returned.
  list = core.pushChannel(list, { id: id(1), at: 50 });
  assert.equal(list[0].name, 'one');
  assert.equal(list[0].at, 50);
  // Six channels keep the newest five.
  for (let i = 4; i <= 7; i += 1) list = core.pushChannel(list, { id: id(i), name: 'c' + i, at: 50 + i });
  assert.equal(list.length, core.CHANNELS_MAX);
  assert.deepEqual(list.map((row) => row.name), ['c7', 'c6', 'c5', 'c4', 'one']);
  // Bad saved rows are dropped instead of breaking the list.
  assert.deepEqual(core.pushChannel([{ id: 'bad' }, null, { id: id(9), name: 'nine', at: 1 }], null), [
    { id: id(9), name: 'nine', at: 1 },
  ]);
  assert.deepEqual(core.pushChannel('nope', null), []);
  assert.deepEqual(core.pushChannel([], { id: 'bad' }), []);
  // The max argument is clamped to a sane range.
  const many = Array.from({ length: 10 }, (_, i) => ({ id: id(i + 1), name: 'n' + i, at: 1 }));
  assert.equal(core.pushChannel(many, null, 99).length, core.CHANNELS_MAX);
  assert.equal(core.pushChannel(many, null, 1).length, 1);
});

test('channelLine names a named channel and falls back to the ID', () => {
  assert.equal(core.channelLine({ id: '123456789012345678', name: 'general' }), '#general');
  assert.equal(core.channelLine({ id: '123456789012345678' }), 'channel 123456789012345678');
  assert.equal(core.channelLine(null), '');
  assert.equal(core.channelLine({ id: 'bad' }), '');
});

test('panel markup carries the recent channels row and the run time cap', () => {
  assert.ok(shell.includes('<div class="recent-channels" id="recentChannels" role="group" aria-label="Recent channels" hidden></div>'));
  assert.ok(shell.includes('<label class="field" for="stopAfter">run time cap <span>minutes · 0 = off</span><input id="stopAfter" type="number" min="0" max="1440" step="1"></label>'));
  assert.ok(shell.includes('.recent-channels { display: flex; flex-wrap: wrap; gap: 4px; margin: -4px 0 8px; }'));
  assert.ok(shell.includes('.recent-channels[hidden] { display: none; }'));
  assert.ok(shell.includes('.recent-channels button[aria-pressed="true"] { color: var(--ink); border-color: var(--line-strong); background: var(--soft); }'));
  assert.ok(shell.includes('@media (prefers-reduced-motion: reduce) { .recent-channels button { transition: none; } }'));
  // The older reduce-motion rule stays as it was.
  assert.ok(shell.includes('@media (prefers-reduced-motion: reduce) { .queue-del, .queue-tools button, .queue-filter button { transition: none; } }'));
});

test('panel wires the run time cap and the recent channels list', () => {
  assert.ok(ui.includes("const STORE_CHANNELS = 'ds.channels.v1';"));
  assert.ok(ui.includes('let recentChannels = [];'));
  assert.ok(ui.includes('function loadChannels() {'));
  assert.ok(ui.includes('function rememberChannel(input) {'));
  assert.ok(ui.includes('function paintChannels() {'));
  assert.ok(ui.includes('function useRecentChannel(id) {'));
  assert.ok(ui.includes("recentChannels: $('#recentChannels'),"));
  assert.ok(ui.includes('recentChannels = loadChannels();'));
  assert.ok(ui.includes('stopAfter: field(\'stopAfter\').value,'));
  assert.ok(ui.includes("field('stopAfter').value = String(config.stopAfter);"));
  assert.ok(ui.includes("refs.recentChannels.addEventListener('click', (event) => {"));
  assert.ok(ui.includes('if (button) useRecentChannel(button.dataset.recent);'));
  assert.ok(ui.includes('rememberChannel({ id: info.id, name: info.name });'));
  assert.ok(ui.includes('rememberChannel({ id: apiState.channelId, name: apiChannel && apiChannel.name });'));
  assert.ok(ui.includes("button.setAttribute('aria-pressed', String(row.id === current));"));
  // The cap stops the loop and limits a long gap wait to the deadline.
  assert.ok(ui.includes('stopAtMs = C.stopDeadline(nowMs(), cfg.stopAfter);'));
  assert.ok(ui.includes('if (stopCap()) return;'));
  assert.ok(ui.includes("stop('Stopped after ' + cfg.stopAfter + ' min.');"));
  assert.ok(ui.includes('const capped = stopAtMs ? Math.min(gap, Math.max(0, stopAtMs - nowMs())) : gap;'));
  // The recent list never writes the token.
  assert.ok(ui.includes('entry.at = Date.now();'));
  assert.ok(ui.includes('saveJson(STORE_CHANNELS, recentChannels);'));
});

test('docs, package and built bundle agree on 1.58.0', () => {
  assert.equal(pkg.version, '1.58.0');
  assert.match(built, /\/\/ @version\s+1.58.0\b/);
  assert.ok(ui.includes("const VERSION = '1.58.0';"));
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes('Recent channels'));
  assert.ok(readme.includes('Run time cap'));
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.9\.0\b/m);
});
