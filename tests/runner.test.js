'use strict';

// Behavioral tests for the real run loop. The panel passes closures into the
// same scheduler; here the clock, the sender and the stop switch are fakes, so
// several infinite laps finish in milliseconds and stop is observed, not
// grepped from the source.

const test = require('node:test');
const assert = require('node:assert/strict');
const runner = require('../src/runner.js');

const RUN_ID = 7;

function harness(options = {}) {
  const queue = options.queue || [
    { text: 'one', cycle: 0, slot: 0 },
    { text: 'two', cycle: 0, slot: 1 },
  ];
  const cfg = {
    infinite: false,
    startDelay: 0,
    minGap: 3,
    maxGap: 3,
    breakEvery: 0,
    breakFor: 0,
    maxSends: 30,
    ...options.cfg,
  };
  const stats = { waits: [], sends: [], logs: [], stops: [], paints: 0, clock: 0 };
  const state = { index: 0, sent: 0, failed: 0, active: true, running: false, paused: false };
  let sendCount = 0;

  const ctx = {
    id: RUN_ID,
    cfg,
    queue,
    index: 0,
    sent: 0,
    failed: 0,
    isActive: (id) => state.active && id === RUN_ID,
    isRunning: () => state.running,
    isPaused: () => state.paused,
    async wait(ms) {
      stats.waits.push({ ms, index: state.index, sent: state.sent });
      stats.clock += ms;
      if (options.onWait && options.onWait(stats, state)) return false;
      return state.active;
    },
    async sleep() {},
    nextGap: () => 1000,
    sameChannel: () => options.sameChannel !== false,
    direct: () => options.direct === true,
    stop(reason) {
      stats.stops.push(reason || null);
      state.active = false;
      state.reason = reason || null;
    },
    log(kind, text) {
      stats.logs.push({ kind, text });
    },
    paint() {
      stats.paints += 1;
    },
    eta() {},
    setRunning() {
      state.running = true;
    },
    progress(next) {
      state.index = next.index;
      state.sent = next.sent;
      state.failed = next.failed;
    },
    async sendNext(item, meta) {
      sendCount += 1;
      stats.sends.push({ index: meta.index, text: item.text, at: stats.clock });
      if (options.onSend && options.onSend(sendCount, stats, state)) return { ok: false, error: 'stopped' };
      if (options.send) return options.send(item, meta, sendCount);
      return { ok: true, dry: true, text: item.text };
    },
  };

  return { ctx, stats, state };
}

test('infinite mode runs several laps and keeps the seam delay', async () => {
  const h = harness({
    cfg: { infinite: true },
    // Stop while waiting for send 5. Four sends were counted, so the queue
    // wrapped at least twice and the widening gap at the seam was observed.
    onWait(stats) {
      if (stats.waits.length === 4) {
        stats.waits[stats.waits.length - 1].stopped = true;
        return true;
      }
      return false;
    },
  });
  const result = await runner.run(h.ctx);

  assert.deepEqual(h.stats.sends.map((send) => send.index), [0, 1, 0, 1]);
  // One wait before each send after the first: the wrapped first item waits
  // too, and the next wait stopped the run.
  assert.equal(h.stats.waits.length, 4);
  assert.deepEqual(h.stats.waits.map((wait) => wait.ms), [1000, 1000, 1000, 1000]);
  assert.equal(h.stats.stops.length, 0);
  assert.equal(result.stopped, true);
  assert.equal(h.state.sent, 4);
});

test('stop while waiting ends the run before another send', async () => {
  const h = harness({
    cfg: { infinite: true },
    onWait(stats, state) {
      state.active = false;
      stats.stoppedByUser = true;
      return true;
    },
  });
  await runner.run(h.ctx);

  assert.equal(h.stats.sends.length, 1);
  assert.equal(h.stats.waits.length, 1);
  assert.equal(h.stats.stops.length, 0, 'the user stop already owns the token');
  assert.equal(h.state.sent, 1);
});

test('three failed sends stop the run with the failure reason', async () => {
  const h = harness({
    cfg: { infinite: true },
    send: () => ({ ok: false, error: 'network down' }),
  });
  await runner.run(h.ctx);

  assert.equal(h.stats.sends.length, 3);
  assert.deepEqual(h.stats.stops, ['Stopped after 3 failed sends.']);
  assert.equal(h.state.failed, 3);
  assert.equal(h.state.sent, 0);
  assert.equal(h.stats.logs.filter((entry) => entry.kind === 'err').length, 3);
});

test('a finite run still stops at maxSends', async () => {
  const h = harness({
    cfg: { infinite: false, maxSends: 3 },
    queue: Array.from({ length: 10 }, (_, index) => ({ text: 'm' + index, cycle: 0, slot: index })),
  });
  await runner.run(h.ctx);

  assert.equal(h.stats.sends.length, 3);
  assert.deepEqual(h.stats.stops, ['Run limit reached.']);
  assert.equal(h.state.sent, 3);
});

test('a channel change stops before the next send', async () => {
  const h = harness({
    cfg: { infinite: true },
    sameChannel: false,
  });
  await runner.run(h.ctx);

  assert.equal(h.stats.sends.length, 0);
  assert.deepEqual(h.stats.stops, ['Channel changed. Run stopped.']);
});
