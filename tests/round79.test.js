'use strict';

// Round 79: queue stats. One pure summary of the composer lines in the
// DRY-RUN PREVIEW card: lines, unique, repeated, empty, token/spintax/variable
// lines, average and longest rendered length. No storage key, API call or
// token read.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

test('queueStats counts lines, unique, repeated and empty', () => {
  const s = core.queueStats(['a', 'a', '  ', 'b'], {});
  assert.equal(s.lines, 4);
  assert.equal(s.unique, 2);
  assert.equal(s.duplicate, 1);
  assert.equal(s.empty, 1);
});

test('queueStats counts token, spintax and variable lines', () => {
  const s = core.queueStats(['hi {{name}}', '{x|y}', '#{n} here', 'plain'], { variables: 'name=ana' });
  assert.equal(s.tokenLines, 1);
  assert.equal(s.spintaxLines, 1);
  assert.equal(s.variableLines, 1);
});

test('queueStats measures the rendered text', () => {
  const s = core.queueStats(['{{name}}'], { variables: 'name=ana' });
  assert.equal(s.longest, 3);
  assert.equal(s.average, 3);
  assert.equal(core.queueStats([], {}).lines, 0);
});

test('statsLine reads as one sentence and is empty for no lines', () => {
  const line = core.statsLine(core.queueStats(['a', 'a', 'b'], {}));
  assert.match(line, /^3 lines · 2 unique · 1 repeated/);
  assert.match(line, /longest 1/);
  assert.equal(core.statsLine(null), 'No lines to summarize.');
});

test('the panel ships the stats line and the paint wiring', () => {
  assert.ok(shell.includes('id="queueStats"'));
  assert.ok(ui.includes('queueStats: $('));
  assert.ok(ui.includes('C.queueStats'));
  assert.ok(ui.includes('C.statsLine'));
  assert.match(built, /@version\s+1\.23\.0/);
  assert.ok(built.includes('id="queueStats"'));
});

test('the stats never read the token', () => {
  const start = ui.indexOf('function paintPreview()');
  const end = ui.indexOf('function dropByPreview', start);
  const body = ui.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.equal(/apiToken|apiState\.token|fetch\(|GM_xmlhttpRequest/.test(body), false, 'paintPreview is local and token-free');
});
