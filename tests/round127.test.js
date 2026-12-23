'use strict';

// Round 127: reaction tools, older message pages and pick all.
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
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE;

// --- API: reaction routes ---------------------------------------------------

test('reaction URL helpers build and check the extra routes', () => {
  assert.equal(api.reactionsUrl(CHANNEL, MESSAGE), BASE + '/reactions');
  assert.equal(api.reactionEmojiUrl(CHANNEL, MESSAGE, '🔥'), BASE + '/reactions/%F0%9F%94%A5');
  assert.equal(api.reactionEmojiUrl(CHANNEL, MESSAGE, 'party:123456789012345678'), BASE + '/reactions/party%3A123456789012345678');
  assert.equal(api.reactionUsersUrl(CHANNEL, MESSAGE, '🔥'), BASE + '/reactions/%F0%9F%94%A5?limit=25');
  assert.equal(api.reactionUsersUrl(CHANNEL, MESSAGE, '🔥', 5), BASE + '/reactions/%F0%9F%94%A5?limit=5');
  assert.equal(api.reactionUsersUrl(CHANNEL, MESSAGE, '🔥', 500), BASE + '/reactions/%F0%9F%94%A5?limit=100');
  assert.equal(api.reactionUsersUrl(CHANNEL, MESSAGE, '🔥', -3), BASE + '/reactions/%F0%9F%94%A5?limit=1');
  assert.equal(api.userReactionUrl(CHANNEL, MESSAGE, '🔥', USER), BASE + '/reactions/%F0%9F%94%A5/' + USER);
  assert.equal(api.reactionEmojiUrl(CHANNEL, MESSAGE, '🔥', 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE + '/reactions/%F0%9F%94%A5');
  assert.throws(() => api.reactionsUrl('abc', MESSAGE), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.reactionsUrl(CHANNEL, 'abc'), { message: 'Message ID is not valid.' });
  assert.throws(() => api.reactionEmojiUrl(CHANNEL, MESSAGE, ' '), { message: 'Add an emoji.' });
  assert.throws(() => api.userReactionUrl(CHANNEL, MESSAGE, '🔥', 'abc'), { message: 'User ID is not valid.' });
});

test('removeReaction and the clear helpers send DELETE and treat 204 as ok', async () => {
  const seen = [];
  const fake = async (url, options) => {
    seen.push({ url, options });
    return { status: 204, headers: {}, json: async () => null };
  };
  const removed = await api.removeReaction({ channelId: CHANNEL, messageId: MESSAGE, emoji: '🔥', token: TOKEN, fetchImpl: fake });
  assert.equal(removed.ok, true);
  assert.equal(removed.status, 204);
  const emoji = await api.clearReactionEmoji({ channelId: CHANNEL, messageId: MESSAGE, emoji: '🔥', token: TOKEN, fetchImpl: fake });
  assert.equal(emoji.ok, true);
  const all = await api.clearReactions({ channelId: CHANNEL, messageId: MESSAGE, token: TOKEN, fetchImpl: fake });
  assert.equal(all.ok, true);
  const user = await api.removeUserReaction({ channelId: CHANNEL, messageId: MESSAGE, emoji: 'party:123456789012345678', userId: USER, token: TOKEN, fetchImpl: fake });
  assert.equal(user.ok, true);
  assert.deepEqual(seen.map((one) => one.url), [
    BASE + '/reactions/%F0%9F%94%A5/@me',
    BASE + '/reactions/%F0%9F%94%A5',
    BASE + '/reactions',
    BASE + '/reactions/party%3A123456789012345678/' + USER,
  ]);
  for (const one of seen) {
    assert.equal(one.options.method, 'DELETE');
    assert.equal(one.options.headers.Authorization, TOKEN);
  }
});

test('reaction delete helpers guard input and map errors', async () => {
  const noChannel = await api.clearReactions({ channelId: 'abc', messageId: MESSAGE, token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noToken = await api.clearReactions({ channelId: CHANNEL, messageId: MESSAGE, token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const noEmoji = await api.removeReaction({ channelId: CHANNEL, messageId: MESSAGE, emoji: '', token: TOKEN });
  assert.equal(noEmoji.error, 'Add an emoji.');
  const badUser = await api.removeUserReaction({ channelId: CHANNEL, messageId: MESSAGE, emoji: '🔥', userId: 'abc', token: TOKEN });
  assert.equal(badUser.error, 'User ID is not valid.');
  const denied = await api.clearReactionEmoji({
    channelId: CHANNEL, messageId: MESSAGE, emoji: '🔥', token: TOKEN,
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.error, 'Missing permission in that channel.');
  const unknown = await api.removeUserReaction({
    channelId: CHANNEL, messageId: MESSAGE, emoji: 'nope', userId: USER, token: TOKEN,
    fetchImpl: async () => ({ status: 400, headers: {}, json: async () => ({ code: 10014, message: 'Unknown Emoji' }) }),
  });
  assert.equal(unknown.error, 'Unknown emoji. Check the emoji name.');
  const gone = await api.removeReaction({
    channelId: CHANNEL, messageId: MESSAGE, emoji: '🔥', token: TOKEN,
    fetchImpl: async () => ({ status: 404, headers: {}, json: async () => ({ code: 10008, message: 'Unknown Message' }) }),
  });
  assert.equal(gone.error, 'Message not found. It may be deleted.');
  const expired = await api.clearReactions({
    channelId: CHANNEL, messageId: MESSAGE, token: TOKEN,
    fetchImpl: async () => ({ status: 401, headers: {}, json: async () => ({}) }),
  });
  assert.equal(expired.error, 'Token expired or invalid.');
  const limited = await api.removeReaction({
    channelId: CHANNEL, messageId: MESSAGE, emoji: '🔥', token: TOKEN,
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 2 }) }),
  });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  const offline = await api.clearReactions({
    channelId: CHANNEL, messageId: MESSAGE, token: TOKEN,
    fetchImpl: async () => { throw new Error('offline'); },
  });
  assert.equal(offline.kind, 'network');
  assert.equal(offline.error, 'Network error. Check the connection.');
});

// --- API: reaction users and older page ------------------------------------

test('listReactionUsers sends a GET and parses user rows', async () => {
  let seen = null;
  const result = await api.listReactionUsers({
    channelId: CHANNEL,
    messageId: MESSAGE,
    emoji: '🔥',
    limit: 10,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => [
          { id: USER, username: 'bob', global_name: 'Bob', bot: false },
          { id: USER2, username: 'ann', bot: true },
          { username: 'no-id' },
        ],
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(seen.url, BASE + '/reactions/%F0%9F%94%A5?limit=10');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.deepEqual(result.users, [
    { id: USER, name: 'Bob', username: 'bob', bot: false },
    { id: USER2, name: 'ann', username: 'ann', bot: true },
  ]);
});

test('listReactionUsers maps every error and keeps bad input local', async () => {
  const noChannel = await api.listReactionUsers({ channelId: 'abc', messageId: MESSAGE, emoji: '🔥', token: TOKEN });
  assert.equal(noChannel.error, 'Channel ID is not valid.');
  const noToken = await api.listReactionUsers({ channelId: CHANNEL, messageId: MESSAGE, emoji: '🔥', token: '' });
  assert.equal(noToken.error, 'Add a token.');
  const noEmoji = await api.listReactionUsers({ channelId: CHANNEL, messageId: MESSAGE, emoji: '', token: TOKEN });
  assert.equal(noEmoji.error, 'Add an emoji.');
  const make = (status, body) => api.listReactionUsers({
    channelId: CHANNEL, messageId: MESSAGE, emoji: '🔥', token: TOKEN,
    fetchImpl: async () => ({ status, headers: {}, json: async () => body }),
  });
  assert.equal((await make(401, {})).error, 'Token expired or invalid.');
  assert.equal((await make(403, {})).error, 'No permission to read reactions.');
  assert.equal((await make(404, { code: 10008, message: 'Unknown Message' })).error, 'Message not found. It may be deleted.');
  assert.equal((await make(404, { code: 10003, message: 'Unknown Channel' })).error, 'Channel not found. Check the channel ID.');
  assert.equal((await make(404, {})).error, 'Message not found. It may be deleted.');
  assert.equal((await make(400, { code: 10014, message: 'Unknown Emoji' })).error, 'Unknown emoji. Check the emoji name.');
  const limited = await make(429, { retry_after: 3 });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  assert.equal((await make(500, { message: 'boom' })).error, 'Discord answered 500: boom.');
  const empty = await make(200, {});
  assert.equal(empty.ok, true);
  assert.deepEqual(empty.users, []);
  assert.equal(empty.count, 0);
});

test('listMessages sends an older cursor with a limit and keeps the rows', async () => {
  let seen = null;
  const result = await api.listMessages({
    channelId: CHANNEL,
    token: TOKEN,
    limit: 10,
    before: MESSAGE2,
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return {
        status: 200,
        headers: {},
        json: async () => [
          { id: MESSAGE, content: 'older one', author: { username: 'bob', global_name: 'Bob' }, timestamp: '2026-12-23T05:00:00.000Z' },
        ],
      };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages?limit=10&before=' + MESSAGE2);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.count, 1);
  assert.equal(result.messages[0].id, MESSAGE);
  assert.equal(result.messages[0].author, 'Bob');
});

// --- Panel wiring -----------------------------------------------------------

test('the shell ships the reaction fold, load older and pick all', () => {
  for (const pin of [
    'id="reactionBox"',
    'id="reactionHint"',
    'optional · add or clear reactions',
    'id="reactMessageId"',
    'id="reactEmoji"',
    'id="reactQuickRow"',
    'data-act="quickEmoji"',
    'data-emoji="🔥"',
    'data-act="addReaction"',
    'data-act="removeReaction"',
    'data-act="clearReactionEmoji"',
    'data-act="clearReactions"',
    'data-act="loadReactionUsers"',
    'id="reactionNote"',
    'Load the users who reacted with a saved token.',
    'id="reactionUsers"',
    'Adds your reaction, removes it, or clears reactions on one message.',
    'data-act="loadOlder"',
    'data-act="pickAllRecent"',
    'load older adds the next older page',
    '.tag-row button[aria-pressed="true"]',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires reactions, load older and pick all', () => {
  for (const pin of [
    'let reactionUsers = [];',
    'let reactionsLoaded = false;',
    'let reactionUsersEmoji = \'\';',
    'let reactionArmed = \'\';',
    'let reactionTimer = null;',
    'let reactionUserArmed = \'\';',
    'let reactionUserTimer = null;',
    'function reactionTarget()',
    'function paintReactionHint()',
    'function reactionReady()',
    'function reactionUsersText(emoji)',
    'function paintReactionUsers()',
    'function resetReactionUserArm()',
    'function clearReactionUsers()',
    'async function reactAdd()',
    'async function reactRemove()',
    'function resetReactionArm()',
    'async function reactClear(mode)',
    'async function armUserReaction(userId, button)',
    'async function removeReactionUser(userId, button)',
    'async function loadReactionUsers()',
    'function pickReactionEmoji(value)',
    'async function loadOlder()',
    'function pickAllRecent()',
    "if (!C.messageId(rawId)) return { error: 'Reaction message ID must be 15 to 22 digits.' };",
    "if (!emoji) return { error: 'Add an emoji.' };",
    "hint = 'message ' + rawId + ' · add an emoji';",
    "hint = 'message ' + rawId + ' · ' + emoji;",
    "setNotice('Reaction ' + target.emoji + ' added.');",
    "logEntry('ok', label + ' · added reaction ' + target.emoji + ' to message ' + target.id);",
    "setNotice('Reaction ' + target.emoji + ' removed.');",
    "logEntry('ok', label + ' · removed reaction ' + target.emoji + ' from message ' + target.id);",
    "'Press clear all again to remove every reaction on message ' + target.id + '.'",
    "'Press clear emoji again to remove every ' + target.emoji + ' reaction on message ' + target.id + '.'",
    "? 'Cleared all reactions on message ' + target.id + '.'",
    ": 'Cleared ' + target.emoji + ' reactions on message ' + target.id + '.'",
    "setNotice('Press remove again to remove ' + reactionUsersEmoji + ' from user ' + userId + '.');",
    "reactionUsersMessageId = target.id;",
    "let reactionUsersMessageId = '';",
    "setNotice('Removed ' + target.emoji + ' reaction of user ' + userId + '.');",
    "setNotice('Emoji ' + value + ' filled.');",
    "' user reacted with ' : ' users reacted with '",
    "setNotice('Load recent messages first.');",
    "before: oldest.id,",
    "' · older added.'",
    "' · no older messages.'",
    "setNotice('No older messages.');",
    "setNotice(allPicked ? 'Picked messages cleared.' : 'Picked ' + recentPicked.length + (recentPicked.length === 1 ? ' message.' : ' messages.'));",
    "pickAll.textContent = allPicked ? 'unpick all' : 'pick all';",
    "reactionBox: $('#reactionBox'),",
    "reactionHint: $('#reactionHint'),",
    "reactionUsers: $('#reactionUsers'),",
    "reactionNote: $('#reactionNote'),",
    "const addReactionButton = shell.querySelector('[data-act=\"addReaction\"]');",
    "const removeReactionButton = shell.querySelector('[data-act=\"removeReaction\"]');",
    "const clearReactionEmojiButton = shell.querySelector('[data-act=\"clearReactionEmoji\"]');",
    "const clearReactionsButton = shell.querySelector('[data-act=\"clearReactions\"]');",
    "const loadReactionUsersButton = shell.querySelector('[data-act=\"loadReactionUsers\"]');",
    "const loadOlderButton = shell.querySelector('[data-act=\"loadOlder\"]');",
    "const pickAllRecentButton = shell.querySelector('[data-act=\"pickAllRecent\"]');",
    "button.dataset.act = 'removeUserReaction';",
    "if (field('reactMessageId')) field('reactMessageId').value = '';",
    "if (field('reactEmoji')) field('reactEmoji').value = '';",
    "clearReactionUsers();",
    "resetReactionArm();",
    "paintReactionHint();",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.75.0', () => {
  assert.equal(pkg.version, '1.75.0');
  assert.match(built, /\/\/ @version\s+1.75.0\b/);
  assert.ok(ui.includes("const VERSION = '1.75.0';"));
  assert.match(meta, /\/\/ @version\s+1.75.0\b/);
  assert.match(changelog, /^## 1\.75\.0 /m);
  assert.match(readme, /1\.75\.0/);
  assert.ok(verify.includes('## 81. Reaction tools, older messages and pick all (1.69.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND127.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.69.0.md')));
  assert.equal(pkg.scripts['test:round127'], 'node tools/round127-check.js');
});

test('the built bundle carries reactions, older pages and pick all', () => {
  for (const pin of [
    'reactionsUrl',
    'reactionEmojiUrl',
    'reactionUsersUrl',
    'userReactionUrl',
    'removeReaction',
    'clearReactionEmoji',
    'clearReactions',
    'removeUserReaction',
    'listReactionUsers',
    'id="reactionBox"',
    'id="reactionHint"',
    'id="reactMessageId"',
    'id="reactEmoji"',
    'data-act="quickEmoji"',
    'data-act="addReaction"',
    'data-act="removeReaction"',
    'data-act="clearReactionEmoji"',
    'data-act="clearReactions"',
    'data-act="loadReactionUsers"',
    'id="reactionUsers"',
    'data-act="loadOlder"',
    'data-act="pickAllRecent"',
    'Load the users who reacted with a saved token.',
    'Reaction ',
    'Emoji ',
    'Cleared all reactions on message ',
    'Removed ',
    'Load recent messages first.',
    ' · older added.',
    'No older messages.',
    'Picked messages cleared.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
