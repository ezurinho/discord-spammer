'use strict';

// Round 144: channel info extras.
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
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const MESSAGE = '1587047458529856789';
const TAG = '944444444444444444';
const TOKEN = 'test-token.payload.signature';

test('channelFlagNames reads the channel flags', () => {
  assert.deepEqual(api.channelFlagNames(0), []);
  assert.deepEqual(api.channelFlagNames(2), ['pinned']);
  assert.deepEqual(api.channelFlagNames(16), ['requires tag']);
  assert.deepEqual(api.channelFlagNames(2 | 16), ['pinned', 'requires tag']);
  assert.deepEqual(api.channelFlagNames(32768 | 131072 | 2097152), ['hides media download', 'obfuscated', 'spoiler channel']);
  assert.deepEqual(api.channelFlagNames(null), []);
});

test('channelInfoExtrasFromJson reads the channel extras', () => {
  const extras = api.channelInfoExtrasFromJson({
    position: 3,
    last_message_id: MESSAGE,
    last_pin_timestamp: '2026-12-01T10:00:00+00:00',
    total_message_sent: 1234,
    message_count: 34,
    member_count: 12,
    owner_id: USER,
    icon: 'abc',
    video_quality_mode: 2,
    applied_tags: [TAG, 'bad'],
    permission_overwrites: [{}, {}],
    recipients: [{}, {}, {}],
    managed: true,
    application_id: GUILD,
    bitrate: 64000,
    user_limit: 10,
    rtc_region: 'rotterdam',
    default_auto_archive_duration: 1440,
    default_thread_rate_limit_per_user: 5,
    default_sort_order: 1,
    default_forum_layout: 2,
    default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
  });
  assert.deepEqual(extras, {
    position: 3,
    lastMessageId: MESSAGE,
    lastPinTimestamp: '2026-12-01T10:00:00+00:00',
    totalMessageSent: 1234,
    messageCount: 34,
    memberCount: 12,
    ownerId: USER,
    icon: 'abc',
    videoQualityMode: 2,
    appliedTags: [TAG],
    overwriteCount: 2,
    recipientCount: 3,
    managed: true,
    applicationId: GUILD,
    bitrate: 64000,
    userLimit: 10,
    rtcRegion: 'rotterdam',
    defaultAutoArchiveDuration: 1440,
    defaultThreadRateLimitPerUser: 5,
    defaultSortOrder: 1,
    defaultForumLayout: 2,
    defaultReactionEmoji: { emojiId: '', emojiName: '👍' },
  });
  const empty = api.channelInfoExtrasFromJson(null);
  assert.deepEqual(empty, {
    position: null,
    lastMessageId: '',
    lastPinTimestamp: '',
    totalMessageSent: 0,
    messageCount: 0,
    memberCount: 0,
    ownerId: '',
    icon: '',
    videoQualityMode: 1,
    appliedTags: [],
    overwriteCount: 0,
    recipientCount: 0,
    managed: false,
    applicationId: '',
    bitrate: 0,
    userLimit: 0,
    rtcRegion: '',
    defaultAutoArchiveDuration: 0,
    defaultThreadRateLimitPerUser: 0,
    defaultSortOrder: null,
    defaultForumLayout: 0,
    defaultReactionEmoji: null,
  });
});

test('channelInfoExtrasText builds a short line', () => {
  const text = api.channelInfoExtrasText({
    totalMessageSent: 1234,
    lastPinTimestamp: '2026-12-01T10:00:00+00:00',
    lastMessageId: MESSAGE,
    position: 3,
    overwriteCount: 2,
    flags: 18,
    flagNames: ['pinned', 'requires tag'],
  });
  assert.equal(text, '1234 messages sent · last pin 2026-12-01 · last message 2026-12-28 · position 3 · 2 overwrites · flags pinned, requires tag');
  assert.equal(api.channelInfoExtrasText(null), '');
  assert.equal(api.channelInfoExtrasText({ flags: 16 }), 'flags 16');
  assert.equal(api.channelInfoExtrasText({ totalMessageSent: 1 }), '1 message sent');
});

test('channelInfo returns the channel extras and keeps the tag list shape', async () => {
  const info = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({
      status: 200,
      headers: {},
      json: async () => ({
        id: CHANNEL,
        name: 'general',
        type: 0,
        guild_id: GUILD,
        parent_id: GUILD,
        position: 3,
        last_message_id: MESSAGE,
        last_pin_timestamp: '2026-12-01T10:00:00+00:00',
        total_message_sent: 1234,
        bitrate: 64000,
        user_limit: 10,
        rtc_region: 'rotterdam',
        video_quality_mode: 2,
        default_thread_rate_limit_per_user: 5,
        default_sort_order: 1,
        default_forum_layout: 2,
        default_reaction_emoji: { emoji_id: null, emoji_name: '👍' },
        permission_overwrites: [{}, {}],
        flags: 16,
        available_tags: [{ id: TAG, name: 'bug', moderated: true }],
      }),
    }),
  });
  assert.equal(info.ok, true);
  assert.equal(info.position, 3);
  assert.equal(info.lastMessageId, MESSAGE);
  assert.equal(info.lastPinTimestamp, '2026-12-01T10:00:00+00:00');
  assert.equal(info.totalMessageSent, 1234);
  assert.equal(info.overwriteCount, 2);
  assert.equal(info.bitrate, 64000);
  assert.equal(info.userLimit, 10);
  assert.equal(info.rtcRegion, 'rotterdam');
  assert.equal(info.videoQualityMode, 2);
  assert.equal(info.defaultThreadRateLimitPerUser, 5);
  assert.equal(info.defaultSortOrder, 1);
  assert.equal(info.defaultForumLayout, 2);
  assert.deepEqual(info.defaultReactionEmoji, { emojiId: '', emojiName: '👍' });
  assert.deepEqual(info.flagNames, ['requires tag']);
  assert.deepEqual(info.availableTags, [{ id: TAG, name: 'bug' }]);
});

test('the panel carries the channel info card and its actions', () => {
  assert.ok(shell.includes('<div class="pin-list channel-info-list" id="channelInfoList" role="group" aria-label="Channel info" data-token-only hidden></div>'));
  assert.ok(ui.includes('function paintChannelInfo() {'));
  assert.ok(ui.includes('function copyChannelLastMessage(id) {'));
  assert.ok(ui.includes('const box = refs.channelInfoList;'));
  assert.ok(ui.includes("edit.dataset.act = 'channelInfoEdit';"));
  assert.ok(ui.includes("reply.dataset.act = 'channelInfoReply';"));
  assert.ok(ui.includes("copy.dataset.act = 'channelInfoCopy';"));
  assert.ok(ui.includes('edit.addEventListener(\'click\', () => recentEdit(info.lastMessageId));'));
  assert.ok(ui.includes('reply.addEventListener(\'click\', () => recentReply(info.lastMessageId));'));
  assert.ok(ui.includes('copy.addEventListener(\'click\', () => copyChannelLastMessage(info.lastMessageId));'));
  assert.ok(ui.includes("setNotice('Last message ID copied.');"));
  assert.ok(ui.includes('paintThreadBox();\n    paintChannelInfo();'));
  assert.ok(ui.includes("const extrasText = API.channelInfoExtrasText ? API.channelInfoExtrasText(apiChannel) : '';"));
  assert.ok(ui.includes("channelInfoList: $('#channelInfoList'),"));
  assert.ok(built.includes('function paintChannelInfo() {'));
  assert.ok(built.includes('function channelInfoExtrasFromJson(json) {'));
  assert.ok(built.includes('id="channelInfoList"'));
});

test('the docs describe the channel info extras round in simple English', () => {
  assert.equal(pkg.version, '1.92.0');
  assert.match(built, /\/\/ @version\s+1\.92\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.92\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.92.0';"));
  assert.match(changelog, /^## 1\.92\.0 /m);
  assert.ok(changelog.includes('channel info'));
  assert.ok(readme.includes('1.92.0'));
  assert.ok(readme.includes('channel info'));
  assert.ok(verify.includes('## 98. Channel info extras (1.86.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND144.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.92.0.md')));
  assert.equal(pkg.scripts['test:round144'], 'node tools/round144-check.js');
});
