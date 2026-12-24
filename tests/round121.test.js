'use strict';

// Round 121: pin after send, edit message tool and is_spoiler metadata.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const api = require('../src/api.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const CHANNEL = '123456789012345678';
const MESSAGE = '723456789012345678';
const TOKEN = 'test-token.payload.signature';

// --- Core: pin switch, preflight and receipt -------------------------------

test('normalizeConfig keeps pinMessage as a strict boolean', () => {
  assert.equal(core.normalizeConfig({}).pinMessage, false);
  assert.equal(core.normalizeConfig({ pinMessage: true }).pinMessage, true);
  assert.equal(core.normalizeConfig({ pinMessage: false }).pinMessage, false);
  assert.equal(core.normalizeConfig({ pinMessage: 'yes' }).pinMessage, false);
  assert.equal(core.normalizeConfig({ pinMessage: 1 }).pinMessage, false);
});

test('preflight names pin after send', () => {
  const on = core.preflight({ messages: ['hi'], pinMessage: true });
  assert.ok(on.notes.includes('pins each message'));
  assert.equal(on.pinMessage, true);
  const off = core.preflight({ messages: ['hi'] });
  assert.equal(off.notes.includes('pins each message'), false);
  assert.equal(off.pinMessage, false);
});

test('runReceipt names pinned messages', () => {
  const one = core.runReceipt({ sent: 1, pinned: 1, version: '1.84.0' });
  assert.equal(one.pinned, 1);
  assert.match(one.text, /Pinned: 1 message/);
  const two = core.runReceipt({ sent: 2, pinned: 2, version: '1.84.0' });
  assert.equal(two.pinned, 2);
  assert.match(two.text, /Pinned: 2 messages/);
  const none = core.runReceipt({ sent: 1, version: '1.84.0' });
  assert.equal(none.pinned, 0);
  assert.equal(/Pinned:/.test(none.text), false);
});

// --- API: pin after send ----------------------------------------------------

test('pinUrl uses the current message pin endpoint', () => {
  assert.equal(api.pinUrl(CHANNEL, MESSAGE), 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/pins/' + MESSAGE);
  assert.throws(() => api.pinUrl('abc', MESSAGE), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.pinUrl(CHANNEL, 'abc'), { message: 'Message ID is not valid.' });
});

test('pinMessage sends a PUT and accepts 204', async () => {
  let seen = null;
  const result = await api.pinMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/pins/' + MESSAGE);
  assert.equal(seen.options.method, 'PUT');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.body, undefined);
});

test('pinMessage rejects bad input and maps Discord pin errors', async () => {
  const noChannel = await api.pinMessage({ channelId: 'abc', token: TOKEN, messageId: MESSAGE });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noMessage = await api.pinMessage({ channelId: CHANNEL, token: TOKEN, messageId: 'abc' });
  assert.equal(noMessage.error, 'Message ID is not valid.');
  const noToken = await api.pinMessage({ channelId: CHANNEL, token: '', messageId: MESSAGE });
  assert.equal(noToken.error, 'Add a token.');
  const denied = await api.pinMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.error, 'Missing permission in that channel.');
  const full = await api.pinMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 400, headers: {}, json: async () => ({ code: 30003, message: 'Maximum pins' }) }),
  });
  assert.equal(full.error, 'This channel already has 50 pins.');
  const system = await api.pinMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 400, headers: {}, json: async () => ({ code: 50021, message: 'Cannot pin' }) }),
  });
  assert.equal(system.error, 'Cannot pin a system message.');
});

// --- API: edit message ------------------------------------------------------

test('editMessageUrl uses the message endpoint', () => {
  assert.equal(api.editMessageUrl(CHANNEL, MESSAGE), 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE);
  assert.throws(() => api.editMessageUrl('abc', MESSAGE), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.editMessageUrl(CHANNEL, 'abc'), { message: 'Message ID is not valid.' });
});

test('editBody builds the new text and optional allowed_mentions', () => {
  assert.deepEqual(api.editBody('  hello  '), { content: '  hello  ' });
  assert.deepEqual(api.editBody('hello', { noPings: true }), { content: 'hello', allowed_mentions: { parse: [] } });
  assert.deepEqual(api.editBody('hello', { noPings: false }), { content: 'hello' });
  assert.throws(() => api.editBody('   '), { message: 'Add the new message text.' });
  assert.throws(() => api.editBody('x'.repeat(2001)), { message: 'New message text is over 2000 characters.' });
});

test('editMessage sends a PATCH with the new text', async () => {
  let seen = null;
  const result = await api.editMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    content: 'new text',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE, content: 'new text' }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), { content: 'new text' });
});

test('editMessage adds allowed_mentions when no pings is on', async () => {
  let body = null;
  await api.editMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    content: 'quiet text',
    noPings: true,
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body);
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.deepEqual(body, { content: 'quiet text', allowed_mentions: { parse: [] } });
});

test('editMessage rejects bad input and maps Discord errors', async () => {
  const noChannel = await api.editMessage({ channelId: 'abc', token: TOKEN, messageId: MESSAGE, content: 'hi' });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noMessage = await api.editMessage({ channelId: CHANNEL, token: TOKEN, messageId: 'abc', content: 'hi' });
  assert.equal(noMessage.error, 'Message ID is not valid.');
  const noToken = await api.editMessage({ channelId: CHANNEL, token: '', messageId: MESSAGE, content: 'hi' });
  assert.equal(noToken.error, 'Add a token.');
  const empty = await api.editMessage({ channelId: CHANNEL, token: TOKEN, messageId: MESSAGE, content: '   ' });
  assert.equal(empty.error, 'Add the new message text.');
  const long = await api.editMessage({ channelId: CHANNEL, token: TOKEN, messageId: MESSAGE, content: 'x'.repeat(2001) });
  assert.equal(long.error, 'New message text is over 2000 characters.');
  const gone = await api.editMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    content: 'hi',
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10008, message: 'Unknown Message' }) }),
  });
  assert.equal(gone.ok, false);
  assert.equal(gone.error, 'Message not found. It may be deleted.');
});

// --- API: is_spoiler metadata in uploads -----------------------------------

test('send uploads carry is_spoiler metadata next to the SPOILER_ prefix', async () => {
  const file = new File([Buffer.from('x')], 'pic.png', { type: 'image/png' });
  let seen = null;
  const result = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    files: [file],
    fileAlts: ['A small cat'],
    fileSpoilers: [true],
    fetchImpl: async (url, options) => {
      const form = options.body;
      seen = {
        url,
        name: form.get('files[0]').name,
        payload: JSON.parse(form.get('payload_json')),
      };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.name, 'SPOILER_pic.png');
  assert.deepEqual(seen.payload.attachments, [
    { id: 0, filename: 'SPOILER_pic.png', description: 'A small cat', is_spoiler: true },
  ]);
});

test('send uploads keep alt text only and no metadata when empty', async () => {
  const file = new File([Buffer.from('x')], 'pic.png', { type: 'image/png' });
  let payload = null;
  await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    files: [file],
    fileAlts: ['A small cat'],
    fileSpoilers: [false],
    fetchImpl: async (url, options) => {
      payload = JSON.parse(options.body.get('payload_json'));
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.deepEqual(payload.attachments, [{ id: 0, filename: 'pic.png', description: 'A small cat' }]);
  await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    files: [file],
    fileSpoilers: [true],
    fetchImpl: async (url, options) => {
      payload = JSON.parse(options.body.get('payload_json'));
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.deepEqual(payload.attachments, [{ id: 0, filename: 'SPOILER_pic.png', is_spoiler: true }]);
  await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    files: [file],
    fileSpoilers: [false],
    fetchImpl: async (url, options) => {
      payload = JSON.parse(options.body.get('payload_json'));
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal('attachments' in payload, false);
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the edit fold and pin switch', () => {
  for (const pin of [
    'id="editBox"',
    'id="editHint"',
    'id="editMessageId"',
    'id="editText"',
    'data-act="editMessage"',
    'id="pinMessage"',
    'EDIT A MESSAGE',
    'optional · change one sent message',
    'Pin each sent message. Needs the Pin Messages permission.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the edit tool and the pin switch', () => {
  for (const pin of [
    'let runPinned = 0;',
    'function paintEditHint()',
    "let hint = 'optional · change one sent message';",
    "hint = 'message ID must be 15 to 22 digits';",
    "hint = 'add a message ID to edit';",
    "hint = 'add the new message text';",
    "hint = 'new text is over 2000 characters';",
    "const filesText = fileCount ? ' · ' + fileCount + (fileCount === 1 ? ' file' : ' files') : '';",
    "hint = (hookMode ? 'edits webhook message ' : 'edits message ') + idRaw + (text.trim() ? ' · ' + text.length + ' chars' : '') + filesText;",
    'async function editMessage()',
    "setNotice('Edit message ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Add the new message text.', 'bad');",
    "setNotice('New message text is over 2000 characters.', 'bad');",
    "setNotice('Add a channel ID first.', 'bad');",
    "setNotice('Edited message ' + idRaw + '.');",
    "const editedText = text.trim() ? text : files.length + (files.length === 1 ? ' file' : ' files');",
    "logEntry('ok', label + ' · edited message ' + idRaw + ' · ' + editedText);",
    "pinMessage: field('pinMessage') ? field('pinMessage').checked : config.pinMessage === true,",
    'config.pinMessage,',
    "if (field('pinMessage')) field('pinMessage').checked = config.pinMessage === true;",
    'if (candidate.pinMessage) {',
    "setNotice('Pin needs token mode.', 'bad');",
    'pinMessage: frozen.pinMessage === true,',
    'if (!result.dry && cfg.pinMessage && result.id && !isWebhook) {',
    'const pinned = await API.pinMessage({',
    'runPinned = 0;',
    'runPinned += 1;',
    "logEntry('ok', sendLabel + ' · pinned · ' + text);",
    "logEntry('warn', sendLabel + ' · pin failed: ' + pinned.error);",
    'pinned: runPinned,',
    "+ (receipt.pinned ? ' · pinned ' + receipt.pinned : '')",
    "if (field('editMessageId')) field('editMessageId').value = '';",
    "if (field('editText')) field('editText').value = '';",
    "paintEditHint();",
    "for (const id of ['editMessageId', 'editText', 'editThreadId']) {",
    "if (input.id === 'editMessageId') {",
    "if (input.id === 'editText' || input.id === 'editThreadId') {",
    "editBox: $('#editBox'),",
    "editHint: $('#editHint'),",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.84.0', () => {
  assert.equal(pkg.version, '1.84.0');
  assert.match(built, /\/\/ @version\s+1.84.0\b/);
  assert.ok(ui.includes("const VERSION = '1.84.0';"));
  assert.match(meta, /\/\/ @version\s+1.84.0\b/);
  assert.match(changelog, /^## 1\.84\.0 /m);
  assert.match(readme, /1\.84\.0/);
  assert.ok(verify.includes('## 75. Pin after send, edit message and is_spoiler metadata (1.63.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND121.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.63.0.md')));
  assert.equal(pkg.scripts['test:round121'], 'node tools/round121-check.js');
});

test('the built bundle carries pin after send, edit message and is_spoiler metadata', () => {
  for (const pin of [
    'pinMessage',
    'pinUrl',
    'editMessageUrl',
    'editBody',
    'editMessage',
    'is_spoiler',
    'This channel already has 50 pins.',
    'Cannot pin a system message.',
    'Add the new message text.',
    'New message text is over 2000 characters.',
    'Edit message ID must be 15 to 22 digits.',
    'Pin needs token mode.',
    'pinned',
    'id="editBox"',
    'id="pinMessage"',
    'data-act="editMessage"',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
