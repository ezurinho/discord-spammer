'use strict';

// Round 75: one-click preflight fixes and the paused ETA. Both read the
// saved queue/config and the checked channel data only: no token, no API call.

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

test('preflightFixes names only fixes that change something right now', () => {
  const long = 'x'.repeat(1801);
  const config = core.normalizeConfig({
    messages: ['same', 'same', long, 'keep'],
    legitDelay: 5,
    paceMode: 'legit',
    dryRun: true,
  });
  const report = core.preflight(config, { slowmode: 0 });
  assert.equal(report.duplicates, 1);
  assert.equal(report.long, 1);
  let fixes = core.preflightFixes(config, report, { slowmode: 0 });
  assert.deepEqual(fixes.map((fix) => fix.id), ['dedupe', 'long']);
  assert.deepEqual(fixes.map((fix) => fix.label), ['drop duplicates · 1', 'drop long · 1']);

  const slowReport = core.preflight(config, { slowmode: 10 });
  assert.equal(slowReport.slowShort, true);
  fixes = core.preflightFixes(config, slowReport, { slowmode: 10 });
  assert.deepEqual(fixes.map((fix) => fix.id), ['dedupe', 'long', 'slowmode']);
  assert.equal(fixes[2].label, 'match slowmode · 10s');
  assert.equal(fixes[2].seconds, 10);

  // Rage waits on retry_after, so it gets no slowmode fix.
  const rage = core.normalizeConfig({ messages: ['hello'], paceMode: 'rage', dryRun: true });
  const rageReport = core.preflight(rage, { slowmode: 10 });
  assert.equal(rageReport.slowShort, false);
  assert.deepEqual(core.preflightFixes(rage, rageReport, { slowmode: 10 }), []);

  // Already matching, no slowmode, or an empty report gives nothing.
  const matched = core.normalizeConfig({ messages: ['hello'], legitDelay: 10, dryRun: true });
  assert.deepEqual(core.preflightFixes(matched, core.preflight(matched, { slowmode: 10 }), { slowmode: 10 }), []);
  const clean = core.normalizeConfig({ messages: ['hello'], dryRun: true });
  assert.deepEqual(core.preflightFixes(clean, core.preflight(clean, {}), {}), []);
  assert.deepEqual(core.preflightFixes(null, null, null), []);
});

test('the panel ships the preflight fixes and the paused ETA', () => {
  assert.equal(pkg.version, '1.18.0');
  assert.match(ui, /const VERSION = '1\.18\.0'/);
  assert.match(shell, /id="preflightFixes"/);
  assert.match(ui, /C\.preflightFixes/);
  assert.match(ui, /dataset\.fix = fix\.id/);
  assert.match(ui, /button\.dataset\.fix === 'dedupe'/);
  assert.match(ui, /button\.dataset\.fix === 'long'/);
  assert.match(ui, /button\.dataset\.fix === 'slowmode'/);
  assert.match(ui, /paused · ' \+ left \+ ' left'/);
  assert.match(shell, /\.preflight-fixes button[\s\S]*transition: color 140ms ease-out/);
  assert.match(shell, /prefers-reduced-motion: reduce\)[^\n]*\.preflight-fixes button/);
  assert.match(built, /@version\s+1\.18\.0/);
  assert.match(built, /id="preflightFixes"/);
});

test('docs, package and built bundle agree on 1.18.0', () => {
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.18\.0\b/m);
  const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');
  assert.ok(verify.includes('## 29. Preflight quick fixes and paused ETA (1.18.0)'));
});
