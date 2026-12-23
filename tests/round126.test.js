'use strict';

// Round 126: bulk delete from recent messages and channel invites.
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
const MESSAGE2 = '823456789012345678';
const MESSAGE3 = '923456789012345678';
const TOKEN = 'test-token.payload.signature';
const CODE = 'AbCd1234';
const CODE2 = 'XyZ98765';

// --- API: channel invite URLs ----------------------------------------------

test('channelInvitesUrl and inviteUrl build the invite routes', () => {
  assert.equal(api.channelInvitesUrl(CHANNEL), 'https://discord.com/api/v9/channels/' + CHANNEL + '/invites');
  assert.throws(() => api.channelInvitesUrl('abc'), { message: 'Channel ID is not valid.' });
  assert.equal(api.inviteUrl(CODE), 'https://discord.com/api/v9/invites/' + CODE);
  assert.throws(() => api.inviteUrl('bad code!'), { message: 'Invite code is not valid.' });
  assert.throws(() => api.inviteUrl(''), { message: 'Invite code is not valid.' });
});

test('createInvite sends a POST and parses the invite', async () => {
  let seen = null;
  const result = await api.createInvite({
    channelId: CHANNEL,
    token: TOKEN,
    maxAge: 3600,
    maxUses: 5,
    temporary: true,
    unique: true,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 201,
        headers: {},
        json: async () => ({
          code: CODE,
          channel: { id: CHANNEL },
          uses: 0,
          max_uses: 5,
          max_age: 3600,
          temporary: true,
          created_at: '2026-12-23T08:00:00+00:00',
        }),
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/invites');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), { max_age: 3600, max_uses: 5, temporary: true, unique: true });
  assert.equal(result.code, CODE);
  assert.equal(result.url, 'https://discord.gg/' + CODE);
  assert.equal(result.invite.code, CODE);
  assert.equal(result.invite.url, 'https://discord.gg/' + CODE);
  assert.equal(result.invite.channelId, CHANNEL);
  assert.equal(result.invite.uses, 0);
  assert.equal(result.invite.maxUses, 5);
  assert.equal(result.invite.maxAge, 3600);
  assert.equal(result.invite.temporary, true);
  assert.equal(result.invite.createdAt, '2026-12-23T08:00:00+00:00');
  assert.equal(result.invite.expiresAt, '');
});

test('createInvite sends the default options when none are given', async () => {
  let body = null;
  const result = await api.createInvite({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      body = JSON.parse(options.body);
      return { status: 200, headers: {}, json: async () => ({ code: CODE2, channel: { id: CHANNEL } }) };
    },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(body, { max_age: 86400, max_uses: 0, temporary: false, unique: false });
  assert.equal(result.code, CODE2);
  assert.equal(result.invite.uses, 0);
  assert.equal(result.invite.maxUses, 0);
  assert.equal(result.invite.maxAge, 0);
  assert.equal(result.invite.temporary, false);
});

test('createInvite guards bad input and maps errors', async () => {
  const noChannel = await api.createInvite({ channelId: 'abc', token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noToken = await api.createInvite({ channelId: CHANNEL, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const badAge = await api.createInvite({ channelId: CHANNEL, token: TOKEN, maxAge: 604801 });
  assert.equal(badAge.error, 'Invite max age must be between 0 and 604800.');
  const badAge2 = await api.createInvite({ channelId: CHANNEL, token: TOKEN, maxAge: -1 });
  assert.equal(badAge2.error, 'Invite max age must be between 0 and 604800.');
  const badAge3 = await api.createInvite({ channelId: CHANNEL, token: TOKEN, maxAge: 1.5 });
  assert.equal(badAge3.error, 'Invite max age must be between 0 and 604800.');
  const badUses = await api.createInvite({ channelId: CHANNEL, token: TOKEN, maxUses: 101 });
  assert.equal(badUses.error, 'Invite max uses must be between 0 and 100.');
  const badUses2 = await api.createInvite({ channelId: CHANNEL, token: TOKEN, maxUses: -1 });
  assert.equal(badUses2.error, 'Invite max uses must be between 0 and 100.');
  const expired = await api.createInvite({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({ message: '401: Unauthorized' }) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.createInvite({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.error, 'Missing permission in that channel.');
  const limited = await api.createInvite({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 2 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  const noCode = await api.createInvite({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({}) }),
  });
  assert.equal(noCode.ok, false);
  assert.equal(noCode.error, 'Discord did not return an invite code.');
});

// --- API: list and delete invites ------------------------------------------

test('listInvites sends a GET and parses invite rows', async () => {
  let seen = null;
  const result = await api.listInvites({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => [
          {
            code: CODE, channel: { id: CHANNEL }, uses: 1, max_uses: 5, max_age: 86400,
            temporary: false, created_at: '2026-12-22T00:00:00+00:00', expires_at: '2026-12-23T00:00:00+00:00',
          },
          {
            code: CODE2, uses: 0, max_uses: 0, max_age: 0, temporary: true,
          },
          { code: 'bad code!' },
        ],
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/invites');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.invites, [
    {
      code: CODE, url: 'https://discord.gg/' + CODE, channelId: CHANNEL, uses: 1, maxUses: 5, maxAge: 86400,
      temporary: false, createdAt: '2026-12-22T00:00:00+00:00', expiresAt: '2026-12-23T00:00:00+00:00',
    },
    {
      code: CODE2, url: 'https://discord.gg/' + CODE2, channelId: CHANNEL, uses: 0, maxUses: 0, maxAge: 0,
      temporary: true, createdAt: '', expiresAt: '',
    },
  ]);
});

test('listInvites keeps an empty list safe and maps errors', async () => {
  const empty = await api.listInvites({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, headers: {}, json: async () => ({}) }),
  });
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.invites, []);
  assert.equal(empty.count, 0);
  const noChannel = await api.listInvites({ channelId: 'abc', token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noToken = await api.listInvites({ channelId: CHANNEL, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.listInvites({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.listInvites({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({}) }),
  });
  assert.equal(denied.error, 'No permission to read channel invites.');
  const missing = await api.listInvites({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10003, message: 'Unknown Channel' }) }),
  });
  assert.equal(missing.error, 'Channel not found. Check the channel ID.');
  const plainMissing = await api.listInvites({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(plainMissing.error, 'Channel invites not found.');
  const limited = await api.listInvites({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 3 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  const other = await api.listInvites({
    channelId: CHANNEL, token: TOKEN,
    fetchImpl: async () => ({ status: 500, headers: {}, json: async () => ({ message: 'boom' }) }),
  });
  assert.equal(other.ok, false);
  assert.match(other.error, /Discord answered 500/);
});

test('deleteInvite sends a DELETE and treats an unknown invite as already gone', async () => {
  let seen = null;
  const result = await api.deleteInvite({
    code: CODE,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ code: CODE }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.code, CODE);
  assert.equal(result.already, undefined);
  assert.equal(seen.url, 'https://discord.com/api/v9/invites/' + CODE);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  const gone = await api.deleteInvite({
    code: CODE,
    token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10006, message: 'Unknown Invite' }) }),
  });
  assert.equal(gone.ok, true);
  assert.equal(gone.already, true);
  assert.equal(gone.code, CODE);
  const badCode = await api.deleteInvite({ code: 'bad code!', token: TOKEN });
  assert.equal(badCode.error, 'Invite code is not valid.');
  const noToken = await api.deleteInvite({ code: CODE, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const expired = await api.deleteInvite({
    code: CODE, token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.deleteInvite({
    code: CODE, token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({}) }),
  });
  assert.equal(denied.error, 'No permission to delete that invite.');
  const missing = await api.deleteInvite({
    code: CODE, token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'Invite not found.');
  const limited = await api.deleteInvite({
    code: CODE, token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 4 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
  const other = await api.deleteInvite({
    code: CODE, token: TOKEN,
    fetchImpl: async () => ({ status: 500, headers: {}, json: async () => ({ message: 'boom' }) }),
  });
  assert.equal(other.ok, false);
  assert.match(other.error, /Discord server error \(500\)/);
});

// --- API: bulk delete -------------------------------------------------------

test('bulkDeleteUrl uses the bulk delete endpoint', () => {
  assert.equal(api.bulkDeleteUrl(CHANNEL), 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/bulk-delete');
  assert.throws(() => api.bulkDeleteUrl('abc'), { message: 'Channel ID is not valid.' });
});

test('bulkDelete sends a POST with unique IDs and treats 204 as ok', async () => {
  let seen = null;
  const result = await api.bulkDelete({
    channelId: CHANNEL,
    token: TOKEN,
    messageIds: [MESSAGE, MESSAGE2, MESSAGE, ' ' + MESSAGE3 + ' '],
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 3);
  assert.deepEqual(result.ids, [MESSAGE, MESSAGE2, MESSAGE3]);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/bulk-delete');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(seen.options.body), { messages: [MESSAGE, MESSAGE2, MESSAGE3] });
  let oddBody = null;
  const odd = await api.bulkDelete({
    channelId: CHANNEL,
    token: TOKEN,
    messageIds: MESSAGE + ', ' + MESSAGE2,
    fetchImpl: async (url, options) => {
      oddBody = JSON.parse(options.body);
      return { status: 200, headers: {}, json: async () => ({}) };
    },
  });
  assert.equal(odd.ok, true);
  assert.deepEqual(oddBody, { messages: [MESSAGE, MESSAGE2] });
});

test('bulkDelete guards bad input and maps errors', async () => {
  const noChannel = await api.bulkDelete({ channelId: 'abc', token: TOKEN, messageIds: [MESSAGE, MESSAGE2] });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noToken = await api.bulkDelete({ channelId: CHANNEL, token: '', messageIds: [MESSAGE, MESSAGE2] });
  assert.equal(noToken.error, 'Add a token.');
  const badId = await api.bulkDelete({ channelId: CHANNEL, token: TOKEN, messageIds: [MESSAGE, 'abc'] });
  assert.equal(badId.error, 'Message IDs must be 15 to 22 digits.');
  const one = await api.bulkDelete({ channelId: CHANNEL, token: TOKEN, messageIds: [MESSAGE, MESSAGE] });
  assert.equal(one.error, 'Pick at least 2 messages to delete.');
  const many = await api.bulkDelete({
    channelId: CHANNEL,
    token: TOKEN,
    messageIds: Array.from({ length: 101 }, (_, i) => '1' + String(i).padStart(17, '0')),
  });
  assert.equal(many.error, 'Delete up to 100 messages at once.');
  const expired = await api.bulkDelete({
    channelId: CHANNEL, token: TOKEN, messageIds: [MESSAGE, MESSAGE2],
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const denied = await api.bulkDelete({
    channelId: CHANNEL, token: TOKEN, messageIds: [MESSAGE, MESSAGE2],
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.error, 'Missing permission in that channel.');
  const deniedPlain = await api.bulkDelete({
    channelId: CHANNEL, token: TOKEN, messageIds: [MESSAGE, MESSAGE2],
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({}) }),
  });
  assert.equal(deniedPlain.error, 'No permission to delete messages.');
  const missing = await api.bulkDelete({
    channelId: CHANNEL, token: TOKEN, messageIds: [MESSAGE, MESSAGE2],
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({}) }),
  });
  assert.equal(missing.error, 'Channel not found. Check the channel ID.');
  const old = await api.bulkDelete({
    channelId: CHANNEL, token: TOKEN, messageIds: [MESSAGE, MESSAGE2],
    fetchImpl: async () => ({
      status: 400,
      headers: {},
      json: async () => ({ message: 'You can only bulk delete messages that are under 14 days old.' }),
    }),
  });
  assert.equal(old.ok, false);
  assert.equal(old.error, 'Discord answered 400: You can only bulk delete messages that are under 14 days old.');
  const limited = await api.bulkDelete({
    channelId: CHANNEL, token: TOKEN, messageIds: [MESSAGE, MESSAGE2],
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 5 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 5);
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the bulk delete row and invite fold', () => {
  for (const pin of [
    'id="recentBulkRow"',
    'data-act="bulkDelete"',
    'id="recentPickNote"',
    'Pick 2 or more messages.',
    'Pick rows to delete them in one call.',
    'id="inviteBox"',
    'id="inviteHint"',
    'optional · create or list channel invites',
    'id="inviteMaxAge"',
    'id="inviteMaxUses"',
    'id="inviteTemporary"',
    'id="inviteUnique"',
    'data-act="createInvite"',
    'id="inviteResult"',
    'id="inviteLink"',
    'id="inviteMeta"',
    'data-act="copyInvite"',
    'data-act="loadInvites"',
    'id="inviteNote"',
    'Load the channel invites with a saved token.',
    'id="inviteList"',
    '.recent-pick',
    '.tag-row[hidden]',
    '.pin-row[hidden]',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires bulk delete and channel invites', () => {
  for (const pin of [
    'let recentPicked = [];',
    'let recentBulkArmed = false;',
    'let recentBulkTimer = null;',
    'let inviteList = [];',
    'let invitesLoaded = false;',
    'let inviteResult = null;',
    'let inviteDeleteArmed = \'\';',
    'let inviteDeleteTimer = null;',
    'function resetRecentBulkArm()',
    'function paintRecentBulk()',
    'async function bulkDeletePicked()',
    'function inviteMetaText(invite)',
    'function paintInviteResult()',
    'function paintInvites()',
    'async function copyInviteLink(text)',
    'function disarmInviteDelete(button)',
    'async function createInvite()',
    'async function loadInvites()',
    'async function revokeInvite(code, button)',
    "pick.className = 'recent-pick';",
    "pick.dataset.recentPick = row.id;",
    "pick.setAttribute('aria-label', 'Pick message ' + row.id);",
    "setNotice('Pick at least 2 messages to delete.', 'bad');",
    "setNotice('Delete up to 100 messages at once.', 'bad');",
    "setNotice('Press delete picked again to remove ' + ids.length + ' messages.');",
    "logEntry('ok', label + ' · deleted ' + count + ' messages');",
    "setNotice('Deleted ' + count + ' messages.');",
    "logEntry('err', 'Bulk delete failed: ' + (result.error || 'unknown error'));",
    "setNotice('Invite link copied.');",
    "setNotice('Copy failed. The link stays in the panel.', 'bad');",
    "setNotice('Created invite ' + result.code + '.');",
    "logEntry('ok', label + ' · created invite ' + result.code);",
    "logEntry('err', 'Create invite failed: ' + (result.error || 'unknown error'));",
    "if (refs.inviteNote) refs.inviteNote.textContent = 'Add a token in token mode to load invites.';",
    "if (refs.inviteNote) refs.inviteNote.textContent = 'No channel invites.';",
    "setNotice('Loaded ' + inviteList.length + (inviteList.length === 1 ? ' invite.' : ' invites.'));",
    "setNotice('Press revoke again to delete invite ' + code + '.');",
    "setNotice(result.already ? 'Invite was already gone.' : 'Revoked invite ' + code + '.');",
    "logEntry('ok', label + ' · revoked invite ' + code);",
    "logEntry('err', 'Revoke invite failed: ' + (result.error || 'unknown error'));",
    "if (refs.inviteNote) refs.inviteNote.textContent = 'Load the channel invites with a saved token.';",
    "inviteHint: $('#inviteHint'),",
    "inviteResult: $('#inviteResult'),",
    "inviteLink: $('#inviteLink'),",
    "inviteMeta: $('#inviteMeta'),",
    "inviteNote: $('#inviteNote'),",
    "inviteList: $('#inviteList'),",
    "recentBulkRow: $('#recentBulkRow'),",
    "recentPickNote: $('#recentPickNote'),",
    "const bulkDeleteButton = shell.querySelector('[data-act=\"bulkDelete\"]');",
    "const createInviteButton = shell.querySelector('[data-act=\"createInvite\"]');",
    "const loadInvitesButton = shell.querySelector('[data-act=\"loadInvites\"]');",
    "const copyInviteButton = shell.querySelector('[data-act=\"copyInvite\"]');",
    "copyButton.dataset.act = 'copyInviteRow';",
    "revokeButton.dataset.act = 'revokeInvite';",
    "button.textContent = 'sure?';",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.68.0', () => {
  assert.equal(pkg.version, '1.68.0');
  assert.match(built, /\/\/ @version\s+1.68.0\b/);
  assert.ok(ui.includes("const VERSION = '1.68.0';"));
  assert.match(meta, /\/\/ @version\s+1.68.0\b/);
  assert.match(changelog, /^## 1\.68\.0 /m);
  assert.match(readme, /1\.68\.0/);
  assert.ok(verify.includes('## 80. Bulk delete recent messages and channel invites (1.68.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND126.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.68.0.md')));
  assert.equal(pkg.scripts['test:round126'], 'node tools/round126-check.js');
});

test('the built bundle carries bulk delete and channel invites', () => {
  for (const pin of [
    'channelInvitesUrl',
    'inviteUrl',
    'bulkDeleteUrl',
    'createInvite',
    'listInvites',
    'deleteInvite',
    'bulkDelete',
    'id="recentBulkRow"',
    'id="recentPickNote"',
    'data-act="bulkDelete"',
    'id="inviteBox"',
    'id="inviteHint"',
    'id="inviteMaxAge"',
    'id="inviteMaxUses"',
    'id="inviteTemporary"',
    'id="inviteUnique"',
    'id="inviteResult"',
    'id="inviteList"',
    'data-act="createInvite"',
    'data-act="loadInvites"',
    'data-act="copyInvite"',
    'Pick 2 or more messages.',
    'Deleted ',
    'Created invite ',
    'Invite link copied.',
    'No channel invites.',
    'Revoked invite ',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
