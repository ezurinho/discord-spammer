'use strict';

// Round 86: message templates, scheduled start line and the update check that
// reads the GitHub release API first. Local data, UI text and the check only:
// no token read, no Discord request, no change to sends.

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const doctor = require('../src/doctor.js');

const root = path.join(__dirname, '..');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');

test('templates are named lists of lines that normalize and dedupe', () => {
  assert.equal(core.TEMPLATES_MAX, 30);
  assert.equal(core.cleanTemplateName('  greet   chat  '), 'greet chat');
  assert.equal(core.cleanTemplateName('x'.repeat(60)).length, core.TEMPLATE_NAME_MAX);
  assert.equal(core.normalizeTemplate({ name: '', lines: ['a'] }), null);
  assert.equal(core.normalizeTemplate({ name: 'empty', lines: ['  ', ''] }), null);
  const list = core.normalizeTemplates([
    { name: 'greet', lines: ['Hi', 'Hello'] },
    { name: 'GREET', lines: ['other'] },
    null,
  ]);
  assert.deepEqual(list, [{ name: 'greet', lines: ['Hi', 'Hello'] }]);
});

test('save replaces the same name, keeps the newest 30 and remove drops one', () => {
  let list = core.saveTemplate([], 'greet', ['Hi', 'Hello']);
  assert.deepEqual(list, [{ name: 'greet', lines: ['Hi', 'Hello'] }]);
  list = core.saveTemplate(list, 'greet', ['Hi again']);
  assert.deepEqual(list, [{ name: 'greet', lines: ['Hi again'] }]);
  list = core.saveTemplate(list, 'night', ['gn']);
  assert.deepEqual(list.map((t) => t.name), ['greet', 'night']);
  assert.deepEqual(core.removeTemplate(list, 'greet').map((t) => t.name), ['night']);
  for (let i = 0; i < 35; i += 1) list = core.saveTemplate(list, 't' + i, ['line ' + i]);
  assert.equal(list.length, core.TEMPLATES_MAX);
  assert.ok(list.some((t) => t.name === 't34'), 'the newest template stays');
  assert.ok(!list.some((t) => t.name === 't0'), 'the oldest template drops');
});

test('the active template fills an empty queue and edited lines win', () => {
  const templates = core.saveTemplate([], 'greet', ['Hi', 'Hello']);
  const on = core.normalizeConfig({ templates, template: 'GREET', messages: ['free'] });
  assert.deepEqual(on.messages, ['free']);
  assert.equal(on.template, '', 'edited lines leave the template');
  const filled = core.normalizeConfig({ templates, template: 'GREET' });
  assert.deepEqual(filled.messages, ['Hi', 'Hello']);
  assert.equal(filled.template, 'greet');
  const same = core.normalizeConfig({ templates, template: 'GREET', messages: ['Hi', 'Hello'] });
  assert.equal(same.template, 'greet');
  const off = core.normalizeConfig({ templates, template: 'gone', messages: ['free'] });
  assert.deepEqual(off.messages, ['free']);
  assert.equal(off.template, '');
  const lineOn = core.templateLine({ templates, template: 'greet' });
  assert.equal(lineOn.text, 'template greet \u00b7 2 lines \u00b7 fills the queue');
  const lineOff = core.templateLine({ templates });
  assert.equal(lineOff.text, 'template none \u00b7 1 saved');
  assert.equal(core.templateLine({}).text, 'template none \u00b7 free text');
  const single = core.templateLine({ templates: [{ name: 'one', lines: ['a'] }], template: 'one' });
  assert.equal(single.text, 'template one \u00b7 1 line \u00b7 fills the queue');
});

test('startDelay turns the clock time into a wait and a short line', () => {
  const base = new Date(2026, 11, 18, 19, 16, 0).getTime();
  const later = core.startDelay({ startAt: '21:30' }, base);
  assert.equal(later.text, 'starts at 21:30 (in 2h 14m)');
  assert.equal(later.target - base, later.ms);
  assert.ok(later.ms > 8000000 && later.ms < 8100000);
  const none = core.startDelay({}, base);
  assert.deepEqual(none, { target: 0, ms: 0, text: '' });
  assert.equal(core.startDelay({ startAt: 'junk' }, base).text, '');
  // A time already passed today rolls to tomorrow, like the Start button.
  const past = core.startDelay({ startAt: '09:00' }, base);
  assert.match(past.text, /^starts at 09:00 \(in 13h 44m\)$/);
});

test('the panel ships the template picker, the start line and the wiring', () => {
  assert.ok(shell.includes('id="templatePick"'));
  assert.ok(shell.includes('data-act="saveTemplate"'));
  assert.ok(shell.includes('data-act="deleteTemplate"'));
  assert.ok(shell.includes('id="templateLine"'));
  assert.ok(shell.includes('id="startLine"'));
  assert.ok(ui.includes('C.saveTemplate(config.templates'));
  assert.ok(ui.includes('C.removeTemplate(config.templates'));
  assert.ok(ui.includes('C.startDelay(config, nowMs())'));
  assert.ok(ui.includes('C.templateLine(config)'));
  assert.match(built, /@version\s+1.64.0/);
  assert.ok(built.includes('id="templatePick"'));
  assert.ok(built.includes('id="startLine"'));
});

test('the template wiring never reads the token', () => {
  const start = ui.indexOf('function saveTemplateFromQueue');
  const block = ui.slice(start, start + 900);
  assert.ok(start > 0);
  assert.equal(/apiToken|apiState\.token|fetch\(/.test(block), false, 'templates are local');
});

test('the update check reads the release API first and names the script asset', async () => {
  const local = '// ==UserScript==\n// @version 1.28.0\n// @updateURL https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==';
  const calls = [];
  const result = await doctor.readUpdate(local, '1.28.0', {
    fetchImpl: async (url) => {
      calls.push(String(url));
      return {
        ok: true,
        json: async () => ({
          tag_name: 'v1.45.0',
          html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.45.0',
          body: '- **Message templates** and a start line\n\nMore notes here',
          assets: [
            { name: 'discord-spammer.user.js', browser_download_url: 'https://github.com/ezurinho/discord-spammer/releases/download/v1.45.0/discord-spammer.user.js', digest: 'sha256:abc' },
            { name: 'SHA256SUMS.txt', browser_download_url: 'https://example.test/sums' },
          ],
        }),
      };
    },
  });
  assert.equal(calls.length, 1, 'only the API is called');
  assert.match(calls[0], /^https:\/\/api\.github\.com\/repos\/ezurinho\/discord-spammer\/releases\/latest$/);
  assert.equal(result.ok, true);
  assert.equal(result.via, 'api');
  assert.equal(result.latest, '1.45.0');
  assert.equal(result.newer, true);
  assert.equal(result.downloadURL, 'https://github.com/ezurinho/discord-spammer/releases/download/v1.45.0/discord-spammer.user.js');
  assert.equal(result.notes, 'Message templates and a start line');
  assert.equal(result.digest, 'sha256:abc');
  const same = await doctor.readUpdate(local, '1.45.0', {
    fetchImpl: async () => ({ ok: true, json: async () => ({ tag_name: 'v1.45.0', assets: [] }) }),
  });
  assert.equal(same.newer, false, 'the bar stays hidden when the installed copy is the latest');
});

test('a failed release API read falls back to the raw main script', async () => {
  const local = '// ==UserScript==\n// @version 1.28.0\n// @updateURL https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==';
  const remote = local.replace('1.28.0', '1.45.0');
  const urls = [];
  const result = await doctor.readUpdate(local, '1.28.0', {
    fetchImpl: async (url) => {
      urls.push(String(url));
      if (String(url).includes('api.github.com')) return { ok: false, status: 403 };
      return { ok: true, text: async () => remote };
    },
  });
  assert.equal(urls.length, 2);
  assert.equal(result.ok, true);
  assert.equal(result.via, 'raw');
  assert.equal(result.latest, '1.45.0');
  assert.equal(result.newer, true);
});

test('updateText retries a transient failure and then succeeds', async () => {
  let tries = 0;
  const text = await doctor.updateText('https://example.test/meta.js', {
    retries: 2,
    retryMs: 20,
    fetchImpl: async () => {
      tries += 1;
      if (tries < 3) return { ok: false, status: 503 };
      return { ok: true, text: async () => '// @version 1.2.3' };
    },
  });
  assert.equal(tries, 3);
  assert.match(text, /1\.2\.3/);
  let fails = 0;
  await assert.rejects(doctor.updateText('https://example.test/meta.js', {
    retries: 1,
    retryMs: 20,
    fetchImpl: async () => { fails += 1; return { ok: false, status: 500 }; },
  }), /500/);
  assert.equal(fails, 2);
});

test('checksum helpers read SHA256SUMS.txt and verify a text', async () => {
  const sums = 'a'.repeat(64) + '  other.txt\n' + 'b'.repeat(64) + ' *discord-spammer.user.js\n';
  assert.equal(doctor.checksumFor(sums, 'discord-spammer.user.js'), 'b'.repeat(64));
  assert.equal(doctor.checksumFor(sums, 'C:\\dir\\other.txt'), 'a'.repeat(64));
  assert.equal(doctor.checksumFor(sums, 'missing.txt'), '');
  assert.equal(doctor.checksumFor('', 'x'), '');
  const hash = await doctor.sha256Hex('hello');
  assert.equal(hash, '2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824');
  const ok = await doctor.verifyChecksum('hello', hash + ' *hello.txt\n', 'hello.txt');
  assert.equal(ok.ok, true);
  assert.equal(ok.expected, hash);
  const bad = await doctor.verifyChecksum('bye', hash + ' *hello.txt\n', 'hello.txt');
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'checksum mismatch');
  const none = await doctor.verifyChecksum('hello', '', 'hello.txt');
  assert.equal(none.ok, false);
  assert.match(none.error, /no checksum/);
});

test('firstNote takes one short plain line from a release body', () => {
  assert.equal(doctor.firstNote('- **Message templates** and a start line\n\nMore'), 'Message templates and a start line');
  assert.equal(doctor.firstNote('## Heading\n- [link](https://x) `code`'), 'Heading');
  assert.equal(doctor.firstNote(''), '');
  assert.equal(doctor.firstNote('x'.repeat(300)).length, 120);
});
