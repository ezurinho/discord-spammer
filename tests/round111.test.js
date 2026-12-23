'use strict';

// Round 111: delete sent messages, delete after send, clearer errors, channel
// filter and forum archive time.
// - Delete message: DELETE /channels/{id}/messages/{mid}, own messages need no
//   extra permission, 404 code 10008 counts as already gone.
// - Delete sent: the receipt button deletes the messages of the last live run.
// - Delete after: TIMING field in seconds, 0 = off. A live send schedules one
//   delete after the delay. A failure logs a warning and the send still counts.
// - Clear errors: common Discord codes get short, clear text.
// - Channel filter and forum archive time in the panel.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const api = require('../src/api.js');
const doctor = require('../src/doctor.js');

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
const MESSAGE = '987654321098765432';
const TOKEN = 'test-token.payload.signature';

// --- Delete message API --------------------------------------------------

test('deleteMessageUrl follows the page origin and checks the IDs', () => {
  assert.equal(api.deleteMessageUrl(CHANNEL, MESSAGE), 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE);
  assert.equal(api.deleteMessageUrl(CHANNEL, MESSAGE, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE);
  assert.equal(api.deleteMessageUrl(CHANNEL, MESSAGE, 'https://canary.discord.com'), 'https://canary.discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE);
  assert.throws(() => api.deleteMessageUrl('bad', MESSAGE), /Channel ID is not valid/);
  assert.throws(() => api.deleteMessageUrl(CHANNEL, 'bad'), /Message ID is not valid/);
});

test('deleteMessage sends DELETE with the token in the header and returns ok on 204', async () => {
  let seen = null;
  const result = await api.deleteMessage({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.url.includes(TOKEN), false, 'the token stays out of the URL');
  assert.equal(result.ok, true);
  assert.equal(result.id, MESSAGE);
});

test('deleteMessage treats 404 code 10008 as already gone', async () => {
  const result = await api.deleteMessage({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    fetchImpl: async () => ({
      status: 404,
      headers: {},
      json: async () => ({ code: 10008, message: 'Unknown Message' }),
    }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.already, true);
  assert.equal(result.id, MESSAGE);
});

test('deleteMessage checks its inputs before any request', async () => {
  let called = false;
  const fetchImpl = async () => { called = true; return { status: 204, headers: {}, json: async () => null }; };
  assert.equal((await api.deleteMessage({ channelId: 'bad', messageId: MESSAGE, token: TOKEN, fetchImpl })).error, 'Channel ID is not valid.');
  assert.equal((await api.deleteMessage({ channelId: CHANNEL, messageId: 'bad', token: TOKEN, fetchImpl })).error, 'Message ID is not valid.');
  assert.equal((await api.deleteMessage({ channelId: CHANNEL, messageId: MESSAGE, token: '', fetchImpl })).error, 'Add a token.');
  assert.equal(called, false, 'bad input makes no request');
});

test('deleteMessage names the real error for 400, 401, 403, 404, 429 and network', async () => {
  const reply = (status, body, headers) => async () => ({ status, headers: headers || {}, json: async () => body });
  const base = { channelId: CHANNEL, messageId: MESSAGE, token: TOKEN };
  assert.equal((await api.deleteMessage({ ...base, fetchImpl: reply(401, {}) })).error, 'Token expired or invalid.');
  assert.equal((await api.deleteMessage({ ...base, fetchImpl: reply(403, {}) })).error, 'No permission to delete that message.');
  assert.equal((await api.deleteMessage({ ...base, fetchImpl: reply(403, { code: 50013 }) })).error, 'Missing permission in that channel.');
  assert.equal((await api.deleteMessage({ ...base, fetchImpl: reply(404, {}) })).error, 'Message or channel not found.');
  const limited = await api.deleteMessage({ ...base, fetchImpl: reply(429, { retry_after: 2.5 }) });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2.5);
  assert.equal((await api.deleteMessage({ ...base, fetchImpl: reply(400, { code: 50083, message: 'Thread is archived' }) })).error, 'Thread is archived. Send to an open thread.');
  assert.equal((await api.deleteMessage({ ...base, fetchImpl: reply(400, { message: 'Bad' }) })).error, 'Discord answered 400: Bad.');
  const aborted = await api.deleteMessage({
    ...base,
    fetchImpl: async () => { const error = new Error('aborted'); error.name = 'AbortError'; throw error; },
  });
  assert.equal(aborted.kind, 'network');
  assert.match(aborted.error, /Network timeout/);
});

// --- Clear errors --------------------------------------------------------

test('friendlyError maps common Discord codes and classify uses them', () => {
  assert.equal(api.friendlyError({ code: 50083 }), 'Thread is archived. Send to an open thread.');
  assert.equal(api.friendlyError({ code: 10008 }), 'Message not found. It may be deleted.');
  assert.equal(api.friendlyError({ code: 50006 }), 'Cannot send an empty message.');
  assert.equal(api.friendlyError({ code: 50034 }), 'Message is over 2000 characters.');
  assert.equal(api.friendlyError({ code: 50007 }), 'Cannot send messages to this user.');
  assert.equal(api.friendlyError({ code: 160005 }), 'Thread is locked.');
  assert.equal(api.friendlyError({ code: 160014 }), 'You cannot forward a message you cannot read.');
  assert.equal(api.friendlyError({ code: 50001 }), 'Missing access to that channel.');
  assert.equal(api.friendlyError({ code: 50013 }), 'Missing permission in that channel.');
  assert.equal(api.friendlyError({ code: 99999 }), '');
  assert.equal(api.friendlyError(null), '');
  assert.equal(api.classify(400, { code: 50083, message: 'Thread is archived' }).error, 'Thread is archived. Send to an open thread.');
  assert.equal(api.classify(404, { code: 10008, message: 'Unknown Message' }).error, 'Message not found. It may be deleted.');
  assert.equal(api.classify(403, { code: 50001, message: 'Missing Access' }).error, 'Missing access to that channel.');
  assert.equal(api.classify(403, { code: 50013, message: 'Missing Permissions' }).error, 'Missing permission in that channel.');
  assert.equal(api.classify(403, {}).error, 'No permission in that channel.');
  assert.equal(api.classify(400, { code: 50035, message: 'Invalid Form Body', errors: { content: { _errors: [{ message: 'Must be 2000 or fewer in length.' }] } } }).error, 'Discord answered 400: Invalid Form Body: content: Must be 2000 or fewer in length.');
  assert.equal(api.classify(400, { message: 'Bad' }).error, 'Discord answered 400: Bad.');
});

// --- Delete after config, preflight, receipt and doctor ------------------

test('deleteAfter is off by default and saved only as a real number', () => {
  assert.equal(core.DEFAULTS.deleteAfter, 0);
  assert.equal(core.normalizeConfig({}).deleteAfter, 0);
  assert.equal(core.normalizeConfig({ deleteAfter: 5 }).deleteAfter, 5);
  assert.equal(core.normalizeConfig({ deleteAfter: '12' }).deleteAfter, 12);
  assert.equal(core.normalizeConfig({ deleteAfter: -3 }).deleteAfter, 0);
  assert.equal(core.normalizeConfig({ deleteAfter: 99999 }).deleteAfter, 3600);
  assert.equal(core.normalizeConfig({ deleteAfter: 'yes' }).deleteAfter, 0);
  assert.equal(core.normalizeConfig({ deleteAfter: 1.6 }).deleteAfter, 2);
});

test('preflight names delete after when it is on', () => {
  const on = core.preflight({ messages: ['hi'], deleteAfter: 5 }, {});
  assert.equal(on.deleteAfter, 5);
  assert.ok(on.notes.includes('deletes each message after 5s'));
  const off = core.preflight({ messages: ['hi'], deleteAfter: 0 }, {});
  assert.equal(off.deleteAfter, 0);
  assert.equal(off.notes.some((note) => note.includes('deletes each message')), false);
});

test('runReceipt adds a Delete after line only when deleteAfter is set', () => {
  const on = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, dryRun: false, channel: '#x', deleteAfter: 5 });
  assert.equal(on.deleteAfter, 5);
  assert.match(on.text, /Delete after: 5 s/);
  const off = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, dryRun: false, channel: '#x' });
  assert.equal(off.deleteAfter, 0);
  assert.equal(/Delete after/.test(off.text), false);
});

test('the doctor names the delete after switch', () => {
  const report = doctor.buildReport({
    version: '1.65.0',
    config: { messages: ['hi'], dryRun: false, deleteAfter: 5 },
  });
  const mode = report.rows.find((row) => row.key === 'mode');
  assert.match(mode.detail, /Delete after send is on \(5 s\)\./);
  const off = doctor.buildReport({
    version: '1.65.0',
    config: { messages: ['hi'], dryRun: false, deleteAfter: 0 },
  });
  assert.equal(/Delete after send/.test(off.rows.find((row) => row.key === 'mode').detail), false);
});

// --- Panel wiring --------------------------------------------------------

test('the panel ships the delete sent button, delete after field, filter and archive select', () => {
  assert.ok(shell.includes('data-act="deleteSent"'), 'delete sent button');
  assert.ok(shell.includes('id="deleteAfter"'), 'delete after field');
  assert.ok(shell.includes('id="deleteNote"'), 'delete after note');
  assert.ok(shell.includes('id="channelPickFilter"'), 'channel filter input');
  assert.ok(shell.includes('id="channelPickHint"'), 'channel filter hint');
  assert.ok(shell.includes('id="threadArchive"'), 'thread archive select');
  assert.ok(shell.includes('<b>delete sent</b>') === false, 'the button text is set by paint');
  assert.ok(ui.includes('async function deleteSentMessages()'), 'delete sent handler');
  assert.ok(ui.includes('function paintReceiptDelete()'), 'receipt delete painter');
  assert.ok(ui.includes('function paintDeleteNote()'), 'delete note painter');
  assert.ok(ui.includes('function paintChannelPicker()'), 'channel picker painter');
  assert.ok(ui.includes('function scheduleDelete(entry, delayMs, tokenValue)'), 'delete scheduler');
  assert.ok(ui.includes('async function pumpDeletes()'), 'delete worker');
  assert.ok(ui.includes('API.deleteMessage({'), 'delete call');
  assert.ok(ui.includes('runSentMessages.push(sentEntry)'), 'sent message tracking');
  assert.ok(ui.includes('scheduleDelete(sentEntry, cfg.deleteAfter * 1000, sendToken)'), 'delete after schedule');
  assert.ok(ui.includes('autoArchiveDuration,'), 'archive duration passed');
  assert.ok(ui.includes("if (input.id === 'channelPickFilter')"), 'filter input sync');
  assert.ok(ui.includes("if (refs.threadArchive) refs.threadArchive.value = '';"), 'archive reset');
  assert.ok(ui.includes('lastSentMessages = runSentMessages.slice();'), 'receipt sent list');
  assert.ok(ui.includes('deleteAfter: meta.deleteAfter !== undefined ? meta.deleteAfter : config.deleteAfter,'), 'receipt deleteAfter');
  assert.ok(ui.includes("deleteAfter: field('deleteAfter') ? field('deleteAfter').value : config.deleteAfter,"), 'readForm deleteAfter');
  assert.ok(ui.includes("if (field('deleteAfter')) field('deleteAfter').value = String(config.deleteAfter || 0);"), 'fillForm deleteAfter');
  assert.ok(ui.includes('paintDeleteNote();'), 'paint calls delete note');
  assert.ok(ui.includes('paintReceiptDelete();'), 'receipt calls delete painter');
  assert.ok(ui.includes("const deleteSentButton = shell.querySelector('[data-act=\"deleteSent\"]');"), 'delete sent binding');
  assert.ok(ui.includes("if (deleteSentButton) deleteSentButton.addEventListener('click', deleteSentMessages);"), 'delete sent click');
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.65.0', () => {
  assert.equal(pkg.version, '1.65.0');
  assert.match(built, /\/\/ @version\s+1\.65\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.65.0';"));
  assert.match(meta, /\/\/ @version\s+1\.65\.0\b/);
  assert.match(changelog, /^## 1\.65\.0 /m);
  assert.match(readme, /1\.65\.0/);
  assert.ok(verify.includes('## 65. Delete sent messages, delete after send and clearer errors (1.53.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND111.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.53.0.md')));
  assert.equal(pkg.scripts['test:round111'], 'node tools/round111-check.js');
});

test('the built bundle carries the round 111 code', () => {
  for (const pin of [
    'function deleteMessage(options)',
    'function deleteMessageUrl(id, messageIdValue, origin)',
    'function friendlyError(json)',
    'async function deleteSentMessages()',
    'function paintReceiptDelete()',
    'function paintChannelPicker()',
    'function paintDeleteNote()',
    'data-act="deleteSent"',
    'id="deleteAfter"',
    'id="channelPickFilter"',
    'id="threadArchive"',
  ]) {
    assert.ok(built.includes(pin), 'built bundle has ' + pin);
  }
});
