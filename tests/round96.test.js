'use strict';

// Round 96: saved runs as a JSON file (export json next to export csv).
// - historyJson is a pretty array, newest first, same trim/drop rules as the
//   CSV, ISO finished_at, outcome, sent, failed and mode; garbage rows are
//   dropped; the token never appears.
// - The history head has an export json button wired to exportHistoryJson,
//   which downloads discord-spammer-runs.json and logs the export.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const at = (hour, minute) => new Date(2026, 11, 15, hour, minute, 0, 0).getTime();

test('historyJson is a pretty array of the saved runs, newest first', () => {
  assert.equal(core.historyJson([]), '[]\n');
  assert.equal(core.historyJson(null), '[]\n');
  assert.equal(core.historyJson([{}, { at: 0 }, 'nope']), '[]\n');
  const rows = [
    { at: at(10, 5), outcome: 'done', sent: 3, failed: 0, dryRun: false, token: 'secret' },
    { at: at(9, 0), outcome: 'stopped', sent: 1, failed: 2, dryRun: true },
  ];
  const text = core.historyJson(rows);
  assert.ok(text.endsWith('}\n]\n'), 'pretty printed with a trailing newline');
  const parsed = JSON.parse(text);
  assert.equal(parsed.length, 2);
  assert.match(parsed[0].finished_at, /^2026-12-15T/);
  assert.equal(parsed[0].outcome, 'done');
  assert.equal(parsed[0].sent, 3);
  assert.equal(parsed[0].failed, 0);
  assert.equal(parsed[0].mode, 'live');
  assert.equal(parsed[1].mode, 'dry run');
  assert.equal(parsed[1].outcome, 'stopped');
  assert.equal(parsed[1].failed, 2);
  assert.deepEqual(Object.keys(parsed[0]), ['finished_at', 'outcome', 'sent', 'failed', 'mode']);
  assert.equal(text.includes('secret'), false, 'a token in a row never reaches the file');
  // Garbage rows are dropped rather than written as zero dates.
  const dirty = JSON.parse(core.historyJson([{ at: 'nope' }, ...rows]));
  assert.equal(dirty.length, 2);
});

test('the panel has an export json button wired to exportHistoryJson', () => {
  assert.ok(shell.includes('<button data-act="exportHistoryJson" type="button">export json</button>'));
  assert.ok(ui.includes('function exportHistoryJson() {'));
  assert.ok(ui.includes("const exportHistoryJsonButton = shell.querySelector('[data-act=\"exportHistoryJson\"]');"));
  assert.ok(ui.includes('exportHistoryJsonButton.addEventListener(\'click\', exportHistoryJson);'));
  assert.ok(ui.includes("link.download = 'discord-spammer-runs.json';"));
  assert.ok(ui.includes("const text = C.historyJson(rows);"));
  assert.ok(ui.includes("type: 'application/json;charset=utf-8'"));
});
