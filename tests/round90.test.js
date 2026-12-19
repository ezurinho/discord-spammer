'use strict';

// Round 90: rage sends with no limits. Only legit keeps the rate limit wait,
// the 60 s repeat guard (the "STOPPED ... burst" stop), the auto pause, the
// failed-send stop and the per-run cap.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');

test('limitsFor gives rage every bypass and legit every limit', () => {
  const rage = core.limitsFor('rage');
  assert.equal(rage.rage, true);
  assert.equal(rage.rateLimited, false);
  assert.equal(rage.repeatGuard, false);
  assert.equal(rage.autoPause, false);
  assert.equal(rage.failStop, false);
  assert.equal(rage.unlimited, true);
  assert.equal(rage.maxSends, Number.POSITIVE_INFINITY);

  const legit = core.limitsFor('legit');
  assert.equal(legit.rage, false);
  assert.equal(legit.rateLimited, true);
  assert.equal(legit.repeatGuard, true);
  assert.equal(legit.autoPause, true);
  assert.equal(legit.failStop, true);
  assert.equal(legit.maxSends, core.LIMITS.hardCap);
});

test('a missing pace counts as legit', () => {
  assert.equal(core.limitsFor(undefined).rateLimited, true);
  assert.equal(core.limitsFor('').repeatGuard, true);
});

test('snapshotConfig removes the per-run cap in rage only', () => {
  const rage = core.snapshotConfig({ messages: ['a', 'b'], paceMode: 'rage', maxSends: 16, dryRun: false });
  assert.equal(rage.maxSends, Number.POSITIVE_INFINITY);
  const legit = core.snapshotConfig({ messages: ['a', 'b'], paceMode: 'legit', maxSends: 16, dryRun: false });
  assert.equal(legit.maxSends, 16);
});

test('normalizeConfig accepts a run cap above the old rage cap only as the endless ceiling', () => {
  const rage = core.normalizeConfig({ paceMode: 'rage', maxSends: 900 });
  assert.equal(rage.maxSends, 900);
  const legit = core.normalizeConfig({ paceMode: 'legit', maxSends: 900 });
  assert.equal(legit.maxSends, core.LIMITS.hardCap);
});

test('the send loop gates the rate limit, repeat guard, auto pause and fail stop behind limitsFor', () => {
  assert.ok(ui.includes('const limits = C.limitsFor(cfg.paceMode);'));
  assert.ok(ui.includes('limits.repeatGuard && cfg.skipRepeats'));
  assert.ok(ui.includes('limits.autoPause && cfg.autoPauseEvery > 0'));
  assert.ok(ui.includes('limits.failStop && failed >= cfg.failLimit'));
  assert.ok(ui.includes('result.rateLimited && !limits.rateLimited'));
  assert.ok(ui.includes('rage retries at once'));
});

test('rage hint names no limits and no cap', () => {
  assert.ok(ui.includes("'no delay · no limits'"));
  assert.ok(ui.includes("'rage · no cap'"));
});
