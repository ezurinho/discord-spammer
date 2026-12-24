'use strict';

// Round 140: ban lookup, list server members, thread member lookup, webhook
// message lookup, get emoji and the guild tag on user cards.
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
const GUILD = '223456789012345678';
const USER = '323456789012345678';
const USER2 = '423456789012345678';
const ROLE = '523456789012345678';
const MESSAGE = '623456789012345678';
const EMOJI = '723456789012345678';
const WEBHOOK = '823456789012345678';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';
const WEBHOOK_URL = 'https://discord.com/api/webhooks/' + WEBHOOK + '/secret-token';

function mockFetch(status, body, seen) {
  return async (url, options) => {
    if (seen) {
      seen.url = url;
      seen.options = options;
      seen.body = options && options.body && typeof options.body === 'string' ? JSON.parse(options.body) : options && options.body;
    }
    return {
      status,
      headers: {},
      json: async () => body,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
  };
}

// --- API: ban lookup -------------------------------------------------------

test('getGuildBan reads one ban and maps the reason', async () => {
  const seen = {};
  const result = await api.getGuildBan({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    fetchImpl: mockFetch(200, { reason: 'spam links', user: { id: USER, username: 'ana', global_name: 'Ana' } }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/bans/' + USER);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.ban, { id: USER, name: 'Ana', username: 'ana', reason: 'spam links' });
});

test('getGuildBan handles no reason, username only and errors', async () => {
  const plain = await api.getGuildBan({ guildId: GUILD, userId: USER, token: TOKEN, fetchImpl: mockFetch(200, { user: { id: USER, username: 'ana' } }) });
  assert.equal(plain.ban.name, 'ana');
  assert.equal(plain.ban.reason, '');
  assert.equal((await api.getGuildBan({ guildId: 'bad', userId: USER, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.getGuildBan({ guildId: GUILD, userId: 'bad', token: TOKEN })).error, 'User ID is not valid.');
  assert.equal((await api.getGuildBan({ guildId: GUILD, userId: USER, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.getGuildBan({ guildId: GUILD, userId: USER, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read bans.');
  assert.equal((await make(404, {})).error, 'This user is not banned.');
  assert.equal((await make(429, { retry_after: 2 })).rateLimited, true);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
});

// --- API: list server members ----------------------------------------------

test('guildMembersUrl builds the members route', () => {
  assert.equal(api.guildMembersUrl(GUILD), BASE + '/guilds/' + GUILD + '/members');
  assert.throws(() => api.guildMembersUrl('bad'), /Guild ID is not valid/);
});

test('listGuildMembers sends limit and after and reads roles count', async () => {
  const seen = {};
  const result = await api.listGuildMembers({
    guildId: GUILD,
    token: TOKEN,
    limit: 50,
    after: USER,
    fetchImpl: mockFetch(200, [
      { user: { id: USER2, username: 'bob', global_name: 'Bob', bot: false }, nick: 'Bobby', joined_at: '2026-12-01T10:00:00.000Z', roles: [ROLE] },
      { user: { id: USER, username: 'ana', bot: true }, joined_at: '2026-11-01T10:00:00.000Z', roles: [] },
      { user: { id: 'bad' } },
    ], seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/members?limit=50&after=' + USER);
  assert.equal(seen.options.method, 'GET');
  assert.equal(result.count, 2);
  assert.deepEqual(result.members[0], {
    id: USER2,
    name: 'Bobby',
    username: 'bob',
    nick: 'Bobby',
    bot: false,
    joinedAt: '2026-12-01T10:00:00.000Z',
    roles: 1,
    premiumSince: '',
    pending: false,
    flags: 0,
    flagNames: [],
  });
  assert.equal(result.members[1].name, 'ana');
  assert.equal(result.members[1].bot, true);
  assert.equal(result.members[1].roles, 0);
});

test('listGuildMembers defaults the limit and checks the inputs', async () => {
  const seen = {};
  const result = await api.listGuildMembers({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, [], seen) });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/members?limit=25');
  assert.equal((await api.listGuildMembers({ guildId: 'bad', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.listGuildMembers({ guildId: GUILD, token: '' })).error, 'Add a token.');
  assert.equal((await api.listGuildMembers({ guildId: GUILD, token: TOKEN, limit: 0 })).error, 'Member limit must be 1 to 1000.');
  assert.equal((await api.listGuildMembers({ guildId: GUILD, token: TOKEN, limit: 1001 })).error, 'Member limit must be 1 to 1000.');
  assert.equal((await api.listGuildMembers({ guildId: GUILD, token: TOKEN, limit: 1.5 })).error, 'Member limit must be 1 to 1000.');
  assert.equal((await api.listGuildMembers({ guildId: GUILD, token: TOKEN, after: 'bad' })).error, 'After user ID must be 15 to 22 digits.');
  const make = (status, body) => api.listGuildMembers({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to list members. Bots need the GUILD_MEMBERS intent.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  assert.equal((await make(429, { retry_after: 1 })).rateLimited, true);
});

// --- API: thread member lookup ---------------------------------------------

test('getThreadMember reads one thread member with member details', async () => {
  const seen = {};
  const result = await api.getThreadMember({
    channelId: CHANNEL,
    userId: USER,
    token: TOKEN,
    fetchImpl: mockFetch(200, {
      id: CHANNEL,
      user_id: USER,
      join_timestamp: '2026-12-20T10:00:00.000Z',
      flags: 1,
      member: { user: { id: USER, username: 'ana', global_name: 'Ana', bot: false }, nick: 'Anita', roles: [ROLE] },
    }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/thread-members/' + USER + '?with_member=true');
  assert.equal(seen.options.method, 'GET');
  assert.deepEqual(result.member, {
    id: USER,
    name: 'Anita',
    username: 'ana',
    nick: 'Anita',
    bot: false,
    joinedAt: '2026-12-20T10:00:00.000Z',
    flags: 1,
    roles: 1,
  });
});

test('getThreadMember handles a missing member and errors', async () => {
  const bare = await api.getThreadMember({ channelId: CHANNEL, userId: USER, token: TOKEN, fetchImpl: mockFetch(200, { user_id: USER, join_timestamp: '2026-12-20T10:00:00.000Z', flags: 0 }) });
  assert.equal(bare.member.name, 'user ' + USER);
  assert.equal(bare.member.roles, 0);
  assert.equal((await api.getThreadMember({ channelId: 'bad', userId: USER, token: TOKEN })).error, 'Channel ID is not valid.');
  assert.equal((await api.getThreadMember({ channelId: CHANNEL, userId: 'bad', token: TOKEN })).error, 'User ID is not valid.');
  assert.equal((await api.getThreadMember({ channelId: CHANNEL, userId: USER, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.getThreadMember({ channelId: CHANNEL, userId: USER, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read thread members.');
  assert.equal((await make(404, {})).error, 'That user is not in this thread.');
  assert.equal((await make(429, { retry_after: 1 })).rateLimited, true);
});

// --- API: webhook message lookup -------------------------------------------

test('getWebhookMessage reads one webhook message and adds thread_id', async () => {
  const seen = {};
  const result = await api.getWebhookMessage({
    webhookUrl: WEBHOOK_URL,
    messageId: MESSAGE,
    threadId: CHANNEL,
    fetchImpl: mockFetch(200, {
      id: MESSAGE,
      content: 'hello from the hook',
      author: { username: 'Announce', global_name: 'Announce' },
      timestamp: '2026-12-23T10:00:00.000Z',
      embeds: [{ title: 'one' }],
      attachments: [{ id: '1' }, { id: '2' }],
    }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/webhooks/' + WEBHOOK + '/secret-token/messages/' + MESSAGE + '?thread_id=' + CHANNEL);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, undefined);
  assert.deepEqual(result.message, {
    id: MESSAGE,
    author: 'Announce',
    content: 'hello from the hook',
    timestamp: '2026-12-23T10:00:00.000Z',
    embeds: 1,
    attachments: 2,
    extras: { reply: false, replyAuthor: '', replyText: '', forwarded: false, snapshotText: '', stickers: [], embeds: 1, attachments: 2, poll: false, thread: null, pinned: false, edited: false, webhook: false, interaction: null, voice: false, card: false, silent: false, components: 0, spoilerFiles: 0, animatedFiles: 0, scan: [] },
    extrasText: '1 embed · 2 files',
    files: [],
  });
});

test('getWebhookMessage checks the URL and maps errors', async () => {
  assert.equal((await api.getWebhookMessage({ webhookUrl: 'bad', messageId: MESSAGE })).error, 'Webhook URL is not valid.');
  assert.equal((await api.getWebhookMessage({ webhookUrl: WEBHOOK_URL, messageId: 'bad' })).error, 'Message ID is not valid.');
  const make = (status, body) => api.getWebhookMessage({ webhookUrl: WEBHOOK_URL, messageId: MESSAGE, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(401, {})).error, 'Webhook token is invalid.');
  assert.equal((await make(403, {})).error, 'Missing access to that webhook.');
  assert.equal((await make(404, {})).error, 'Webhook message not found.');
  assert.equal((await make(429, { retry_after: 1 })).rateLimited, true);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
});

// --- API: guild tag and get emoji ------------------------------------------

test('userFromJson reads the primary guild tag', () => {
  const user = api.userFromJson({
    id: USER,
    username: 'ana',
    primary_guild: { identity_guild_id: GUILD, identity_enabled: true, tag: 'DISC', badge: 'abc' },
  });
  assert.deepEqual(user.primaryGuild, { id: GUILD, tag: 'DISC', badge: 'abc', enabled: true });
  assert.equal(api.userFromJson({ id: USER, username: 'ana' }).primaryGuild, null);
  assert.equal(api.userFromJson({ id: USER, username: 'ana', primary_guild: { identity_guild_id: GUILD, tag: '' } }).primaryGuild, null);
});

test('getGuildEmoji reads one emoji with its markup', async () => {
  const seen = {};
  const result = await api.getGuildEmoji({
    guildId: GUILD,
    emojiId: EMOJI,
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: EMOJI, name: 'party', animated: true, roles: [ROLE], available: true }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/emojis/' + EMOJI);
  assert.equal(result.emoji.markup, '<a:party:' + EMOJI + '>');
  assert.deepEqual(result.emoji.roles, [ROLE]);
  const make = (status, body) => api.getGuildEmoji({ guildId: GUILD, emojiId: EMOJI, token: TOKEN, fetchImpl: mockFetch(status, body) });
  assert.equal((await make(403, {})).error, 'No permission to read that emoji.');
  assert.equal((await make(404, {})).error, 'Emoji not found.');
});

// --- Shell and panel -------------------------------------------------------

test('the shell ships the ban lookup, list members, thread member, webhook message and get emoji controls', () => {
  for (const pin of [
    'optional · find or list server members',
    'id="memberListLimit"',
    'id="memberListAfter"',
    'data-act="listMembers"',
    'list members reads a page of members with a limit and an optional after user ID.',
    'data-act="loadBan"',
    'id="banLookupList"',
    'load ban reads one ban by user ID and shows the reason.',
    'optional · list, add, load or remove thread members',
    'data-act="loadThreadMember"',
    'load member reads one user,',
    'data-act="loadWebhookMessage"',
    'id="editLoadNote"',
    'data-webhook-only type="button">load webhook message',
    'id="editLoadNote"',
    'load webhook message fills it in webhook mode.',
    'optional · list, add, get, edit or delete server emojis',
    'data-act="getEmoji"',
    'get emoji reads one emoji by ID and fills the edit fields.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the ban lookup, list members, thread member, webhook message and get emoji', () => {
  for (const fn of ['paintBanLookup', 'loadBan', 'listMembers', 'loadThreadMember', 'loadWebhookMessage', 'getEmoji']) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const ref of ['banLookupList', 'memberListLimit', 'memberListAfter', 'editLoadNote']) {
    assert.ok(ui.includes(ref + ': $('), ref + ' ref is wired');
  }
  for (const pin of [
    'let banLookup = null;',
    "const loadBanButton = shell.querySelector('[data-act=\"loadBan\"]');",
    "const listMembersButton = shell.querySelector('[data-act=\"listMembers\"]');",
    "const loadThreadMemberButton = shell.querySelector('[data-act=\"loadThreadMember\"]');",
    "const loadWebhookMessageButton = shell.querySelector('[data-act=\"loadWebhookMessage\"]');",
    "const getEmojiButton = shell.querySelector('[data-act=\"getEmoji\"]');",
    "setNotice('Add a token in token mode to load a ban.', 'bad');",
    "setNotice('User ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Add a token in token mode to list members.', 'bad');",
    "setNotice('Member limit must be 1 to 1000.', 'bad');",
    "setNotice('After user ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Add a token in token mode to load a thread member.', 'bad');",
    "setNotice('Switch to webhook mode first.', 'bad');",
    "setNotice('Edit message ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Thread ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Emoji ID must be 15 to 22 digits.', 'bad');",
    "const text = 'Loaded ban for @' + (banLookup.name || banLookup.id) + '.';",
    "setNotice('Loaded ' + memberResults.length + (memberResults.length === 1 ? ' member.' : ' members.'));",
    "const text = 'Loaded thread member @' + (result.member.name || result.member.id) + '.';",
    "const text = 'Loaded webhook message ' + idRaw + ' from ' + who + (extra.length ? ' · ' + extra.join(' · ') : '') + '.';",
    "const text = 'Loaded emoji ' + emoji.name + '.';",
    "if (row.roles) meta.textContent += ' · ' + row.roles + (row.roles === 1 ? ' role' : ' roles');",
    "if (row.flags) bits.push('flags ' + row.flags);",
    "if (row.roles) bits.push(row.roles + (row.roles === 1 ? ' role' : ' roles'));",
    "if (user.primaryGuild && user.primaryGuild.tag) bits.push('tag ' + user.primaryGuild.tag);",
    "hint = 'optional · find or list server members';",
    "hint = 'after user ID must be 15 to 22 digits';",
    "hint = 'limit must be 1 to 1000';",
    "hint = 'lists ' + limit + ' members after ' + after;",
    "hint = 'lists ' + limit + ' members';",
    "hint = 'optional · list, add, load or remove thread members';",
    "hint = C.messageId(raw) ? 'adds or loads user ' + raw : 'user ID must be 15 to 22 digits';",
    "copy.dataset.act = 'copyBanId';",
    "|| input.id === 'memberListLimit' || input.id === 'memberListAfter' || input.id === 'eventRecurrence' || input.id === 'eventWeekday' || input.id === 'eventNth' || input.id === 'eventMonth' || input.id === 'eventMonthDay' || input.id === 'eventEditRecurrence' || input.id === 'eventEditWeekday' || input.id === 'eventEditNth' || input.id === 'eventEditMonth' || input.id === 'eventEditMonthDay' || input.id === 'inviteTargetBulk') continue;",
    "'inviteTargetBulk', 'memberListAfter']",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

test('clear saved resets the ban lookup and the list member fields', () => {
  assert.ok(ui.includes('banLookup = null;'));
  assert.ok(ui.includes('paintBanLookup();'));
  assert.ok(ui.includes("if (field('memberListLimit')) field('memberListLimit').value = '25';"));
  assert.ok(ui.includes("if (field('memberListAfter')) field('memberListAfter').value = '';"));
});

// --- Version, docs and built bundle ----------------------------------------

test('the version, changelog, readme and verify docs match 1.84.0', () => {
  assert.equal(pkg.version, '1.84.0');
  assert.match(built, /@version\s+1\.84\.0/);
  assert.ok(ui.includes("const VERSION = '1.84.0';"));
  assert.match(meta, /@version\s+1\.84\.0/);
  assert.ok(changelog.includes('## 1.84.0'));
  assert.ok(readme.includes('1.84.0'));
  assert.ok(verify.includes('## 94.'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND140.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.82.0.md')));
  assert.equal(pkg.scripts['test:round140'], 'node tools/round140-check.js');
});

test('the built bundle carries the ban lookup, list members, thread member, webhook message and get emoji', () => {
  for (const pin of [
    'getGuildBan',
    'guildMembersUrl',
    'listGuildMembers',
    'getThreadMember',
    'getWebhookMessage',
    'primaryGuild',
    'id="memberListLimit"',
    'id="memberListAfter"',
    'data-act="listMembers"',
    'data-act="loadBan"',
    'id="banLookupList"',
    'data-act="loadThreadMember"',
    'data-act="loadWebhookMessage"',
    'data-act="getEmoji"',
    'function loadBan(',
    'function listMembers(',
    'function loadThreadMember(',
    'function loadWebhookMessage(',
    'function getEmoji(',
    'No permission to list members. Bots need the GUILD_MEMBERS intent.',
    'That user is not in this thread.',
    'Webhook message not found.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
