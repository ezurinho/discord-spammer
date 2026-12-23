'use strict';

// Round 116: embed fields, embed time and webhook forum posts. An embed can
// carry up to 25 name/value rows and an optional send time. A webhook in a
// forum or media channel can start a new post with a thread name and tags.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const api = require('../src/api.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', 'boot.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const WEBHOOK_ID = '123456789012345678';
const WEBHOOK_TOKEN = 'fake-token';
const WEBHOOK = 'https://discord.com/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN;
const CHANNEL = '111111111111111111';
const TOKEN = 'aaa.bbb.ccc';
const MESSAGE = '987654321098765432';
const TAG1 = '123456789012345678';
const TAG2 = '223456789012345678';
const NOW = Date.UTC(2026, 11, 23, 9, 0, 0);

// --- Core: fields, time and tags -------------------------------------------

test('normalizeEmbedFields drops empty rows and keeps one past each limit', () => {
  assert.deepEqual(core.normalizeEmbedFields(null), []);
  assert.deepEqual(core.normalizeEmbedFields([null, {}, { name: '', value: '' }]), []);
  assert.deepEqual(core.normalizeEmbedFields([
    { name: '  Status  ', value: '  green  ', inline: true },
    { name: 'Note', value: 'line one\r\nline two  \r\n', inline: false },
  ]), [
    { name: 'Status', value: 'green', inline: true },
    { name: 'Note', value: 'line one\nline two', inline: false },
  ]);
  const big = core.normalizeEmbedFields([{ name: 'a'.repeat(300), value: 'b'.repeat(2000), inline: true }]);
  assert.equal(big[0].name.length, 257);
  assert.equal(big[0].value.length, 1025);
  const many = core.normalizeEmbedFields(Array.from({ length: 30 }, (_, i) => ({ name: 'n' + i, value: 'v' + i })));
  assert.equal(many.length, 26);
});

test('embedFromConfig builds fields and keeps inline only when true', () => {
  const out = core.embedFromConfig({
    embedTitle: 'Status',
    embedFields: [
      { name: 'Ping', value: '12 ms', inline: true },
      { name: 'Note', value: 'all good', inline: false },
    ],
  });
  assert.equal(out.active, true);
  assert.equal(out.valid, true);
  assert.equal(out.fields, 2);
  assert.equal(out.timestamp, false);
  assert.deepEqual(out.embed.fields, [
    { name: 'Ping', value: '12 ms', inline: true },
    { name: 'Note', value: 'all good' },
  ]);
});

test('embedFromConfig accepts fields without a title or text', () => {
  const out = core.embedFromConfig({ embedFields: [{ name: 'One', value: 'Two' }] });
  assert.equal(out.active, true);
  assert.equal(out.valid, true);
  assert.deepEqual(out.embed, { fields: [{ name: 'One', value: 'Two' }] });
});

test('embedFromConfig checks every field limit', () => {
  const cases = [
    [{ embedFields: Array.from({ length: 26 }, (_, i) => ({ name: 'n' + i, value: 'v' + i })) }, 'The embed has over 25 fields.'],
    [{ embedFields: [{ name: '', value: 'v' }] }, 'Embed field 1 needs a name.'],
    [{ embedFields: [{ name: 'n', value: '' }] }, 'Embed field 1 needs a value.'],
    [{ embedFields: [{ name: 'a'.repeat(257), value: 'v' }] }, 'Embed field 1 name is over 256 characters.'],
    [{ embedFields: [{ name: 'n', value: 'a'.repeat(1025) }] }, 'Embed field 1 value is over 1024 characters.'],
    [{ embedFields: [{ name: 'n', value: 'v' }, { name: '', value: 'v2' }] }, 'Embed field 2 needs a name.'],
    [{ embedTitle: 'a'.repeat(256), embedDescription: 'b'.repeat(4096), embedFooter: 'c'.repeat(1649), embedFields: [{ name: 'c', value: 'd' }] }, 'The embed text is over 6000 characters.'],
  ];
  for (const [input, error] of cases) {
    const out = core.embedFromConfig(input);
    assert.equal(out.active, true, error);
    assert.equal(out.valid, false, error);
    assert.equal(out.error, error);
  }
  assert.equal(core.embedFromConfig({ embedFields: Array.from({ length: 25 }, (_, i) => ({ name: 'n' + i, value: 'v' + i })) }).valid, true);
  assert.equal(core.embedFromConfig({ embedFields: [{ name: 'a'.repeat(256), value: 'b'.repeat(1024) }] }).valid, true);
});

test('embedFromConfig adds the send time when the switch is on', () => {
  const out = core.embedFromConfig({ embedTitle: 'News', embedTimestamp: true }, { now: NOW });
  assert.equal(out.valid, true);
  assert.equal(out.timestamp, true);
  assert.equal(out.embed.timestamp, '2026-12-23T09:00:00.000Z');
  const alone = core.embedFromConfig({ embedTimestamp: true }, { now: NOW });
  assert.equal(alone.active, true);
  assert.equal(alone.valid, false);
  assert.equal(alone.error, 'Add an embed title, description, footer, author, image or field.');
  const off = core.embedFromConfig({ embedTitle: 'News', embedTimestamp: false }, { now: NOW });
  assert.equal(off.embed.timestamp, undefined);
});

test('parseTagIds reads comma and space separated tag IDs', () => {
  assert.deepEqual(core.parseTagIds(''), []);
  assert.deepEqual(core.parseTagIds(null), []);
  assert.deepEqual(core.parseTagIds(TAG1 + ',' + TAG2), [TAG1, TAG2]);
  assert.deepEqual(core.parseTagIds(' ' + TAG1 + '  ' + TAG2 + ' '), [TAG1, TAG2]);
  assert.deepEqual(core.parseTagIds([TAG1, TAG2]), [TAG1, TAG2]);
  assert.deepEqual(core.parseTagIds('bad, ' + TAG1), ['bad', TAG1]);
});

test('preflight names a webhook forum post and its tags', () => {
  const base = { messages: ['hello'], dryRun: true };
  const post = core.preflight(base, { webhook: true, webhookThreadName: 'News post', webhookTags: 2 });
  assert.ok(post.notes.includes('starts a forum post: News post'));
  assert.ok(post.notes.includes('applies 2 tags'));
  const one = core.preflight(base, { webhook: true, webhookThreadName: 'News post', webhookTags: 1 });
  assert.ok(one.notes.includes('applies 1 tag'));
  const token = core.preflight(base, { webhook: false, webhookThreadName: 'News post', webhookTags: 2 });
  assert.equal(token.notes.includes('starts a forum post: News post'), false);
});

// --- API: cleanEmbed fields and time ---------------------------------------

test('cleanEmbed builds fields and a timestamp', () => {
  assert.deepEqual(api.cleanEmbed({
    title: 'Status',
    fields: [
      { name: ' Ping ', value: ' 12 ms ', inline: true },
      { name: 'Note', value: 'line one\r\nline two', inline: false },
    ],
    timestamp: '2026-12-23T09:00:00.000Z',
  }), {
    title: 'Status',
    fields: [
      { name: 'Ping', value: '12 ms', inline: true },
      { name: 'Note', value: 'line one\nline two' },
    ],
    timestamp: '2026-12-23T09:00:00.000Z',
  });
  assert.deepEqual(api.cleanEmbed({ fields: [{ name: 'One', value: 'Two' }] }), {
    fields: [{ name: 'One', value: 'Two' }],
  });
  assert.equal(api.EMBED_FIELDS_MAX, 25);
  assert.equal(api.EMBED_FIELD_NAME_MAX, 256);
  assert.equal(api.EMBED_FIELD_VALUE_MAX, 1024);
});

test('cleanEmbed rejects bad fields and bad timestamps', () => {
  const cases = [
    [{ title: 'Hi', fields: 'bad' }, 'Embed fields are not valid.'],
    [{ title: 'Hi', fields: Array.from({ length: 26 }, (_, i) => ({ name: 'n' + i, value: 'v' + i })) }, 'The embed has over 25 fields.'],
    [{ title: 'Hi', fields: ['bad'] }, 'Embed field 1 is not valid.'],
    [{ title: 'Hi', fields: [{ name: '', value: 'v' }] }, 'Embed field 1 needs a name.'],
    [{ title: 'Hi', fields: [{ name: 'n', value: '' }] }, 'Embed field 1 needs a value.'],
    [{ title: 'Hi', fields: [{ name: 'a'.repeat(257), value: 'v' }] }, 'Embed field 1 name is over 256 characters.'],
    [{ title: 'Hi', fields: [{ name: 'n', value: 'a'.repeat(1025) }] }, 'Embed field 1 value is over 1024 characters.'],
    [{ title: 'a'.repeat(256), description: 'b'.repeat(4096), footer: { text: 'c'.repeat(1649) }, fields: [{ name: 'c', value: 'd' }] }, 'The embed text is over 6000 characters.'],
    [{ title: 'Hi', timestamp: 'today' }, 'Embed timestamp is not valid.'],
    [{ title: 'Hi', timestamp: '2026-12-23' }, 'Embed timestamp is not valid.'],
    [{ title: 'Hi', timestamp: '2026-12-23T09:00:00' }, 'Embed timestamp is not valid.'],
  ];
  for (const [input, error] of cases) {
    assert.throws(() => api.cleanEmbed(input), { message: error }, JSON.stringify(input));
  }
  assert.equal(api.cleanEmbed({ title: 'Hi', timestamp: '2026-12-23T09:00:00Z' }).timestamp, '2026-12-23T09:00:00Z');
  assert.equal(api.cleanEmbed({ title: 'Hi', timestamp: '2026-12-23T09:00:00+02:00' }).timestamp, '2026-12-23T09:00:00+02:00');
});

test('buildBody, buildRequest and buildUploadRequest carry fields and time', () => {
  const embed = { title: 'Status', fields: [{ name: 'Ping', value: '12 ms', inline: true }], timestamp: '2026-12-23T09:00:00.000Z' };
  const body = api.buildBody('hello', { embed }, CHANNEL);
  assert.deepEqual(body.embeds, [embed]);
  const request = api.buildRequest(CHANNEL, TOKEN, 'hello', { embed });
  assert.deepEqual(JSON.parse(request.options.body).embeds, [embed]);
  const file = new File(['hello'], 'note.txt', { type: 'text/plain' });
  const upload = api.buildUploadRequest(CHANNEL, TOKEN, 'hello', { embed }, [file]);
  assert.deepEqual(JSON.parse(upload.options.body.get('payload_json')).embeds, [embed]);
});

// --- API: webhook forum posts ----------------------------------------------

test('sendWebhook adds thread_name and applied_tags to the JSON body', async () => {
  let seen = null;
  const result = await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello forum',
    threadName: 'News post',
    appliedTags: [TAG1, TAG2],
    embed: { title: 'News', fields: [{ name: 'One', value: 'Two' }] },
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  const body = JSON.parse(seen.options.body);
  assert.equal(body.thread_name, 'News post');
  assert.deepEqual(body.applied_tags, [TAG1, TAG2]);
  assert.equal(body.embeds[0].fields[0].name, 'One');
  assert.equal(seen.options.headers.Authorization, undefined);
});

test('sendWebhook puts thread_name and applied_tags in payload_json for files', async () => {
  let formSeen = null;
  const file = new File(['hello'], 'note.txt', { type: 'text/plain' });
  const result = await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello forum',
    threadName: 'News post',
    appliedTags: [TAG1],
    files: [file],
    fetchImpl: async (url, options) => {
      formSeen = options.body;
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(formSeen instanceof FormData, true);
  const payload = JSON.parse(formSeen.get('payload_json'));
  assert.equal(payload.thread_name, 'News post');
  assert.deepEqual(payload.applied_tags, [TAG1]);
  assert.equal(formSeen.get('files[0]').name, 'note.txt');
});

test('sendWebhook checks thread name and tag rules before any call', async () => {
  let called = false;
  const fetchImpl = async () => { called = true; return { status: 200, headers: {}, json: async () => ({}) }; };
  const base = { webhookUrl: WEBHOOK, content: 'hi', fetchImpl };
  assert.equal((await api.sendWebhook({ ...base, appliedTags: [TAG1] })).error, 'Tag IDs need a thread name.');
  assert.equal((await api.sendWebhook({ ...base, threadName: 'Post', appliedTags: ['bad'] })).error, 'Tag IDs must be 15 to 22 digits.');
  assert.equal((await api.sendWebhook({ ...base, threadName: 'Post', appliedTags: [TAG1, TAG2, '323456789012345678', '423456789012345678', '523456789012345678', '623456789012345678'] })).error, 'Use up to 5 tag IDs.');
  assert.equal((await api.sendWebhook({ ...base, webhookUrl: WEBHOOK + '?thread_id=' + MESSAGE, threadName: 'Post' })).error, 'Use a thread ID in the URL or a thread name, not both.');
  assert.equal(called, false, 'bad thread options make no request');
  const ok = await api.sendWebhook({ ...base, threadName: 'a'.repeat(120), fetchImpl: async (url, options) => {
    const body = JSON.parse(options.body);
    assert.equal(body.thread_name.length, 100);
    return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
  } });
  assert.equal(ok.ok, true);
});

test('boot.send passes the webhook thread name and tags', () => {
  const send = boot.slice(boot.indexOf('function send(text, config, expectedKey, api) {'), boot.indexOf('function errorText(error)'));
  assert.ok(send.includes("threadName: api.threadName || '',"));
  assert.ok(send.includes('appliedTags: Array.isArray(api.appliedTags) ? api.appliedTags : [],'));
});

// --- Panel wiring ----------------------------------------------------------

test('the shell ships the embed field rows, time switch and webhook forum fields', () => {
  for (const id of ['embedFieldsList', 'embedFieldsHint', 'embedTimestamp', 'embedPreviewFields', 'webhookThreadName', 'webhookTags', 'webhookThreadNote']) {
    assert.ok(shell.includes('id="' + id + '"'), id);
  }
  assert.ok(shell.includes('data-act="addEmbedField"'));
  assert.ok(ui.includes("remove.dataset.act = 'removeEmbedField';"));
  assert.ok(shell.includes('0 of 25 fields'));
  assert.ok(shell.includes('add time'));
  assert.ok(shell.includes('A forum webhook with a thread name starts a new post.'));
  assert.ok(shell.includes('.embed-field-row'));
  assert.ok(shell.includes('.embed-preview-fields'));
});

test('the panel builds, reads, adds and removes embed field rows', () => {
  assert.ok(ui.includes('function paintEmbedFields(fields) {'));
  assert.ok(ui.includes('function readEmbedFields() {'));
  assert.ok(ui.includes('function addEmbedField() {'));
  assert.ok(ui.includes('function removeEmbedField(index) {'));
  assert.ok(ui.includes("refs.embedFieldsHint.textContent = rows.length + ' of 25 fields';"));
  assert.ok(ui.includes("setNotice('You can add up to 25 fields.', 'bad');"));
  assert.ok(ui.includes("name.dataset.embedField = 'name';"));
  assert.ok(ui.includes("value.dataset.embedField = 'value';"));
  assert.ok(ui.includes("inline.dataset.embedField = 'inline';"));
  assert.ok(ui.includes("remove.addEventListener('click', () => removeEmbedField(index));"));
  assert.ok(ui.includes(`const addEmbedFieldButton = shell.querySelector('[data-act="addEmbedField"]');`));
  assert.ok(ui.includes(`if (addEmbedFieldButton) addEmbedFieldButton.addEventListener('click', addEmbedField);`));
});

test('the panel reads, fills, previews and clears fields and time', () => {
  assert.ok(ui.includes('embedFields: readEmbedFields(),'));
  assert.ok(ui.includes("embedTimestamp: field('embedTimestamp') ? field('embedTimestamp').checked : config.embedTimestamp === true,"));
  assert.ok(ui.includes("if (field('embedTimestamp')) field('embedTimestamp').checked = config.embedTimestamp === true;"));
  assert.ok(ui.includes('paintEmbedFields(config.embedFields || []);'));
  assert.ok(ui.includes("if (field('embedTimestamp')) field('embedTimestamp').checked = false;"));
  assert.ok(ui.includes('paintEmbedFields([]);'));
  assert.ok(ui.includes('refs.embedPreviewFields.textContent = lines.join('));
  assert.ok(ui.includes('refs.embedPreviewFields.hidden = !lines.length;'));
  assert.ok(ui.includes("if (embed.timestamp) parts.push('time on');"));
  assert.ok(ui.includes("+ (fieldCount ? ' · ' + fieldCount + (fieldCount === 1 ? ' field' : ' fields') : '')"));
  assert.ok(ui.includes("+ (check.timestamp ? ' · time' : '');"));
  assert.ok(ui.includes("refs.embedFieldsList = $('#embedFieldsList')") === false);
  assert.ok(ui.includes("embedFieldsList: $('#embedFieldsList'),"));
  assert.ok(ui.includes("embedFieldsHint: $('#embedFieldsHint'),"));
  assert.ok(ui.includes("embedPreviewFields: $('#embedPreviewFields'),"));
});

test('the preflight, start and run loop carry fields, time and webhook forum data', () => {
  const preflight = ui.slice(ui.indexOf('function paintPreflight() {'), ui.indexOf('function paintTokenAndApi() {'));
  assert.ok(preflight.includes("const embedKey = embedCheck.active ? (embedCheck.valid ? 'embed:' + (embedCheck.title || '1') + ':' + (embedCheck.fields || 0) + ':' + (embedCheck.timestamp ? '1' : '0') : 'embedbad:' + embedCheck.error) : '';"));
  assert.ok(preflight.includes("const webhookThreadName = webhook ? apiState.webhookThreadName || '' : '';"));
  assert.ok(preflight.includes('const webhookTags = webhook && C.parseTagIds ? C.parseTagIds(apiState.webhookTags).length : 0;'));
  assert.ok(preflight.includes('webhookThreadName,'));
  assert.ok(preflight.includes('webhookTags,'));
  const start = ui.slice(ui.indexOf('async function startRun() {'), ui.indexOf('function wait(ms, id)'));
  assert.ok(start.includes("setNotice('Use a thread ID in the URL or a thread name, not both.', 'bad');"));
  assert.ok(start.includes("setNotice('Tag IDs need a thread name.', 'bad');"));
  assert.ok(start.includes("setNotice('Use up to 5 tag IDs.', 'bad');"));
  assert.ok(start.includes("setNotice('Tag IDs must be 15 to 22 digits.', 'bad');"));
  assert.ok(start.includes('const runWebhookThreadName = apiState.webhookThreadName;'));
  assert.ok(start.includes('const runWebhookTags = C.parseTagIds ? C.parseTagIds(apiState.webhookTags) : [];'));
  assert.ok(start.includes('webhookThreadName: runWebhookThreadName,'));
  assert.ok(start.includes('webhookTags: runWebhookTags,'));
  assert.ok(ui.includes("const webhookThreadName = runMeta ? runMeta.webhookThreadName || '' : '';"));
  assert.ok(ui.includes('const webhookTags = runMeta && Array.isArray(runMeta.webhookTags) ? runMeta.webhookTags : [];'));
  assert.ok(ui.includes("threadName: isWebhook ? webhookThreadName : '',"));
  assert.ok(ui.includes('appliedTags: isWebhook ? webhookTags : [],'));
});

test('the panel stores webhook forum fields with the webhook and clears them', () => {
  assert.ok(ui.includes("webhookThreadName: '', webhookTags: ''"));
  assert.ok(ui.includes("threadName: saved && saved.threadName ? String(saved.threadName).slice(0, 100) : '',"));
  assert.ok(ui.includes("tags: saved && saved.tags ? String(saved.tags).slice(0, 200) : '',"));
  assert.ok(ui.includes("threadName: apiState.webhookThreadName || '',"));
  assert.ok(ui.includes("tags: apiState.webhookTags || '',"));
  assert.ok(ui.includes("webhookThreadName: webhookThreadName ? String(webhookThreadName.value || '').trim().slice(0, 100) : (apiState.webhookThreadName || ''),"));
  assert.ok(ui.includes("webhookTags: webhookTags ? String(webhookTags.value || '').trim().slice(0, 200) : (apiState.webhookTags || ''),"));
  assert.ok(ui.includes("if (field('webhookThreadName')) field('webhookThreadName').value = apiState.webhookThreadName || '';"));
  assert.ok(ui.includes("if (field('webhookTags')) field('webhookTags').value = apiState.webhookTags || '';"));
  assert.ok(ui.includes("if (field('webhookThreadName')) field('webhookThreadName').value = '';"));
  assert.ok(ui.includes("if (field('webhookTags')) field('webhookTags').value = '';"));
  assert.ok(ui.includes("if (field('webhookThreadName')) field('webhookThreadName').addEventListener('change', saveApi);"));
  assert.ok(ui.includes("if (field('webhookTags')) field('webhookTags').addEventListener('change', saveApi);"));
  assert.ok(ui.includes("|| node === field('webhookThreadName') || node === field('webhookTags')"));
  assert.ok(ui.includes("input.id === 'webhookThreadName' || input.id === 'webhookTags'"));
  assert.ok(ui.includes("'webhookThreadName', 'webhookTags', 'messages', 'variables'"));
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.58.0', () => {
  assert.equal(pkg.version, '1.58.0');
  assert.match(built, /\/\/ @version\s+1.58.0\b/);
  assert.ok(ui.includes("const VERSION = '1.58.0';"));
  assert.match(meta, /\/\/ @version\s+1.58.0\b/);
  assert.match(changelog, /^## 1\.58\.0 /m);
  assert.match(readme, /1\.58\.0/);
  assert.ok(verify.includes('## 70. Embed fields, time and webhook forum posts (1.58.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND116.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.58.0.md')));
  assert.equal(pkg.scripts['test:round116'], 'node tools/round116-check.js');
});

test('the built bundle carries embed fields, time and webhook forum posts', () => {
  for (const pin of [
    'function normalizeEmbedFields(raw)',
    'function parseTagIds(value)',
    'function paintEmbedFields(fields)',
    'function readEmbedFields()',
    'function addEmbedField()',
    'function removeEmbedField(index)',
    'data-act="addEmbedField"',
    'id="embedFieldsList"',
    'id="embedTimestamp"',
    'id="webhookThreadName"',
    'id="webhookTags"',
    'thread_name',
    'applied_tags',
    'starts a forum post: ',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
