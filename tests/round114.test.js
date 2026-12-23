'use strict';

// Round 114: webhook mode. Send through a Discord webhook URL without a user
// token, with optional username and avatar overrides, files, polls, delete
// sent and delete after. The webhook URL is a secret and stays out of the
// config, the log and the receipt.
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
const MESSAGE = '987654321098765432';

function poll(over) {
  return {
    question: { text: 'Best color?' },
    answers: [{ poll_media: { text: 'green' } }, { poll_media: { text: 'blue' } }],
    duration: 24,
    allow_multiselect: false,
    layout_type: 1,
    ...(over || {}),
  };
}

// --- Webhook URL parsing -------------------------------------------------

test('parseWebhookUrl reads the id, token and optional thread id', () => {
  assert.deepEqual(api.parseWebhookUrl(WEBHOOK), { id: WEBHOOK_ID, token: WEBHOOK_TOKEN, threadId: '' });
  assert.deepEqual(api.parseWebhookUrl('https://discord.com/api/v10/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '/'), {
    id: WEBHOOK_ID,
    token: WEBHOOK_TOKEN,
    threadId: '',
  });
  assert.deepEqual(api.parseWebhookUrl('https://ptb.discord.com/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN), {
    id: WEBHOOK_ID,
    token: WEBHOOK_TOKEN,
    threadId: '',
  });
  assert.deepEqual(api.parseWebhookUrl('https://canary.discordapp.com/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN), {
    id: WEBHOOK_ID,
    token: WEBHOOK_TOKEN,
    threadId: '',
  });
  assert.deepEqual(api.parseWebhookUrl(WEBHOOK + '?thread_id=' + MESSAGE), {
    id: WEBHOOK_ID,
    token: WEBHOOK_TOKEN,
    threadId: MESSAGE,
  });
  assert.deepEqual(api.parseWebhookUrl(WEBHOOK + '?wait=true&thread_id=bad'), {
    id: WEBHOOK_ID,
    token: WEBHOOK_TOKEN,
    threadId: '',
  });
});

test('parseWebhookUrl rejects bad URLs and other hosts', () => {
  for (const value of [
    '',
    null,
    'not a url',
    'http://discord.com/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN,
    'https://evil.example/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN,
    'https://discord.com.evil.example/api/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN,
    'https://discord.com/api/webhooks/123/fake-token',
    'https://discord.com/api/webhooks/' + WEBHOOK_ID + '/',
    'https://discord.com/api/webhooks/' + WEBHOOK_ID + '/bad token',
    'https://discord.com/api/channels/' + WEBHOOK_ID + '/messages',
  ]) {
    assert.equal(api.parseWebhookUrl(value), null, String(value));
  }
});

test('webhook URL builders add wait=true, thread_id and the page origin', () => {
  assert.equal(api.webhookBase(WEBHOOK), 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN);
  assert.equal(api.webhookBase(WEBHOOK, 'https://canary.discord.com'), 'https://canary.discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN);
  assert.equal(api.webhookExecuteUrl(WEBHOOK), 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '?wait=true');
  assert.equal(api.webhookExecuteUrl(WEBHOOK + '?thread_id=' + MESSAGE), 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '?wait=true&thread_id=' + MESSAGE);
  assert.equal(api.webhookExecuteUrl(WEBHOOK, { threadId: MESSAGE }), 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '?wait=true&thread_id=' + MESSAGE);
  assert.equal(api.webhookMessageUrl(WEBHOOK, MESSAGE), 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '/messages/' + MESSAGE);
  assert.equal(api.webhookMessageUrl(WEBHOOK, MESSAGE, { threadId: MESSAGE }), 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '/messages/' + MESSAGE + '?thread_id=' + MESSAGE);
  assert.throws(() => api.webhookBase('bad'), /Webhook URL is not valid/);
  assert.throws(() => api.webhookExecuteUrl('bad'), /Webhook URL is not valid/);
  assert.throws(() => api.webhookMessageUrl(WEBHOOK, 'bad'), /Message ID is not valid/);
});

test('webhookRunKey pins the webhook id, not the token', () => {
  assert.equal(api.webhookRunKey(WEBHOOK), 'webhook:' + WEBHOOK_ID);
  assert.equal(api.webhookRunKey('bad'), '');
  assert.equal(api.webhookRunKeyAllows('webhook:' + WEBHOOK_ID, WEBHOOK), true);
  assert.equal(api.webhookRunKeyAllows('webhook:' + WEBHOOK_ID, WEBHOOK + '?thread_id=' + MESSAGE), true);
  assert.equal(api.webhookRunKeyAllows('webhook:999999999999999999', WEBHOOK), false);
  assert.equal(api.webhookRunKeyAllows('api:' + WEBHOOK_ID, WEBHOOK), false);
  assert.equal(api.webhookRunKeyAllows('webhook:' + WEBHOOK_ID, 'bad'), false);
});

// --- Webhook info --------------------------------------------------------

test('webhookInfo reads the webhook name and channel without an auth header', async () => {
  let seen = null;
  const info = await api.webhookInfo({
    webhookUrl: WEBHOOK,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({ id: WEBHOOK_ID, name: 'News bot', channel_id: '111111111111111111', guild_id: '222222222222222222', type: 1 }),
      };
    },
  });
  assert.equal(info.ok, true);
  assert.equal(info.name, 'News bot');
  assert.equal(info.channelId, '111111111111111111');
  assert.equal(info.guildId, '222222222222222222');
  assert.equal(info.type, 1);
  assert.equal(seen.url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN);
  assert.equal(seen.options.method, undefined);
  assert.equal(seen.options.headers.Authorization, undefined);
  assert.equal(JSON.stringify(info).includes(WEBHOOK_TOKEN), false, 'the token stays out of the result');
});

test('webhookInfo names bad token, missing access, missing webhook and rate limits', async () => {
  const reply = (status, json, headers) => async () => ({ status, headers: headers || {}, json: async () => json });
  const bad = await api.webhookInfo({ webhookUrl: WEBHOOK, fetchImpl: reply(401, { message: '401: Unauthorized' }) });
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'Webhook token is invalid.');
  const denied = await api.webhookInfo({ webhookUrl: WEBHOOK, fetchImpl: reply(403, { message: 'Missing Access' }) });
  assert.equal(denied.error, 'Missing access to that webhook.');
  const gone = await api.webhookInfo({ webhookUrl: WEBHOOK, fetchImpl: reply(404, { message: 'Unknown Webhook', code: 10015 }) });
  assert.equal(gone.error, 'Webhook not found. Check the webhook URL.');
  const limited = await api.webhookInfo({ webhookUrl: WEBHOOK, fetchImpl: reply(429, { retry_after: 2.5 }) });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2.5);
  const other = await api.webhookInfo({ webhookUrl: WEBHOOK, fetchImpl: reply(500, { message: 'boom' }) });
  assert.equal(other.ok, false);
  assert.match(other.error, /Discord answered 500: boom/);
  const invalid = await api.webhookInfo({ webhookUrl: 'bad' });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.error, 'Webhook URL is not valid.');
});

// --- Execute webhook -----------------------------------------------------

test('sendWebhook posts JSON with wait=true and no auth header', async () => {
  let seen = null;
  const result = await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hello',
    username: 'News bot',
    avatarUrl: 'https://example.com/a.png',
    tts: true,
    noPings: true,
    silent: true,
    noEmbeds: true,
    poll: poll(),
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.id, MESSAGE);
  assert.equal(seen.url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '?wait=true');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, undefined);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  const body = JSON.parse(seen.options.body);
  assert.equal(body.content, 'hello');
  assert.equal(body.username, 'News bot');
  assert.equal(body.avatar_url, 'https://example.com/a.png');
  assert.equal(body.tts, true);
  assert.deepEqual(body.allowed_mentions, { parse: [] });
  assert.equal(body.flags, api.NO_EMBEDS_FLAG | 4096);
  assert.equal(body.poll.question.text, 'Best color?');
  assert.equal(body.nonce, undefined);
  assert.equal(body.enforce_nonce, undefined);
});

test('sendWebhook skips optional fields and dry run makes no call', async () => {
  let called = false;
  const dry = await api.sendWebhook({ webhookUrl: WEBHOOK, content: 'hi', dryRun: true, fetchImpl: async () => { called = true; } });
  assert.equal(dry.ok, true);
  assert.equal(dry.dry, true);
  assert.equal(called, false);
  let seen = null;
  await api.sendWebhook({
    webhookUrl: WEBHOOK,
    content: 'hi',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  const body = JSON.parse(seen.options.body);
  assert.deepEqual(Object.keys(body), ['content']);
  assert.equal(seen.url.includes('thread_id'), false);
});

test('sendWebhook uses multipart with payload_json and files', async () => {
  let seen = null;
  const file = new File(['hello'], 'note.txt', { type: 'text/plain' });
  const result = await api.sendWebhook({
    webhookUrl: WEBHOOK + '?thread_id=' + MESSAGE,
    content: 'with file',
    username: 'Bot',
    poll: poll(),
    files: [file],
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '?wait=true&thread_id=' + MESSAGE);
  assert.equal(seen.options.headers.Authorization, undefined);
  assert.equal(seen.options.headers['Content-Type'], undefined);
  assert.equal(seen.options.body instanceof FormData, true);
  const payload = JSON.parse(seen.options.body.get('payload_json'));
  assert.equal(payload.content, 'with file');
  assert.equal(payload.username, 'Bot');
  assert.equal(payload.poll.answers.length, 2);
  assert.equal(seen.options.body.get('files[0]').name, 'note.txt');
});

test('sendWebhook rejects a bad poll or bad URL before any request', async () => {
  let called = false;
  const fetchImpl = async () => { called = true; return { status: 200, headers: {}, json: async () => ({}) }; };
  const badPoll = await api.sendWebhook({ webhookUrl: WEBHOOK, content: 'hi', poll: poll({ duration: 0 }), fetchImpl });
  assert.equal(badPoll.ok, false);
  assert.match(badPoll.error, /1 to 768 hours/);
  const badUrl = await api.sendWebhook({ webhookUrl: 'bad', content: 'hi', fetchImpl });
  assert.equal(badUrl.ok, false);
  assert.equal(badUrl.error, 'Webhook URL is not valid.');
  assert.equal(called, false);
});

test('sendWebhook maps webhook errors and keeps retryable server errors', async () => {
  const reply = (status, json, headers) => async () => ({ status, headers: headers || {}, json: async () => json });
  const bad = await api.sendWebhook({ webhookUrl: WEBHOOK, content: 'hi', fetchImpl: reply(401, { message: '401: Unauthorized' }) });
  assert.equal(bad.ok, false);
  assert.equal(bad.kind, 'other');
  assert.equal(bad.error, 'Webhook token is invalid. Check the webhook URL.');
  const denied = await api.sendWebhook({ webhookUrl: WEBHOOK, content: 'hi', fetchImpl: reply(403, { message: 'Missing Access' }) });
  assert.equal(denied.error, 'Missing access to that webhook.');
  const gone = await api.sendWebhook({ webhookUrl: WEBHOOK, content: 'hi', fetchImpl: reply(404, { message: 'Unknown Webhook' }) });
  assert.equal(gone.error, 'Webhook not found. Check the webhook URL.');
  const limited = await api.sendWebhook({ webhookUrl: WEBHOOK, content: 'hi', fetchImpl: reply(429, { retry_after: 1.5 }) });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 1.5);
  const server = await api.sendWebhook({ webhookUrl: WEBHOOK, content: 'hi', fetchImpl: reply(502, { message: 'bad gateway' }) });
  assert.equal(server.retryable, true);
  assert.equal(server.serverError, true);
});

// --- Delete webhook message ---------------------------------------------

test('deleteWebhookMessage deletes with the webhook token and treats 10008 as gone', async () => {
  let seen = null;
  const ok = await api.deleteWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(ok.ok, true);
  assert.equal(ok.id, MESSAGE);
  assert.equal(seen.url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK_ID + '/' + WEBHOOK_TOKEN + '/messages/' + MESSAGE);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers.Authorization, undefined);
  const already = await api.deleteWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10008, message: 'Unknown Message' }) }),
  });
  assert.equal(already.ok, true);
  assert.equal(already.already, true);
  const missing = await api.deleteWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10015, message: 'Unknown Webhook' }) }),
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'Webhook message not found.');
  const bad = await api.deleteWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({ message: '401: Unauthorized' }) }),
  });
  assert.equal(bad.error, 'Webhook token is invalid.');
  const limited = await api.deleteWebhookMessage({
    webhookUrl: WEBHOOK,
    messageId: MESSAGE,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 2 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
});

// --- Preflight and doctor ------------------------------------------------

test('preflight adds a webhook note only in webhook mode', () => {
  const plain = core.preflight({ messages: ['hi'], dryRun: true }, { now: 1000 });
  assert.equal(plain.webhook, false);
  assert.equal(plain.notes.includes('sends by webhook'), false);
  const hook = core.preflight({ messages: ['hi'], dryRun: true }, { now: 1000, webhook: true });
  assert.equal(hook.webhook, true);
  assert.ok(hook.notes.includes('sends by webhook'));
  assert.match(hook.detail, /sends by webhook/);
});

test('doctor names webhook mode, the webhook name and the token as not used', () => {
  const report = doctor.buildReport({
    version: '1.65.0',
    config: { messages: ['hi'], dryRun: false },
    api: { mode: 'webhook', webhook: true, webhookOk: true, webhookName: 'News bot', webhookChannelId: '111111111111111111' },
  });
  const account = report.rows.find((row) => row.key === 'account');
  const token = report.rows.find((row) => row.key === 'tokenAccount');
  const channel = report.rows.find((row) => row.key === 'channel');
  assert.equal(account.value, 'webhook saved');
  assert.equal(account.state, 'ok');
  assert.match(account.detail, /webhook URL stays in this browser/);
  assert.equal(token.value, 'not used');
  assert.equal(token.state, 'info');
  assert.equal(channel.value, 'webhook "News bot"');
  assert.equal(channel.state, 'ok');
  assert.match(channel.detail, /111111111111111111/);
  const bad = doctor.buildReport({
    version: '1.65.0',
    config: { messages: ['hi'], dryRun: false },
    api: { mode: 'webhook', webhook: true, webhookOk: false },
  });
  assert.equal(bad.rows.find((row) => row.key === 'account').value, 'bad webhook URL');
  assert.equal(bad.rows.find((row) => row.key === 'account').state, 'bad');
  assert.equal(bad.rows.find((row) => row.key === 'channel').value, 'no webhook');
  const none = doctor.buildReport({
    version: '1.65.0',
    config: { messages: ['hi'], dryRun: false },
    api: { mode: 'webhook', webhook: false, webhookOk: false },
  });
  assert.equal(none.rows.find((row) => row.key === 'account').value, 'no webhook');
});

// --- Panel wiring --------------------------------------------------------

test('the shell ships the send mode switch and the webhook fields', () => {
  assert.ok(shell.includes('data-api-mode="token"'));
  assert.ok(shell.includes('data-api-mode="webhook"'));
  assert.ok(shell.includes('id="tokenFields"'));
  assert.ok(shell.includes('id="webhookFields"'));
  assert.ok(shell.includes('id="apiWebhook"'));
  assert.ok(shell.includes('id="webhookState"'));
  assert.ok(shell.includes('id="webhookName"'));
  assert.ok(shell.includes('id="webhookAvatar"'));
  assert.ok(shell.includes('data-act="showWebhook"'));
  assert.ok(shell.includes('data-act="checkWebhook"'));
  assert.ok(shell.includes('id="apiNote"'));
  assert.ok(shell.includes('id="apiSub"'));
  assert.ok(shell.includes('data-token-only'));
  assert.ok(shell.includes('data-webhook-only'));
  assert.ok(shell.includes('.seg.api-mode'));
});

test('the panel stores the webhook URL in its own secret store', () => {
  assert.ok(ui.includes("const STORE_WEBHOOK = 'ds.webhook.v1';"));
  assert.ok(ui.includes('function loadWebhook() {'));
  assert.ok(ui.includes('function saveWebhook() {'));
  assert.ok(ui.includes('function clearWebhook() {'));
  assert.ok(ui.includes('gm.get(STORE_WEBHOOK)'));
  assert.ok(ui.includes('gm.set(STORE_WEBHOOK, raw)'));
  assert.ok(ui.includes('gm.del(STORE_WEBHOOK)'));
  assert.ok(ui.includes("typeof GM_getValue === 'function'"));
  assert.ok(ui.includes("typeof GM_setValue === 'function'"));
  assert.ok(ui.includes("typeof GM_deleteValue === 'function'"));
  const save = ui.slice(ui.indexOf('function saveApi() {'), ui.indexOf('// Recent channels:'));
  assert.equal(save.includes('webhookUrl'), false, 'saveApi never writes the webhook URL to ds.api.v1');
  assert.equal(save.includes('token:'), false, 'saveApi never writes the token');
  assert.ok(save.includes('saveWebhook();'));
  assert.ok(ui.includes('function paintApiMode() {'));
  assert.ok(ui.includes('function setApiMode(next) {'));
  assert.ok(ui.includes('function toggleWebhook() {'));
  assert.ok(ui.includes('async function checkWebhook() {'));
  assert.ok(ui.includes('function webhookMode() {'));
  assert.ok(ui.includes('function webhookLabel() {'));
});

test('the panel paints webhook state, readiness and preflight', () => {
  assert.ok(ui.includes("node.textContent = 'Add a webhook URL.';"));
  assert.ok(ui.includes("node.textContent = 'Webhook URL is not valid.';"));
  assert.ok(ui.includes("node.textContent = 'Not checked. Press Check webhook to read its name.';"));
  assert.ok(ui.includes("node.textContent = 'Webhook' + name + channel + ' · ready';"));
  assert.ok(ui.includes("stateNode.textContent = 'No webhook saved. Paste the webhook URL from Discord.';"));
  assert.ok(ui.includes("stateNode.textContent = 'Webhook URL is not valid.';"));
  assert.ok(ui.includes("stateNode.textContent = 'Webhook URL saved in this browser.';"));
  assert.ok(ui.includes("tokenOk ? (webhook ? 'webhook' : 'ready') : 'missing'"));
  assert.ok(ui.includes("if (webhookMode()) return { id: '', label: webhookLabel() };"));
  assert.ok(ui.includes("const webhook = webhookMode();"));
  assert.ok(ui.includes("webhook ? 'webhook' : 'token',"));
  assert.ok(ui.includes('webhook,'));
  assert.ok(ui.includes("refs.channel.textContent = webhookMode() ? webhookLabel() : (apiChannel && apiChannel.name ? '#' + apiChannel.name : channelLabel);"));
  assert.ok(ui.includes("if (webhookMode()) {\n      box.hidden = true;"));
});

test('startRun blocks token-only features in webhook mode and freezes the webhook', () => {
  const start = ui.slice(ui.indexOf('async function startRun() {'), ui.indexOf('function wait(ms, id)'));
  assert.ok(start.includes("setNotice('Reply to message works with token mode only.', 'bad');"));
  assert.ok(start.includes("setNotice('Reactions work with token mode only.', 'bad');"));
  assert.ok(start.includes("setNotice('Publish works with token mode only.', 'bad');"));
  assert.ok(start.includes("setNotice('Webhook URL is not valid.', 'bad');"));
  assert.ok(start.includes('const runWebhookUrl = apiState.webhookUrl;'));
  assert.ok(start.includes('const runWebhookName = apiState.webhookUsername;'));
  assert.ok(start.includes('const runWebhookAvatar = apiState.webhookAvatar;'));
  assert.ok(start.includes('const info = await API.webhookInfo({ webhookUrl: runWebhookUrl, origin });'));
  assert.ok(start.includes('if (webhook) runKey = API.webhookRunKey(runWebhookUrl);'));
  assert.ok(start.includes('webhookUrl: runWebhookUrl,'));
  assert.ok(start.includes('webhookName: runWebhookName,'));
  assert.ok(start.includes('webhookAvatar: runWebhookAvatar,'));
  assert.ok(start.includes('webhookLabel: startLabel,'));
});

test('the run loop sends through the webhook and deletes through it too', () => {
  assert.ok(ui.includes("const isWebhook = Boolean(runMeta && runMeta.mode === 'webhook');"));
  assert.ok(ui.includes("const webhookUrl = runMeta ? runMeta.webhookUrl || '' : '';"));
  assert.ok(ui.includes("const webhookName = runMeta ? runMeta.webhookName || '' : '';"));
  assert.ok(ui.includes("const webhookAvatar = runMeta ? runMeta.webhookAvatar || '' : '';"));
  assert.ok(ui.includes('const labelFor = (channelId) => (isWebhook ? webhookLabel : API.target({ channelId, name: names[channelId] && names[channelId].name }));'));
  assert.ok(ui.includes("webhookUrl: isWebhook ? webhookUrl : '',"));
  assert.ok(ui.includes("username: isWebhook ? webhookName : '',"));
  assert.ok(ui.includes("avatarUrl: isWebhook ? webhookAvatar : '',"));
  assert.ok(ui.includes("webhookUrl: isWebhook ? webhookUrl : '',"));
  assert.ok(ui.includes('result = item.webhookUrl\n            ? await API.deleteWebhookMessage({'));
  assert.ok(ui.includes('result = item.webhookUrl\n          ? await API.deleteWebhookMessage({'));
  assert.ok(ui.includes('const needsToken = list.some((item) => !item.webhookUrl);'));
  assert.ok(ui.includes('if (needsToken && (!TOKEN || !TOKEN.isToken(tokenValue))) {'));
});

test('boot.send routes webhook sends and pins the webhook id', () => {
  const send = boot.slice(boot.indexOf('function send(text, config, expectedKey, api) {'), boot.indexOf('function errorText(error)'));
  assert.ok(send.includes('const webhook = Boolean(api && api.webhookUrl);'));
  assert.ok(send.includes('if (expectedKey && !API.webhookRunKeyAllows(expectedKey, api.webhookUrl)) {'));
  assert.ok(send.includes("error: 'Webhook changed before send. Run stopped.'"));
  assert.ok(send.includes('return API.sendWebhook({'));
  assert.ok(send.includes('webhookUrl: api.webhookUrl,'));
  assert.ok(send.includes("username: api.username || '',"));
  assert.ok(send.includes("avatarUrl: api.avatarUrl || '',"));
  assert.ok(send.includes('poll: api.poll || null,'));
  assert.ok(send.includes('files: Array.isArray(api.files) ? api.files : [],'));
});

test('the doctor input carries webhook facts without the URL', () => {
  const input = ui.slice(ui.indexOf('function doctorInput() {'), ui.indexOf('function renderDoctor(report)'));
  assert.ok(input.includes("mode: apiState.mode === 'webhook' ? 'webhook' : 'token',"));
  assert.ok(input.includes('webhook: Boolean(apiState.webhookUrl),'));
  assert.ok(input.includes('webhookOk: Boolean(API.parseWebhookUrl(apiState.webhookUrl)),'));
  assert.ok(input.includes("webhookName: webhookInfo && webhookInfo.ok ? webhookInfo.name : '',"));
  assert.ok(input.includes("webhookChannelId: webhookInfo && webhookInfo.ok ? webhookInfo.channelId : '',"));
  assert.equal(input.includes('webhookUrl:'), false, 'doctor input never carries the URL');
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.65.0', () => {
  assert.equal(pkg.version, '1.65.0');
  assert.match(built, /\/\/ @version\s+1.65.0\b/);
  assert.ok(ui.includes("const VERSION = '1.65.0';"));
  assert.match(meta, /\/\/ @version\s+1.65.0\b/);
  assert.match(changelog, /^## 1\.65\.0 /m);
  assert.match(readme, /1\.65\.0/);
  assert.ok(verify.includes('## 68. Webhook mode (1.56.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND114.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.56.0.md')));
  assert.equal(pkg.scripts['test:round114'], 'node tools/round114-check.js');
});

test('the built bundle carries the webhook mode', () => {
  for (const pin of [
    'function parseWebhookUrl(value)',
    'function webhookExecuteUrl(value, options)',
    'async function webhookInfo(options)',
    'async function sendWebhook(options)',
    'async function deleteWebhookMessage(options)',
    'function paintApiMode()',
    'async function checkWebhook()',
    'const STORE_WEBHOOK = \'ds.webhook.v1\';',
    'data-api-mode="webhook"',
    'id="apiWebhook"',
    'sends by webhook',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
