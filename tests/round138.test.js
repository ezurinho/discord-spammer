'use strict';

// Round 138: polls, soundboard send and edit, voice states, server invites,
// invite target users and server webhooks.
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
const MESSAGE = '323456789012345678';
const SOUND = '423456789012345678';
const USER = '523456789012345678';
const USER2 = '623456789012345678';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';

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

// --- API: polls ------------------------------------------------------------

test('pollFromJson reads the question, answers, counts and flags', () => {
  const poll = api.pollFromJson({
    question: { text: 'Best map?' },
    answers: [
      { answer_id: 1, poll_media: { text: 'Dust', emoji: { name: '🔥' } } },
      { answer_id: 2, poll_media: { text: 'Mirage', emoji: { id: SOUND } } },
      { answer_id: 3, poll_media: { text: 'Inferno' } },
    ],
    expiry: '2026-12-31T00:00:00+00:00',
    allow_multiselect: true,
    layout_type: 2,
    results: {
      is_finalized: true,
      answer_counts: [
        { id: 1, count: 4, me_voted: true },
        { id: 2, count: 1, me_voted: false },
      ],
    },
  });
  assert.equal(poll.question, 'Best map?');
  assert.equal(poll.allowMultiselect, true);
  assert.equal(poll.layoutType, 2);
  assert.equal(poll.finalized, true);
  assert.equal(poll.hasResults, true);
  assert.equal(poll.expiry, '2026-12-31T00:00:00+00:00');
  assert.equal(poll.answers.length, 3);
  assert.deepEqual(poll.answers[0], { answerId: 1, text: 'Dust', emojiId: '', emojiName: '🔥', count: 4, meVoted: true });
  assert.deepEqual(poll.answers[1], { answerId: 2, text: 'Mirage', emojiId: SOUND, emojiName: '', count: 1, meVoted: false });
  assert.deepEqual(poll.answers[2], { answerId: 3, text: 'Inferno', emojiId: '', emojiName: '', count: 0, meVoted: false });
});

test('pollFromJson handles an empty or missing poll', () => {
  const poll = api.pollFromJson(null);
  assert.equal(poll.question, '');
  assert.deepEqual(poll.answers, []);
  assert.equal(poll.finalized, false);
  assert.equal(poll.hasResults, false);
  assert.equal(poll.layoutType, 1);
  assert.equal(api.pollFromJson({ question: { text: 'x'.repeat(400) } }).question.length, 300);
  assert.equal(api.pollAnswerFromJson({ answer_id: 1, poll_media: { text: 'y'.repeat(80) } }).text.length, 55);
});

test('pollAnswersUrl and pollExpireUrl build the right URLs and guard input', () => {
  assert.equal(api.pollAnswersUrl(CHANNEL, MESSAGE, 2), BASE + '/channels/' + CHANNEL + '/polls/' + MESSAGE + '/answers/2');
  assert.equal(api.pollExpireUrl(CHANNEL, MESSAGE), BASE + '/channels/' + CHANNEL + '/polls/' + MESSAGE + '/expire');
  assert.throws(() => api.pollAnswersUrl('bad', MESSAGE, 1), /Channel ID is not valid/);
  assert.throws(() => api.pollAnswersUrl(CHANNEL, 'bad', 1), /Message ID is not valid/);
  assert.throws(() => api.pollAnswersUrl(CHANNEL, MESSAGE, 0), /Answer ID must be 1 to 10/);
  assert.throws(() => api.pollAnswersUrl(CHANNEL, MESSAGE, 11), /Answer ID must be 1 to 10/);
  assert.throws(() => api.pollAnswersUrl(CHANNEL, MESSAGE, 1.5), /Answer ID must be 1 to 10/);
  assert.throws(() => api.pollExpireUrl('bad', MESSAGE), /Channel ID is not valid/);
  assert.throws(() => api.pollExpireUrl(CHANNEL, 'bad'), /Message ID is not valid/);
});

test('getPollVoters sends the limit and after query and reads the users', async () => {
  const seen = {};
  const result = await api.getPollVoters({
    channelId: CHANNEL,
    messageId: MESSAGE,
    answerId: 2,
    limit: 50,
    after: USER,
    token: TOKEN,
    fetchImpl: mockFetch(200, { users: [{ id: USER2, username: 'ana', global_name: 'Ana', bot: false }] }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 1);
  assert.equal(result.users[0].id, USER2);
  assert.equal(result.users[0].globalName, 'Ana');
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/polls/' + MESSAGE + '/answers/2?limit=50&after=' + USER);
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
});

test('getPollVoters clamps the limit and guards every field', async () => {
  const seen = {};
  const low = await api.getPollVoters({ channelId: CHANNEL, messageId: MESSAGE, answerId: 1, limit: -5, token: TOKEN, fetchImpl: mockFetch(200, { users: [] }, seen) });
  assert.equal(low.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/polls/' + MESSAGE + '/answers/1?limit=1');
  const high = await api.getPollVoters({ channelId: CHANNEL, messageId: MESSAGE, answerId: 1, limit: 500, token: TOKEN, fetchImpl: mockFetch(200, { users: [] }, seen) });
  assert.equal(high.ok, true);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/polls/' + MESSAGE + '/answers/1?limit=100');
  assert.equal((await api.getPollVoters({ channelId: 'bad', messageId: MESSAGE, answerId: 1, token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Channel ID is not valid.');
  assert.equal((await api.getPollVoters({ channelId: CHANNEL, messageId: 'bad', answerId: 1, token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Message ID is not valid.');
  assert.equal((await api.getPollVoters({ channelId: CHANNEL, messageId: MESSAGE, answerId: 12, token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Answer ID must be 1 to 10.');
  assert.equal((await api.getPollVoters({ channelId: CHANNEL, messageId: MESSAGE, answerId: 1, after: 'bad', token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Message ID is not valid.');
  assert.equal((await api.getPollVoters({ channelId: CHANNEL, messageId: MESSAGE, answerId: 1, token: '', fetchImpl: mockFetch(200, {}) })).error, 'Add a token.');
});

test('getPollVoters maps 403, 404 and 429', async () => {
  const opts = { channelId: CHANNEL, messageId: MESSAGE, answerId: 1, token: TOKEN };
  assert.equal((await api.getPollVoters({ ...opts, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read poll voters.');
  assert.equal((await api.getPollVoters({ ...opts, fetchImpl: mockFetch(404, {}) })).error, 'Poll or answer not found.');
  const limited = await api.getPollVoters({ ...opts, fetchImpl: mockFetch(429, { retry_after: 3 }) });
  assert.equal(limited.ok, false);
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 3);
  assert.equal(limited.error, 'Discord rate limit. Try again in 3 s.');
});

test('endPoll posts to the expire URL and reads the ended poll', async () => {
  const seen = {};
  const result = await api.endPoll({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    fetchImpl: mockFetch(200, {
      id: MESSAGE,
      poll: { question: { text: 'Done?' }, answers: [{ answer_id: 1, poll_media: { text: 'Yes' } }], results: { is_finalized: true, answer_counts: [{ id: 1, count: 2, me_voted: true }] } },
    }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(result.messageId, MESSAGE);
  assert.equal(result.poll.finalized, true);
  assert.equal(result.poll.answers[0].count, 2);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/polls/' + MESSAGE + '/expire');
  assert.equal(seen.options.method, 'POST');
  assert.equal(seen.body, undefined);
  assert.equal((await api.endPoll({ channelId: 'bad', messageId: MESSAGE, token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Channel ID is not valid.');
  assert.equal((await api.endPoll({ channelId: CHANNEL, messageId: 'bad', token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Message ID is not valid.');
  assert.equal((await api.endPoll({ channelId: CHANNEL, messageId: MESSAGE, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to end that poll.');
  assert.equal((await api.endPoll({ channelId: CHANNEL, messageId: MESSAGE, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Poll not found.');
});

// --- API: soundboard send and edit -----------------------------------------

test('sendSoundboardSound posts the sound and the optional source server', async () => {
  const seen = {};
  const result = await api.sendSoundboardSound({ channelId: CHANNEL, soundId: SOUND, token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(result.ok, true);
  assert.equal(result.channelId, CHANNEL);
  assert.equal(result.soundId, SOUND);
  assert.equal(seen.url, BASE + '/channels/' + CHANNEL + '/send-soundboard-sound');
  assert.equal(seen.options.method, 'POST');
  assert.deepEqual(seen.body, { sound_id: SOUND });
  const withSource = await api.sendSoundboardSound({ channelId: CHANNEL, soundId: SOUND, sourceGuildId: GUILD, token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(withSource.ok, true);
  assert.deepEqual(seen.body, { sound_id: SOUND, source_guild_id: GUILD });
});

test('sendSoundboardSound guards input and maps errors', async () => {
  assert.equal((await api.sendSoundboardSound({ channelId: 'bad', soundId: SOUND, token: TOKEN, fetchImpl: mockFetch(204, null) })).error, 'Channel ID is not valid.');
  assert.equal((await api.sendSoundboardSound({ channelId: CHANNEL, soundId: 'bad', token: TOKEN, fetchImpl: mockFetch(204, null) })).error, 'Sound ID must be 15 to 22 digits.');
  assert.equal((await api.sendSoundboardSound({ channelId: CHANNEL, soundId: SOUND, sourceGuildId: 'bad', token: TOKEN, fetchImpl: mockFetch(204, null) })).error, 'Source server ID must be 15 to 22 digits.');
  assert.equal((await api.sendSoundboardSound({ channelId: CHANNEL, soundId: SOUND, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to send that sound.');
  assert.equal((await api.sendSoundboardSound({ channelId: CHANNEL, soundId: SOUND, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Voice channel or sound not found.');
});

test('getGuildSoundboardSound reads one sound', async () => {
  const seen = {};
  const result = await api.getGuildSoundboardSound({
    guildId: GUILD,
    soundId: SOUND,
    token: TOKEN,
    fetchImpl: mockFetch(200, { sound_id: SOUND, guild_id: GUILD, name: 'Air horn', volume: 0.5, emoji_name: '📢', available: true }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(result.sound.id, SOUND);
  assert.equal(result.sound.name, 'Air horn');
  assert.equal(result.sound.volumePercent, 50);
  assert.equal(result.sound.emojiName, '📢');
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/soundboard-sounds/' + SOUND);
  assert.equal(seen.options.method, 'GET');
  assert.equal((await api.getGuildSoundboardSound({ guildId: 'bad', soundId: SOUND, token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Guild ID is not valid.');
  assert.equal((await api.getGuildSoundboardSound({ guildId: GUILD, soundId: 'bad', token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Sound ID is not valid.');
  assert.equal((await api.getGuildSoundboardSound({ guildId: GUILD, soundId: SOUND, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read that sound.');
  assert.equal((await api.getGuildSoundboardSound({ guildId: GUILD, soundId: SOUND, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Sound not found. Check the sound ID.');
  assert.equal((await api.getGuildSoundboardSound({ guildId: GUILD, soundId: SOUND, token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Discord did not return a sound ID.');
});

test('modifyGuildSoundboardSound sends name, volume, emoji and the reason', async () => {
  const seen = {};
  const result = await api.modifyGuildSoundboardSound({
    guildId: GUILD,
    soundId: SOUND,
    name: 'New horn',
    volume: 0.25,
    emoji: '📢',
    reason: 'Fix the name',
    token: TOKEN,
    fetchImpl: mockFetch(200, { sound_id: SOUND, guild_id: GUILD, name: 'New horn', volume: 0.25, emoji_name: '📢' }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(result.sound.name, 'New horn');
  assert.equal(result.sound.volumePercent, 25);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/soundboard-sounds/' + SOUND);
  assert.equal(seen.options.method, 'PATCH');
  assert.deepEqual(seen.body, { name: 'New horn', volume: 0.25, emoji_id: null, emoji_name: '📢' });
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], encodeURIComponent('Fix the name'));
});

test('modifyGuildSoundboardSound reads an emoji ID and clears with an empty emoji', async () => {
  const seen = {};
  const withId = await api.modifyGuildSoundboardSound({ guildId: GUILD, soundId: SOUND, emoji: SOUND, token: TOKEN, fetchImpl: mockFetch(200, { sound_id: SOUND, name: 'x', volume: 1 }, seen) });
  assert.equal(withId.ok, true);
  assert.deepEqual(seen.body, { emoji_id: SOUND, emoji_name: null });
  const cleared = await api.modifyGuildSoundboardSound({ guildId: GUILD, soundId: SOUND, emoji: '', token: TOKEN, fetchImpl: mockFetch(200, { sound_id: SOUND, name: 'x', volume: 1 }, seen) });
  assert.equal(cleared.ok, true);
  assert.deepEqual(seen.body, { emoji_id: null, emoji_name: null });
  assert.equal(seen.options.headers['X-Audit-Log-Reason'], undefined);
});

test('modifyGuildSoundboardSound guards every field and maps errors', async () => {
  const base = { guildId: GUILD, soundId: SOUND, token: TOKEN };
  assert.equal((await api.modifyGuildSoundboardSound({ ...base, name: 'a', fetchImpl: mockFetch(200, {}) })).error, 'Sound name must be 2 to 32 characters.');
  assert.equal((await api.modifyGuildSoundboardSound({ ...base, name: 'x'.repeat(33), fetchImpl: mockFetch(200, {}) })).error, 'Sound name must be 2 to 32 characters.');
  assert.equal((await api.modifyGuildSoundboardSound({ ...base, volume: 2, fetchImpl: mockFetch(200, {}) })).error, 'Volume must be 0 to 1.');
  assert.equal((await api.modifyGuildSoundboardSound({ ...base, volume: -0.1, fetchImpl: mockFetch(200, {}) })).error, 'Volume must be 0 to 1.');
  assert.equal((await api.modifyGuildSoundboardSound({ ...base, fetchImpl: mockFetch(200, {}) })).error, 'Add a sound change first.');
  assert.equal((await api.modifyGuildSoundboardSound({ ...base, name: 'ok', reason: 'x'.repeat(513), fetchImpl: mockFetch(200, {}) })).error, 'Reason must be 512 characters or less.');
  assert.equal((await api.modifyGuildSoundboardSound({ ...base, name: 'ok', fetchImpl: mockFetch(403, {}) })).error, 'No permission to edit that sound.');
  assert.equal((await api.modifyGuildSoundboardSound({ ...base, name: 'ok', fetchImpl: mockFetch(404, {}) })).error, 'Sound not found. Check the sound ID.');
  assert.equal((await api.modifyGuildSoundboardSound({ ...base, name: 'ok', fetchImpl: mockFetch(200, {}) })).error, 'Discord did not return a sound ID.');
});

// --- API: voice regions and voice states -----------------------------------

test('listVoiceRegions reads every region for the account', async () => {
  const seen = {};
  const result = await api.listVoiceRegions({
    token: TOKEN,
    fetchImpl: mockFetch(200, [{ id: 'rotterdam', name: 'Rotterdam', optimal: true }, { id: 'custom', name: 'Custom', custom: true, deprecated: true }, { name: 'no id' }], seen),
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.deepEqual(result.regions[0], { id: 'rotterdam', name: 'Rotterdam', optimal: true, deprecated: false, custom: false });
  assert.equal(result.regions[1].custom, true);
  assert.equal(seen.url, BASE + '/voice/regions');
  assert.equal(seen.options.method, 'GET');
  assert.equal((await api.listVoiceRegions({ token: '', fetchImpl: mockFetch(200, []) })).error, 'Add a token.');
  assert.equal((await api.listVoiceRegions({ token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read voice regions.');
});

test('guildVoiceStateUrl and voiceStateFromJson read the state', () => {
  assert.equal(api.guildVoiceStateUrl(GUILD, ''), BASE + '/guilds/' + GUILD + '/voice-states/@me');
  assert.equal(api.guildVoiceStateUrl(GUILD, USER), BASE + '/guilds/' + GUILD + '/voice-states/' + USER);
  assert.throws(() => api.guildVoiceStateUrl('bad', USER), /Guild ID is not valid/);
  assert.equal(api.guildVoiceStateUrl(GUILD, 'bad'), BASE + '/guilds/' + GUILD + '/voice-states/@me');
  const state = api.voiceStateFromJson({
    guild_id: GUILD,
    channel_id: CHANNEL,
    user_id: USER,
    session_id: 'abc',
    deaf: true,
    mute: true,
    self_deaf: true,
    self_mute: true,
    self_stream: true,
    self_video: true,
    suppress: true,
    request_to_speak_timestamp: '2026-12-23T00:00:00+00:00',
    member: { user: { id: USER, username: 'ana', global_name: 'Ana' } },
  });
  assert.equal(state.guildId, GUILD);
  assert.equal(state.channelId, CHANNEL);
  assert.equal(state.userId, USER);
  assert.equal(state.userName, 'Ana');
  assert.equal(state.sessionId, 'abc');
  assert.equal(state.deaf, true);
  assert.equal(state.mute, true);
  assert.equal(state.selfDeaf, true);
  assert.equal(state.selfMute, true);
  assert.equal(state.selfStream, true);
  assert.equal(state.selfVideo, true);
  assert.equal(state.suppress, true);
  assert.equal(state.requestToSpeakTimestamp, '2026-12-23T00:00:00+00:00');
  const empty = api.voiceStateFromJson(null);
  assert.equal(empty.userId, '');
  assert.equal(empty.suppress, false);
  assert.equal(empty.requestToSpeakTimestamp, '');
});

test('getVoiceState reads my state or one user state', async () => {
  const seen = {};
  const mine = await api.getVoiceState({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, { guild_id: GUILD, channel_id: CHANNEL, user_id: USER, suppress: false }, seen) });
  assert.equal(mine.ok, true);
  assert.equal(mine.state.channelId, CHANNEL);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/voice-states/@me');
  const other = await api.getVoiceState({ guildId: GUILD, userId: USER, token: TOKEN, fetchImpl: mockFetch(200, { guild_id: GUILD, user_id: USER }, seen) });
  assert.equal(other.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/voice-states/' + USER);
  assert.equal((await api.getVoiceState({ guildId: 'bad', token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Guild ID is not valid.');
  const fallback = await api.getVoiceState({ guildId: GUILD, userId: 'bad', token: TOKEN, fetchImpl: mockFetch(200, { guild_id: GUILD }, seen) });
  assert.equal(fallback.ok, true);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/voice-states/@me');
  assert.equal((await api.getVoiceState({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read that voice state.');
  assert.equal((await api.getVoiceState({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Voice state not found.');
});

test('modifyVoiceState sends suppress, channel and speak time', async () => {
  const seen = {};
  const base = { guildId: GUILD, userId: USER, token: TOKEN };
  const suppressed = await api.modifyVoiceState({ ...base, suppress: true, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(suppressed.ok, true);
  assert.equal(suppressed.userId, USER);
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/voice-states/' + USER);
  assert.equal(seen.options.method, 'PATCH');
  assert.deepEqual(seen.body, { suppress: true });
  const unsuppressed = await api.modifyVoiceState({ ...base, suppress: false, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(unsuppressed.ok, true);
  assert.deepEqual(seen.body, { suppress: false });
  const moved = await api.modifyVoiceState({ ...base, channelId: CHANNEL, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(moved.ok, true);
  assert.deepEqual(seen.body, { channel_id: CHANNEL });
  const speak = await api.modifyVoiceState({ ...base, requestToSpeak: '2026-12-23T10:00:00Z', fetchImpl: mockFetch(204, null, seen) });
  assert.equal(speak.ok, true);
  assert.deepEqual(seen.body, { request_to_speak_timestamp: '2026-12-23T10:00:00.000Z' });
  const cleared = await api.modifyVoiceState({ ...base, requestToSpeak: null, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(cleared.ok, true);
  assert.deepEqual(seen.body, { request_to_speak_timestamp: null });
  const mine = await api.modifyVoiceState({ guildId: GUILD, suppress: true, token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(mine.ok, true);
  assert.equal(mine.userId, '@me');
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/voice-states/@me');
});

test('modifyVoiceState guards every field and maps errors', async () => {
  const base = { guildId: GUILD, userId: USER, token: TOKEN };
  assert.equal((await api.modifyVoiceState({ ...base, fetchImpl: mockFetch(204, null) })).error, 'Add a voice state change first.');
  assert.equal((await api.modifyVoiceState({ ...base, suppress: 'yes', fetchImpl: mockFetch(204, null) })).error, 'Suppress must be true or false.');
  assert.equal((await api.modifyVoiceState({ ...base, channelId: 'bad', fetchImpl: mockFetch(204, null) })).error, 'Channel ID must be 15 to 22 digits.');
  assert.equal((await api.modifyVoiceState({ ...base, requestToSpeak: 'not a date', fetchImpl: mockFetch(204, null) })).error, 'Speak time must be a valid date.');
  assert.equal((await api.modifyVoiceState({ ...base, suppress: true, fetchImpl: mockFetch(403, {}) })).error, 'No permission to change that voice state.');
  assert.equal((await api.modifyVoiceState({ ...base, suppress: true, fetchImpl: mockFetch(404, {}) })).error, 'Voice state not found.');
  assert.equal((await api.modifyVoiceState({ guildId: 'bad', suppress: true, token: TOKEN, fetchImpl: mockFetch(204, null) })).error, 'Guild ID is not valid.');
});

// --- API: server invites and invite target users ---------------------------

test('listGuildInvites reads every invite with inviter and channel names', async () => {
  const seen = {};
  const result = await api.listGuildInvites({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, [
      { code: 'abc123', uses: 2, max_uses: 10, max_age: 86400, temporary: false, channel: { id: CHANNEL, name: 'general' }, inviter: { id: USER, username: 'ana', global_name: 'Ana' } },
      { code: 'xyz789', uses: 0, max_uses: 0, max_age: 0, temporary: true },
      { code: 'bad code!' },
    ], seen),
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(result.invites[0].code, 'abc123');
  assert.equal(result.invites[0].channelName, 'general');
  assert.equal(result.invites[0].inviterId, USER);
  assert.equal(result.invites[0].inviterName, 'Ana');
  assert.equal(result.invites[1].channelName, '');
  assert.equal(result.invites[1].inviterName, '');
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/invites');
  assert.equal(seen.options.method, 'GET');
  assert.equal((await api.listGuildInvites({ guildId: 'bad', token: TOKEN, fetchImpl: mockFetch(200, []) })).error, 'Guild ID is not valid.');
  assert.equal((await api.listGuildInvites({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read server invites.');
  assert.equal((await api.listGuildInvites({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Server not found.');
});

test('parseTargetUsersCsv reads the header, blank lines and duplicates', () => {
  assert.deepEqual(api.parseTargetUsersCsv('user_id\n' + USER + '\n' + USER2 + '\n'), [USER, USER2]);
  assert.deepEqual(api.parseTargetUsersCsv('USER_ID\r\n' + USER + '\r\n' + USER + '\r\n'), [USER]);
  assert.deepEqual(api.parseTargetUsersCsv('user_id\nbad\n' + USER2), [USER2]);
  assert.deepEqual(api.parseTargetUsersCsv(''), []);
  assert.deepEqual(api.parseTargetUsersCsv(null), []);
});

test('getInviteTargetUsers reads the CSV text and maps errors', async () => {
  const seen = {};
  const result = await api.getInviteTargetUsers({ code: 'abc123', token: TOKEN, fetchImpl: mockFetch(200, 'user_id\n' + USER + '\n' + USER2, seen) });
  assert.equal(result.ok, true);
  assert.deepEqual(result.users, [USER, USER2]);
  assert.equal(result.count, 2);
  assert.equal(seen.url, BASE + '/invites/abc123/target-users');
  assert.equal(seen.options.method, 'GET');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal((await api.getInviteTargetUsers({ code: 'bad code!', token: TOKEN, fetchImpl: mockFetch(200, '') })).error, 'Invite code is not valid.');
  assert.equal((await api.getInviteTargetUsers({ code: 'abc123', token: '', fetchImpl: mockFetch(200, '') })).error, 'Add a token.');
  assert.equal((await api.getInviteTargetUsers({ code: 'abc123', token: TOKEN, fetchImpl: mockFetch(403, '') })).error, 'No permission to read invite target users.');
  assert.equal((await api.getInviteTargetUsers({ code: 'abc123', token: TOKEN, fetchImpl: mockFetch(404, '') })).error, 'Invite not found.');
  const limited = await api.getInviteTargetUsers({ code: 'abc123', token: TOKEN, fetchImpl: mockFetch(429, '') });
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 1);
});

test('addInviteTargetUser and removeInviteTargetUser use PUT and DELETE', async () => {
  const seen = {};
  const added = await api.addInviteTargetUser({ code: 'abc123', userId: USER, token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(added.ok, true);
  assert.equal(added.code, 'abc123');
  assert.equal(added.userId, USER);
  assert.equal(seen.url, BASE + '/invites/abc123/target-users/' + USER);
  assert.equal(seen.options.method, 'PUT');
  const removed = await api.removeInviteTargetUser({ code: 'abc123', userId: USER, token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(removed.ok, true);
  assert.equal(seen.options.method, 'DELETE');
  assert.equal((await api.addInviteTargetUser({ code: 'bad code!', userId: USER, token: TOKEN, fetchImpl: mockFetch(204, null) })).error, 'Invite code is not valid.');
  assert.equal((await api.addInviteTargetUser({ code: 'abc123', userId: 'bad', token: TOKEN, fetchImpl: mockFetch(204, null) })).error, 'User ID must be 15 to 22 digits.');
  assert.equal((await api.removeInviteTargetUser({ code: 'abc123', userId: 'bad', token: TOKEN, fetchImpl: mockFetch(204, null) })).error, 'User ID must be 15 to 22 digits.');
  assert.equal((await api.addInviteTargetUser({ code: 'abc123', userId: USER, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to change invite target users.');
  assert.equal((await api.removeInviteTargetUser({ code: 'abc123', userId: USER, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Invite or user not found.');
});

test('bulkInviteTargetUsers posts bulk-add and bulk-delete with user_ids', async () => {
  const seen = {};
  const added = await api.bulkInviteTargetUsers({ code: 'abc123', userIds: USER + ', ' + USER2, action: 'add', token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(added.ok, true);
  assert.equal(added.count, 2);
  assert.equal(added.action, 'add');
  assert.equal(seen.url, BASE + '/invites/abc123/target-users/bulk-add');
  assert.equal(seen.options.method, 'POST');
  assert.deepEqual(seen.body, { user_ids: [USER, USER2] });
  const removed = await api.bulkInviteTargetUsers({ code: 'abc123', userIds: [USER], action: 'delete', token: TOKEN, fetchImpl: mockFetch(204, null, seen) });
  assert.equal(removed.ok, true);
  assert.equal(removed.action, 'delete');
  assert.equal(seen.url, BASE + '/invites/abc123/target-users/bulk-delete');
  assert.deepEqual(seen.body, { user_ids: [USER] });
  assert.equal((await api.bulkInviteTargetUsers({ code: 'abc123', userIds: '', token: TOKEN, fetchImpl: mockFetch(204, null) })).error, 'Add at least one user ID.');
  assert.equal((await api.bulkInviteTargetUsers({ code: 'abc123', userIds: 'bad', token: TOKEN, fetchImpl: mockFetch(204, null) })).error, 'User IDs must be 15 to 22 digits, separated by commas.');
  assert.equal((await api.bulkInviteTargetUsers({ code: 'abc123', userIds: USER, action: 'add', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to change invite target users.');
  assert.equal((await api.bulkInviteTargetUsers({ code: 'abc123', userIds: USER, action: 'add', token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Invite not found.');
});

test('bulkInviteTargetUsers rejects more than 1000 user IDs', async () => {
  const ids = [];
  for (let i = 0; i < 1001; i += 1) ids.push(String(100000000000000000n + BigInt(i)));
  const result = await api.bulkInviteTargetUsers({ code: 'abc123', userIds: ids.join(','), action: 'add', token: TOKEN, fetchImpl: mockFetch(204, null) });
  assert.equal(result.ok, false);
  assert.equal(result.error, 'Add up to 1000 user IDs.');
});

test('getInviteTargetJob reads the job status and maps errors', async () => {
  const seen = {};
  const result = await api.getInviteTargetJob({
    code: 'abc123',
    token: TOKEN,
    fetchImpl: mockFetch(200, { status: 1, total_users: 10, processed_users: 4, created_at: '2026-12-23T00:00:00+00:00', completed_at: null, error_message: null }, seen),
  });
  assert.equal(result.ok, true);
  assert.equal(result.job.status, 1);
  assert.equal(result.job.statusName, 'processing');
  assert.equal(result.job.totalUsers, 10);
  assert.equal(result.job.processedUsers, 4);
  assert.equal(result.job.createdAt, '2026-12-23T00:00:00+00:00');
  assert.equal(result.job.completedAt, '');
  assert.equal(result.job.errorMessage, '');
  assert.equal(seen.url, BASE + '/invites/abc123/target-users/job-status');
  assert.equal(seen.options.method, 'GET');
  const failed = await api.getInviteTargetJob({ code: 'abc123', token: TOKEN, fetchImpl: mockFetch(200, { status: 3, total_users: 2, processed_users: 1, error_message: 'No access' }) });
  assert.equal(failed.job.statusName, 'failed');
  assert.equal(failed.job.errorMessage, 'No access');
  assert.equal(api.VOICE_STATE_JOB_NAMES[2], 'completed');
  assert.equal((await api.getInviteTargetJob({ code: 'bad code!', token: TOKEN, fetchImpl: mockFetch(200, {}) })).error, 'Invite code is not valid.');
  assert.equal((await api.getInviteTargetJob({ code: 'abc123', token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read the invite target job.');
  assert.equal((await api.getInviteTargetJob({ code: 'abc123', token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Invite not found.');
});

// --- API: server webhooks and text requests --------------------------------

test('listGuildWebhooks reads every webhook in the server', async () => {
  const seen = {};
  const result = await api.listGuildWebhooks({
    guildId: GUILD,
    token: TOKEN,
    fetchImpl: mockFetch(200, [
      { id: SOUND, type: 1, name: 'Announce', channel_id: CHANNEL, guild_id: GUILD, token: 'secret-token' },
      { id: USER, type: 2, name: 'Follower', channel_id: CHANNEL, guild_id: GUILD },
      { id: 'bad' },
    ], seen),
  });
  assert.equal(result.ok, true);
  assert.equal(result.count, 2);
  assert.equal(result.webhooks[0].id, SOUND);
  assert.equal(result.webhooks[0].url, BASE + '/webhooks/' + SOUND + '/secret-token');
  assert.equal(result.webhooks[1].url, '');
  assert.equal(seen.url, BASE + '/guilds/' + GUILD + '/webhooks');
  assert.equal(seen.options.method, 'GET');
  assert.equal((await api.listGuildWebhooks({ guildId: 'bad', token: TOKEN, fetchImpl: mockFetch(200, []) })).error, 'Guild ID is not valid.');
  assert.equal((await api.listGuildWebhooks({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(403, {}) })).error, 'No permission to read server webhooks.');
  assert.equal((await api.listGuildWebhooks({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(404, {}) })).error, 'Server not found.');
});

test('textRequest guards the token and maps every status', async () => {
  assert.equal((await api.textRequest({ token: '' }, 'GET', BASE + '/x')).error, 'Add a token.');
  assert.equal((await api.textRequest({ token: TOKEN, fetchImpl: mockFetch(401, '') }, 'GET', BASE + '/x')).error, 'Token expired or invalid.');
  assert.equal((await api.textRequest({ token: TOKEN, fetchImpl: mockFetch(403, '') }, 'GET', BASE + '/x', { 403: 'Nope.' })).error, 'Nope.');
  assert.equal((await api.textRequest({ token: TOKEN, fetchImpl: mockFetch(404, '') }, 'GET', BASE + '/x')).error, 'Not found.');
  assert.equal((await api.textRequest({ token: TOKEN, fetchImpl: mockFetch(500, '') }, 'GET', BASE + '/x')).error, 'Discord answered 500.');
  const limited = await api.textRequest({ token: TOKEN, fetchImpl: mockFetch(429, '') }, 'GET', BASE + '/x');
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 1);
  const ok = await api.textRequest({ token: TOKEN, fetchImpl: mockFetch(200, 'hello') }, 'GET', BASE + '/x');
  assert.equal(ok.ok, true);
  assert.equal(ok.text, 'hello');
  const broken = await api.textRequest({ token: TOKEN, fetchImpl: async () => { throw new Error('offline'); } }, 'GET', BASE + '/x');
  assert.equal(broken.ok, false);
  assert.equal(broken.network, true);
  assert.equal(broken.error, 'Network error. Check the connection.');
});

// --- Shell and panel -------------------------------------------------------

test('the shell ships the polls fold, soundboard extras, voice states, invite targets and server lists', () => {
  for (const pin of [
    'id="pollsBox"',
    'id="pollsHint"',
    'optional · read voters or end a poll',
    'id="pollMessageId"',
    'id="pollAnswerId"',
    'id="pollVoterLimit"',
    'id="pollVoterAfter"',
    'data-act="loadPollVoters"',
    'data-act="endPoll"',
    'id="pollsNote"',
    'id="pollVoterList"',
    'id="pollResultList"',
    'id="pollsHelp"',
    'id="soundSendChannel"',
    'id="soundSendId"',
    'id="soundSendGuild"',
    'data-act="sendSound"',
    'id="soundSendNote"',
    'id="soundEditId"',
    'id="soundEditName"',
    'id="soundEditVolume"',
    'id="soundEditEmoji"',
    'id="soundEditReason"',
    'data-act="loadSound"',
    'data-act="saveSound"',
    'id="soundEditNote"',
    'data-act="loadAllRegions"',
    'id="voiceStateUser"',
    'id="voiceStateChannel"',
    'data-act="loadVoiceState"',
    'data-act="suppressVoice"',
    'data-act="unsuppressVoice"',
    'data-act="requestToSpeak"',
    'data-act="clearSpeakRequest"',
    'id="voiceStateNote"',
    'id="voiceStateList"',
    'data-act="loadGuildInvites"',
    'id="guildInviteNote"',
    'id="guildInviteList"',
    'id="inviteTargetCode"',
    'id="inviteTargetUser"',
    'id="inviteTargetBulk"',
    'data-act="loadInviteTargets"',
    'data-act="addInviteTarget"',
    'data-act="removeInviteTarget"',
    'data-act="bulkAddInviteTargets"',
    'data-act="bulkRemoveInviteTargets"',
    'data-act="inviteTargetJob"',
    'id="inviteTargetNote"',
    'id="inviteTargetList"',
    'data-act="loadGuildWebhooks"',
    'id="guildWebhookNote"',
    'id="guildWebhookList"',
    'optional · list, add, send or edit sounds',
    'load server invites lists every invite in the server',
    'load targets lists the users who can accept one invite',
    'load server webhooks lists every webhook in the server',
    'all regions lists every voice region for the account',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the polls, soundboard, voice, invite and webhook tools', () => {
  for (const fn of ['copyRowValue', 'pollAnswerLabel', 'disarmPoll', 'paintPollVoters', 'paintPollResult', 'loadPollVoters', 'endPoll', 'sendSound', 'soundEditEmojiText', 'fillSoundEdit', 'loadSound', 'saveSound', 'paintVoiceState', 'loadVoiceState', 'changeVoiceState', 'loadAllRegions', 'guildInviteMeta', 'disarmGuildInvite', 'paintGuildInvites', 'loadGuildInvites', 'revokeGuildInvite', 'inviteTargetCodeValue', 'paintInviteTargets', 'loadInviteTargets', 'addInviteTarget', 'removeInviteTargetFor', 'removeInviteTarget', 'bulkInviteTargets', 'loadInviteTargetJob', 'paintGuildWebhooks', 'loadGuildWebhooks']) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const ref of ['pollsBox', 'pollsHint', 'pollsNote', 'pollsHelp', 'pollVoterList', 'pollResultList', 'soundSendNote', 'soundEditNote', 'voiceStateNote', 'voiceStateList', 'guildInviteNote', 'guildInviteList', 'inviteTargetNote', 'inviteTargetList', 'guildWebhookNote', 'guildWebhookList']) {
    assert.ok(ui.includes(ref + ': $('), ref + ' ref is wired');
  }
  for (const pin of [
    'let pollVoters = [];',
    'let pollResult = null;',
    'let pollArmed = \'\';',
    'let soundEditLoaded = null;',
    'let voiceStateInfo = null;',
    'let guildInviteList = [];',
    'let guildInviteArmed = \'\';',
    'let inviteTargetList = [];',
    'let inviteTargetJob = null;',
    'let guildWebhookList = [];',
    "const loadPollVotersButton = shell.querySelector('[data-act=\"loadPollVoters\"]');",
    "const endPollButton = shell.querySelector('[data-act=\"endPoll\"]');",
    "const sendSoundButton = shell.querySelector('[data-act=\"sendSound\"]');",
    "const loadSoundButton = shell.querySelector('[data-act=\"loadSound\"]');",
    "const saveSoundButton = shell.querySelector('[data-act=\"saveSound\"]');",
    "const loadAllRegionsButton = shell.querySelector('[data-act=\"loadAllRegions\"]');",
    "const loadVoiceStateButton = shell.querySelector('[data-act=\"loadVoiceState\"]');",
    "const loadGuildInvitesButton = shell.querySelector('[data-act=\"loadGuildInvites\"]');",
    "const loadInviteTargetsButton = shell.querySelector('[data-act=\"loadInviteTargets\"]');",
    "const addInviteTargetButton = shell.querySelector('[data-act=\"addInviteTarget\"]');",
    "const removeInviteTargetButton = shell.querySelector('[data-act=\"removeInviteTarget\"]');",
    "const bulkAddInviteTargetsButton = shell.querySelector('[data-act=\"bulkAddInviteTargets\"]');",
    "const bulkRemoveInviteTargetsButton = shell.querySelector('[data-act=\"bulkRemoveInviteTargets\"]');",
    "const inviteTargetJobButton = shell.querySelector('[data-act=\"inviteTargetJob\"]');",
    "const loadGuildWebhooksButton = shell.querySelector('[data-act=\"loadGuildWebhooks\"]');",
    "const text = 'Press end poll again to close the poll on message ' + messageId + '.';",
    "setNotice('Press revoke again to delete invite ' + code + '.');",
    "setNotice('Add user IDs in bulk first.', 'bad');",
    "setNotice('Volume must be 0 to 1.', 'bad');",
    "setNotice('Answer ID must be 1 to 10.', 'bad');",
    "setNotice('Limit must be 1 to 100.', 'bad');",
    "setNotice('Invite code is not valid.', 'bad');",
    "setNotice('User ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Sound ID must be 15 to 22 digits.', 'bad');",
    "setNotice('Source server ID must be 15 to 22 digits.', 'bad');",
    "if (field('pollMessageId')) field('pollMessageId').value = '';",
    "if (field('pollAnswerId')) field('pollAnswerId').value = '1';",
    "if (field('pollVoterLimit')) field('pollVoterLimit').value = '25';",
    "if (field('soundEditId')) field('soundEditId').value = '';",
    "if (field('voiceStateUser')) field('voiceStateUser').value = '';",
    "if (field('inviteTargetCode')) field('inviteTargetCode').value = '';",
    "if (field('inviteTargetBulk')) field('inviteTargetBulk').value = '';",
    'pollVoters = [];',
    'pollResult = null;',
    'disarmPoll();',
    'soundEditLoaded = null;',
    'voiceStateInfo = null;',
    'guildInviteList = [];',
    'disarmGuildInvite();',
    'inviteTargetList = [];',
    'inviteTargetJob = null;',
    'guildWebhookList = [];',
    'paintPollVoters();',
    'paintPollResult();',
    'paintVoiceState();',
    'paintGuildInvites();',
    'paintInviteTargets();',
    'paintGuildWebhooks();',
    "|| node === field('pollMessageId') || node === field('pollVoterAfter')",
    "|| node === field('inviteTargetBulk')",
    "for (const id of ['pollMessageId', 'pollVoterAfter', 'soundSendChannel', 'soundSendId', 'soundSendGuild', 'soundEditId', 'soundEditName', 'soundEditEmoji', 'soundEditReason', 'voiceStateUser', 'voiceStateChannel', 'inviteTargetCode', 'inviteTargetUser', 'inviteTargetBulk', 'memberListAfter']) {",
    "|| input.id === 'pollMessageId' || input.id === 'pollAnswerId'",
    "|| input.id === 'inviteTargetBulk') continue;",
    "if (refs.pollsNote) refs.pollsNote.textContent = 'Load the voters of one poll answer, or end the poll.';",
    "if (refs.guildWebhookNote) refs.guildWebhookNote.textContent = 'List every webhook in the server with a saved token.';",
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
  assert.ok(verify.includes('## 92.'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND138.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.80.0.md')));
  assert.equal(pkg.scripts['test:round138'], 'node tools/round138-check.js');
});

test('the built bundle carries the polls, soundboard, voice, invite and webhook tools', () => {
  for (const pin of [
    'pollFromJson',
    'getPollVoters',
    'endPoll',
    'sendSoundboardSound',
    'getGuildSoundboardSound',
    'modifyGuildSoundboardSound',
    'listVoiceRegions',
    'voiceStateFromJson',
    'getVoiceState',
    'modifyVoiceState',
    'listGuildInvites',
    'parseTargetUsersCsv',
    'getInviteTargetUsers',
    'addInviteTargetUser',
    'removeInviteTargetUser',
    'bulkInviteTargetUsers',
    'getInviteTargetJob',
    'listGuildWebhooks',
    'id="pollsBox"',
    'data-act="loadPollVoters"',
    'data-act="endPoll"',
    'data-act="sendSound"',
    'data-act="saveSound"',
    'data-act="loadVoiceState"',
    'data-act="loadGuildInvites"',
    'data-act="loadInviteTargets"',
    'data-act="loadGuildWebhooks"',
    'function paintPollVoters()',
    'function paintPollResult()',
    'function paintVoiceState()',
    'function paintGuildInvites()',
    'function paintInviteTargets()',
    'function paintGuildWebhooks()',
    'Press end poll again to close the poll on message ',
    'Add up to 1000 user IDs.',
    'Answer ID must be 1 to 10.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
