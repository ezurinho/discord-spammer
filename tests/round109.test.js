'use strict';

// Round 109: know the target and the account, and wait before the bucket is
// empty.
// - Proactive rate-limit wait: when the last reply said the bucket is empty,
//   Legit waits for the reset before the next send instead of firing into 429.
// - Channel type guard: voice, category, stage, directory, forum and media
//   channels are blocked up front with a clear reason. Threads and
//   announcement channels are allowed. Channel info names the type and NSFW.
// - Check channel reads every channel in the rotation, not only the first.
// - Check token reads GET /users/@me and shows the account name and ID.
// - Reply to message ID: optional message_reference on every send, one channel
//   only, no pings also turns off the replied-user ping.
// - TTS switch: optional tts: true in the send body.
// - Doctor rows for the token account and the channel type.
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

const CHANNEL = '123456789012345678';
const OTHER_CHANNEL = '223456789012345678';
const MESSAGE = '987654321098765432';
const TOKEN = 'test-token.payload.signature';

// --- Proactive rate-limit wait -------------------------------------------

test('bucketWaitMs waits only for an empty bucket with time left', () => {
  const at = 1000;
  assert.equal(core.bucketWaitMs(null, at), 0);
  assert.equal(core.bucketWaitMs({}, at), 0);
  assert.equal(core.bucketWaitMs({ remaining: 4, resetAfter: 5, at }, at), 0);
  assert.equal(core.bucketWaitMs({ remaining: 0, resetAfter: 0, at }, at), 0);
  assert.equal(core.bucketWaitMs({ remaining: 0, resetAfter: 2.5, at }, at), 2600);
  assert.equal(core.bucketWaitMs({ remaining: 0, resetAfter: 2.5, at }, at + 1000), 1600);
  assert.equal(core.bucketWaitMs({ remaining: 0, resetAfter: 2.5, at }, at + 2500), 0);
  assert.equal(core.bucketWaitMs({ remaining: 0, resetAfter: 2.5, at }, at + 9000), 0);
  assert.equal(core.bucketWaitMs({ remaining: 'bad', resetAfter: 2, at }, at), 0);
});

test('the run loop waits for an empty bucket in Legit and skips it in Rage', () => {
  assert.ok(ui.includes('if (!cfg.dryRun && limits.rateLimited) {'));
  assert.ok(ui.includes('const waitMs = C.bucketWaitMs ? C.bucketWaitMs(bucket, nowMs()) : 0;'));
  assert.ok(ui.includes("logEntry('info', sendLabel + ' · bucket empty · wait ' + secs + 's');"));
  assert.ok(ui.includes("setNotice('Rate bucket empty. Waiting ' + secs + ' seconds before the next send.', '');"));
  assert.ok(ui.includes('remaining: Math.max(1, Number(bucket.limit) || 1),'));
  assert.ok(ui.includes('resetAfter: 0,'));
  assert.ok(ui.includes('paintBucket();'));
});

// --- Channel type guard and richer channel info --------------------------

test('channelTypeInfo names the type and marks what can take a message', () => {
  const text = api.channelTypeInfo(0);
  assert.deepEqual(text, { type: 0, typeName: 'text', direct: false, sendable: true });
  assert.equal(api.channelTypeInfo(5).typeName, 'announcement');
  assert.equal(api.channelTypeInfo(5).sendable, true);
  assert.equal(api.channelTypeInfo(10).typeName, 'announcement thread');
  assert.equal(api.channelTypeInfo(11).typeName, 'public thread');
  assert.equal(api.channelTypeInfo(11).sendable, true);
  assert.equal(api.channelTypeInfo(12).typeName, 'private thread');
  assert.equal(api.channelTypeInfo(12).sendable, true);
  for (const type of [1, 2, 3, 4, 13, 14, 15, 16]) {
    assert.equal(api.channelTypeInfo(type).sendable, false, 'type ' + type + ' is blocked');
  }
  assert.equal(api.channelTypeInfo(1).direct, true);
  assert.equal(api.channelTypeInfo(3).direct, true);
  assert.equal(api.channelTypeInfo(15).typeName, 'forum');
  assert.equal(api.channelTypeInfo(16).typeName, 'media');
  // A missing type reads as text so old mocks and partial replies keep working.
  assert.deepEqual(api.channelTypeInfo(undefined), { type: 0, typeName: 'text', direct: false, sendable: true });
  assert.equal(api.channelTypeInfo(99).sendable, true);
});

test('channelBlock gives one short reason for each blocked type', () => {
  assert.equal(api.channelBlock(null), '');
  assert.equal(api.channelBlock({ sendable: true, type: 0 }), '');
  assert.equal(api.channelBlock({ direct: true, type: 1 }), 'Direct messages are blocked.');
  assert.equal(api.channelBlock({ sendable: false, type: 15 }), 'Forum channel. Use a thread ID in the forum.');
  assert.equal(api.channelBlock({ sendable: false, type: 16 }), 'Media channel. Use a thread ID in the channel.');
  assert.equal(api.channelBlock({ sendable: false, type: 2 }), 'Voice channel cannot take messages. Use a text channel.');
  assert.equal(api.channelBlock({ sendable: false, type: 4 }), 'Category cannot take messages. Use a text channel.');
  assert.equal(api.channelBlock({ sendable: false, type: 13 }), 'Stage channel cannot take messages. Use a text channel.');
  assert.equal(api.channelBlock({ sendable: false, type: 14 }), 'Directory channel cannot take messages. Use a text channel.');
  assert.equal(api.channelBlock({ sendable: false, type: 99 }), 'This channel type cannot take messages. Use a text channel or thread.');
});

test('channelInfo returns the type, NSFW flag, guild and topic', async () => {
  const info = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({
      status: 200,
      json: async () => ({
        id: CHANNEL,
        name: 'general',
        type: 0,
        nsfw: true,
        guild_id: '111111111111111111',
        parent_id: '222222222222222222',
        topic: 'hello topic',
        rate_limit_per_user: 5,
      }),
    }),
  });
  assert.equal(info.ok, true);
  assert.equal(info.type, 0);
  assert.equal(info.typeName, 'text');
  assert.equal(info.sendable, true);
  assert.equal(info.nsfw, true);
  assert.equal(info.guildId, '111111111111111111');
  assert.equal(info.parentId, '222222222222222222');
  assert.equal(info.topic, 'hello topic');
  assert.equal(info.slowmode, 5);

  const forum = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, json: async () => ({ id: CHANNEL, name: 'posts', type: 15 }) }),
  });
  assert.equal(forum.ok, true);
  assert.equal(forum.sendable, false);
  assert.equal(forum.typeName, 'forum');
  assert.equal(api.channelBlock(forum), 'Forum channel. Use a thread ID in the forum.');

  const thread = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, json: async () => ({ id: CHANNEL, name: 'talk', type: 11 }) }),
  });
  assert.equal(thread.sendable, true);
  assert.equal(thread.typeName, 'public thread');
  assert.equal(api.channelBlock(thread), '');
});

test('startCheck blocks every non-sendable channel type', () => {
  const base = { channelId: CHANNEL, token: TOKEN };
  assert.equal(api.startCheck({ ...base, channel: { sendable: true, type: 0 } }).ok, true);
  assert.equal(api.startCheck({ ...base, channel: { sendable: true, type: 11 } }).ok, true);
  for (const [type, text] of [
    [1, 'Direct messages are blocked.'],
    [2, 'Voice channel cannot take messages. Use a text channel.'],
    [4, 'Category cannot take messages. Use a text channel.'],
    [13, 'Stage channel cannot take messages. Use a text channel.'],
    [15, 'Forum channel. Use a thread ID in the forum.'],
    [16, 'Media channel. Use a thread ID in the channel.'],
  ]) {
    const result = api.startCheck({ ...base, channel: { sendable: false, direct: type === 1, type } });
    assert.equal(result.ok, false, 'type ' + type + ' is blocked');
    assert.equal(result.message, text);
  }
});

test('the panel blocks a bad channel type in check, start, paint and readiness', () => {
  assert.ok(ui.includes("const blocked = apiChannel && API.channelBlock ? API.channelBlock(apiChannel) : '';"));
  assert.ok(ui.includes("const blocked = API.channelBlock ? API.channelBlock(info) : (info.direct ? 'Direct messages are blocked.' : '');"));
  assert.ok(ui.includes('const extraBlocked = extra.ok'));
  assert.ok(ui.includes("const message = extraBlocked || extra.error;"));
  assert.ok(ui.includes("const kind = apiChannel.typeName && apiChannel.typeName !== 'text' ? ' · ' + apiChannel.typeName : '';"));
  assert.ok(ui.includes("const nsfw = apiChannel.nsfw ? ' · nsfw' : '';"));
  assert.ok(ui.includes("set(refs.readyChannel, channelOk, channelOk ? 'ready' : (blocked ? 'blocked' : 'missing'),"));
  assert.ok(ui.includes("const nsfwLine = apiChannel.nsfw ? 'NSFW channel.' : '';"));
});

test('Check channel reads every channel in the rotation', () => {
  assert.ok(ui.includes('const targets = C.targetList ? C.targetList(apiState.channelId, apiState.extraChannels) : [primaryId];'));
  assert.ok(ui.includes('for (const id of targets) {'));
  assert.ok(ui.includes("const label = id === primaryId ? '' : API.target({ channelId: id }) + ' · ';"));
  assert.ok(ui.includes("const more = targets.length > 1 ? ' + ' + (targets.length - 1) + ' more' : '';"));
  assert.ok(ui.includes("setNotice('Channel checked: ' + (apiChannel.name ? '#' + apiChannel.name : apiChannel.id) + more + '.'"));
});

// --- Token account check -------------------------------------------------

test('currentUser reads the account behind the token and never echoes it', async () => {
  let seen = null;
  const info = await api.currentUser({
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, auth: options.headers.Authorization };
      return {
        status: 200,
        json: async () => ({ id: '999', username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false }),
      };
    },
  });
  assert.equal(info.ok, true);
  assert.equal(info.id, '999');
  assert.equal(info.username, 'ezur');
  assert.equal(info.globalName, 'Ezur');
  assert.equal(info.bot, false);
  assert.equal(seen.url, 'https://discord.com/api/v9/users/@me');
  assert.equal(seen.auth, TOKEN);
  assert.ok(!seen.url.includes(TOKEN));
  assert.ok(!JSON.stringify(info).includes(TOKEN));

  const bot = await api.currentUser({
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, json: async () => ({ id: '1', username: 'bot', bot: true }) }),
  });
  assert.equal(bot.bot, true);

  const expired = await api.currentUser({
    token: TOKEN,
    fetchImpl: async () => ({ status: 401, json: async () => ({ message: '401: Unauthorized' }) }),
  });
  assert.equal(expired.ok, false);
  assert.equal(expired.error, 'Token expired or invalid.');

  const limited = await api.currentUser({
    token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: { 'Retry-After': '3' }, json: async () => ({ retry_after: 3 }) }),
  });
  assert.equal(limited.ok, false);
  assert.equal(limited.rateLimited, true);
  assert.match(limited.error, /rate limit/i);

  const noToken = await api.currentUser({ token: '' });
  assert.equal(noToken.ok, false);
  assert.match(noToken.error, /token/i);
});

test('currentUser uses the page origin and a timeout', async () => {
  let seenUrl = '';
  const info = await api.currentUser({
    token: TOKEN,
    origin: 'https://canary.discord.com',
    fetchImpl: async (url) => {
      seenUrl = url;
      return { status: 200, json: async () => ({ id: '1', username: 'a' }) };
    },
  });
  assert.equal(info.ok, true);
  assert.equal(seenUrl, 'https://canary.discord.com/api/v9/users/@me');

  let seenSignal = false;
  const timed = await api.currentUser({
    token: TOKEN,
    timeoutMs: 30,
    fetchImpl: (url, options) => {
      seenSignal = Boolean(options && options.signal);
      return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    },
  });
  assert.equal(seenSignal, true);
  assert.equal(timed.ok, false);
  assert.match(timed.error, /timeout/i);
});

test('the panel wires Check token and shows the account line', () => {
  assert.ok(shell.includes('data-act="checkToken"'));
  assert.ok(shell.includes('>Check token</button>'));
  assert.ok(shell.includes('id="apiUser"'));
  assert.ok(ui.includes('async function checkToken() {'));
  assert.ok(ui.includes('function paintApiUser() {'));
  assert.ok(ui.includes('const info = await API.currentUser({ token: apiState.token, origin: apiOrigin() });'));
  assert.ok(ui.includes("setNotice('Token belongs to @' + info.username + '.');"));
  assert.ok(ui.includes("logEntry('info', 'Token account checked: @' + info.username + '.');"));
  assert.ok(ui.includes("node.textContent = 'Account ' + name + (apiUser.bot ? ' · bot' : '') + ' · ID ' + apiUser.id;"));
  assert.ok(ui.includes("const checkTokenButton = shell.querySelector('[data-act=\"checkToken\"]');"));
  assert.ok(ui.includes("if (checkTokenButton) checkTokenButton.addEventListener('click', checkToken);"));
  assert.ok(ui.includes('apiUser = null;'));
  assert.ok(ui.includes("apiUser: $('#apiUser'),"));
  assert.ok(ui.includes('paintApiUser();'));
});

// --- Reply to message ID and TTS -----------------------------------------

test('messageId accepts a snowflake and drops anything else', () => {
  assert.equal(core.messageId(MESSAGE), MESSAGE);
  assert.equal(core.messageId('  ' + MESSAGE + '  '), MESSAGE);
  assert.equal(core.messageId(''), '');
  assert.equal(core.messageId('123'), '');
  assert.equal(core.messageId('abc'), '');
  assert.equal(core.messageId('12345678901234567890123'), '');
  assert.equal(api.messageId(MESSAGE), MESSAGE);
  assert.equal(api.messageId('bad'), '');
});

test('normalizeConfig keeps a valid reply ID and the tts switch', () => {
  const cfg = core.normalizeConfig({ replyTo: MESSAGE, tts: true });
  assert.equal(cfg.replyTo, MESSAGE);
  assert.equal(cfg.tts, true);
  const bad = core.normalizeConfig({ replyTo: 'not-an-id', tts: 'yes' });
  assert.equal(bad.replyTo, '');
  assert.equal(bad.tts, false);
  const defaults = core.normalizeConfig({});
  assert.equal(defaults.replyTo, '');
  assert.equal(defaults.tts, false);
});

test('buildRequest adds message_reference and tts only when asked', () => {
  const plain = JSON.parse(api.buildRequest(CHANNEL, TOKEN, 'hi').options.body);
  assert.equal('message_reference' in plain, false);
  assert.equal('tts' in plain, false);

  const reply = JSON.parse(api.buildRequest(CHANNEL, TOKEN, 'hi', { replyTo: MESSAGE }).options.body);
  assert.deepEqual(reply.message_reference, {
    message_id: MESSAGE,
    channel_id: CHANNEL,
    fail_if_not_exists: false,
  });
  assert.equal('tts' in reply, false);

  const bad = JSON.parse(api.buildRequest(CHANNEL, TOKEN, 'hi', { replyTo: 'bad' }).options.body);
  assert.equal('message_reference' in bad, false);

  const tts = JSON.parse(api.buildRequest(CHANNEL, TOKEN, 'hi', { tts: true }).options.body);
  assert.equal(tts.tts, true);
  const ttsOff = JSON.parse(api.buildRequest(CHANNEL, TOKEN, 'hi', { tts: false }).options.body);
  assert.equal('tts' in ttsOff, false);
});

test('no pings also turns off the replied-user ping', () => {
  const quiet = JSON.parse(api.buildRequest(CHANNEL, TOKEN, 'hi', { replyTo: MESSAGE, noPings: true }).options.body);
  assert.deepEqual(quiet.allowed_mentions, { parse: [], replied_user: false });
  const normal = JSON.parse(api.buildRequest(CHANNEL, TOKEN, 'hi', { replyTo: MESSAGE }).options.body);
  assert.equal('allowed_mentions' in normal, false);
  const noReply = JSON.parse(api.buildRequest(CHANNEL, TOKEN, 'hi', { noPings: true }).options.body);
  assert.deepEqual(noReply.allowed_mentions, { parse: [] });
});

test('send passes replyTo and tts to the request body', async () => {
  let seen = null;
  const result = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    replyTo: MESSAGE,
    tts: true,
    fetchImpl: async (url, options) => {
      seen = JSON.parse(options.body);
      return { status: 200, json: async () => ({ id: 'm' }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.message_reference.message_id, MESSAGE);
  assert.equal(seen.tts, true);
});

test('boot.send passes replyTo and tts from the frozen config', () => {
  assert.ok(boot.includes("replyTo: config.replyTo || '',"));
  assert.ok(boot.includes('tts: config.tts === true,'));
});

test('the panel wires the reply and tts fields and blocks a reply with rotation', () => {
  assert.ok(shell.includes('id="replyTo"'));
  assert.ok(shell.includes('id="tts"'));
  assert.ok(shell.includes('<span>reply, tts &amp; react</span>'));
  assert.ok(ui.includes("replyTo: field('replyTo') ? field('replyTo').value : config.replyTo,"));
  assert.ok(ui.includes("tts: field('tts') ? field('tts').checked : config.tts === true,"));
  assert.ok(ui.includes("if (field('replyTo')) field('replyTo').value = config.replyTo || '';"));
  assert.ok(ui.includes("if (field('tts')) field('tts').checked = config.tts === true;"));
  assert.ok(ui.includes("if (replyRaw && !C.messageId(replyRaw)) {"));
  assert.ok(ui.includes("setNotice('Reply message ID must be 15 to 22 digits.', 'bad');"));
  assert.ok(ui.includes('if (frozen.replyTo && targets.length > 1) {'));
  assert.ok(ui.includes("setNotice('Reply to message needs one channel. Clear extra channels or the reply ID.', 'bad');"));
});

// --- Doctor rows ---------------------------------------------------------

test('the doctor names the token account and the channel type', () => {
  const report = doctor.buildReport({
    version: '1.51.0',
    config: { messages: ['hi'], dryRun: true },
    api: {
      channelId: CHANNEL,
      hasToken: true,
      name: 'general',
      typeName: 'public thread',
      sendable: true,
      nsfw: true,
      user: { ok: true, id: '999', username: 'ezur', bot: false },
    },
  });
  const account = report.rows.find((row) => row.key === 'tokenAccount');
  assert.equal(account.value, '@ezur');
  assert.match(account.detail, /@ezur \(ID 999\)/);
  assert.equal(account.state, 'ok');
  const channel = report.rows.find((row) => row.key === 'channel');
  assert.match(channel.detail, /Channel type: public thread\./);
  assert.match(channel.detail, /NSFW channel\./);

  const bot = doctor.buildReport({
    version: '1.51.0',
    config: { messages: ['hi'], dryRun: true },
    api: { channelId: CHANNEL, hasToken: true, user: { ok: true, id: '1', username: 'bot', bot: true } },
  });
  assert.equal(bot.rows.find((row) => row.key === 'tokenAccount').state, 'warn');
  assert.match(bot.rows.find((row) => row.key === 'tokenAccount').detail, /bot account/);

  const blocked = doctor.buildReport({
    version: '1.51.0',
    config: { messages: ['hi'], dryRun: true },
    api: { channelId: CHANNEL, hasToken: true, name: 'posts', sendable: false, blocked: 'Forum channel. Use a thread ID in the forum.' },
  });
  const row = blocked.rows.find((item) => item.key === 'channel');
  assert.equal(row.value, 'blocked channel type');
  assert.equal(row.detail, 'Forum channel. Use a thread ID in the forum.');
  assert.equal(row.state, 'bad');

  const none = doctor.buildReport({ version: '1.51.0', config: { messages: ['hi'], dryRun: true } });
  assert.equal(none.rows.find((item) => item.key === 'tokenAccount').value, 'not checked');
});

test('the panel feeds the doctor the account and channel facts', () => {
  assert.ok(ui.includes('user: apiUser,'));
  assert.ok(ui.includes("typeName: apiChannel && apiChannel.typeName ? apiChannel.typeName : '',"));
  assert.ok(ui.includes('sendable: apiChannel ? apiChannel.sendable !== false : true,'));
  assert.ok(ui.includes('nsfw: Boolean(apiChannel && apiChannel.nsfw),'));
  assert.ok(ui.includes("blocked: apiChannel && API.channelBlock ? API.channelBlock(apiChannel) : '',"));
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.62.0', () => {
  assert.equal(pkg.version, '1.62.0');
  assert.match(built, /\/\/ @version\s+1.62.0\b/);
  assert.match(meta, /\/\/ @version\s+1.62.0\b/);
  assert.ok(ui.includes("const VERSION = '1.62.0';"));
  assert.match(changelog, /^## 1\.62\.0 /m);
  assert.match(readme, /1\.62\.0/);
  assert.ok(verify.includes('## 63. Target and account checks, reply and TTS (1.51.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND109.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.51.0.md')));
  assert.equal(pkg.scripts['test:round109'], 'node tools/round109-check.js');
});

test('the built bundle carries the round 109 changes', () => {
  for (const pin of [
    'function bucketWaitMs(info, now)',
    'bucket empty · wait',
    'function channelTypeInfo(value)',
    'function channelBlock(info)',
    'Forum channel. Use a thread ID in the forum.',
    'function currentUser(options)',
    'function userUrl(origin)',
    'function messageId(value)',
    'body.message_reference = {',
    'fail_if_not_exists: false,',
    'if (opts.tts === true) body.tts = true;',
    'if (reply) body.allowed_mentions.replied_user = false;',
    'replyTo: config.replyTo ||',
    'tts: config.tts === true',
    'async function checkToken()',
    'function paintApiUser()',
    'id="apiUser"',
    'data-act="checkToken"',
    'id="replyTo"',
    'id="tts"',
    'reply, tts &amp; react',
    'key: \'tokenAccount\'',
    'blocked channel type',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
