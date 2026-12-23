'use strict';

// Round 112: file attachments.
// - checkFiles: up to 10 files, 20 MiB each, 25 MiB total.
// - buildUploadRequest: multipart/form-data with payload_json and files[n].
// - send and createForumThread use multipart when files are present.
// - Panel: attachment box, list, remove, clear, preflight note and receipt line.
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

const CHANNEL = '123456789012345678';
const MESSAGE = '987654321098765432';
const TOKEN = 'test-token.payload.signature';
const MB = 1024 * 1024;

function file(name, text, type) {
  return new File([text == null ? 'x' : text], name || 'note.txt', { type: type || 'text/plain' });
}

// --- File checks ---------------------------------------------------------

test('checkFiles accepts up to 10 files and 20 MiB each and 25 MiB total', () => {
  assert.deepEqual(api.checkFiles([]), { ok: true, count: 0, bytes: 0, error: '' });
  assert.deepEqual(api.checkFiles(null), { ok: true, count: 0, bytes: 0, error: '' });
  assert.deepEqual(api.checkFiles([{ size: 5 }]), { ok: true, count: 1, bytes: 5, error: '' });
  assert.equal(api.checkFiles(Array.from({ length: 10 }, () => ({ size: 1 }))).ok, true);
  assert.equal(api.checkFiles(Array.from({ length: 11 }, () => ({ size: 1 }))).error, 'Attach up to 10 files.');
  assert.equal(api.checkFiles([{ size: 20 * MB }]).ok, true);
  assert.equal(api.checkFiles([{ size: 20 * MB + 1 }]).error, 'A file is over 20 MiB.');
  assert.equal(api.checkFiles([{ size: 13 * MB }, { size: 13 * MB }]).error, 'Attachments are over 25 MiB in total.');
  assert.equal(api.checkFiles([{ size: 'x' }]).error, 'A file has no size.');
  assert.equal(api.checkFiles([{ size: -1 }]).error, 'A file has no size.');
});

// --- Multipart request ---------------------------------------------------

test('buildUploadRequest builds multipart form with payload_json and files[n]', async () => {
  const files = [file('note.txt', 'hello'), file('pic.png', 'world', 'image/png')];
  const request = api.buildUploadRequest(CHANNEL, TOKEN, 'hi', {
    nonce: 'n1',
    noPings: true,
    silent: true,
    noEmbeds: true,
    replyTo: MESSAGE,
    tts: true,
  }, files);
  assert.equal(request.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages');
  assert.equal(request.url.includes(TOKEN), false, 'the token stays out of the URL');
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Authorization, TOKEN);
  assert.equal('Content-Type' in request.options.headers, false, 'the browser sets the multipart boundary');
  assert.ok(request.options.body instanceof FormData, 'the body is a FormData');
  const payload = JSON.parse(request.options.body.get('payload_json'));
  assert.deepEqual(payload, {
    content: 'hi',
    nonce: 'n1',
    enforce_nonce: true,
    message_reference: { message_id: MESSAGE, channel_id: CHANNEL, fail_if_not_exists: false },
    tts: true,
    allowed_mentions: { parse: [], replied_user: false },
    flags: 4100,
  });
  const first = request.options.body.get('files[0]');
  const second = request.options.body.get('files[1]');
  assert.equal(first.name, 'note.txt');
  assert.equal(await first.text(), 'hello');
  assert.equal(second.name, 'pic.png');
  assert.equal(await second.text(), 'world');
});

test('buildUploadRequest rejects bad files and missing token', () => {
  assert.throws(() => api.buildUploadRequest('bad', TOKEN, 'hi', {}, [file()]), /Channel ID is not valid/);
  assert.throws(() => api.buildUploadRequest(CHANNEL, '', 'hi', {}, [file()]), /Add a token/);
  assert.throws(() => api.buildUploadRequest(CHANNEL, TOKEN, 'hi', {}, Array.from({ length: 11 }, () => file())), /Attach up to 10 files/);
  assert.throws(() => api.buildUploadRequest(CHANNEL, TOKEN, 'hi', {}, [{ size: 21 * MB }]), /A file is over 20 MiB/);
});

test('send uses multipart when files are present and JSON when not', async () => {
  let seen = null;
  const withFile = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    files: [file('note.txt', 'hello')],
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(withFile.ok, true);
  assert.equal(withFile.id, MESSAGE);
  assert.ok(seen.options.body instanceof FormData, 'the upload uses FormData');
  assert.equal('Content-Type' in seen.options.headers, false, 'the upload has no JSON Content-Type');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(JSON.parse(seen.options.body.get('payload_json')).content, 'hi');
  assert.equal(seen.options.body.get('files[0]').name, 'note.txt');
  let plain = null;
  const withoutFile = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    fetchImpl: async (url, options) => {
      plain = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(withoutFile.ok, true);
  assert.equal(typeof plain.options.body, 'string', 'a plain send keeps the JSON body');
  assert.equal(plain.options.headers['Content-Type'], 'application/json');
  let called = false;
  const dry = await api.send({ dryRun: true, files: [file()], fetchImpl: async () => { called = true; } });
  assert.equal(dry.dry, true);
  assert.equal(called, false, 'a dry run makes no request');
});

test('send returns a clear error for a bad file list before any request', async () => {
  let called = false;
  const result = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    files: Array.from({ length: 11 }, () => file()),
    fetchImpl: async () => { called = true; return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) }; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'Attach up to 10 files.');
  assert.equal(called, false, 'bad files make no request');
});

test('createForumThread sends multipart when files are present', async () => {
  let seen = null;
  const result = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'My thread',
    content: 'starter',
    appliedTags: ['111'],
    autoArchiveDuration: 1440,
    files: [file('note.txt', 'hello')],
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE, name: 'My thread', type: 11, message: { id: MESSAGE } }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.id, MESSAGE);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/threads');
  assert.ok(seen.options.body instanceof FormData, 'the thread upload uses FormData');
  assert.equal('Content-Type' in seen.options.headers, false, 'the thread upload has no JSON Content-Type');
  assert.deepEqual(JSON.parse(seen.options.body.get('payload_json')), {
    name: 'My thread',
    message: { content: 'starter' },
    applied_tags: ['111'],
    auto_archive_duration: 1440,
  });
  assert.equal(seen.options.body.get('files[0]').name, 'note.txt');
});

test('createForumThread rejects bad files before any request', async () => {
  let called = false;
  const result = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'My thread',
    content: 'starter',
    files: Array.from({ length: 11 }, () => file()),
    fetchImpl: async () => { called = true; return { status: 200, headers: {}, json: async () => ({}) }; },
  });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'Attach up to 10 files.');
  assert.equal(called, false, 'bad files make no request');
});

// --- Core helpers --------------------------------------------------------

test('formatBytes prints short sizes', () => {
  assert.equal(core.formatBytes(0), '0 B');
  assert.equal(core.formatBytes(1023), '1023 B');
  assert.equal(core.formatBytes(1024), '1 KB');
  assert.equal(core.formatBytes(1536), '1.5 KB');
  assert.equal(core.formatBytes(1024 * 1024), '1 MB');
  assert.equal(core.formatBytes(1.5 * 1024 * 1024), '1.5 MB');
  assert.equal(core.formatBytes(-5), '0 B');
  assert.equal(core.formatBytes('x'), '0 B');
});

test('preflight names attachments when files are selected', () => {
  const two = core.preflight({ messages: ['hi'] }, { attachments: 2 });
  assert.equal(two.attachments, 2);
  assert.ok(two.notes.includes('sends 2 attachments'));
  const one = core.preflight({ messages: ['hi'] }, { attachments: 1 });
  assert.ok(one.notes.includes('sends 1 attachment'));
  const none = core.preflight({ messages: ['hi'] }, { attachments: 0 });
  assert.equal(none.attachments, 0);
  assert.equal(none.notes.some((note) => note.includes('attachment')), false);
});

test('runReceipt adds an Attachments line only when files are set', () => {
  const two = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, dryRun: false, channel: '#x', attachments: 2 });
  assert.equal(two.attachments, 2);
  assert.match(two.text, /Attachments: 2 files/);
  const one = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, dryRun: false, channel: '#x', attachments: 1 });
  assert.match(one.text, /Attachments: 1 file/);
  const none = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, dryRun: false, channel: '#x' });
  assert.equal(none.attachments, 0);
  assert.equal(/Attachments:/.test(none.text), false);
});

// --- Panel wiring --------------------------------------------------------

test('the panel ships the attachment box, list and clear button', () => {
  assert.ok(shell.includes('id="attachBox"'), 'attachment box');
  assert.ok(shell.includes('id="attachFiles"'), 'file input');
  assert.ok(shell.includes('id="attachList"'), 'file list');
  assert.ok(shell.includes('id="attachHint"'), 'file hint');
  assert.ok(shell.includes('data-act="clearAttachments"'), 'clear files button');
  assert.ok(ui.includes('function paintAttachments()'), 'attachment painter');
  assert.ok(ui.includes('function addAttachments(fileList)'), 'add files handler');
  assert.ok(ui.includes('function removeAttachment(index)'), 'remove file handler');
  assert.ok(ui.includes('function clearAttachments()'), 'clear files handler');
  assert.ok(ui.includes('API.checkFiles'), 'file check call');
  assert.ok(ui.includes('C.formatBytes'), 'file size text');
  assert.ok(ui.includes('files: runFiles.slice(),'), 'run loop files');
  assert.ok(ui.includes('files: attachmentFiles.slice(),'), 'thread files');
  assert.ok(ui.includes('attachments: attachmentFiles.slice(),'), 'frozen attachments');
  assert.ok(ui.includes('attachments: meta.attachments ? meta.attachments.length : 0,'), 'receipt attachments');
  assert.ok(ui.includes('attachments,'), 'preflight attachments');
  assert.ok(boot.includes('files: Array.isArray(api.files) ? api.files : [],'), 'boot passes files');
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.74.0', () => {
  assert.equal(pkg.version, '1.74.0');
  assert.match(built, /\/\/ @version\s+1\.74\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.74.0';"));
  assert.match(meta, /\/\/ @version\s+1\.74\.0\b/);
  assert.match(changelog, /^## 1\.74\.0 /m);
  assert.match(readme, /1\.74\.0/);
  assert.ok(verify.includes('## 66. File attachments (1.54.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND112.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.54.0.md')));
  assert.equal(pkg.scripts['test:round112'], 'node tools/round112-check.js');
});

test('the built bundle carries the round 112 code', () => {
  for (const pin of [
    'function checkFiles(files)',
    'function buildUploadRequest(id, value, content, options, files)',
    'function paintAttachments()',
    'function addAttachments(fileList)',
    'function removeAttachment(index)',
    'function clearAttachments()',
    'id="attachFiles"',
    'id="attachList"',
    'data-act="clearAttachments"',
    'files: Array.isArray(api.files) ? api.files : []',
  ]) {
    assert.ok(built.includes(pin), 'built bundle has ' + pin);
  }
});
