'use strict';

// Round 106: quality fixes for the 10/10 pass.
// - normalizeConfig keeps an explicit empty messages list, so a cleared queue
//   stays empty after a reload. A missing or broken list still falls back to
//   the demo messages.
// - startDelay moves the run to RUNNING before the hold check.
// - saveDraftFromQueue catches a bad queue and shows the real error.
// - checkChannel and recent channels store the name for the {channel} token.
// - paintPreview and paintPreflight cache their last render.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

test('normalizeConfig keeps an explicit empty messages list', () => {
  assert.deepEqual(core.normalizeConfig({ messages: [] }).messages, []);
  assert.deepEqual(core.normalizeConfig({ messages: '' }).messages, []);
  assert.deepEqual(core.normalizeConfig({ messages: ['   ', ''] }).messages, []);
});

test('normalizeConfig still falls back to the demo messages on a missing or broken list', () => {
  assert.deepEqual(core.normalizeConfig({}).messages, core.DEFAULTS.messages);
  assert.deepEqual(core.normalizeConfig({ messages: ['x'.repeat(2001)] }).messages, core.DEFAULTS.messages);
  const many = Array.from({ length: 51 }, (_, i) => 'line ' + i);
  assert.deepEqual(core.normalizeConfig({ messages: many }).messages, core.DEFAULTS.messages);
});

test('normalizeConfig keeps an active template even when the free text is empty', () => {
  const templates = [{ name: 'GREET', lines: ['hi', 'hello'] }];
  const cfg = core.normalizeConfig({ messages: [], templates, template: 'GREET' });
  assert.deepEqual(cfg.messages, ['hi', 'hello']);
});

test('buildQueue with an empty list returns no items', () => {
  assert.deepEqual(core.buildQueue({ messages: [], repeat: 1, maxSends: 10 }), []);
  assert.deepEqual(core.buildQueue({ messages: [], repeat: 0, maxSends: 10 }), []);
});

test('commitForm saves an empty queue but keeps the last good queue on broken text', () => {
  const start = ui.indexOf('function commitForm() {');
  const end = ui.indexOf('function summary()', start);
  assert.ok(start > 0 && end > start);
  const body = ui.slice(start, end);
  assert.ok(body.includes("const area = field('messages');"));
  assert.ok(body.includes("if (!next.messages.length && area && area.value.trim()) {"));
  assert.ok(body.includes('next.messages = config.messages;'));
});

test('startDelay moves the run to RUNNING before the hold check', () => {
  const start = ui.indexOf('if (cfg.startDelay) {');
  const end = ui.indexOf('if (id !== token) return;', start);
  assert.ok(start > 0 && end > start);
  const block = ui.slice(start, end);
  const move = block.indexOf("if (state === 'waiting') setState('running');");
  const hold = block.indexOf('if (!(await holdUntilRunning(id))) return;');
  assert.ok(move > 0, 'the wait moves STARTING to RUNNING');
  assert.ok(hold > move, 'the move runs before the hold check');
});

test('saveDraftFromQueue catches a bad queue and shows the real error', () => {
  const start = ui.indexOf('function saveDraftFromQueue() {');
  const end = ui.indexOf('function deleteTemplateFromQueue()', start);
  assert.ok(start > 0 && end > start);
  const body = ui.slice(start, end);
  assert.ok(body.includes('try {'));
  assert.ok(body.includes('C.parseMessages(text);'));
  assert.ok(body.includes("setNotice(error && error.message ? error.message : 'The queue is not valid.', 'bad');"));
  assert.equal(body.includes('A draft holds up to 50 lines.'), false, 'the dead branch is gone');
});

test('checkChannel and recent channels store the name for the channel tokens', () => {
  assert.ok(ui.includes('targetInfo[info.id] = info;'));
  assert.ok(ui.includes('if (apiChannel) targetInfo[row.id] = apiChannel;'));
  assert.ok(ui.includes('function firstChannel() {'));
  assert.ok(ui.includes('channel: firstLabel,'));
});

test('paintPreview and paintPreflight cache their last render', () => {
  assert.ok(ui.includes('function previewKey() {'));
  assert.ok(ui.includes('if (refs.previewBox.dataset.previewKey === key) return;'));
  assert.ok(ui.includes('refs.previewBox.dataset.previewKey = key;'));
  assert.ok(ui.includes('function refreshPreview() {'));
  assert.ok(ui.includes('delete refs.previewBox.dataset.previewKey;'));
  assert.ok(ui.includes('if (refs.preflightCard.dataset.preflightKey === key) return;'));
  assert.ok(ui.includes('refs.preflightCard.dataset.preflightKey = key;'));
  assert.ok(ui.includes('refreshPreview();'));
});

test('the preview cache and refresh stay local and token-free', () => {
  const start = ui.indexOf('function previewKey() {');
  const end = ui.indexOf('function dropByPreview', start);
  assert.ok(start > 0 && end > start);
  const body = ui.slice(start, end);
  assert.equal(/apiToken|apiState\.token|fetch\(|localStorage|GM_xmlhttpRequest/.test(body), false);
});

test('runViaApi is set after the queue builds from the frozen config', () => {
  const start = ui.indexOf('try {\n      built = C.buildQueue(frozen);');
  const end = ui.indexOf('runKey = API.runKeyFor', start);
  assert.ok(start > 0 && end > start);
  assert.ok(ui.slice(start, end).includes('runViaApi = true;'));
});

test('the built bundle carries the fixes', () => {
  for (const pin of [
    'function previewKey()',
    'function refreshPreview()',
    "if (state === 'waiting') setState('running');",
    'targetInfo[info.id] = info;',
    'refs.preflightCard.dataset.preflightKey = key;',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});

test('docs, package and built bundle agree on 1.50.0', () => {
  assert.equal(pkg.version, '1.50.0');
  assert.match(built, /\/\/ @version\s+1\.50\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.50.0';"));
  assert.ok(readme.includes('Release 1.49.0 adds **safe retries**'));
  assert.ok(readme.includes('clear queue'));
  assert.match(changelog, /^## 1\.50\.0 - 2026-12-22$/m);
  assert.ok(verify.includes('## 60. Start delay, clear queue and preview cache (1.48.0)'));
  assert.equal(pkg.scripts['test:round106'], 'node tools/round106-check.js');
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND106.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.48.0.md')));
});
