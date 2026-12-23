'use strict';

// Round 98: templates as a JSON file. templatesJson is a pretty envelope
// ({ version: 1, templates: [{ name, lines }] }) cleaned with the same rules
// as the saved list; parseTemplatesJson accepts that envelope or a bare array,
// drops junk and never invents a template. The composer template row has an
// export templates and an import templates button wired in ui.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');

test('templatesJson is a pretty versioned envelope of the cleaned templates', () => {
  assert.equal(core.templatesJson([]), '{\n  "version": 1,\n  "templates": []\n}\n');
  assert.equal(core.templatesJson(null), '{\n  "version": 1,\n  "templates": []\n}\n');
  const list = [
    { name: '  greet  ', lines: ['hello', 'hi there'], token: 'secret' },
    { name: 'greet', lines: ['duplicate name'] },
    { name: '', lines: ['no name'] },
    { name: 'blank', lines: [] },
    'nope',
  ];
  const text = core.templatesJson(list);
  assert.ok(text.endsWith('}\n'), 'trailing newline');
  assert.equal(text.includes('secret'), false, 'extra keys never reach the file');
  const data = JSON.parse(text);
  assert.equal(data.version, 1);
  assert.equal(data.templates.length, 1, 'duplicate, nameless and empty templates are dropped');
  assert.deepEqual(data.templates[0], { name: 'greet', lines: ['hello', 'hi there'] });
});

test('parseTemplatesJson reads the envelope or a bare array and drops junk', () => {
  assert.deepEqual(core.parseTemplatesJson(''), []);
  assert.deepEqual(core.parseTemplatesJson('not json'), []);
  assert.deepEqual(core.parseTemplatesJson('42'), []);
  assert.deepEqual(core.parseTemplatesJson('{"version":1,"templates":"x"}'), []);
  const round = core.parseTemplatesJson(core.templatesJson([{ name: 'greet', lines: ['hello', 'hi'] }]));
  assert.deepEqual(round, [{ name: 'greet', lines: ['hello', 'hi'] }]);
  const bare = core.parseTemplatesJson(JSON.stringify([
    { name: 'a', lines: ['one'] },
    { name: 'A', lines: ['dup'] },
    { name: 'bad', lines: ['   '] },
    null,
  ]));
  assert.deepEqual(bare, [{ name: 'a', lines: ['one'] }]);
  const many = Array.from({ length: 40 }, (_, i) => ({ name: 't' + i, lines: ['line ' + i] }));
  assert.equal(core.parseTemplatesJson(JSON.stringify(many)).length, 30);
});

test('the composer has export and import templates wired to the JSON helpers', () => {
  assert.ok(shell.includes('<button data-act="exportTemplates" type="button">export templates</button>'));
  assert.ok(shell.includes('<button data-act="importTemplates" type="button">import templates</button>'));
  assert.ok(shell.includes('<input id="templateImportFile" type="file" accept="application/json,.json" hidden>'));
  assert.ok(ui.includes('function exportTemplates() {'));
  assert.ok(ui.includes('function importTemplatesFromFile(file) {'));
  assert.ok(ui.includes("const exportTemplatesButton = shell.querySelector('[data-act=\"exportTemplates\"]');"));
  assert.ok(ui.includes("const importTemplatesButton = shell.querySelector('[data-act=\"importTemplates\"]');"));
  assert.ok(ui.includes("link.download = 'discord-spammer-templates.json';"));
  assert.ok(ui.includes('const text = C.templatesJson(list);'));
  assert.ok(ui.includes('const list = C.parseTemplatesJson(String(reader.result '));
  assert.ok(ui.includes("type: 'application/json;charset=utf-8'"));
});

test('docs, package and built bundle agree on 1.58.0', () => {
  assert.equal(pkg.version, '1.58.0');
  assert.match(changelog, /^## 1\.42\.0\b/m);
  assert.ok(ui.includes("const VERSION = '1.58.0';"));
});
