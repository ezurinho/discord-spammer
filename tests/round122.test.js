'use strict';

// Round 122: pins manager, webhook edit message and use last sent.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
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
const THREAD = '223456789012345678';
const TOKEN = 'test-token.payload.signature';
const WEBHOOK_ID = '123456789012345678';
const WEBHOOK_TOKEN = 'fake-token';
const WEBHOOK = 'https://discord.com/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN;

// --- API: pins manager ------------------------------------------------------

test('pinsUrl uses the current channel pins endpoint', () => {
  assert.equal(api.pinsUrl(CHANNEL), 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/pins');
  assert.throws(() => api.pinsUrl('abc'), { message: 'Channel ID is not valid.' });
});

test('listPins sends a GET, parses rows and keeps the query', async () => {
  let seen = null;
  const result = await api.listPins({
    channelId: CHANNEL,
    token: TOKEN,
    limit: 10,
    before: '2026-12-23T00:00:00.000Z',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          has_more: true,
          items: [
            {
              pinned_at: '2026-12-23T01:02:03.000Z',
              message: {
                id: MESSAGE,
                content: '  hello   pinned   world  ',
                author: { username: 'ezur', global_name: 'Ezur' },
              },
            },
            { pinned_at: '2026-12-23T01:03:04.000Z', message: { id: 'bad' } },
            { pinned_at: '2026-12-23T01:04:05.000Z', message: { id: '823456789012345678', content: 'second', author: { username: 'bob' } } },
          ],
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(result.hasMore, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/pins?limit=10&before=2026-12-23T00%3A00%3A00.000Z');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.pins, [
    { id: MESSAGE, author: 'Ezur', content: 'hello pinned world', pinnedAt: '2026-12-23T01:02:03.000Z' },
    { id: '823456789012345678', author: 'bob', content: 'second', pinnedAt: '2026-12-23T01:04:05.000Z' },
  ]);
});

test('listPins keeps an empty list safe and maps errors', async () => {
  const empty = await api.listPins({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({ items: null }) }),
  });
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.pins, []);
  assert.equal(empty.count, 0);
  const noChannel = await api.listPins({ channelId: 'abc', token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noToken = await api.listPins({ channelId: CHANNEL, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const denied = await api.listPins({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.error, 'Missing permission in that channel.');
  const expired = await api.listPins({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({ message: '401: Unauthorized' }) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
});

test('unpinMessage sends a DELETE with the current pin route', async () => {
  let seen = null;
  const result = await api.unpinMessage({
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
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.body, undefined);
});

test('unpinMessage rejects bad input and reports Discord errors', async () => {
  const noChannel = await api.unpinMessage({ channelId: 'abc', token: TOKEN, messageId: MESSAGE });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noMessage = await api.unpinMessage({ channelId: CHANNEL, token: TOKEN, messageId: 'abc' });
  assert.equal(noMessage.error, 'Message ID is not valid.');
  const noToken = await api.unpinMessage({ channelId: CHANNEL, token: '', messageId: MESSAGE });
  assert.equal(noToken.error, 'Add a token.');
  const denied = await api.unpinMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.error, 'Missing permission in that channel.');
  const gone = await api.unpinMessage({
    channelId: CHANNEL,
    token: TOKEN,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10008, message: 'Unknown Message' }) }),
  });
  assert.equal(gone.error, 'Message not found. It may be deleted.');
});

// --- API: webhook edit message ---------------------------------------------

test('editWebhookMessage patches with the webhook token and thread id', async () => {
  let seen = null;
  const result = await api.editWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    threadId: THREAD,
    content: 'new webhook text',
    noPings: true,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE, content: 'new webhook text' }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.id, MESSAGE);
  assert.equal(seen.url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '/messages/' + MESSAGE + '?thread_id=' + THREAD);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.equal(seen.options.headers.Authorization, undefined);
  assert.deepEqual(JSON.parse(seen.options.body), { content: 'new webhook text', allowed_mentions: { parse: [] } });
});

test('editWebhookMessage reuses a thread id from the webhook URL', async () => {
  let seen = null;
  await api.editWebhookMessage({
    webhookUrl: WEBHOOK + '?thread_id=' + THREAD,
    messageId: MESSAGE,
    content: 'hi',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(seen.url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '/messages/' + MESSAGE + '?thread_id=' + THREAD);
  assert.deepEqual(JSON.parse(seen.options.body), { content: 'hi' });
});

test('editWebhookMessage rejects bad input and maps webhook errors', async () => {
  const badUrl = await api.editWebhookMessage({ webhookUrl: 'nope', messageId: MESSAGE, content: 'hi' });
  assert.equal(badUrl.error, 'Webhook URL is not valid.');
  const badMessage = await api.editWebhookMessage({ webhookUrl: WEBHOOK, messageId: 'abc', content: 'hi' });
  assert.equal(badMessage.error, 'Message ID is not valid.');
  const empty = await api.editWebhookMessage({ webhookUrl: WEBHOOK, messageId: MESSAGE, content: '   ' });
  assert.equal(empty.error, 'Add the new message text.');
  const long = await api.editWebhookMessage({ webhookUrl: WEBHOOK, messageId: MESSAGE, content: 'x'.repeat(2001) });
  assert.equal(long.error, 'New message text is over 2000 characters.');
  const bad = await api.editWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    content: 'hi',
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({ message: '401: Unauthorized' }) }),
  });
  assert.equal(bad.error, 'Webhook token is invalid.');
  const denied = await api.editWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    content: 'hi',
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ message: '403: Forbidden' }) }),
  });
  assert.equal(denied.error, 'Missing access to that webhook.');
  const missing = await api.editWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    content: 'hi',
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10015, message: 'Unknown Webhook' }) }),
  });
  assert.equal(missing.error, 'Webhook message not found.');
  const gone = await api.editWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    content: 'hi',
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10008, message: 'Unknown Message' }) }),
  });
  assert.equal(gone.error, 'Message not found. It may be deleted.');
  const limited = await api.editWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    content: 'hi',
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 2 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the pins fold, webhook thread field and last sent button', () => {
  for (const pin of [
    'id="pinBox"',
    'id="pinHint"',
    'id="pinMessageId"',
    'id="pinList"',
    'id="pinNote"',
    'data-act="pinMessage"',
    'data-act="unpinMessage"',
    'data-act="loadPins"',
    'data-act="useLastSent"',
    'id="editThreadId"',
    'data-webhook-only',
    'PINS',
    'optional · pin or unpin a message',
    'Works in token mode and webhook mode.',
    '.pin-row',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires pin tools, webhook edit and use last sent', () => {
  for (const pin of [
    'let pinList = [];',
    'let pinsLoaded = false;',
    'function paintPinHint()',
    'function paintPins()',
    'async function pinAction(kind, rowId)',
    'function pinMessage()',
    'function unpinMessage()',
    'function unpinPin(id)',
    'async function loadPins()',
    "let hint = 'optional · pin or unpin a message';",
    "hint = 'message ID must be 15 to 22 digits';",
    "hint = 'message ' + raw + ' ready to pin or unpin';",
    "setNotice((isPin ? 'Pin' : 'Unpin') + ' message ID must be 15 to 22 digits.', 'bad');",
    "setNotice((isPin ? 'Pinned' : 'Unpinned') + ' message ' + idRaw + '.');",
    "logEntry('ok', label + ' · ' + (isPin ? 'pinned' : 'unpinned') + ' message ' + idRaw);",
    "pinList = pinList.filter((row) => row.id !== idRaw);",
    "refs.pinNote.textContent = 'Load the pins with a saved token.';",
    "setNotice('Loaded ' + pinList.length + (pinList.length === 1 ? ' pin.' : ' pins.'));",
    "setNotice('No pins in this channel.');",
    "setNotice('Add a token in token mode to load pins.', 'bad');",
    'function lastSentId()',
    'function useLastSent()',
    "setNotice('Send a message first.', 'bad');",
    "setNotice('Last sent message ID filled.');",
    "hint = 'thread ID must be 15 to 22 digits';",
    "(hookMode ? 'edits webhook message ' : 'edits message ') + idRaw + (text.trim() ? ' · ' + text.length + ' chars' : '') + filesText",
    "setNotice('Add a webhook URL first.', 'bad');",
    "setNotice('Webhook URL is not valid.', 'bad');",
    "setNotice('Thread ID must be 15 to 22 digits.', 'bad');",
    '? await API.editWebhookMessage({',
    'webhookUrl: apiState.webhookUrl,',
    'threadId: threadRaw,',
    'const label = hookMode ? webhookLabel() :',
    "if (field('editThreadId')) field('editThreadId').value = '';",
    "if (field('pinMessageId')) field('pinMessageId').value = '';",
    'paintPinHint();',
    'paintPins();',
    "pinBox: $('#pinBox'),",
    "pinHint: $('#pinHint'),",
    "pinList: $('#pinList'),",
    "pinNote: $('#pinNote'),",
    `const useLastSentButton = shell.querySelector('[data-act="useLastSent"]');`,
    `const pinButton = shell.querySelector('[data-act="pinMessage"]');`,
    `const unpinButton = shell.querySelector('[data-act="unpinMessage"]');`,
    `const loadPinsButton = shell.querySelector('[data-act="loadPins"]');`,
    "for (const id of ['editMessageId', 'editText', 'editThreadId']) {",
    "if (input.id === 'editMessageId') {",
    "if (input.id === 'editText' || input.id === 'editThreadId') {",
    "if (input.id === 'pinMessageId') {",
    "input.id === 'editThreadId' || input.id === 'pinMessageId'",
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
  assert.ok(verify.includes('## 76. Pins manager, webhook edit and use last sent (1.64.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND122.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.64.0.md')));
  assert.equal(pkg.scripts['test:round122'], 'node tools/round122-check.js');
});

test('the built bundle carries pins manager, webhook edit and last sent', () => {
  for (const pin of [
    'pinsUrl',
    'listPins',
    'unpinMessage',
    'editWebhookMessage',
    ' message ID must be 15 to 22 digits.',
    'Add a webhook URL first.',
    'Thread ID must be 15 to 22 digits.',
    'Send a message first.',
    'Last sent message ID filled.',
    'id="pinBox"',
    'id="pinMessageId"',
    'id="pinList"',
    'data-act="loadPins"',
    'data-act="useLastSent"',
    'id="editThreadId"',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
