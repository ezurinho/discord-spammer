'use strict';

// Round 78: dry-run preview. COMPOSE shows each queue line as it really
// renders (built-in tokens, spintax, custom variables, the first channel of
// the rotation) and flags a line that renders empty or over Discord's 2000
// character limit. One click drops those lines. No new storage key, API call
// or token read: the preview reads the composer and the saved channel field.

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

const fixed = () => 0;

test('renderPreview fills tokens, spintax and variables the way a send does', () => {
  // With no random source the preview uses Math.random for spintax, so test
  // the fixed text first and the random choice separately below.
  const preview = core.renderPreview(['hi {{name}} #{n} {channel}', 'plain'], {
    variables: 'name=ana',
    channel: '#general',
    channelId: '123456789012345678',
    now: new Date(2026, 11, 17, 9, 5, 7),
  }, { passes: 1, now: () => 0 });
  assert.equal(preview.items.length, 2);
  assert.equal(preview.items[0].text, 'hi ana #1 #general');
  assert.equal(preview.items[0].lineIndex, 0);
  assert.equal(preview.items[0].blank, false);
  assert.equal(preview.items[1].text, 'plain');
  assert.equal(preview.empty, 0);
  assert.equal(preview.checked, 2);
  assert.equal(preview.total, 2);
  assert.equal(preview.truncated, false);
  assert.equal(preview.label, '2 of 2 sends checked');
});

test('renderPreview picks a spintax choice, never the raw braces', () => {
  const preview = core.renderPreview(['{a|b}'], {}, { now: () => 0 });
  assert.ok(['a', 'b'].includes(preview.items[0].text), 'spintax resolves: ' + preview.items[0].text);
  const pick = core.renderPreview(['{pick:red|blue}'], {}, { now: () => 0 });
  assert.ok(['red', 'blue'].includes(pick.items[0].text), 'pick resolves: ' + pick.items[0].text);
  const unknown = core.renderPreview(['{notatoken}'], {}, { now: () => 0 });
  assert.equal(unknown.items[0].text, '{notatoken}', 'an unknown brace token stays literal');
});

test('renderPreview keeps the next-up preview and the send on the same text', () => {
  const messages = ['{{msg}} #{n}', 'second'];
  const context = { variables: 'msg=hi {{name}} from {channel}\nname=ana', channel: '#g', channelId: '1' };
  const preview = core.renderPreview(messages, context, { now: () => 0 });
  // The next-up preview renders index 0 with the same context.
  const nextShown = core.renderMessage(messages[0], { index: 0, total: 2, cycle: 0, ...context });
  assert.equal(preview.items[0].text, nextShown);
  const sent = core.renderMessage(messages[0], { index: 0, total: 2, cycle: 0, channel: '#g', channelId: '1', variables: context.variables }, fixed);
  assert.equal(preview.items[0].text, sent);
});

test('renderPreview uses one channel for the whole rotation like the preview does', () => {
  // Each send goes to a different channel at run time, but the preview and
  // next up fill the first channel. Channel tokens still resolve.
  const preview = core.renderPreview(['to {channel} ({channelid})'], { channel: '#first', channelId: '111' }, { now: () => 0 });
  assert.equal(preview.items[0].text, 'to #first (111)');
  const none = core.renderPreview(['to {channel} ({channelid})'], {}, { now: () => 0 });
  assert.equal(none.items[0].text, 'to {channel} ({channelid})', 'without a channel the tokens stay literal');
});

test('renderPreview flags a line that renders empty and counts every pass', () => {
  // passes: 2 checks both sends of each line and keeps them in pass order.
  const all = core.renderPreview(['{a|b}', 'ok'], {}, { passes: 2, now: () => 0 });
  assert.equal(all.items.length, 4);
  assert.deepEqual(all.items.map((i) => i.lineIndex + ':' + i.pass), ['0:0', '1:0', '0:1', '1:1']);
  assert.equal(all.items[1].text, 'ok');
  assert.equal(all.items[3].text, 'ok');
  assert.ok(['a', 'b'].includes(all.items[0].text));
  assert.ok(['a', 'b'].includes(all.items[2].text));
  assert.equal(all.empty, 0);
  // A blank render is flagged on its line and counted once per blank send.
  const blanks = core.renderPreview(['hi', '   ', '{{x}}'], { variables: 'x=' }, { now: () => 0 });
  assert.equal(blanks.items[1].blank, true);
  assert.equal(blanks.items[2].blank, true);
  assert.equal(blanks.items[2].text, '');
  assert.equal(blanks.empty, 2);
  // A line that renders empty catches it from the first pass alone.
  const one = core.renderPreview(['hi', '   ', '{{x}}'], { variables: 'x=' }, { passes: 1, now: () => 0 });
  assert.equal(one.empty, 2);
  // Mass mentions inside a variable are neutralised before the blank check:
  // the text is '@ everyone', which is not blank and not a mention.
  const mention = core.renderPreview(['{{x}}'], { variables: 'x=@everyone' }, { now: () => 0 });
  assert.equal(mention.items[0].text, '@ everyone');
  assert.equal(mention.items[0].blank, false);
  // rendersEmpty agrees with the same rule the run loop uses.
  assert.equal(core.rendersEmpty('   ', {}), true);
  assert.equal(core.rendersEmpty('hello', {}), false);
  assert.equal(core.rendersEmpty('@everyone', {}), false, 'a defused mention is still text');
  assert.equal(core.rendersEmpty('hi {{name}}', { variables: 'name=ana' }), false);
});

test('renderPreview flags a line that renders over the 2000-character limit', () => {
  const long = 'long=' + 'x'.repeat(200);
  const messages = ['{{long}} {{long}} {{long}} {{long}}', 'short'];
  const preview = core.renderPreview(messages, { variables: long }, { now: () => 0 });
  // 200-char values (the cap): 4 x 200 plus three spaces = 803 in one pass.
  assert.equal(preview.items[0].text.length, 803);
  assert.equal(preview.items[1].text, 'short');
  assert.deepEqual(core.previewFixes(preview).fixes, [], 'under the limit is not flagged');
  // A template under the limit that fills past it: 11 copies of a 200-char value.
  const big = Array.from({ length: 11 }, () => '{{a}}').join(' ');
  const grown = core.renderPreview([big], { variables: 'a=' + 'y'.repeat(200) }, { now: () => 0 });
  // 11 tokens of 200 characters plus 10 spaces is unchanged by spintax:
  // each token has no pipe, so it stays whole; the length is 2210.
  assert.equal(grown.items[0].text.length, 2210);
  const fixes = core.previewFixes(grown);
  assert.deepEqual(fixes.fixes.map((f) => f.id), ['longer']);
  assert.equal(fixes.longLines, 1);
  // A raw line that is already over the limit stays over after rendering.
  assert.equal(core.previewFixes(core.renderPreview(['x'.repeat(2001)], {}, { now: () => 0 })).longLines, 1);
  // The spintax group above is under the limit: the chosen part is 1990 chars
  // or 1 char, so it is not flagged unless the choice itself is too long.
  const raw = core.renderPreview(['{' + 'a'.repeat(1990) + '|b}'], {}, { now: () => 0 });
  assert.ok([1, 1990].includes(raw.items[0].text.length));
  assert.equal(core.previewFixes(raw).longLines, 0);
});

test('renderPreview stops at the cap and reports an honest partial', () => {
  const many = Array.from({ length: 30 }, (_, i) => 'line ' + i);
  const capped = core.renderPreview(many, {}, { passes: 50, cap: 20, now: () => 0 });
  assert.equal(capped.items.length, 20);
  assert.equal(capped.total, 1500);
  assert.equal(capped.truncated, true);
  assert.equal(capped.label, '20 of 1500 sends checked');
  // The default cap bounds a long queue repeated many times.
  const lines = Array.from({ length: 50 }, (_, i) => 'line ' + i);
  const huge = core.renderPreview(lines, {}, { passes: 50, now: () => 0 });
  assert.equal(huge.items.length, core.RENDER_PREVIEW_CAP);
  assert.equal(huge.total, 2500);
  assert.equal(huge.truncated, true);
  // A slow clock stops the loop on the time budget.
  let slow = 0;
  const timed = core.renderPreview(many, {}, { passes: 50, now: () => (slow += 100) });
  assert.ok(timed.items.length < core.RENDER_PREVIEW_CAP);
  assert.equal(timed.truncated, true);
});

test('renderPreview survives junk input and keeps the first pass order', () => {
  assert.deepEqual(core.renderPreview([], {}).items, []);
  assert.deepEqual(core.renderPreview(null, null).items, []);
  assert.deepEqual(core.LIMITS.maxLength, 2000);
  const order = core.renderPreview(['one', 'two'], {}, { passes: 2, now: () => 0 });
  assert.deepEqual(order.items.map((item) => item.lineIndex + ':' + item.pass), ['0:0', '1:0', '0:1', '1:1']);
  // Cycle lands in {cycle}: pass 2 is cycle 1 when the token is used.
  const cycles = core.renderPreview(['c{cycle}'], {}, { passes: 2, now: () => 0 });
  assert.deepEqual(cycles.items.map((item) => item.text), ['c1', 'c2']);
});

test('previewFixes names only the fixes that can change something right now', () => {
  const preview = core.renderPreview(['hi', '   ', 'ok'], {}, { now: () => 0 });
  const fixes = core.previewFixes(preview);
  assert.deepEqual(fixes.fixes, [{ id: 'empty', label: 'drop empty · 1', lines: 1 }]);
  assert.equal(fixes.emptyLines, 1);
  assert.equal(fixes.longLines, 0);
  const clean = core.previewFixes(core.renderPreview(['a', 'b'], {}, { now: () => 0 }));
  assert.deepEqual(clean.fixes, []);
  assert.deepEqual(core.previewFixes(null).fixes, []);
});

test('the panel ships the preview box, its tools and the paint wiring', () => {
  assert.equal(pkg.version, '1.23.0');
  assert.match(ui, /const VERSION = '1\.23\.0'/);
  assert.ok(shell.includes('id="previewBox"'));
  assert.ok(shell.includes('id="previewList"'));
  assert.ok(shell.includes('id="previewMeta"'));
  assert.ok(shell.includes('id="previewNote"'));
  assert.ok(shell.includes('data-act="refreshPreview"'));
  assert.ok(shell.includes('data-act="dropEmpty"'));
  assert.ok(shell.includes('data-act="dropRenderedLong"'));
  assert.ok(ui.includes('C.renderPreview'));
  assert.ok(ui.includes('C.previewFixes'));
  assert.ok(ui.includes('function paintPreview()'));
  assert.ok(ui.includes('function dropByPreview(kind)'));
  assert.ok(ui.includes('paintPreview();'));
  assert.equal(/STORE_[A-Z_]+\s*=\s*'ds\.(preview|render)/.test(ui), false, 'no new storage key');
  assert.equal(ui.includes('fetch(') && ui.includes('previewBox) fetch'), false);
  assert.match(built, /@version\s+1\.23\.0/);
  assert.ok(built.includes('id="previewBox"'));
  assert.ok(built.includes('data-act="dropEmpty"'));
  assert.ok(built.includes('renderPreview'));
  assert.ok(built.includes('function paintPreview()'));
});

test('the preview never reads the token', () => {
  const start = ui.indexOf('function computePreview()');
  const end = ui.indexOf('function paintPreflight()', start);
  const body = ui.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.equal(/apiToken|apiState\.token|fetch\(|localStorage|GM_xmlhttpRequest/.test(body), false, 'computePreview and paintPreview are local and token-free');
});

test('docs, package and built bundle agree on 1.23.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes('1.23.0'));
  assert.ok(/dry-run preview/i.test(readme));
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.23\.0 - 2026-12-17$/m);
  const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');
  assert.ok(verify.includes('## 32. Dry-run preview (1.23.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND78.md')));
});
