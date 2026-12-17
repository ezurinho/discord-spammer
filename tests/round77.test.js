'use strict';

// Round 77: custom template variables. `name=value` lines in the composer's
// VARIABLES box fill `{{name}}` in the next-up preview and every real send.
// They live in the existing config object: no new storage key, API request or
// token read.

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

test('parseVariables reads name=value lines, keeps last duplicate and enforces caps', () => {
  const parsed = core.parseVariables(
    ' name = ana \n# comment\n greeting=hi {{name}}\nname=last\nnot a pair\n=blank\nbad name=x\nempty=\r\n',
  );
  assert.deepEqual(parsed, [
    { name: 'name', value: 'last' },
    { name: 'greeting', value: 'hi {{name}}' },
    { name: 'empty', value: '' },
  ]);
  assert.equal(core.normalizeVariables(' A = 1 \r\nA=2\nbad'), 'a=2');
  assert.equal(core.normalizeVariables(null), '');
  assert.deepEqual(core.parseVariables(['a=1', 'b=2']), [{ name: 'a', value: '1' }, { name: 'b', value: '2' }]);
  assert.deepEqual(core.variablesMap('a=1\nb=2\na=3'), { a: '3', b: '2' });

  const many = Array.from({ length: 25 }, (_, i) => 'v' + i + '=' + i).join('\n');
  assert.equal(core.parseVariables(many).length, core.LIMITS.maxVars);
  assert.equal(core.parseVariables('long=' + 'x'.repeat(250))[0].value.length, core.LIMITS.maxVarValue);
  assert.equal(core.cleanVariableName('Good_Name-2'), 'good_name-2');
  assert.equal(core.cleanVariableName('bad name'), '');
  assert.equal(core.cleanVariableName(''), '');
});

test('renderTemplate fills custom variables, nests them and keeps unknowns literal', () => {
  assert.equal(core.renderTemplate('hi {{name}} {{ NAME }}', { variables: 'name=ana' }, () => 0), 'hi ana ana');
  assert.equal(core.renderTemplate('hi {{missing}} {{name}}', { variables: 'name=ana' }, () => 0), 'hi {{missing}} ana');
  assert.equal(
    core.renderTemplate('{{greeting}}', { variables: 'greeting=hello {{name}}\nname=ana' }, () => 0),
    'hello ana',
  );
  // A cycle stops at the depth cap and stays literal instead of hanging.
  assert.equal(core.renderTemplate('{{a}}', { variables: 'a={{b}}\nb={{a}}' }, () => 0), '{{a}}');
  // Values carry spintax and built-in tokens, filled in the same pass.
  assert.equal(
    core.renderTemplate('{{g}} {n} {channel}', { variables: 'g={red|blue} {channel}', index: 1, channel: '#g' }, () => 0.99),
    'blue #g 2 #g',
  );
  assert.equal(core.renderTemplate('{{NAME}}', { vars: { name: 'Ana' } }, () => 0), 'Ana');
  // The mass-mention strip still runs after variables fill in.
  const stripped = core.renderMessage('hey {{x}}', { variables: 'x=@everyone' }, () => 0);
  assert.equal(stripped.includes('@everyone'), false);
  assert.equal(core.renderTemplate('{{name}}', {}, () => 0), '{{name}}');
  assert.equal(core.renderTemplate('{name}', { variables: 'name=ana' }, () => 0), '{name}');
});

test('config keeps variables normalised and exports/imports them with the rest', () => {
  const cfg = core.normalizeConfig({ messages: ['hello {{name}}'], variables: ' Name = Ana \nName=Last\nbad\n' });
  assert.equal(cfg.variables, 'name=Last');
  assert.equal(core.normalizeConfig({ messages: ['hello'] }).variables, '');
  assert.equal(core.snapshotConfig({ messages: ['x'], variables: 'a=1' }).variables, 'a=1');
  assert.equal(core.DEFAULTS.variables, '');
  assert.equal(core.LIMITS.maxVars, 20);
  assert.equal(core.LIMITS.maxVarValue, 200);
});

test('the panel ships the variables box, insert button, live preview and send context', () => {
  assert.equal(pkg.version, '1.20.0');
  assert.match(ui, /const VERSION = '1\.20\.0'/);
  assert.ok(shell.includes('id="variables"'));
  assert.ok(shell.includes('for="variables"'));
  assert.ok(shell.includes('id="varsCount"'));
  assert.ok(shell.includes('data-token="{{name}}"'));
  assert.ok(ui.includes("if (field('variables')) field('variables').value = config.variables || '';"));
  assert.ok(ui.includes("variables: field('variables') ? field('variables').value : config.variables,"));
  assert.ok(ui.includes('variables: cfg.variables,'));
  assert.ok(ui.includes('C.parseVariables'));
  assert.ok(ui.includes("refs.varsHint.textContent = vars.length ? '{{name}} fills at send'"));
  assert.ok(ui.includes("|| node === field('variables')"));
  assert.equal(ui.includes('STORE_VARS'), false, 'variables live inside the existing config key');
  assert.match(built, /@version\s+1\.20\.0/);
  assert.ok(built.includes('id="variables"'));
  assert.ok(built.includes('data-token="{{name}}"'));
  assert.ok(built.includes('parseVariables'));
});

test('docs, package and built bundle agree on 1.20.0', () => {
  const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
  assert.ok(readme.includes('VARIABLES'));
  assert.ok(readme.includes('{{name}}'));
  const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
  assert.match(changelog, /^## 1\.20\.0\b/m);
  const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');
  assert.ok(verify.includes('## 31. Custom template variables (1.20.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND77.md')));
});
