'use strict';

// Round 137: profile editor, channel settings and the fold filter.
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
const USER = '300234059000000001';
const TAG = '944444444444444444';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

function mockFetch(status, body, seen) {
  return async (url, options) => {
    if (seen) {
      seen.url = url;
      seen.options = options;
      seen.body = options && options.body && typeof options.body === 'string' ? JSON.parse(options.body) : options && options.body;
    }
    return { status, headers: {}, json: async () => body };
  };
}

// --- API: username and emoji helpers --------------------------------------

test('usernameValue and usernameCheck follow the Discord name rules', () => {
  assert.equal(api.USERNAME_MIN, 2);
  assert.equal(api.USERNAME_MAX, 32);
  assert.equal(api.usernameValue('  ezur   name  '), 'ezur name');
  assert.equal(api.usernameValue(null), '');
  assert.equal(api.usernameCheck('ezur'), '');
  assert.equal(api.usernameCheck('ezur name'), '');
  assert.equal(api.usernameCheck(''), 'Add a username first.');
  assert.equal(api.usernameCheck('   '), 'Add a username first.');
  assert.equal(api.usernameCheck('a'), 'Username must be 2 to 32 characters.');
  assert.equal(api.usernameCheck('x'.repeat(33)), 'Username must be 2 to 32 characters.');
  for (const bad of ['bad@name', 'bad#name', 'bad:name', 'bad```name', 'MyDiscord', 'discord']) {
    assert.equal(api.usernameCheck(bad), 'Username cannot contain @, #, :, ``` or discord.', bad);
  }
  assert.equal(api.usernameCheck('everyone'), 'Username cannot be everyone or here.');
  assert.equal(api.usernameCheck('HERE'), 'Username cannot be everyone or here.');
});

test('reactionEmoji reads unicode, name:id and bare IDs', () => {
  assert.deepEqual(api.reactionEmoji(''), { ok: true, value: null });
  assert.deepEqual(api.reactionEmoji(null), { ok: true, value: null });
  assert.deepEqual(api.reactionEmoji('👍'), { ok: true, value: { emoji_id: null, emoji_name: '👍' } });
  assert.deepEqual(api.reactionEmoji('wave:' + TAG), { ok: true, value: { emoji_id: TAG, emoji_name: null } });
  assert.deepEqual(api.reactionEmoji(TAG), { ok: true, value: { emoji_id: TAG, emoji_name: null } });
  assert.deepEqual(api.reactionEmoji({ emojiId: TAG }), { ok: true, value: { emoji_id: TAG, emoji_name: null } });
  assert.deepEqual(api.reactionEmoji({ emojiName: '👍' }), { ok: true, value: { emoji_id: null, emoji_name: '👍' } });
  assert.deepEqual(api.reactionEmoji({ emoji_id: TAG, emoji_name: 'wave' }), { ok: false, error: 'Default reaction must be an emoji or name:id.' });
  assert.deepEqual(api.reactionEmoji({}), { ok: true, value: null });
  assert.equal(api.reactionEmoji('wave:123').error, 'Default reaction must be an emoji or name:id.');
  assert.equal(api.reactionEmoji('x'.repeat(101)).error, 'Default reaction must be 100 characters or less.');
});

test('forumTags reads lines and objects and checks every limit', () => {
  assert.deepEqual(api.forumTags('bug | 🐛\nnews'), {
    ok: true,
    value: [{ name: 'bug', emoji_name: '🐛' }, { name: 'news' }],
  });
  assert.deepEqual(api.forumTags(''), { ok: true, value: [] });
  assert.deepEqual(api.forumTags('  \n  '), { ok: true, value: [] });
  assert.deepEqual(api.forumTags([{ name: 'bug', emoji: 'wave:' + TAG, id: TAG, moderated: true }]), {
    ok: true,
    value: [{ name: 'bug', id: TAG, moderated: true, emoji_id: TAG }],
  });
  assert.deepEqual(api.forumTags([{ name: 'news', emoji: '👍' }]), {
    ok: true,
    value: [{ name: 'news', emoji_name: '👍' }],
  });
  assert.equal(api.forumTags(42).error, 'Forum tags must be a list.');
  assert.equal(api.forumTags(Array.from({ length: 21 }, (_, i) => 'tag' + i)).error, 'Forum tags are limited to 20.');
  assert.equal(api.forumTags(' | 🐛').error, 'Add a name for each forum tag.');
  assert.equal(api.forumTags('x'.repeat(21)).error, 'Tag name must be 1 to 20 characters.');
  assert.equal(api.forumTags('bug | wave:123').error, 'Tag emoji must be an emoji or name:id.');
  assert.equal(api.FORUM_TAG_MAX, 20);
  assert.equal(api.FORUM_TAG_NAME_MAX, 20);
});

test('channelExtrasFromJson and channelExtrasFallback read the channel settings', () => {
  const extras = api.channelExtrasFromJson({
    bitrate: 64000,
    user_limit: 10,
    rtc_region: 'rotterdam',
    default_auto_archive_duration: 1440,
    default_thread_rate_limit_per_user: 5,
    default_sort_order: 1,
    default_forum_layout: 2,
    default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
    available_tags: [{ id: TAG, name: 'bug', moderated: true, emoji_id: null, emoji_name: '🐛' }],
  });
  assert.deepEqual(extras, {
    bitrate: 64000,
    userLimit: 10,
    rtcRegion: 'rotterdam',
    defaultAutoArchiveDuration: 1440,
    defaultThreadRateLimitPerUser: 5,
    defaultSortOrder: 1,
    defaultForumLayout: 2,
    defaultReactionEmoji: { emojiId: '', emojiName: '👍' },
    availableTags: [{ id: TAG, name: 'bug', moderated: true, emojiId: '', emojiName: '🐛' }],
  });
  const empty = api.channelExtrasFromJson(null);
  assert.deepEqual(empty, {
    bitrate: 0,
    userLimit: 0,
    rtcRegion: '',
    defaultAutoArchiveDuration: 0,
    defaultThreadRateLimitPerUser: 0,
    defaultSortOrder: null,
    defaultForumLayout: 0,
    defaultReactionEmoji: null,
    availableTags: [],
  });
  assert.deepEqual(api.channelTagFromJson({ id: TAG, name: 'bug', emoji_id: TAG }), { id: TAG, name: 'bug', moderated: false, emojiId: TAG, emojiName: '' });
  assert.equal(api.channelReactionFromJson({ emoji_id: '', emoji_name: '' }), null);
  const fallback = api.channelExtrasFallback(api.channelExtrasFromJson({ id: CHANNEL }), { id: CHANNEL }, {
    bitrate: 96000,
    user_limit: 5,
    rtc_region: null,
    default_auto_archive_duration: 60,
    default_thread_rate_limit_per_user: 3,
    default_sort_order: 0,
    default_forum_layout: 1,
    default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
    available_tags: [{ name: 'bug', emoji_name: '🐛' }],
  });
  assert.equal(fallback.bitrate, 96000);
  assert.equal(fallback.userLimit, 5);
  assert.equal(fallback.rtcRegion, '');
  assert.equal(fallback.defaultAutoArchiveDuration, 60);
  assert.equal(fallback.defaultThreadRateLimitPerUser, 3);
  assert.equal(fallback.defaultSortOrder, 0);
  assert.equal(fallback.defaultForumLayout, 1);
  assert.deepEqual(fallback.defaultReactionEmoji, { emojiId: '', emojiName: '👍' });
  assert.deepEqual(fallback.availableTags, [{ id: '', name: 'bug', moderated: false, emojiId: '', emojiName: '🐛' }]);
});

// --- API: profile editor ---------------------------------------------------

test('getCurrentUser reads the account behind the token', async () => {
  const seen = {};
  const result = await api.getCurrentUser({
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false, avatar: 'abc', banner: 'def', public_flags: 64 }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/users/@me');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(result.user.id, USER);
  assert.equal(result.user.username, 'ezur');
  assert.equal(result.user.globalName, 'Ezur');
  assert.equal(result.user.avatar, 'abc');
  assert.equal(result.user.banner, 'def');
  assert.equal(result.user.flags, 64);
  assert.match(result.user.createdAt, /^\d{4}-\d{2}-\d{2}T/);
});

test('getCurrentUser guards input and maps every error', async () => {
  assert.equal((await api.getCurrentUser({ token: '' })).error, 'Add a token.');
  assert.equal((await api.getCurrentUser({ token: TOKEN, fetchImpl: mockFetch(401, {}) })).error, 'Token expired or invalid.');
  assert.equal((await api.getCurrentUser({ token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read your profile.');
  assert.equal((await api.getCurrentUser({ token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'User not found.');
  const limited = await api.getCurrentUser({ token: TOKEN, fetchImpl: mockFetch(429, { retry_after: 5 }) });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 5);
  assert.equal((await api.getCurrentUser({ token: TOKEN, fetchImpl: mockFetch(500, { message: 'boom' }) })).error, 'Discord answered 500: boom.');
  const offline = await api.getCurrentUser({ token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

test('modifyCurrentUser sends only the changed fields and parses the reply', async () => {
  const seen = {};
  const result = await api.modifyCurrentUser({
    username: '  new   name ',
    avatar: 'data:image/png;base64,AAAA',
    banner: 'data:image/gif;base64,BBBB',
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: USER, username: 'new name', avatar: 'a1', banner: 'b1' }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/users/@me');
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(seen.body, { username: 'new name', avatar: 'data:image/png;base64,AAAA', banner: 'data:image/gif;base64,BBBB' });
  assert.equal(result.user.username, 'new name');
  assert.equal(result.user.avatar, 'a1');
  assert.equal(result.user.banner, 'b1');
  const onlyAvatar = {};
  const avatarResult = await api.modifyCurrentUser({ avatar: 'data:image/png;base64,AAAA', token: TOKEN, fetchImpl: mockFetch(200, { id: USER, username: 'ezur' }, onlyAvatar) });
  assert.equal(avatarResult.ok, true);
  assert.deepEqual(onlyAvatar.body, { avatar: 'data:image/png;base64,AAAA' });
  const cleared = {};
  await api.modifyCurrentUser({ avatar: '', banner: '', token: TOKEN, fetchImpl: mockFetch(200, { id: USER, username: 'ezur' }, cleared) });
  assert.deepEqual(cleared.body, { avatar: null, banner: null });
});

test('modifyCurrentUser guards input and maps every error', async () => {
  assert.equal((await api.modifyCurrentUser({ username: 'ezur', token: '' })).error, 'Add a token.');
  assert.equal((await api.modifyCurrentUser({ token: TOKEN })).error, 'Add a username, avatar or banner first.');
  assert.equal((await api.modifyCurrentUser({ username: 'bad@name', token: TOKEN })).error, 'Username cannot contain @, #, :, ``` or discord.');
  assert.equal((await api.modifyCurrentUser({ username: 'everyone', token: TOKEN })).error, 'Username cannot be everyone or here.');
  assert.equal((await api.modifyCurrentUser({ username: 'a', token: TOKEN })).error, 'Username must be 2 to 32 characters.');
  assert.equal((await api.modifyCurrentUser({ avatar: 'http://x', token: TOKEN })).error, 'Avatar must be a PNG, JPG, GIF or WebP data URI.');
  assert.equal((await api.modifyCurrentUser({ banner: 'http://x', token: TOKEN })).error, 'Banner must be a PNG, JPG, GIF or WebP data URI.');
  assert.equal((await api.modifyCurrentUser({ username: 'ezur', token: TOKEN, fetchImpl: mockFetch(401, {}) })).error, 'Token expired or invalid.');
  assert.equal((await api.modifyCurrentUser({ username: 'ezur', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit your profile.');
  assert.equal((await api.modifyCurrentUser({ username: 'ezur', token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'User not found.');
  const limited = await api.modifyCurrentUser({ username: 'ezur', token: TOKEN, fetchImpl: mockFetch(429, { retry_after: 9 }) });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 9);
  assert.equal((await api.modifyCurrentUser({ username: 'ezur', token: TOKEN, fetchImpl: mockFetch(400, { message: 'Invalid Form Body' }) })).error, 'Discord answered 400: Invalid Form Body.');
  const offline = await api.modifyCurrentUser({ username: 'ezur', token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- API: channel settings -------------------------------------------------

test('getChannel reads the voice, thread and forum settings', async () => {
  const result = await api.getChannel({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: mockFetch(200, {
      id: CHANNEL,
      name: 'general',
      type: 0,
      guild_id: '111111111111111111',
      bitrate: 64000,
      user_limit: 10,
      rtc_region: 'rotterdam',
      default_auto_archive_duration: 1440,
      default_thread_rate_limit_per_user: 5,
      default_sort_order: 1,
      default_forum_layout: 2,
      default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
      available_tags: [{ id: TAG, name: 'bug', moderated: false, emoji_id: null, emoji_name: '🐛' }],
    }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.bitrate, 64000);
  assert.equal(result.userLimit, 10);
  assert.equal(result.rtcRegion, 'rotterdam');
  assert.equal(result.defaultAutoArchiveDuration, 1440);
  assert.equal(result.defaultThreadRateLimitPerUser, 5);
  assert.equal(result.defaultSortOrder, 1);
  assert.equal(result.defaultForumLayout, 2);
  assert.deepEqual(result.defaultReactionEmoji, { emojiId: '', emojiName: '👍' });
  assert.deepEqual(result.availableTags, [{ id: TAG, name: 'bug', moderated: false, emojiId: '', emojiName: '🐛' }]);
});

test('editChannel sends the extended channel settings and the reason', async () => {
  const seen = {};
  const result = await api.editChannel({
    channelId: CHANNEL,
    token: TOKEN,
    bitrate: 96000,
    userLimit: 25,
    rtcRegion: 'rotterdam',
    defaultAutoArchiveDuration: 1440,
    defaultThreadRateLimitPerUser: 5,
    defaultSortOrder: 1,
    defaultForumLayout: 2,
    defaultReactionEmoji: '👍',
    availableTags: [{ name: 'bug', emoji: '🐛' }, { name: 'news', id: TAG, moderated: true }],
    reason: 'tune',
    fetchImpl: mockFetch(200, {
      id: CHANNEL,
      name: 'general',
      bitrate: 96000,
      user_limit: 25,
      rtc_region: 'rotterdam',
      default_auto_archive_duration: 1440,
      default_thread_rate_limit_per_user: 5,
      default_sort_order: 1,
      default_forum_layout: 2,
      default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
      available_tags: [{ id: TAG, name: 'bug', emoji_name: '🐛' }, { id: TAG, name: 'news', moderated: true }],
    }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL);
  assert.equal(seen.options.method, 'PATCH');
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], 'tune');
  assert.deepEqual(seen.body, {
    bitrate: 96000,
    user_limit: 25,
    rtc_region: 'rotterdam',
    default_auto_archive_duration: 1440,
    default_thread_rate_limit_per_user: 5,
    default_sort_order: 1,
    default_forum_layout: 2,
    default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
    available_tags: [{ name: 'bug', emoji_name: '🐛' }, { name: 'news', id: TAG, moderated: true }],
  });
  assert.equal(result.bitrate, 96000);
  assert.equal(result.userLimit, 25);
  assert.equal(result.rtcRegion, 'rotterdam');
  assert.equal(result.defaultAutoArchiveDuration, 1440);
  assert.equal(result.defaultThreadRateLimitPerUser, 5);
  assert.equal(result.defaultSortOrder, 1);
  assert.equal(result.defaultForumLayout, 2);
  assert.deepEqual(result.defaultReactionEmoji, { emojiId: '', emojiName: '👍' });
  assert.equal(result.availableTags.length, 2);
});

test('editChannel clears the region and the reaction with empty values', async () => {
  const seen = {};
  const result = await api.editChannel({
    channelId: CHANNEL,
    token: TOKEN,
    rtcRegion: '',
    defaultReactionEmoji: '',
    availableTags: '',
    fetchImpl: mockFetch(200, { id: CHANNEL, name: 'general' }, seen),
  });
  assert.equal(result.ok, true);
  assert.deepEqual(seen.body, { rtc_region: null, default_reaction_emoji: null, available_tags: [] });
  assert.equal(result.rtcRegion, '');
  assert.equal(result.defaultReactionEmoji, null);
  assert.deepEqual(result.availableTags, []);
  assert.equal(result.bitrate, 0);
  assert.equal(result.userLimit, 0);
  assert.equal(result.defaultSortOrder, null);
});

test('editChannel guards the new settings and maps every error', async () => {
  const base = { channelId: CHANNEL, token: TOKEN };
  assert.equal((await api.editChannel({ ...base, bitrate: 7999 })).error, 'Bitrate must be 8000 to 384000.');
  assert.equal((await api.editChannel({ ...base, bitrate: 384001 })).error, 'Bitrate must be 8000 to 384000.');
  assert.equal((await api.editChannel({ ...base, bitrate: 1.5 })).error, 'Bitrate must be 8000 to 384000.');
  assert.equal((await api.editChannel({ ...base, userLimit: -1 })).error, 'User limit must be 0 to 10000.');
  assert.equal((await api.editChannel({ ...base, userLimit: 10001 })).error, 'User limit must be 0 to 10000.');
  assert.equal((await api.editChannel({ ...base, rtcRegion: 'x'.repeat(65) })).error, 'Voice region must be 64 characters or less.');
  assert.equal((await api.editChannel({ ...base, defaultAutoArchiveDuration: 30 })).error, 'Auto archive must be 60, 1440, 4320 or 10080 minutes.');
  assert.equal((await api.editChannel({ ...base, defaultThreadRateLimitPerUser: 21601 })).error, 'Thread slowmode must be 0 to 21600 seconds.');
  assert.equal((await api.editChannel({ ...base, defaultThreadRateLimitPerUser: 1.5 })).error, 'Thread slowmode must be 0 to 21600 seconds.');
  assert.equal((await api.editChannel({ ...base, defaultSortOrder: 2 })).error, 'Forum sort must be 0 or 1.');
  assert.equal((await api.editChannel({ ...base, defaultForumLayout: 3 })).error, 'Forum layout must be 0, 1 or 2.');
  assert.equal((await api.editChannel({ ...base, defaultReactionEmoji: 'wave:123' })).error, 'Default reaction must be an emoji or name:id.');
  assert.equal((await api.editChannel({ ...base, availableTags: ' | 🐛' })).error, 'Add a name for each forum tag.');
  assert.equal((await api.editChannel({ ...base, name: 'news', reason: 'x'.repeat(513) })).error, 'Reason must be 512 characters or less.');
  assert.equal((await api.editChannel({ ...base, bitrate: 64000, fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit that channel.');
  assert.equal((await api.editChannel({ ...base, bitrate: 64000, fetchImpl: mockFetch(404, {}) })).error, 'Channel not found. Check the channel ID.');
  const limited = await api.editChannel({ ...base, bitrate: 64000, fetchImpl: mockFetch(429, { retry_after: 4 }) });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 4);
  const offline = await api.editChannel({ ...base, bitrate: 64000, fetchImpl: async () => { throw new Error('offline'); } });
  assert.equal(offline.kind, 'network');
});

// --- Shell and panel wiring ------------------------------------------------

test('the shell ships the profile fold, the channel settings and the fold filter', () => {
  for (const pin of [
    'id="profileBox"',
    'id="profileHint"',
    'optional · my account name, avatar and banner',
    'id="profileUsername"',
    'id="profileAvatar"',
    'id="profileBanner"',
    'id="profileList"',
    'id="profileNote"',
    'Load your profile first, then save.',
    'id="profileHelp"',
    'data-act="loadProfile"',
    'data-act="saveProfile"',
    'A username change asks for a second press.',
    'id="foldFilterRow"',
    'id="foldFilter"',
    'placeholder="filter tools"',
    'id="foldFilterNote"',
    'data-act="clearFoldFilter"',
    'id="channelEditBitrate"',
    'id="channelEditUserLimit"',
    'id="channelEditRegion"',
    'id="channelEditArchive"',
    'id="channelEditThreadSlow"',
    'id="channelEditSort"',
    'id="channelEditLayout"',
    'id="channelEditReaction"',
    'id="channelEditTags"',
    'id="channelEditReason"',
    'voice bitrate, user limit, region, auto archive, thread slowmode, forum sort, layout, default reaction and tags',
    '.fold-filter {',
    '.embed-box.fold-off { display: none; }',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the profile tools, the channel settings and the fold filter', () => {
  for (const fn of ['paintFoldFilter', 'clearFoldFilter', 'foldFilterMatch', 'foldFilterFolds', 'paintProfile', 'paintProfileHint', 'paintProfileNote', 'readProfileFile', 'loadProfile', 'saveProfile', 'copyProfileId', 'channelEditReactionText', 'channelEditTagsText', 'channelEditTagList', 'paintChannelEditFields']) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const ref of ['profileBox', 'profileHint', 'profileList', 'profileUsername', 'profileAvatar', 'profileBanner', 'profileNote', 'profileHelp', 'foldFilterRow', 'foldFilter', 'foldFilterNote', 'channelEditBitrate', 'channelEditUserLimit', 'channelEditRegion', 'channelEditArchive', 'channelEditThreadSlow', 'channelEditSort', 'channelEditLayout', 'channelEditReaction', 'channelEditTags', 'channelEditReason']) {
    assert.ok(ui.includes(ref + ': $('), ref + ' ref is wired');
  }
  for (const pin of [
    'let profileInfo = null;',
    'let profileLoaded = false;',
    'let profileArmed = \'\';',
    "const loadProfileButton = shell.querySelector('[data-act=\"loadProfile\"]');",
    "const saveProfileButton = shell.querySelector('[data-act=\"saveProfile\"]');",
    "const clearFoldFilterButton = shell.querySelector('[data-act=\"clearFoldFilter\"]');",
    'paintFoldFilter();',
    "field('foldFilter').addEventListener('input', paintFoldFilter);",
    "if (input.id === 'foldFilter') {",
    "if (input.id === 'profileUsername') {",
    "if (type === 'keydown' && input.id === 'foldFilter' && event.key === 'Escape') {",
    "if (event.key === 'Escape') {",
    "const text = 'Loaded profile @' + profileInfo.username + '.';",
    "const text = 'Saved profile @' + profileInfo.username + '.';",
    "setNotice('Profile ID copied.');",
    "setNotice('Pick a PNG, JPG or GIF file.', 'bad');",
    "setNotice(label + ' must be 10 MB or less.', 'bad');",
    "setNotice('Add a username, avatar or banner first.', 'bad');",
    "setNotice('Nothing changed.');",
    "const text = 'Press save profile again to change the username to ' + username + '.';",
    "setNotice('Bitrate must be 8000 to 384000.', 'bad');",
    "setNotice('User limit must be 0 to 10000.', 'bad');",
    "setNotice('Voice region must be 64 characters or less.', 'bad');",
    "setNotice('Auto archive must be 60, 1440, 4320 or 10080 minutes.', 'bad');",
    "setNotice('Thread slowmode must be 0 to 21600 seconds.', 'bad');",
    "setNotice('Forum sort must be 0 or 1.', 'bad');",
    "setNotice('Forum layout must be 0, 1 or 2.', 'bad');",
    "setNotice('Reason must be 512 characters or less.', 'bad');",
    "if (field('profileUsername')) field('profileUsername').value = '';",
    "if (field('foldFilter')) field('foldFilter').value = '';",
    "if (field('channelEditBitrate')) field('channelEditBitrate').value = '';",
    "if (field('channelEditTags')) field('channelEditTags').value = '';",
    'profileInfo = null;',
    'disarmProfile();',
    'paintProfile();',
    'paintProfileHint();',
    'paintProfileNote();',
    'paintFoldFilter();',
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

test('the version, changelog, readme and verify docs match 1.82.0', () => {
  assert.equal(pkg.version, '1.82.0');
  assert.match(built, /@version\s+1\.82\.0/);
  assert.ok(ui.includes("const VERSION = '1.82.0';"));
  assert.match(meta, /@version\s+1\.82\.0/);
  assert.ok(changelog.includes('## 1.82.0'));
  assert.ok(readme.includes('1.82.0'));
  assert.ok(verify.includes('## 91.'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND137.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.79.0.md')));
  assert.equal(pkg.scripts['test:round137'], 'node tools/round137-check.js');
});

test('the built bundle carries the profile tools, the channel settings and the fold filter', () => {
  for (const pin of [
    'usernameCheck',
    'reactionEmoji',
    'forumTags',
    'channelExtrasFromJson',
    'getCurrentUser',
    'modifyCurrentUser',
    'id="profileBox"',
    'data-act="loadProfile"',
    'data-act="saveProfile"',
    'id="foldFilter"',
    'data-act="clearFoldFilter"',
    'id="channelEditBitrate"',
    'id="channelEditTags"',
    'function paintFoldFilter()',
    'function paintProfile()',
    'function paintChannelEditFields()',
    'Press save profile again to change the username to ',
    'Bitrate must be 8000 to 384000.',
    'Forum tags are limited to 20.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
