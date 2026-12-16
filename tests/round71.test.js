'use strict';

// Round 71: the runway/ETA maths now subtracts the send window (a send that
// would land outside the window holds for the next opening), pins the exact
// per-message spacing (start delay, mean typing pause, breaks), and adds the
// legit delay jitter.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');

const at = (hour, minute, second = 0) => new Date(2026, 11, 15, hour, minute, second, 0).getTime();
const quick = { typing: false, breakEvery: 0, startDelay: 0 };

test('the schedule pins the exact per-message spacing', () => {
  // The first send goes out at the start delay (no typing pause before it),
  // then each gap pays the delay plus the mean typing pause.
  const typed = core.sendSchedule({ legitDelay: 10, typing: true, typeMin: 1000, typeMax: 1000, breakEvery: 0 }, 4, at(10, 0));
  assert.deepEqual(typed.ticks.map((tick) => tick.at), [0, 11, 22, 33]);
  assert.equal(typed.totalSeconds, 33);
  const delayed = core.sendSchedule({ ...quick, legitDelay: 10, startDelay: 25 }, 2, at(10, 0));
  assert.deepEqual(delayed.ticks.map((tick) => tick.at), [25, 35]);
  assert.equal(delayed.totalSeconds, 35);
  // Render runway: breaks still land after every Nth send.
  const broken = core.runwayPlan({ legitDelay: 10, typing: false, breakEvery: 2, breakFor: 30 }, 6, at(10, 0));
  assert.deepEqual(broken.ticks.map((tick) => tick.at), [0, 10, 50, 60, 100, 110]);
  assert.equal(broken.totalSeconds, 110);
});

test('a send that would land outside the window holds for the next opening', () => {
  const windowed = { ...quick, legitDelay: 10, windowFrom: '09:00', windowTo: '18:00' };
  // 10:00 inside the window: no hold, the plan is the plain spacing.
  const inside = core.sendSchedule(windowed, 5, at(10, 0));
  assert.deepEqual(inside.ticks.map((tick) => tick.at), [0, 10, 20, 30, 40]);
  assert.equal(inside.heldSeconds, 0);
  assert.equal(inside.totalSeconds, 40);
  // 09:59:50 with a close at 10:00: the second send lands exactly on the
  // close, which is outside, so it waits for tomorrow 09:00 (82800 s) and the
  // rest of the queue follows.
  const crossing = core.sendSchedule({ ...quick, legitDelay: 10, windowFrom: '09:00', windowTo: '10:00' }, 5, at(9, 59, 50));
  assert.deepEqual(crossing.ticks.map((tick) => tick.at), [0, 82810, 82820, 82830, 82840]);
  assert.equal(crossing.ticks[1].heldBefore, 82800);
  assert.equal(crossing.heldSeconds, 82800);
  assert.equal(crossing.totalSeconds, 82840);
  // 20:00 outside: the first send itself waits for tomorrow 09:00 (13 h).
  const outside = core.sendSchedule(windowed, 3, at(20, 0));
  assert.deepEqual(outside.ticks.map((tick) => tick.at), [46800, 46810, 46820]);
  assert.equal(outside.heldSeconds, 46800);
  assert.equal(outside.totalSeconds, 46820);
});

test('the window wraps midnight and Rage holds the whole queue', () => {
  // 22:00 to 06:00: a send at exactly 06:00 is outside, so the queue waits
  // for the same evening's 22:00 opening (16 h 10 s from 05:59:50).
  const overnight = core.sendSchedule({ ...quick, legitDelay: 10, windowFrom: '22:00', windowTo: '06:00' }, 3, at(5, 59, 50));
  assert.deepEqual(overnight.ticks.map((tick) => tick.at), [0, 57610, 57620]);
  assert.equal(overnight.heldSeconds, 57600);
  assert.equal(overnight.totalSeconds, 57620);
  // Rage has no gap, so five sends share one instant; outside the window the
  // whole burst holds together.
  const rage = { ...quick, paceMode: 'rage', windowFrom: '09:00', windowTo: '18:00' };
  const burst = core.sendSchedule(rage, 5, at(18, 0));
  assert.deepEqual(burst.ticks.map((tick) => tick.at), [54000, 54000, 54000, 54000, 54000]);
  assert.equal(burst.totalSeconds, 54000);
});

test('estimateSeconds and the runway share one schedule', () => {
  const cases = [
    { ...quick, legitDelay: 10, windowFrom: '09:00', windowTo: '10:00' },
    { ...quick, legitDelay: 10, windowFrom: '09:00', windowTo: '18:00' },
    { legitDelay: 3, typing: true, typeMin: 450, typeMax: 1300, breakEvery: 4, breakFor: 30 },
    { ...quick, paceMode: 'rage' },
  ];
  const times = [at(9, 59, 50), at(20, 0), at(10, 0)];
  for (const cfg of cases) {
    for (const now of times) {
      const plan = core.runwayPlan(cfg, 6, now);
      const est = core.estimateSeconds(cfg, 6, now);
      assert.equal(est, plan.totalSeconds, JSON.stringify(cfg) + ' at ' + now);
      assert.equal(est, core.sendSchedule(cfg, 6, now).totalSeconds);
    }
  }
  // The start delay belongs to the plan from now, not to the remaining time
  // of a run that has already started.
  const delayed = { ...quick, legitDelay: 10, startDelay: 25 };
  assert.equal(core.estimateSeconds(delayed, 2, at(10, 0)), 35);
  assert.equal(core.estimateSeconds(delayed, 2, at(10, 0), { start: false }), 10);
  // A gap already ticking toward the next send is added on top.
  assert.equal(core.estimateSeconds({ ...quick, legitDelay: 10 }, 3, at(10, 0), { start: false, delayMs: 7000 }), 27);
});

test('the runway names the hold, the finish time and the plain spacing', () => {
  const held = core.runwayPlan({ ...quick, legitDelay: 10, windowFrom: '09:00', windowTo: '18:00' }, 3, at(20, 0));
  assert.equal(held.heldSeconds, 46800);
  assert.equal(held.finishText, 'tomorrow 09:00');
  assert.match(held.label, /^3 sends · ~13h 00m · hold 13h 00m$/);
  assert.match(held.detail, /held 13h 00m outside the window/);
  assert.match(held.detail, /Ends ~tomorrow 09:00\./);
  // No window: the finish clock is still named and nothing is held.
  const plain = core.runwayPlan({ ...quick, legitDelay: 10 }, 3, at(10, 0));
  assert.equal(plain.heldSeconds, 0);
  assert.equal(plain.finishText, '10:00');
  assert.match(plain.detail, /Ends ~10:00\./);
  assert.equal(plain.label, '3 sends · ~20s');
  // Two night jumps land on a date two days out.
  const far = core.runwayPlan({ ...quick, legitDelay: 3600, windowFrom: '09:00', windowTo: '10:00' }, 3, at(9, 0));
  assert.equal(far.ticks[1].at, 86400);
  assert.equal(far.finishText, '12-17 09:00');
});

test('preflight subtracts the send window from the duration and warns on a crossing', () => {
  const crossing = core.preflight({
    messages: ['a', 'b', 'c', 'd', 'e'],
    legitDelay: 10,
    typing: false,
    breakEvery: 0,
    windowFrom: '09:00',
    windowTo: '10:00',
  }, { now: at(9, 59, 50) });
  assert.equal(crossing.state, 'check');
  assert.ok(crossing.notes.some((note) => note === 'run holds 23h 00m outside the window'));
  assert.match(crossing.detail, /~23h 00m/);
  assert.equal(crossing.seconds, 82840);
  // Outside the window the old note stays and no second note is added.
  const evening = core.preflight({
    messages: ['hello'],
    legitDelay: 10,
    typing: false,
    windowFrom: '09:00',
    windowTo: '18:00',
  }, { now: at(20, 0) });
  assert.equal(evening.notes.length, 1);
  assert.match(evening.notes[0], /^held outside the window until 09:00$/);
});

test('legit jitter spreads the delay around its mean and never below 1 s', () => {
  assert.equal(core.DEFAULTS.jitter, 0);
  assert.equal(core.normalizeConfig({}).jitter, 0);
  assert.equal(core.normalizeConfig({ jitter: 10 }).jitter, 10);
  assert.equal(core.normalizeConfig({ jitter: 99 }).jitter, 50);
  assert.equal(core.normalizeConfig({ jitter: -5 }).jitter, 0);
  assert.equal(core.normalizeConfig({ jitter: 'nope' }).jitter, 0);
  const cfg = { legitDelay: 10, jitter: 20, typing: false, breakEvery: 0 };
  assert.equal(core.nextGap(cfg, 1, () => 0), 8000);
  assert.equal(core.nextGap(cfg, 1, () => 0.5), 10000);
  assert.equal(core.nextGap(cfg, 1, () => 1), 12000);
  // Floor: half of a 1 s delay would be 0.5 s, clamped back to 1 s.
  assert.equal(core.nextGap({ ...cfg, legitDelay: 1, jitter: 50 }, 1, () => 0), 1000);
  // Jitter off (the default) keeps the old fixed gap and the same random use.
  assert.equal(core.nextGap({ legitDelay: 5, jitter: 0, typing: false, breakEvery: 0 }, 1, () => 0), 5000);
  // The plan and the ETA use the base delay (the mean), not the spread.
  assert.equal(core.estimateSeconds({ legitDelay: 10, jitter: 50, typing: false, breakEvery: 0 }, 3, at(10, 0)), 20);
  const plan = core.runwayPlan({ legitDelay: 10, jitter: 50, typing: false, breakEvery: 0 }, 3, at(10, 0));
  assert.match(plan.detail, /±50%/);
});

test('the panel wires the window-aware ETA, the minute repaint and the jitter field', () => {
  assert.ok(shell.includes('id="jitter" type="number" min="0" max="50" step="1"'));
  assert.ok(ui.includes("jitter: field('jitter').value,"));
  assert.ok(ui.includes("field('jitter').value = String(config.jitter);"));
  assert.ok(ui.includes('C.runwayPlan(config, total, nowMs())'));
  assert.ok(ui.includes('C.estimateSeconds(config, left, nowMs(), { start: false, delayMs: waitMs })'));
  assert.ok(ui.includes('const planned = C.estimateSeconds(config, countQueue(), nowMs());'));
  // The window is checked again after the gap, so no send lands outside it.
  assert.ok((ui.match(/await holdWindow\(\)/g) || []).length >= 2);
  assert.ok(ui.includes('if (minute !== lastMinute) {'));
  assert.ok(ui.includes('paintPreflight();'));
  assert.ok(ui.includes("config.paceMode === 'rage'") && ui.includes("'s delay' + (config.jitter ? ' ±' + config.jitter + '%' : '')"));
  assert.ok(core.sendSchedule && core.clockText && core.jitterDelay);
});

test('docs, package and built bundle agree on 1.15.0', () => {
  assert.equal(pkg.version, '1.15.0');
  assert.match(built, /\/\/ @version\s+1\.15\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.15.0';"));
  assert.ok(pkg.scripts['test:round71'] === 'node tools/round71-check.js');
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.15\.0\b/m);
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes('LEGIT JITTER') || readme.includes('Legit jitter'));
  const round = fs.readFileSync(path.join(__dirname, '..', 'docs', 'ROUND71.md'), 'utf8');
  assert.ok(round.includes('send window'));
  const verify = fs.readFileSync(path.join(__dirname, '..', 'docs', 'VERIFY.md'), 'utf8');
  assert.ok(verify.includes('## 25.'));
});
