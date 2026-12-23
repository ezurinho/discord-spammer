'use strict';

// Round 105: queue edit tools and the Discord look preview.
// - replaceMessages / countMatches: plain text find and replace across the
//   queue, fenced blocks kept whole, case option, fail closed on a bad result.
// - markdownBlocks: Discord markdown turned into small blocks and runs for
//   the preview. Data only; the panel builds nodes with textContent.
// - undo for queue edits, the replace row and the look toggle in the panel.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

test('replaceMessages replaces every hit and counts hits and lines', () => {
  const result = core.replaceMessages('Hello ana\nhello bob\nbye', 'hello', 'hi');
  assert.equal(result.text, 'hi ana\nhi bob\nbye');
  assert.equal(result.hits, 2);
  assert.equal(result.lines, 2);
  assert.equal(result.changed, true);
  assert.equal(result.error, undefined);
});

test('replaceMessages ignores case by default and can match case', () => {
  const text = 'Hello hello HELLO';
  assert.equal(core.replaceMessages(text, 'hello', 'hi').text, 'hi hi hi');
  const exact = core.replaceMessages(text, 'hello', 'hi', { caseSensitive: true });
  assert.equal(exact.text, 'Hello hi HELLO');
  assert.equal(exact.hits, 1);
  assert.equal(exact.lines, 1);
});

test('replaceMessages treats the search as plain text, not a pattern', () => {
  const text = 'a.b axb a.b';
  const result = core.replaceMessages(text, 'a.b', '$& ok');
  assert.equal(result.text, '$& ok axb $& ok');
  assert.equal(result.hits, 2);
  assert.equal(core.replaceMessages('price 5 (usd)', '(usd)', 'usd').text, 'price 5 usd');
  assert.equal(core.replaceMessages('x+y', '+', '-').text, 'x-y');
});

test('replaceMessages keeps fenced blocks whole and edits inside them', () => {
  const text = 'one\n```\nhello a\nhello b\n```\ntwo';
  const result = core.replaceMessages(text, 'hello', 'bye');
  assert.equal(result.text, 'one\n```\nbye a\nbye b\n```\ntwo');
  assert.equal(result.hits, 2);
  assert.equal(result.lines, 1);
  assert.equal(core.queueBoard(result.text).count, 3, 'the fenced block stays one row');
});

test('replaceMessages leaves the text alone on an empty find or no match', () => {
  const text = 'alpha\nbeta';
  const empty = core.replaceMessages(text, '', 'x');
  assert.deepEqual(empty, { text, hits: 0, lines: 0, changed: false });
  const none = core.replaceMessages(text, 'zzz', 'x');
  assert.deepEqual(none, { text, hits: 0, lines: 0, changed: false });
  assert.deepEqual(core.replaceMessages(null, 'a', 'b'), { text: '', hits: 0, lines: 0, changed: false });
});

test('replaceMessages refuses a result that breaks the queue rules', () => {
  const text = 'short line';
  const result = core.replaceMessages(text, 'short', 'x'.repeat(2001));
  assert.equal(result.text, text, 'the old text comes back');
  assert.equal(result.changed, false);
  assert.equal(result.hits, 0);
  assert.match(result.error, /longer than 2000/);
});

test('replaceMessages can clear the whole queue', () => {
  const result = core.replaceMessages('only line', 'only line', '');
  assert.equal(result.text, '');
  assert.equal(result.changed, true);
  assert.equal(result.hits, 1);
});

test('countMatches counts hits and lines without changing the text', () => {
  assert.deepEqual(core.countMatches('a b a\nc\nA', 'a'), { hits: 3, lines: 2 });
  assert.deepEqual(core.countMatches('a b a\nc\nA', 'a', { caseSensitive: true }), { hits: 2, lines: 1 });
  assert.deepEqual(core.countMatches('abc', ''), { hits: 0, lines: 0 });
  assert.deepEqual(core.countMatches('abc', 'z'), { hits: 0, lines: 0 });
  assert.deepEqual(core.countMatches('```\na a\n```', 'a'), { hits: 2, lines: 1 });
});

test('markdownBlocks reads the inline styles Discord shows', () => {
  const blocks = core.markdownBlocks('**bold** *it* __under__ ~~gone~~ ||secret|| `code`');
  assert.equal(blocks.length, 1);
  assert.equal(blocks[0].type, 'text');
  const runs = blocks[0].runs.filter((run) => run.styles.length);
  assert.deepEqual(runs.map((run) => [run.text, run.styles]), [
    ['bold', ['bold']],
    ['it', ['italic']],
    ['under', ['underline']],
    ['gone', ['strike']],
    ['secret', ['spoiler']],
    ['code', ['code']],
  ]);
});

test('markdownBlocks nests styles and keeps plain words whole', () => {
  const both = core.markdownBlocks('***bold italic***');
  assert.deepEqual(both[0].runs, [{ text: 'bold italic', styles: ['bold', 'italic'] }]);
  const mixed = core.markdownBlocks('**a *b* c**');
  assert.deepEqual(mixed[0].runs, [
    { text: 'a ', styles: ['bold'] },
    { text: 'b', styles: ['bold', 'italic'] },
    { text: ' c', styles: ['bold'] },
  ]);
  const under = core.markdownBlocks('__**bold**__');
  assert.deepEqual(under[0].runs, [{ text: 'bold', styles: ['underline', 'bold'] }]);
  const snake = core.markdownBlocks('snake_case_name stays');
  assert.deepEqual(snake[0].runs, [{ text: 'snake_case_name stays', styles: [] }]);
  const escaped = core.markdownBlocks('\\*not italic\\*');
  assert.deepEqual(escaped[0].runs, [{ text: '*not italic*', styles: [] }]);
  const open = core.markdownBlocks('**left open');
  assert.deepEqual(open[0].runs, [{ text: '**left open', styles: [] }]);
  const stars = core.markdownBlocks('****');
  assert.deepEqual(stars[0].runs, [{ text: '****', styles: [] }]);
});

test('markdownBlocks reads code blocks, quotes, headings, lists and links', () => {
  const blocks = core.markdownBlocks([
    '```js',
    'const x = 1;',
    '```',
    '> quote one',
    '> quote two',
    '>>> multi',
    'line',
  ].join('\n'));
  assert.deepEqual(blocks[0], { type: 'code', lang: 'js', text: 'const x = 1;' });
  assert.equal(blocks[1].type, 'quote');
  assert.equal(blocks[1].runs[0].text, 'quote one\nquote two');
  assert.equal(blocks[2].type, 'quote');
  assert.equal(blocks[2].runs[0].text, 'multi\nline');

  const more = core.markdownBlocks([
    '# Big',
    '## Mid',
    '### Small',
    '-# note',
    '- item one',
    '2. item two',
    '[site](https://example.com) and https://a.com.',
  ].join('\n'));
  assert.deepEqual(more[0], { type: 'heading', level: 1, runs: [{ text: 'Big', styles: [] }] });
  assert.deepEqual(more[1], { type: 'heading', level: 2, runs: [{ text: 'Mid', styles: [] }] });
  assert.deepEqual(more[2], { type: 'heading', level: 3, runs: [{ text: 'Small', styles: [] }] });
  assert.deepEqual(more[3], { type: 'subtext', runs: [{ text: 'note', styles: [] }] });
  assert.deepEqual(more[4], { type: 'list', marker: '\u2022', runs: [{ text: 'item one', styles: [] }] });
  assert.deepEqual(more[5], { type: 'list', marker: '2.', runs: [{ text: 'item two', styles: [] }] });
  assert.deepEqual(more[6].runs, [
    { text: 'site', styles: ['link'], url: 'https://example.com' },
    { text: ' and ', styles: [] },
    { text: 'https://a.com', styles: ['link'], url: 'https://a.com' },
    { text: '.', styles: [] },
  ]);
});

test('markdownBlocks keeps an unclosed fence as code and handles junk', () => {
  assert.deepEqual(core.markdownBlocks('```\nunclosed\ncode'), [
    { type: 'code', lang: '', text: 'unclosed\ncode' },
  ]);
  assert.deepEqual(core.markdownBlocks(''), []);
  assert.deepEqual(core.markdownBlocks(null), []);
  const blank = core.markdownBlocks('a\n\nb');
  assert.equal(blank.length, 1);
  assert.equal(blank[0].runs[0].text, 'a\n\nb');
});

test('formatPreview is a saved config flag, off by default', () => {
  assert.equal(core.normalizeConfig({}).formatPreview, false);
  assert.equal(core.normalizeConfig({ formatPreview: true }).formatPreview, true);
  assert.equal(core.normalizeConfig({ formatPreview: 'yes' }).formatPreview, false);
  assert.equal(core.snapshotConfig({ formatPreview: true }).formatPreview, true);
});

test('the panel ships the replace row, undo and the Discord look', () => {
  assert.ok(shell.includes('id="replaceBox"'));
  assert.ok(shell.includes('id="replaceFind"'));
  assert.ok(shell.includes('id="replaceWith"'));
  assert.ok(shell.includes('id="replaceHint"'));
  assert.ok(shell.includes('data-act="toggleReplace"'));
  assert.ok(shell.includes('data-act="replaceAll"'));
  assert.ok(shell.includes('data-act="replaceCase"'));
  assert.ok(shell.includes('data-act="closeReplace"'));
  assert.ok(shell.includes('data-act="undoQueue"'));
  assert.ok(shell.includes('data-act="formatPreview"'));
  assert.ok(shell.includes('.queue-replace {'));
  assert.ok(shell.includes('.queue-replace[hidden] { display: none; }'));
  assert.ok(shell.includes('.render-row[data-format="discord"] .r-text'));
  assert.ok(shell.includes('.md-sp:hover'));
  assert.ok(ui.includes('function replaceAllInQueue() {'));
  assert.ok(ui.includes('function undoQueue() {'));
  assert.ok(ui.includes('function pushQueueUndo(label) {'));
  assert.ok(ui.includes('function writeQueueText(text) {'));
  assert.ok(ui.includes('function paintMarkdown(node, text) {'));
  assert.ok(ui.includes('function toggleFormatPreview() {'));
  assert.ok(ui.includes('C.replaceMessages(field(\'messages\').value, find, withText, { caseSensitive: replaceCaseSensitive })'));
  assert.ok(ui.includes("setNotice('Replaced ' + result.hits + ' in ' + result.lines + ' line'"));
  assert.ok(ui.includes("setNotice('Undid ' + entry.label + '.');"));
  assert.ok(ui.includes("if (input.id === 'messages' && !queueEditFromPanel) clearQueueUndo();"));
  assert.ok(ui.includes("li.dataset.format = look ? 'discord' : 'plain';"));
  assert.ok(ui.includes("else if (look) paintMarkdown(text, row.text);"));
  assert.ok(ui.includes("else if (button.dataset.act === 'formatPreview') toggleFormatPreview();"));
  assert.ok(ui.includes("config.formatPreview = !config.formatPreview;"));
  assert.equal(/STORE_[A-Z_]+\s*=\s*'ds\.(replace|undo|format)/.test(ui), false, 'no new storage key');
});

test('the replace and preview code never reads the token or the network', () => {
  const start = ui.indexOf('function updateReplaceHint()');
  const end = ui.indexOf('function removeQueueRow(at)', start);
  assert.ok(start > 0 && end > start);
  const body = ui.slice(start, end);
  assert.equal(/apiToken|apiState\.token|fetch\(|localStorage|GM_xmlhttpRequest/.test(body), false);
  const previewStart = ui.indexOf('function paintPreview()');
  const previewEnd = ui.indexOf('function dropByPreview', previewStart);
  assert.ok(previewStart > 0 && previewEnd > previewStart);
  const previewBody = ui.slice(previewStart, previewEnd);
  assert.equal(/apiToken|apiState\.token|fetch\(|GM_xmlhttpRequest/.test(previewBody), false);
});

test('the built userscript carries the same pass', () => {
  for (const pin of [
    'id="replaceBox"',
    'data-act="toggleReplace"',
    'data-act="undoQueue"',
    'data-act="formatPreview"',
    'function replaceAllInQueue()',
    'function undoQueue()',
    'function paintMarkdown(node, text)',
    'markdownBlocks',
    'replaceMessages',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});

test('docs, package and built bundle agree on 1.51.0', () => {
  assert.equal(pkg.version, '1.51.0');
  assert.match(built, /\/\/ @version\s+1\.51\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.51.0';"));
  assert.ok(readme.includes('find & replace'));
  assert.ok(readme.includes('discord look'));
  assert.match(changelog, /^## 1\.50\.0 - 2026-12-22$/m);
  assert.ok(verify.includes('## 59. Queue edit tools and Discord look (1.47.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND105.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.47.0.md')));
});
