'use strict';

// Round 110: server channel list, forum thread starter and announcement
// publish.
// - Guild channel list: GET /guilds/{id}/channels, sorted by position, with
//   type names and NSFW flags.
// - Forum thread starter: POST /channels/{id}/threads with the first queue
//   line as the starter message, optional tags and archive duration.
// - Announcement publish: POST /channels/{id}/messages/{mid}/crosspost after a
//   send in an announcement channel. Already published counts as done.
// - Crosspost switch in the config, the panel and the doctor.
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
const GUILD = '111111111111111111';
const THREAD = '523456789012345678';
const MESSAGE = '987654321098765432';
const TOKEN = 'test-token.payload.signature';

// --- URLs ----------------------------------------------------------------

test('thread, guild channel and crosspost URLs follow the page origin', () => {
  assert.equal(api.threadsUrl(CHANNEL), 'https://discord.com/api/v9/channels/' + CHANNEL + '/threads');
  assert.equal(api.threadsUrl(CHANNEL, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/channels/' + CHANNEL + '/threads');
  assert.equal(api.guildChannelsUrl(GUILD), 'https://discord.com/api/v9/guilds/' + GUILD + '/channels');
  assert.equal(api.guildChannelsUrl(GUILD, 'https://canary.discord.com'), 'https://canary.discord.com/api/v9/guilds/' + GUILD + '/channels');
  assert.equal(api.crosspostUrl(CHANNEL, MESSAGE), 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE + '/crosspost');
  assert.throws(() => api.threadsUrl('bad'), /Channel ID is not valid/);
  assert.throws(() => api.guildChannelsUrl('bad'), /Guild ID is not valid/);
  assert.throws(() => api.crosspostUrl(CHANNEL, 'bad'), /Message ID is not valid/);
});

// --- Channel info tags and flags -----------------------------------------

test('channelInfo returns the forum flags and available tags', async () => {
  const info = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({
      status: 200,
      headers: {},
      json: async () => ({
        id: CHANNEL,
        name: 'forum',
        type: 15,
        guild_id: GUILD,
        flags: 16,
        available_tags: [
          { id: '111', name: 'news', moderated: false },
          { id: '222', name: 'help', moderated: true },
          { id: '', name: 'bad' },
        ],
      }),
    }),
  });
  assert.equal(info.ok, true);
  assert.equal(info.type, 15);
  assert.equal(info.typeName, 'forum');
  assert.equal(info.sendable, false);
  assert.equal(info.flags, 16);
  assert.deepEqual(info.availableTags, [
    { id: '111', name: 'news' },
    { id: '222', name: 'help' },
  ]);
});

// --- Forum thread starter ------------------------------------------------

test('createForumThread posts the name, starter message, tags and archive time', async () => {
  let seen = null;
  const result = await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'My thread',
    content: 'hello forum',
    appliedTags: ['111', '222'],
    autoArchiveDuration: 1440,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          id: THREAD,
          name: 'My thread',
          type: 11,
          guild_id: GUILD,
          parent_id: CHANNEL,
          message: { id: MESSAGE },
        }),
      };
    },
  });
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/threads');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.equal(seen.url.includes(TOKEN), false, 'the token stays out of the URL');
  assert.deepEqual(JSON.parse(seen.options.body), {
    name: 'My thread',
    message: { content: 'hello forum' },
    applied_tags: ['111', '222'],
    auto_archive_duration: 1440,
  });
  assert.equal(result.ok, true);
  assert.equal(result.id, THREAD);
  assert.equal(result.name, 'My thread');
  assert.equal(result.type, 11);
  assert.equal(result.typeName, 'public thread');
  assert.equal(result.sendable, true);
  assert.equal(result.parentId, CHANNEL);
  assert.equal(result.messageId, MESSAGE);
});

test('createForumThread skips empty tags and bad archive values', async () => {
  let body = null;
  await api.createForumThread({
    channelId: CHANNEL,
    token: TOKEN,
    name: 'Plain',
    content: 'hi',
    appliedTags: ['', '  '],
    autoArchiveDuration: 7,
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body);
      return { status: 200, headers: {}, json: async () => ({ id: THREAD, name: 'Plain', type: 11 }) };
    },
  });
  assert.deepEqual(body, { name: 'Plain', message: { content: 'hi' } });
});

test('createForumThread checks its inputs before any request', async () => {
  let called = false;
  const fetchImpl = async () => { called = true; return { status: 200, headers: {}, json: async () => ({}) }; };
  assert.equal((await api.createForumThread({ channelId: 'bad', token: TOKEN, name: 'x', content: 'y', fetchImpl })).error, 'Channel ID is not valid.');
  assert.equal((await api.createForumThread({ channelId: CHANNEL, token: '', name: 'x', content: 'y', fetchImpl })).error, 'Add a token.');
  assert.equal((await api.createForumThread({ channelId: CHANNEL, token: TOKEN, name: '', content: 'y', fetchImpl })).error, 'Add a thread name.');
  assert.equal((await api.createForumThread({ channelId: CHANNEL, token: TOKEN, name: 'x', content: '   ', fetchImpl })).error, 'Add a starter message.');
  assert.equal((await api.createForumThread({ channelId: CHANNEL, token: TOKEN, name: 'x', content: 'a'.repeat(2001), fetchImpl })).error, 'The starter message is over 2000 characters.');
  assert.equal(called, false, 'bad input makes no request');
});

test('createForumThread names the real error for 400, 401, 403, 404 and 429', async () => {
  const reply = (status, body, headers) => async () => ({ status, headers: headers || {}, json: async () => body });
  const base = { channelId: CHANNEL, token: TOKEN, name: 'x', content: 'y' };
  const bad = await api.createForumThread({
    ...base,
    fetchImpl: reply(400, { message: 'Invalid Form Body', errors: { name: { _errors: [{ message: 'Must be 100 or fewer in length.' }] } } }),
  });
  assert.match(bad.error, /^Discord answered 400: Invalid Form Body/);
  assert.equal((await api.createForumThread({ ...base, fetchImpl: reply(401, {}) })).error, 'Token expired or invalid.');
  assert.equal((await api.createForumThread({ ...base, fetchImpl: reply(403, {}) })).error, 'No permission to create a thread in that channel.');
  assert.equal((await api.createForumThread({ ...base, fetchImpl: reply(404, {}) })).error, 'Channel not found. Check the channel ID.');
  const limited = await api.createForumThread({ ...base, fetchImpl: reply(429, { retry_after: 2.5 }) });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2.5);
});

// --- Guild channel list --------------------------------------------------

test('guildChannels reads the server channels, sorts them and names the type', async () => {
  let seen = null;
  const result = await api.guildChannels({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ([
          { id: '333', name: 'voice', type: 2, position: 1 },
          { id: '111', name: 'general', type: 0, position: 0, nsfw: false },
          { id: '222', name: 'news', type: 5, position: 2, nsfw: true },
          { id: '444', name: 'forum', type: 15, position: 3 },
          { id: '', name: 'bad', type: 0, position: 4 },
        ]),
      };
    },
  });
  assert.equal(seen.url, 'https://discord.com/api/v9/guilds/' + GUILD + '/channels');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.url.includes(TOKEN), false, 'the token stays out of the URL');
  assert.equal(result.ok, true);
  assert.deepEqual(result.channels.map((channel) => channel.name), ['general', 'voice', 'news', 'forum']);
  assert.equal(result.channels[0].typeName, 'text');
  assert.equal(result.channels[1].sendable, false);
  assert.equal(result.channels[2].typeName, 'announcement');
  assert.equal(result.channels[2].nsfw, true);
  assert.equal(result.channels[3].typeName, 'forum');
});

test('guildChannels names the real error and rejects a bad list', async () => {
  const reply = (status, body) => async () => ({ status, headers: {}, json: async () => body });
  const base = { guildId: GUILD, token: TOKEN };
  assert.equal((await api.guildChannels({ ...base, guildId: 'bad', fetchImpl: reply(200, []) })).error, 'Guild ID is not valid.');
  assert.equal((await api.guildChannels({ ...base, token: '', fetchImpl: reply(200, []) })).error, 'Add a token.');
  assert.equal((await api.guildChannels({ ...base, fetchImpl: reply(401, {}) })).error, 'Token expired or invalid.');
  assert.equal((await api.guildChannels({ ...base, fetchImpl: reply(403, {}) })).error, 'No permission to read that server.');
  assert.equal((await api.guildChannels({ ...base, fetchImpl: reply(404, {}) })).error, 'Server not found.');
  const limited = await api.guildChannels({ ...base, fetchImpl: reply(429, { retry_after: 3 }) });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  assert.equal((await api.guildChannels({ ...base, fetchImpl: reply(200, { message: 'no' }) })).error, 'Discord did not return a channel list.');
});

// --- Announcement publish ------------------------------------------------

test('crosspostMessage posts to the crosspost endpoint with the token in the header', async () => {
  let seen = null;
  const result = await api.crosspostMessage({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE + '/crosspost');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.url.includes(TOKEN), false, 'the token stays out of the URL');
  assert.equal(result.ok, true);
  assert.equal(result.id, MESSAGE);
});

test('crosspostMessage treats an already published message as done', async () => {
  const result = await api.crosspostMessage({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    fetchImpl: async () => ({
      status: 400,
      headers: {},
      json: async () => ({ code: 40033, message: 'This message has already been crossposted.' }),
    }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.already, true);
  assert.equal(result.id, MESSAGE);
});

test('crosspostMessage names the real error', async () => {
  const reply = (status, body) => async () => ({ status, headers: {}, json: async () => body });
  const base = { channelId: CHANNEL, messageId: MESSAGE, token: TOKEN };
  assert.equal((await api.crosspostMessage({ ...base, channelId: 'bad', fetchImpl: reply(200, {}) })).error, 'Channel ID is not valid.');
  assert.equal((await api.crosspostMessage({ ...base, messageId: 'bad', fetchImpl: reply(200, {}) })).error, 'Message ID is not valid.');
  assert.equal((await api.crosspostMessage({ ...base, token: '', fetchImpl: reply(200, {}) })).error, 'Add a token.');
  assert.equal((await api.crosspostMessage({ ...base, fetchImpl: reply(401, {}) })).error, 'Token expired or invalid.');
  assert.equal((await api.crosspostMessage({ ...base, fetchImpl: reply(403, {}) })).error, 'No permission to publish in that channel.');
  assert.equal((await api.crosspostMessage({ ...base, fetchImpl: reply(404, {}) })).error, 'Message or channel not found.');
  const limited = await api.crosspostMessage({ ...base, fetchImpl: reply(429, { retry_after: 4 }) });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
  const bad = await api.crosspostMessage({ ...base, fetchImpl: reply(400, { message: 'Bad', code: 1 }) });
  assert.match(bad.error, /^Discord answered 400: Bad/);
});

// --- Send result id and crosspost config ---------------------------------

test('a successful send result carries the message id', () => {
  const sent = api.classify(200, { id: MESSAGE }, {});
  assert.equal(sent.ok, true);
  assert.equal(sent.id, MESSAGE);
  const plain = api.classify(204, null, {});
  assert.equal(plain.ok, true);
  assert.equal('id' in plain, false);
});

test('crosspost is off by default and saved only as a real boolean', () => {
  assert.equal(core.DEFAULTS.crosspost, false);
  assert.equal(core.normalizeConfig({}).crosspost, false);
  assert.equal(core.normalizeConfig({ crosspost: true }).crosspost, true);
  assert.equal(core.normalizeConfig({ crosspost: 'yes' }).crosspost, false);
  assert.equal(core.normalizeConfig({ crosspost: 1 }).crosspost, false);
});

// --- Panel wiring --------------------------------------------------------

test('the panel ships the channel picker, thread starter and publish switch', () => {
  assert.ok(shell.includes('data-act="listChannels"'), 'list channels button');
  assert.ok(shell.includes('id="channelPickRow"'), 'channel picker row');
  assert.ok(shell.includes('id="guildChannelPick"'), 'channel picker select');
  assert.ok(shell.includes('id="threadBox"'), 'thread starter box');
  assert.ok(shell.includes('id="threadName"'), 'thread name field');
  assert.ok(shell.includes('id="threadTag"'), 'thread tag field');
  assert.ok(shell.includes('data-act="createThread"'), 'create thread button');
  assert.ok(shell.includes('id="crosspost"'), 'publish announcement switch');
  assert.ok(shell.includes('<b>publish announcement</b>'), 'switch label');
  assert.ok(ui.includes('async function listChannels()'), 'list channels handler');
  assert.ok(ui.includes('async function pickGuildChannel()'), 'picker handler');
  assert.ok(ui.includes('async function createThread()'), 'create thread handler');
  assert.ok(ui.includes('function paintThreadBox()'), 'thread box painter');
  assert.ok(ui.includes("API.guildChannels({ guildId, token: apiState.token, origin: apiOrigin() })"), 'guild channel call');
  assert.ok(ui.includes('API.createForumThread({'), 'thread create call');
  assert.ok(ui.includes('API.crosspostMessage({'), 'crosspost call');
  assert.ok(ui.includes("logEntry('ok', sendLabel + ' · published · ' + text);"), 'published log');
  assert.ok(ui.includes("logEntry('warn', sendLabel + ' · publish failed: ' + posted.error);"), 'publish failure log');
  assert.ok(ui.includes("setNotice('Channel list loaded: ' + list.length + ' channels. Pick one.');"), 'channel list notice');
  assert.ok(ui.includes("setNotice('Thread created: ' + label + '. First line sent as starter.');"), 'thread created notice');
  assert.ok(ui.includes("setNotice(tags.length ? 'This forum needs a tag. Pick one.' : 'This forum needs a tag, but Discord returned no tags.', 'bad');"), 'tag guard');
  assert.ok(ui.includes("setNotice('Add a message first. The first line starts the thread.', 'bad');"), 'empty queue guard');
  assert.ok(ui.includes("setNotice('Check a server channel first. Then list channels.', 'bad');"), 'list guard');
  assert.ok(ui.includes("setNotice('Check a forum or media channel first.', 'bad');"), 'thread guard');
  assert.ok(ui.includes("crosspost: field('crosspost') ? field('crosspost').checked : config.crosspost === true,"), 'readForm crosspost');
  assert.ok(ui.includes("if (field('crosspost')) field('crosspost').checked = config.crosspost === true;"), 'fillForm crosspost');
  assert.ok(ui.includes("if (!result.dry && cfg.crosspost && result.id) {"), 'run loop crosspost guard');
  assert.ok(ui.includes('if (target && target.type === 5) {'), 'crosspost only in an announcement channel');
  assert.ok(ui.includes("if (refs.channelPickRow) refs.channelPickRow.hidden = true;"), 'picker hides on channel edit');
  assert.ok(ui.includes("pushQueueUndo('create thread');"), 'thread create can be undone');
});

test('the doctor names the publish announcement switch', () => {
  const report = doctor.buildReport({
    version: '1.63.0',
    config: { messages: ['hi'], dryRun: false, crosspost: true },
  });
  const mode = report.rows.find((row) => row.key === 'mode');
  assert.match(mode.detail, /Publish announcement is on\./);
  const off = doctor.buildReport({
    version: '1.63.0',
    config: { messages: ['hi'], dryRun: false, crosspost: false },
  });
  assert.equal(/Publish announcement/.test(off.rows.find((row) => row.key === 'mode').detail), false);
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.63.0', () => {
  assert.equal(pkg.version, '1.63.0');
  assert.match(built, /\/\/ @version\s+1\.63\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.63.0';"));
  assert.match(meta, /\/\/ @version\s+1\.63\.0\b/);
  assert.match(changelog, /^## 1\.63\.0 /m);
  assert.match(readme, /1\.63\.0/);
  assert.ok(verify.includes('## 64. Server channels, forum threads and announcement publish (1.52.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND110.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.52.0.md')));
  assert.equal(pkg.scripts['test:round110'], 'node tools/round110-check.js');
});

test('the built bundle carries the round 110 code', () => {
  for (const pin of [
    'function createForumThread(options)',
    'function guildChannels(options)',
    'function crosspostMessage(options)',
    'function threadsUrl(id, origin)',
    'function guildChannelsUrl(guildIdValue, origin)',
    'function crosspostUrl(id, messageIdValue, origin)',
    'function paintThreadBox()',
    'async function listChannels()',
    'async function createThread()',
    'id="channelPickRow"',
    'id="threadBox"',
    'id="crosspost"',
  ]) {
    assert.ok(built.includes(pin), 'built bundle has ' + pin);
  }
});
