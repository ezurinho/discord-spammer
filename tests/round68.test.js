'use strict';

// Round 68: match slowmode (one click raises the Legit delay to the checked
// channel slowmode, capped at maxLegitDelay) plus the panel contract.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const shell = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'package.json'), 'utf8'));
const built = fs.readFileSync(path.join(__dirname, '..', 'discord-spammer.user.js'), 'utf8');

test('slowmodeMatch raises a short Legit delay to the slowmode', () => {
  assert.equal(core.slowmodeMatch(10, { legitDelay: 3, paceMode: 'legit' }), 10);
  assert.equal(core.slowmodeMatch('5', { legitDelay: 1 }), 5);
  // Already slow enough, no slowmode or Rage: nothing to change.
  assert.equal(core.slowmodeMatch(10, { legitDelay: 10 }), 0);
  assert.equal(core.slowmodeMatch(10, { legitDelay: 12 }), 0);
  assert.equal(core.slowmodeMatch(0, { legitDelay: 3 }), 0);
  assert.equal(core.slowmodeMatch(10, { legitDelay: 3, paceMode: 'rage' }), 0);
  assert.equal(core.slowmodeMatch(null, { legitDelay: 3 }), 0);
  // Long slowmode is capped at the input max; at the cap there is no change.
  assert.equal(core.LIMITS.maxLegitDelay, 3600);
  assert.equal(core.slowmodeMatch(21600, { legitDelay: 3 }), 3600);
  assert.equal(core.slowmodeMatch(21600, { legitDelay: 3600 }), 0);
  // Non-numeric slowmode is treated as off.
  assert.equal(core.slowmodeMatch('bad', { legitDelay: 3 }), 0);
});

test('the panel shows and wires match slowmode in timing', () => {
  assert.ok(shell.includes('id="slowmodeMatch"'));
  assert.ok(shell.includes('<button data-act="matchSlowmode" type="button">match slowmode</button>'));
  assert.ok(shell.includes('.slowmode-match[hidden] { display: none; }'));
  assert.ok(shell.includes('@media (prefers-reduced-motion: reduce) { .slowmode-match button { transition: none; } }'));
  assert.ok(ui.includes('function paintSlowmodeMatch() {'));
  assert.ok(ui.includes('function matchSlowmode() {'));
  assert.ok(ui.includes('C.slowmodeMatch(slow, config)'));
  assert.ok(ui.includes("shell.querySelector('[data-act=\"matchSlowmode\"]')"));
  assert.ok(ui.includes("setNotice(capped"));
  assert.ok(ui.includes("'Legit delay raised to ' + target + ' s to match the slowmode.'"));
  assert.ok(ui.includes('slowmodeMatch: $(\'#slowmodeMatch\'),'));
});

test('docs, package and built bundle agree on 1.12.0', () => {
  assert.equal(pkg.version, '1.12.0');
  assert.match(built, /\/\/ @version\s+1\.12\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.12.0';"));
  const readme = fs.readFileSync(path.join(__dirname, '..', 'README.md'), 'utf8');
  assert.ok(readme.includes('Match slowmode'));
  const changelog = fs.readFileSync(path.join(__dirname, '..', 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.11\.0\b/m);
  const round = fs.readFileSync(path.join(__dirname, '..', 'docs', 'ROUND68.md'), 'utf8');
  assert.ok(round.includes('Match slowmode'));
});
