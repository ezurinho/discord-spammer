'use strict';

// Round 132: moderation, role management, invite upgrades and search filters.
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

const GUILD = '111111111111111111';
const CHANNEL = '123456789012345678';
const ROLE = '423456789012345678';
const ROLE2 = '433456789012345678';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

// --- API: moderation -------------------------------------------------------

test('guildBansUrl and guildBanUrl build the ban routes and check IDs', () => {
  assert.equal(api.guildBansUrl(GUILD), BASE + '/guilds/' + GUILD + '/bans');
  assert.equal(api.guildBanUrl(GUILD, USER), BASE + '/guilds/' + GUILD + '/bans/' + USER);
  assert.equal(api.guildBanUrl(GUILD, USER, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/bans/' + USER);
  assert.throws(() => api.guildBansUrl('abc'), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildBanUrl('abc', USER), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildBanUrl(GUILD, 'abc'), { message: 'User ID is not valid.' });
});

test('listGuildBans sends a GET and parses the ban rows', async () => {
  let seen = null;
  const result = await api.listGuildBans({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ([
          { user: { id: USER, username: 'bob', global_name: 'Bob' }, reason: 'spam' },
          { user: { id: USER2, username: 'ann' } },
          { user: { id: 'bad' } },
        ]),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/bans?limit=25');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 2);
  assert.deepEqual(result.bans, [
    { id: USER, name: 'Bob', username: 'bob', reason: 'spam' },
    { id: USER2, name: 'ann', username: 'ann', reason: '' },
  ]);
});

test('listGuildBans guards input and maps every error', async () => {
  assert.equal((await api.listGuildBans({ guildId: 'abc', token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.listGuildBans({ guildId: GUILD, token: '' })).error, 'Add a token.');
  const make = (status, body) => api.listGuildBans({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read bans.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  const limited = await make(429, { retry_after: 2 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.listGuildBans({ guildId: GUILD, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('banMember sends a PUT with delete seconds and an audit reason', async () => {
  let seen = null;
  const result = await api.banMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    deleteMessageSeconds: 3600,
    reason: 'spam links',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/bans/' + USER);
  assert.equal(seen.options.method, 'PUT');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'spam%20links');
  assert.deepEqual(JSON.parse(seen.options.body), { delete_message_seconds: 3600 });
  assert.equal(result.id, USER);
  assert.equal(result.deleteMessageSeconds, 3600);
  let plainBody = null;
  let plainHeaders = null;
  const plain = await api.banMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      plainBody = JSON.parse(options.body);
      plainHeaders = options.headers;
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(plain.ok, true);
  assert.deepEqual(plainBody, {});
  assert.equal(plainHeaders['X-Audit-Log-Reason'], undefined);
});

test('banMember guards input and maps every error', async () => {
  assert.equal((await api.banMember({ guildId: 'abc', userId: USER, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.banMember({ guildId: GUILD, userId: 'abc', token: TOKEN })).error, 'User ID is not valid.');
  assert.equal((await api.banMember({ guildId: GUILD, userId: USER, token: '' })).error, 'Add a token.');
  assert.equal((await api.banMember({ guildId: GUILD, userId: USER, token: TOKEN, deleteMessageSeconds: 604801 })).error, 'Delete seconds must be 0 to 604800.');
  assert.equal((await api.banMember({ guildId: GUILD, userId: USER, token: TOKEN, deleteMessageSeconds: -1 })).error, 'Delete seconds must be 0 to 604800.');
  assert.equal((await api.banMember({ guildId: GUILD, userId: USER, token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (status, body) => api.banMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to ban that user.');
  assert.equal((await make(404, {})).error, 'User or server not found.');
  const limited = await make(429, { retry_after: 3 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const offline = await api.banMember({ guildId: GUILD, userId: USER, token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('unbanMember and kickMember send a DELETE with an optional reason', async () => {
  let seen = null;
  const unban = await api.unbanMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    reason: 'appeal',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(unban.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/bans/' + USER);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'appeal');
  assert.equal(seen.options.body, undefined);
  const kick = await api.kickMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(kick.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/members/' + USER);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], undefined);
  assert.equal(kick.id, USER);
});

test('unbanMember and kickMember guard input and map every error', async () => {
  assert.equal((await api.unbanMember({ guildId: GUILD, userId: 'abc', token: TOKEN })).error, 'User ID is not valid.');
  assert.equal((await api.kickMember({ guildId: 'abc', userId: USER, token: TOKEN })).error, 'Guild ID is not valid.');
  assert.equal((await api.unbanMember({ guildId: GUILD, userId: USER, token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  assert.equal((await api.kickMember({ guildId: GUILD, userId: USER, token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (fn, status, body) => fn({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(api.unbanMember, 403, {})).error, 'No permission to unban that user.');
  assert.equal((await make(api.unbanMember, 404, {})).error, 'Ban not found. Check the user ID.');
  assert.equal((await make(api.kickMember, 403, {})).error, 'No permission to kick that member.');
  assert.equal((await make(api.kickMember, 404, {})).error, 'Member not found. Check the user ID.');
  assert.equal((await make(api.kickMember, 401, {})).error, 'Token expired or invalid.');
  const limited = await make(api.kickMember, 429, { retry_after: 4 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
  assert.equal((await make(api.unbanMember, 500, { message: 'boom' })).error, 'Discord answered 500: boom.');
});

test('timeoutMember sends an ISO time or null and checks the minutes', async () => {
  let seen = null;
  const now = Date.parse('2026-12-23T12:00:00.000Z');
  const result = await api.timeoutMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    minutes: 60,
    reason: 'cool down',
    now,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({}) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/members/' + USER);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'cool%20down');
  assert.deepEqual(JSON.parse(seen.options.body), { communication_disabled_until: '2026-12-23T13:00:00.000Z' });
  assert.equal(result.until, '2026-12-23T13:00:00.000Z');
  const cleared = await api.timeoutMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    minutes: 0,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({}) };
    },
  });
  assert.equal(cleared.ok, true);
  assert.deepEqual(JSON.parse(seen.options.body), { communication_disabled_until: null });
  assert.equal(cleared.until, null);
});

test('timeoutMember guards input and maps every error', async () => {
  assert.equal((await api.timeoutMember({ guildId: GUILD, userId: 'abc', token: TOKEN, minutes: 5 })).error, 'User ID is not valid.');
  assert.equal((await api.timeoutMember({ guildId: GUILD, userId: USER, token: TOKEN, minutes: 40321 })).error, 'Timeout minutes must be 0 to 40320.');
  assert.equal((await api.timeoutMember({ guildId: GUILD, userId: USER, token: TOKEN, minutes: 1.5 })).error, 'Timeout minutes must be 0 to 40320.');
  assert.equal((await api.timeoutMember({ guildId: GUILD, userId: USER, token: TOKEN, minutes: 5, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (status, body) => api.timeoutMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    minutes: 5,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to time out that member.');
  assert.equal((await make(404, {})).error, 'Member not found. Check the user ID.');
  const limited = await make(429, { retry_after: 5 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 5);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
});

// --- API: role management --------------------------------------------------

test('guildRoleUrl and guildMemberRoleUrl build the role routes and check IDs', () => {
  assert.equal(api.guildRoleUrl(GUILD, ROLE), BASE + '/guilds/' + GUILD + '/roles/' + ROLE);
  assert.equal(api.guildMemberRoleUrl(GUILD, USER, ROLE), BASE + '/guilds/' + GUILD + '/members/' + USER + '/roles/' + ROLE);
  assert.equal(api.guildMemberRoleUrl(GUILD, USER, ROLE, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/guilds/' + GUILD + '/members/' + USER + '/roles/' + ROLE);
  assert.throws(() => api.guildRoleUrl('abc', ROLE), { message: 'Guild ID is not valid.' });
  assert.throws(() => api.guildRoleUrl(GUILD, 'abc'), { message: 'Role ID is not valid.' });
  assert.throws(() => api.guildMemberRoleUrl(GUILD, 'abc', ROLE), { message: 'User ID is not valid.' });
  assert.throws(() => api.guildMemberRoleUrl(GUILD, USER, 'abc'), { message: 'Role ID is not valid.' });
});

test('parseRoleColor reads hex strings and numbers', () => {
  assert.deepEqual(api.parseRoleColor(''), { ok: true, color: undefined });
  assert.deepEqual(api.parseRoleColor(null), { ok: true, color: undefined });
  assert.deepEqual(api.parseRoleColor('#ff0000'), { ok: true, color: 16711680 });
  assert.deepEqual(api.parseRoleColor('00ff00'), { ok: true, color: 65280 });
  assert.deepEqual(api.parseRoleColor(255), { ok: true, color: 255 });
  assert.equal(api.parseRoleColor('red').error, 'Color must be a hex color like #ff0000.');
  assert.equal(api.parseRoleColor('#fff').error, 'Color must be a hex color like #ff0000.');
  assert.equal(api.parseRoleColor(-1).error, 'Color must be a hex color like #ff0000.');
});

test('createGuildRole sends a POST and parses the new role', async () => {
  let seen = null;
  const result = await api.createGuildRole({
    guildId: GUILD,
    token: TOKEN,
    name: ' Mods ',
    color: '#ff0000',
    hoist: true,
    mentionable: true,
    reason: 'new team',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({ id: ROLE, name: 'Mods', color: 16711680, position: 1, managed: false, mentionable: true }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/roles');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'new%20team');
  assert.deepEqual(JSON.parse(seen.options.body), { name: 'Mods', color: 16711680, hoist: true, mentionable: true });
  assert.deepEqual(result.role, {
    id: ROLE,
    name: 'Mods',
    color: 16711680,
    colors: { primaryColor: null, secondaryColor: null, tertiaryColor: null },
    hoist: false,
    icon: '',
    unicodeEmoji: '',
    mentionable: true,
    permissions: '0',
    position: 1,
    managed: false,
    everyone: false,
  });
});

test('createGuildRole guards input and maps every error', async () => {
  assert.equal((await api.createGuildRole({ guildId: 'abc', token: TOKEN, name: 'x' })).error, 'Guild ID is not valid.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: '', name: 'x' })).error, 'Add a token.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: '  ' })).error, 'Add a role name.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: 'x'.repeat(101) })).error, 'Role name must be 1 to 100 characters.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: 'x', color: 'red' })).error, 'Color must be a hex color like #ff0000.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: 'x', hoist: 'yes' })).error, 'Hoist must be true or false.');
  assert.equal((await api.createGuildRole({ guildId: GUILD, token: TOKEN, name: 'x', mentionable: 'yes' })).error, 'Mentionable must be true or false.');
  const make = (status, body) => api.createGuildRole({
    guildId: GUILD,
    token: TOKEN,
    name: 'Mods',
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to create roles.');
  assert.equal((await make(404, {})).error, 'Server not found.');
  const limited = await make(429, { retry_after: 6 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 6);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  assert.equal((await make(200, {})).error, 'Discord did not return a role ID.');
});

test('deleteGuildRole, addMemberRole and removeMemberRole send the right calls', async () => {
  let seen = null;
  const del = await api.deleteGuildRole({
    guildId: GUILD,
    roleId: ROLE,
    token: TOKEN,
    reason: 'unused',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(del.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/roles/' + ROLE);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'unused');
  const add = await api.addMemberRole({
    guildId: GUILD,
    userId: USER,
    roleId: ROLE,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(add.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/members/' + USER + '/roles/' + ROLE);
  assert.equal(seen.options.method, 'PUT');
  assert.equal(add.userId, USER);
  assert.equal(add.roleId, ROLE);
  const remove = await api.removeMemberRole({
    guildId: GUILD,
    userId: USER,
    roleId: ROLE,
    token: TOKEN,
    reason: 'left team',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(remove.ok, true);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'left%20team');
});

test('deleteGuildRole, addMemberRole and removeMemberRole guard input and map errors', async () => {
  assert.equal((await api.deleteGuildRole({ guildId: GUILD, roleId: 'abc', token: TOKEN })).error, 'Role ID is not valid.');
  assert.equal((await api.addMemberRole({ guildId: GUILD, userId: 'abc', roleId: ROLE, token: TOKEN })).error, 'User ID is not valid.');
  assert.equal((await api.removeMemberRole({ guildId: GUILD, userId: USER, roleId: 'abc', token: TOKEN })).error, 'Role ID is not valid.');
  assert.equal((await api.deleteGuildRole({ guildId: GUILD, roleId: ROLE, token: TOKEN, reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  const make = (fn, status, body) => fn({
    guildId: GUILD,
    userId: USER,
    roleId: ROLE,
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(api.deleteGuildRole, 403, {})).error, 'No permission to delete that role.');
  assert.equal((await make(api.deleteGuildRole, 404, {})).error, 'Role not found. Check the role ID.');
  assert.equal((await make(api.addMemberRole, 403, {})).error, 'No permission to add that role.');
  assert.equal((await make(api.addMemberRole, 404, {})).error, 'Member or role not found.');
  assert.equal((await make(api.removeMemberRole, 403, {})).error, 'No permission to remove that role.');
  assert.equal((await make(api.removeMemberRole, 404, {})).error, 'Member or role not found.');
  assert.equal((await make(api.addMemberRole, 401, {})).error, 'Token expired or invalid.');
  const limited = await make(api.removeMemberRole, 429, { retry_after: 7 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 7);
});

// --- API: invite upgrades --------------------------------------------------

test('inviteCodeFromInput reads bare codes and full invite links', () => {
  assert.equal(api.inviteCodeFromInput('abc123'), 'abc123');
  assert.equal(api.inviteCodeFromInput('https://discord.gg/abc123'), 'abc123');
  assert.equal(api.inviteCodeFromInput('discord.gg/abc123'), 'abc123');
  assert.equal(api.inviteCodeFromInput('discord.com/invite/xyz789'), 'xyz789');
  assert.equal(api.inviteCodeFromInput('https://discord.com/invite/xyz789'), 'xyz789');
  assert.equal(api.inviteCodeFromInput('https://ptb.discord.com/invite/xyz789'), 'xyz789');
  assert.equal(api.inviteCodeFromInput('https://example.com/invite/xyz789'), '');
  assert.equal(api.inviteCodeFromInput(''), '');
  assert.equal(api.inviteCodeFromInput('a'), '');
});

test('parseIdList reads comma lists and checks the max', () => {
  assert.deepEqual(api.parseIdList('', 10), { ok: true, ids: [] });
  assert.deepEqual(api.parseIdList(null, 10), { ok: true, ids: [] });
  assert.deepEqual(api.parseIdList(USER + ', ' + USER2, 10), { ok: true, ids: [USER, USER2] });
  assert.deepEqual(api.parseIdList([USER, USER, USER2], 10), { ok: true, ids: [USER, USER2] });
  assert.equal(api.parseIdList('abc', 10).error, 'bad');
  assert.equal(api.parseIdList(USER + ',' + USER2, 1).error, 'max');
});

test('inviteInfoUrl and inviteInfo read an invite with counts and roles', async () => {
  assert.equal(api.inviteInfoUrl('abc123'), BASE + '/invites/abc123?with_counts=true');
  assert.equal(api.inviteInfoUrl('abc123', 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/invites/abc123?with_counts=true');
  assert.throws(() => api.inviteInfoUrl('a'), { message: 'Invite code is not valid.' });
  let seen = null;
  const result = await api.inviteInfo({
    code: 'https://discord.gg/abc123',
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => ({
          code: 'abc123',
          type: 0,
          guild: { id: GUILD, name: 'Test Server' },
          channel: { id: CHANNEL, name: 'general', type: 0 },
          inviter: { id: USER, username: 'bob', global_name: 'Bob' },
          approximate_member_count: 120,
          approximate_presence_count: 34,
          expires_at: '2026-12-30T00:00:00+00:00',
          roles: [{ id: ROLE, name: 'Mods' }, { id: 'bad' }],
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/invites/abc123?with_counts=true');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.invite.code, 'abc123');
  assert.equal(result.invite.url, 'https://discord.gg/abc123');
  assert.deepEqual(result.invite.guild, { id: GUILD, name: 'Test Server' });
  assert.deepEqual(result.invite.channel, { id: CHANNEL, name: 'general', type: 0 });
  assert.deepEqual(result.invite.inviter, { id: USER, username: 'bob', globalName: 'Bob' });
  assert.equal(result.invite.approximateMemberCount, 120);
  assert.equal(result.invite.approximatePresenceCount, 34);
  assert.equal(result.invite.expiresAt, '2026-12-30T00:00:00+00:00');
  assert.deepEqual(result.invite.roles, [{ id: ROLE, name: 'Mods' }]);
  let noTokenHeaders = null;
  const noToken = await api.inviteInfo({
    code: 'abc123',
    fetchImpl: async (url, options) => {
      noTokenHeaders = options.headers;
      return { status: 200, headers: {}, json: async () => ({ code: 'abc123' }) };
    },
  });
  assert.equal(noToken.ok, true);
  assert.equal(noTokenHeaders.Authorization, undefined);
  assert.equal(noToken.invite.guild, null);
  assert.equal(noToken.invite.channel, null);
  assert.equal(noToken.invite.inviter, null);
  assert.deepEqual(noToken.invite.roles, []);
});

test('inviteInfo guards input and maps every error', async () => {
  assert.equal((await api.inviteInfo({ code: '' })).error, 'Invite code is not valid.');
  assert.equal((await api.inviteInfo({ code: 'a' })).error, 'Invite code is not valid.');
  const make = (status, body) => api.inviteInfo({
    code: 'abc123',
    token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read that invite.');
  assert.equal((await make(404, {})).error, 'Invite not found. Check the code.');
  const limited = await make(429, { retry_after: 8 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 8);
  assert.equal((await make(400, { message: 'Invalid Form Body' })).error, 'Discord answered 400: Invalid Form Body.');
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  assert.equal((await make(200, {})).error, 'Discord did not return an invite code.');
  const offline = await api.inviteInfo({ code: 'abc123', fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('createInvite sends role_ids and target_user_ids when set', async () => {
  let seen = null;
  const result = await api.createInvite({
    channelId: CHANNEL,
    token: TOKEN,
    maxAge: 3600,
    maxUses: 5,
    temporary: true,
    unique: false,
    roleIds: ROLE + ', ' + ROLE2,
    targetUserIds: USER,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ code: 'abc123', channel: { id: CHANNEL }, max_age: 3600, max_uses: 5, temporary: true }) };
    },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(seen.options.body), {
    max_age: 3600,
    max_uses: 5,
    temporary: true,
    unique: false,
    role_ids: [ROLE, ROLE2],
    target_user_ids: [USER],
  });
  assert.equal((await api.createInvite({ channelId: CHANNEL, token: TOKEN, roleIds: 'abc' })).error, 'Role IDs must be 15 to 22 digits, separated by commas.');
  assert.equal((await api.createInvite({ channelId: CHANNEL, token: TOKEN, targetUserIds: 'abc' })).error, 'Target user IDs must be 15 to 22 digits, separated by commas.');
  const manyRoles = Array.from({ length: 101 }, (_, i) => (100000000000000000n + BigInt(i)).toString()).join(',');
  assert.equal((await api.createInvite({ channelId: CHANNEL, token: TOKEN, roleIds: manyRoles })).error, 'Add up to 100 role IDs.');
});

// --- API: search filters ---------------------------------------------------

test('searchGuildMessages sends mention_everyone, include_nsfw, host and file', async () => {
  let seen = null;
  const result = await api.searchGuildMessages({
    guildId: GUILD,
    token: TOKEN,
    content: 'hello',
    mentionEveryone: 'true',
    includeNsfw: true,
    linkHostname: 'youtube.com',
    attachmentFilename: 'photo.png',
    fetchImpl: async (url) => {
      seen = url;
      return { status: 200, headers: {}, json: async () => ({ total_results: 0, messages: [] }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen, BASE + '/guilds/' + GUILD + '/messages/search?content=hello&limit=25&offset=0&mention_everyone=true&include_nsfw=true&link_hostname=youtube.com&attachment_filename=photo.png&sort_by=timestamp&sort_order=desc');
  const noEveryone = await api.searchGuildMessages({
    guildId: GUILD,
    token: TOKEN,
    content: 'hello',
    mentionEveryone: 'false',
    fetchImpl: async (url) => {
      seen = url;
      return { status: 200, headers: {}, json: async () => ({ total_results: 0, messages: [] }) };
    },
  });
  assert.equal(noEveryone.ok, true);
  assert.equal(seen, BASE + '/guilds/' + GUILD + '/messages/search?content=hello&limit=25&offset=0&mention_everyone=false&sort_by=timestamp&sort_order=desc');
});

test('searchGuildMessages guards bad mention everyone, host and file', async () => {
  const base = { guildId: GUILD, token: TOKEN, content: 'hello' };
  assert.equal((await api.searchGuildMessages({ ...base, mentionEveryone: 'maybe' })).error, 'Mention everyone filter is not valid.');
  assert.equal((await api.searchGuildMessages({ ...base, linkHostname: 'x'.repeat(257) })).error, 'Link hostname is over 256 characters.');
  assert.equal((await api.searchGuildMessages({ ...base, attachmentFilename: 'x'.repeat(1025) })).error, 'Attachment filename is over 1024 characters.');
});

// --- Panel wiring ----------------------------------------------------------

test('the shell ships moderation, role management, invite upgrades and search filters', () => {
  for (const pin of [
    'id="modBox"',
    'id="modHint"',
    'optional · timeout, kick, ban or unban',
    'id="modUserId"',
    'id="modAction"',
    'id="modMinutes"',
    'id="modDeleteSeconds"',
    'id="modReason"',
    'data-act="runModAction"',
    'data-act="loadBans"',
    'id="modNote"',
    'Pick an action and a user ID.',
    'id="banList"',
    'id="roleNewName"',
    'id="roleNewColor"',
    'id="roleNewHoist"',
    'id="roleNewMentionable"',
    'data-act="createRole"',
    'id="roleMemberUser"',
    'id="roleMemberRole"',
    'data-act="addMemberRole"',
    'data-act="removeMemberRole"',
    'create role makes a new role; edit loads one role and saves its name, color, gradient, icon, emoji and permissions; up and down move a role; delete removes one after a second press',
    'id="inviteRoleIds"',
    'id="inviteTargetUsers"',
    'id="inviteCheckCode"',
    'data-act="checkInvite"',
    'id="inviteCheckNote"',
    'Paste an invite code or link.',
    'id="inviteCheckList"',
    'id="searchEveryone"',
    'id="searchNsfw"',
    'id="searchHost"',
    'id="searchFile"',
    '@everyone, NSFW, link host and file name filters narrow the list too.',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires moderation, role management, invite upgrades and search filters', () => {
  for (const pin of [
    'let modArmed = \'\';',
    'let banList = [];',
    'let roleDeleteArmed = \'\';',
    'let inviteCheck = null;',
    'async function resolveGuildId(serverMessage)',
    'function paintModHint()',
    'async function runModAction()',
    'function paintBans()',
    'async function loadBans()',
    'async function unbanRow(row, button)',
    'function disarmRoleDelete(button)',
    'async function createRole()',
    'async function deleteRoleRow(row, button)',
    'async function addMemberRole()',
    'async function removeMemberRole()',
    'function paintInviteCheck()',
    'async function checkInvite()',
    "setNotice('Add a token in token mode to run moderation.', 'bad');",
    "setNotice('Moderation works in a server channel.', 'bad');",
    "setNotice('Add a user ID.', 'bad');",
    "setNotice('User ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Timeout minutes must be 1 to 40320.', 'bad');",
    "setNotice('Delete seconds must be 0 to 604800.', 'bad');",
    "setNotice('Reason must be 512 characters or less.', 'bad');",
    "setNotice('Press run action again to ' + action + ' user ' + userId + '.');",
    "setNotice('Timed out user ' + userId + ' for ' + minutes + ' min.');",
    "setNotice('Timeout removed for user ' + userId + '.');",
    "setNotice('Kicked user ' + userId + '.');",
    "setNotice('Banned user ' + userId + '.');",
    "setNotice('Unbanned user ' + userId + '.');",
    "setNotice('Add a token in token mode to load bans.', 'bad');",
    "setNotice('No bans found.');",
    "setNotice('Loaded ' + banList.length + (banList.length === 1 ? ' ban.' : ' bans.'));",
    "setNotice('Press unban again to unban user ' + row.id + '.');",
    "setNotice('Unbanned user ' + row.id + '.');",
    "setNotice('Add a token in token mode to create a role.', 'bad');",
    "setNotice('Add a role name.', 'bad');",
    "setNotice('Role name must be 1 to 100 characters.', 'bad');",
    "setNotice('Created role @' + result.role.name + '.');",
    "setNotice('Press delete again to remove role @' + (row.name || row.id) + '.');",
    "setNotice('Deleted role @' + (row.name || row.id) + '.');",
    "setNotice('This role cannot be deleted.', 'bad');",
    "setNotice('Add a token in token mode to change member roles.', 'bad');",
    "setNotice('Add a role ID.', 'bad');",
    "setNotice('Role ID must be 15 to 22 digits.', 'bad');",
    "setNotice(verb + ' role ' + prep + ' user ' + userId + '.');",
    "setNotice('Add an invite code or link.', 'bad');",
    "setNotice('Invite code is not valid.', 'bad');",
    "setNotice('Invite checked: ' + name + '.');",
    "if (host.length > 256) return { error: 'Link hostname is over 256 characters.' };",
    "if (file.length > 1024) return { error: 'Attachment filename is over 1024 characters.' };",
    "deleteButton.dataset.act = 'deleteRole';",
    "unbanButton.dataset.act = 'unbanRow';",
    "copyButton.dataset.act = 'copyInviteCheck';",
    "modBox: $('#modBox'),",
    "modHint: $('#modHint'),",
    "modNote: $('#modNote'),",
    "banList: $('#banList'),",
    "inviteCheckNote: $('#inviteCheckNote'),",
    "inviteCheckList: $('#inviteCheckList'),",
    "const createRoleButton = shell.querySelector('[data-act=\"createRole\"]');",
    "const addMemberRoleButton = shell.querySelector('[data-act=\"addMemberRole\"]');",
    "const removeMemberRoleButton = shell.querySelector('[data-act=\"removeMemberRole\"]');",
    "const runModActionButton = shell.querySelector('[data-act=\"runModAction\"]');",
    "const loadBansButton = shell.querySelector('[data-act=\"loadBans\"]');",
    "const checkInviteButton = shell.querySelector('[data-act=\"checkInvite\"]');",
    "if (field('roleNewName')) field('roleNewName').value = '';",
    "if (field('modUserId')) field('modUserId').value = '';",
    "if (field('inviteCheckCode')) field('inviteCheckCode').value = '';",
    "if (field('searchEveryone')) field('searchEveryone').value = '';",
    "if (field('searchNsfw')) field('searchNsfw').checked = false;",
    "if (field('searchHost')) field('searchHost').value = '';",
    "if (field('searchFile')) field('searchFile').value = '';",
    "if (refs.modNote) refs.modNote.textContent = 'Pick an action and a user ID.';",
    "if (refs.inviteCheckNote) refs.inviteCheckNote.textContent = 'Paste an invite code or link.';",
    "paintModHint();",
    "paintBans();",
    "paintInviteCheck();",
    "mentionEveryone: form.everyone,",
    "includeNsfw: form.nsfw,",
    "linkHostname: form.host,",
    "attachmentFilename: form.file,",
    "everyone: form.everyone,",
    "nsfw: form.nsfw,",
    "host: form.host,",
    "file: form.file,",
    "mentionEveryone: searchLast.everyone,",
    "includeNsfw: searchLast.nsfw,",
    "linkHostname: searchLast.host,",
    "attachmentFilename: searchLast.file,",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.81.0', () => {
  assert.equal(pkg.version, '1.81.0');
  assert.match(built, /\/\/ @version\s+1.81.0\b/);
  assert.ok(ui.includes("const VERSION = '1.81.0';"));
  assert.match(meta, /\/\/ @version\s+1.81.0\b/);
  assert.match(changelog, /^## 1\.81\.0 /m);
  assert.match(readme, /1\.81\.0/);
  assert.ok(verify.includes('## 86. Moderation, role management, invite upgrades and search filters (1.74.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND132.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.74.0.md')));
  assert.equal(pkg.scripts['test:round132'], 'node tools/round132-check.js');
});

test('the built bundle carries moderation, role management, invite upgrades and search filters', () => {
  for (const pin of [
    'guildBansUrl',
    'guildBanUrl',
    'listGuildBans',
    'banMember',
    'unbanMember',
    'kickMember',
    'timeoutMember',
    'guildRoleUrl',
    'guildMemberRoleUrl',
    'parseRoleColor',
    'createGuildRole',
    'deleteGuildRole',
    'addMemberRole',
    'removeMemberRole',
    'inviteCodeFromInput',
    'parseIdList',
    'inviteInfoUrl',
    'inviteInfo',
    'id="modBox"',
    'id="modHint"',
    'data-act="runModAction"',
    'data-act="loadBans"',
    'id="banList"',
    'data-act="createRole"',
    'data-act="addMemberRole"',
    'data-act="removeMemberRole"',
    'id="inviteRoleIds"',
    'id="inviteTargetUsers"',
    'id="inviteCheckCode"',
    'data-act="checkInvite"',
    'id="inviteCheckList"',
    'id="searchEveryone"',
    'id="searchNsfw"',
    'id="searchHost"',
    'id="searchFile"',
    'Pick an action and a user ID.',
    'Moderation works in a server channel.',
    'No permission to ban that user.',
    'No permission to create roles.',
    'Invite not found. Check the code.',
    'Mention everyone filter is not valid.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
