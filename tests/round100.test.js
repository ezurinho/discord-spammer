'use strict';

// Round 100: finish clock. `finishClock(seconds, nowMs)` in core.js turns the
// remaining run time into a local wall-clock finish line (`ends 21:04`, or
// `ends tomorrow 00:12` past midnight). The run monitor prints it next to the
// ETA while running and while paused; junk and zero never invent a clock.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');

const at = (h, m, s = 0) => new Date(2026, 11, 21, h, m, s).getTime();

test('finishClock prints the local finish time for the remaining seconds', () => {
  assert.equal(core.finishClock(120, at(21, 2)), 'ends 21:04');
  assert.equal(core.finishClock(59, at(9, 59, 30)), 'ends 10:00');
  assert.equal(core.finishClock(1, at(0, 0, 0)), 'ends 00:00');
});

test('finishClock names tomorrow when the run crosses midnight', () => {
  assert.equal(core.finishClock(1200, at(23, 50)), 'ends tomorrow 00:10');
  assert.equal(core.finishClock(60, at(23, 59, 30)), 'ends tomorrow 00:00');
});

test('finishClock never invents a clock from zero, negative or junk', () => {
  for (const bad of [0, -5, null, undefined, NaN, 'abc', Infinity]) {
    assert.equal(core.finishClock(bad, at(12, 0)), '', 'bad seconds: ' + String(bad));
  }
  assert.match(core.finishClock(60, 'nope'), /^ends (tomorrow )?\d\d:\d\d$/, 'bad now falls back to the real clock');
});

test('the run monitor wires the finish clock into running and paused ETA text', () => {
  assert.ok(ui.includes("const clock = C.finishClock(seconds, nowMs());"), 'running ETA uses finishClock');
  assert.ok(ui.includes("' left' + (clock ? ' · ' + clock : '')"), 'running ETA appends the clock');
  assert.ok(ui.includes("const clock = seconds ? C.finishClock(seconds, nowMs()) : '';"), 'paused ETA uses finishClock');
  assert.ok(ui.includes("' to finish' + (clock ? ' · ' + clock : '')"), 'paused ETA appends the clock');
});

test('docs, package and built bundle agree on 1.51.0', () => {
  const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
  assert.equal(pkg.version, '1.51.0');
  assert.match(built, /\/\/ @version\s+1\.51\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.51.0';"));
  assert.match(changelog, /^## 1\.50\.0 /m);
  assert.match(readme, /1\.50\.0/);
  assert.ok(built.includes('function finishClock(seconds, nowMs)'));
});
