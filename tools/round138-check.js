'use strict';

// Round 138, real check in headless Chromium (preview.html, mock Discord):
// A) Polls: voters, after, copy, end poll with a second press, result card, errors.
// B) Soundboard: send sound, load sound, save sound with changed fields, clear emoji, errors.
// C) Voice: all regions, voice state load, suppress, unsuppress, move, speak request, errors.
// D) Invites: server invites, copy, revoke with a second press, target users, bulk, job, errors.
// E) Webhooks: server webhooks, copy, use.
// F) Reload and clear saved.
// G) Renders at 1920, 1440 and 390 px plus the polls, soundboard and invite target folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const USER3 = '300234059000000003';
const MESSAGE = '323456789012345678';
const SOUND = '423456789012345678';
const VOICE_CHANNEL = '777777777777777777';
const TOKEN = 'test-token.payload.signature';

const CHANNEL_OBJ = () => ({ id: A, name: 'general', type: 0, guild_id: GUILD });
const SOUND_OBJ = () => ({ sound_id: SOUND, guild_id: GUILD, name: 'Air horn', volume: 0.5, emoji_name: '📢', available: true });
const VOICE_STATE_OBJ = () => ({
  guild_id: GUILD,
  channel_id: VOICE_CHANNEL,
  user_id: USER,
  session_id: 'abc',
  deaf: false,
  mute: true,
  self_deaf: false,
  self_mute: true,
  self_stream: true,
  self_video: false,
  suppress: true,
  request_to_speak_timestamp: '2026-12-23T00:00:00+00:00',
  member: { user: { id: USER, username: 'ana', global_name: 'Ana' } },
});
const POLL_MESSAGE = () => ({
  id: MESSAGE,
  poll: {
    question: { text: 'Best map?' },
    answers: [
      { answer_id: 1, poll_media: { text: 'Dust', emoji: { name: '🔥' } } },
      { answer_id: 2, poll_media: { text: 'Mirage' } },
    ],
    expiry: '2026-12-31T00:00:00+00:00',
    allow_multiselect: false,
    layout_type: 1,
    results: { is_finalized: true, answer_counts: [{ id: 1, count: 4, me_voted: true }, { id: 2, count: 1, me_voted: false }] },
  },
});

async function waitUntil(fn, timeout = 8000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('timeout: ' + label);
}

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    try {
      window.__copied = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => { window.__copied = text; } },
      });
    } catch (_) {}
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|401|403|404|409|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/v9/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Expose-Headers': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const parts = url.pathname.split('/');
    const forbidden = () => route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    const text = (body) => route.fulfill({ status: 200, contentType: 'text/plain', headers: cors, body });
    const empty = () => route.fulfill({ status: 204, headers: cors, body: '' });

    // Account check.
    if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me' && parts.length === 5) {
      return json({ id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false });
    }

    // Channel check and channel read.
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      return json(CHANNEL_OBJ());
    }

    // Polls.
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'polls' && parts[7] === 'answers') {
      state.pollReads.push({ url: req.url(), headers: req.headers() });
      if (state.pollForbidden) return forbidden();
      return json({ users: [{ id: USER, username: 'ana', global_name: 'Ana', bot: false }, { id: USER2, username: 'botto', bot: true }] });
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'polls' && parts[7] === 'expire') {
      state.pollExpires.push({ url: req.url(), headers: req.headers() });
      if (state.pollForbidden) return forbidden();
      return json(POLL_MESSAGE());
    }

    // Soundboard.
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] && parts[5] === 'send-soundboard-sound') {
      state.soundSends.push({ url: req.url(), headers: req.headers(), body: req.postDataJSON() });
      if (state.soundForbidden) return forbidden();
      return empty();
    }
    if (parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'soundboard-sounds' && parts[6] === SOUND) {
      if (req.method() === 'GET') {
        state.soundGets.push({ url: req.url(), headers: req.headers() });
        if (state.soundForbidden) return forbidden();
        return json(SOUND_OBJ());
      }
      if (req.method() === 'PATCH') {
        const body = req.postDataJSON();
        state.soundPatches.push({ url: req.url(), headers: req.headers(), body });
        if (state.soundForbidden) return forbidden();
        return json({
          sound_id: SOUND,
          guild_id: GUILD,
          name: body.name || 'Air horn',
          volume: body.volume === undefined ? 0.5 : body.volume,
          emoji_id: body.emoji_id === undefined ? null : body.emoji_id,
          emoji_name: body.emoji_name === undefined ? '📢' : body.emoji_name,
          available: true,
        });
      }
    }

    // Voice regions and voice states.
    if (req.method() === 'GET' && parts[3] === 'voice' && parts[4] === 'regions') {
      state.regionReads.push({ url: req.url(), headers: req.headers() });
      if (state.voiceForbidden) return forbidden();
      return json([{ id: 'rotterdam', name: 'Rotterdam', optimal: true }, { id: 'custom', name: 'Custom', custom: true }]);
    }
    if (parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'voice-states') {
      if (req.method() === 'GET') {
        state.voiceStateGets.push({ url: req.url(), headers: req.headers() });
        if (state.voiceForbidden) return forbidden();
        return json(VOICE_STATE_OBJ());
      }
      if (req.method() === 'PATCH') {
        state.voiceStatePatches.push({ url: req.url(), headers: req.headers(), body: req.postDataJSON() });
        if (state.voiceForbidden) return forbidden();
        return empty();
      }
    }

    // Server invites and invite target users.
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'invites') {
      state.guildInviteReads.push({ url: req.url(), headers: req.headers() });
      if (state.inviteForbidden) return forbidden();
      return json([
        { code: 'abc123', uses: 2, max_uses: 10, max_age: 86400, temporary: false, channel: { id: A, name: 'general' }, inviter: { id: USER, username: 'ana', global_name: 'Ana' } },
        { code: 'xyz789', uses: 0, max_uses: 0, max_age: 0, temporary: true },
      ]);
    }
    if (req.method() === 'DELETE' && parts[3] === 'invites' && parts[4] === 'abc123' && parts.length === 5) {
      state.inviteDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.inviteForbidden) return forbidden();
      return empty();
    }
    if (parts[3] === 'invites' && parts[4] === 'abc123' && parts[5] === 'target-users') {
      if (req.method() === 'GET' && parts.length === 6) {
        state.targetReads.push({ url: req.url(), headers: req.headers() });
        if (state.targetForbidden) return forbidden();
        return text('user_id\n' + USER + '\n' + USER2 + '\n');
      }
      if (req.method() === 'PUT' && parts.length === 7) {
        state.targetPuts.push({ url: req.url(), headers: req.headers() });
        if (state.targetForbidden) return forbidden();
        return empty();
      }
      if (req.method() === 'DELETE' && parts.length === 7) {
        state.targetDeletes.push({ url: req.url(), headers: req.headers() });
        if (state.targetForbidden) return forbidden();
        return empty();
      }
      if (req.method() === 'POST' && parts[6] === 'bulk-add') {
        state.bulkAdds.push({ url: req.url(), headers: req.headers(), body: req.postDataJSON() });
        if (state.targetForbidden) return forbidden();
        return empty();
      }
      if (req.method() === 'POST' && parts[6] === 'bulk-delete') {
        state.bulkDeletes.push({ url: req.url(), headers: req.headers(), body: req.postDataJSON() });
        if (state.targetForbidden) return forbidden();
        return empty();
      }
      if (req.method() === 'GET' && parts[6] === 'job-status') {
        state.jobReads.push({ url: req.url(), headers: req.headers() });
        if (state.targetForbidden) return forbidden();
        return json({ status: 1, total_users: 10, processed_users: 4, created_at: '2026-12-23T00:00:00+00:00', completed_at: null, error_message: null });
      }
    }

    // Server webhooks.
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'webhooks') {
      state.guildWebhookReads.push({ url: req.url(), headers: req.headers() });
      if (state.webhookForbidden) return forbidden();
      return json([
        { id: SOUND, type: 1, name: 'Announce', channel_id: A, guild_id: GUILD, token: 'secret-token' },
        { id: '523456789012345678', type: 2, name: 'Follower', channel_id: A, guild_id: GUILD },
      ]);
    }

    return json({ id: A, name: 'general', type: 0, guild_id: GUILD });
  });
  await page.route('https://discord.com/api/guilds/**', (route) => route.fulfill({ status: 404, body: '' }));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const waitNotice = async (want, timeout = 8000) => {
    try {
      await page.waitForFunction((value) => {
        const el = document.querySelector('#discord-spammer-host #notice');
        return el && el.textContent.includes(value);
      }, want, { timeout });
    } catch (error) {
      const current = await host.locator('#notice').innerText().catch(() => '');
      throw new Error('notice not found: ' + want + ' · current: ' + current);
    }
  };
  const setValue = (selector, value) => page.evaluate(([sel, val]) => {
    const el = document.querySelector('#discord-spammer-host ' + sel);
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [selector, value]);
  const setSwitch = async (id, on) => {
    const box = host.locator('#' + id);
    if ((await box.isChecked()) !== on) await host.locator('label.switch:has(#' + id + ')').click();
  };
  const ensureAdvanced = async () => {
    const mode = await host.locator('.shell').getAttribute('data-ui-mode');
    if (mode !== 'advanced') await host.locator('#uiModeToggle').click();
  };
  const openFold = async (id) => {
    const box = host.locator('#' + id);
    if (!(await box.evaluate((node) => node.open))) await box.locator('summary').click();
  };
  return { page, context, errors, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold };
}

async function tokenSetup(t) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await host.locator('[data-tab="compose"]').click();
  await host.locator('[data-api-mode="token"]').click();
  await setValue('#apiChannel', A);
  await setValue('#apiExtra', '');
  await setValue('#apiToken', TOKEN);
  await host.locator('[data-act="checkToken"]').click();
  await t.waitNotice('Token belongs to @ezur.');
  await host.locator('[data-act="checkChannel"]').click();
  await t.waitNotice('Channel checked: #general.');
  await host.locator('[data-tab="timing"]').click();
  await host.locator('[data-pace="rage"]').click();
  await setSwitch('typing', false);
  await setSwitch('dryRun', false);
  await setSwitch('crosspost', false);
  await setSwitch('pinMessage', false);
  await setSwitch('noPings', false);
  await setValue('#reactWith', '');
  await setValue('#replyTo', '');
  await setValue('#deleteAfter', '0');
  await setValue('#repeat', '1');
  await host.locator('[data-tab="compose"]').click();
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const state = {
    pollReads: [], pollExpires: [], soundSends: [], soundGets: [], soundPatches: [],
    regionReads: [], voiceStateGets: [], voiceStatePatches: [],
    guildInviteReads: [], inviteDeletes: [], targetReads: [], targetPuts: [], targetDeletes: [],
    bulkAdds: [], bulkDeletes: [], jobReads: [], guildWebhookReads: [],
    pollForbidden: false, soundForbidden: false, voiceForbidden: false, inviteForbidden: false, targetForbidden: false, webhookForbidden: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, openFold } = t;
    const copied = () => page.evaluate(() => window.__copied);
    await tokenSetup(t);

    // A) Polls.
    await openFold('pollsBox');
    assert.match(await text('#pollsHint'), /optional · read voters or end a poll/);
    const pollBefore = state.pollReads.length;
    await host.locator('[data-act="loadPollVoters"]').click();
    await waitNotice('Message ID must be 15 to 22 digits.');
    await setValue('#pollMessageId', MESSAGE);
    await setValue('#pollAnswerId', '11');
    await host.locator('[data-act="loadPollVoters"]').click();
    await waitNotice('Answer ID must be 1 to 10.');
    await setValue('#pollAnswerId', '1');
    await setValue('#pollVoterLimit', '101');
    await host.locator('[data-act="loadPollVoters"]').click();
    await waitNotice('Limit must be 1 to 100.');
    await setValue('#pollVoterLimit', '25');
    await setValue('#pollVoterAfter', 'bad');
    await host.locator('[data-act="loadPollVoters"]').click();
    await waitNotice('After user ID must be 15 to 22 digits.');
    await setValue('#pollVoterAfter', '');
    await host.locator('[data-act="loadPollVoters"]').click();
    await waitUntil(() => state.pollReads.length > pollBefore, 8000, 'poll voters');
    assert.equal(state.pollReads[state.pollReads.length - 1].url, 'https://discord.com/api/v9/channels/' + A + '/polls/' + MESSAGE + '/answers/1?limit=25');
    assert.equal(state.pollReads[state.pollReads.length - 1].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 voters for answer 1.');
    assert.match(await text('#pollVoterList'), /Ana \(@ana\)/);
    assert.match(await text('#pollVoterList'), /@botto/);
    assert.match(await text('#pollVoterList'), /bot/);
    await host.locator('#pollVoterList [data-act="copyPollVoterId"]').first().click();
    await waitNotice('User ID copied.');
    assert.equal(await copied(), USER);
    await setValue('#pollVoterAfter', USER);
    const pollBefore2 = state.pollReads.length;
    await host.locator('[data-act="loadPollVoters"]').click();
    await waitUntil(() => state.pollReads.length > pollBefore2, 8000, 'poll voters after');
    assert.equal(state.pollReads[state.pollReads.length - 1].url, 'https://discord.com/api/v9/channels/' + A + '/polls/' + MESSAGE + '/answers/1?limit=25&after=' + USER);
    await setValue('#pollVoterAfter', '');
    await host.locator('[data-act="endPoll"]').click();
    await waitNotice('Press end poll again to close the poll on message ' + MESSAGE + '.');
    assert.equal(state.pollExpires.length, 0);
    assert.equal(await host.locator('[data-act="endPoll"]').innerText(), 'sure?');
    await host.locator('[data-act="endPoll"]').click();
    await waitUntil(() => state.pollExpires.length === 1, 8000, 'end poll');
    assert.equal(state.pollExpires[0].url, 'https://discord.com/api/v9/channels/' + A + '/polls/' + MESSAGE + '/expire');
    assert.equal(state.pollExpires[0].headers.authorization, TOKEN);
    await waitNotice('Poll ended on message ' + MESSAGE + '.');
    const pollResult = await text('#pollResultList');
    assert.match(pollResult, /Best map\?/);
    assert.match(pollResult, /message 323456789012345678 · ended/);
    assert.match(pollResult, /1\. 🔥 Dust · 4 votes · my vote/);
    assert.match(pollResult, /2\. Mirage · 1 vote/);
    state.pollForbidden = true;
    await host.locator('[data-act="loadPollVoters"]').click();
    await waitNotice('No permission to read poll voters.');
    await host.locator('[data-act="endPoll"]').click();
    await waitNotice('Press end poll again to close the poll on message ' + MESSAGE + '.');
    await host.locator('[data-act="endPoll"]').click();
    await waitNotice('No permission to end that poll.');
    state.pollForbidden = false;
    console.log('A) polls ok');

    // B) Soundboard send and edit.
    await openFold('soundboardBox');
    await setValue('#soundSendChannel', VOICE_CHANNEL);
    await setValue('#soundSendId', 'bad');
    await host.locator('[data-act="sendSound"]').click();
    await waitNotice('Sound ID must be 15 to 22 digits.');
    await setValue('#soundSendId', SOUND);
    await setValue('#soundSendGuild', 'bad');
    await host.locator('[data-act="sendSound"]').click();
    await waitNotice('Source server ID must be 15 to 22 digits.');
    await setValue('#soundSendGuild', '');
    await host.locator('[data-act="sendSound"]').click();
    await waitUntil(() => state.soundSends.length === 1, 8000, 'send sound');
    assert.equal(state.soundSends[0].url, 'https://discord.com/api/v9/channels/' + VOICE_CHANNEL + '/send-soundboard-sound');
    assert.deepEqual(state.soundSends[0].body, { sound_id: SOUND });
    await waitNotice('Sound ' + SOUND + ' sent to channel ' + VOICE_CHANNEL + '.');
    await setValue('#soundSendChannel', '');
    await setValue('#soundSendGuild', GUILD);
    await host.locator('[data-act="sendSound"]').click();
    await waitUntil(() => state.soundSends.length === 2, 8000, 'send sound 2');
    assert.equal(state.soundSends[1].url, 'https://discord.com/api/v9/channels/' + A + '/send-soundboard-sound');
    assert.deepEqual(state.soundSends[1].body, { sound_id: SOUND, source_guild_id: GUILD });
    state.soundForbidden = true;
    await host.locator('[data-act="sendSound"]').click();
    await waitNotice('No permission to send that sound.');
    state.soundForbidden = false;
    await setValue('#soundEditId', 'bad');
    await host.locator('[data-act="loadSound"]').click();
    await waitNotice('Sound ID must be 15 to 22 digits.');
    await setValue('#soundEditId', SOUND);
    await host.locator('[data-act="loadSound"]').click();
    await waitUntil(() => state.soundGets.length === 1, 8000, 'load sound');
    assert.equal(state.soundGets[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/soundboard-sounds/' + SOUND);
    await waitNotice('Loaded sound "Air horn".');
    assert.equal(await host.locator('#soundEditName').inputValue(), 'Air horn');
    assert.equal(await host.locator('#soundEditVolume').inputValue(), '0.5');
    assert.equal(await host.locator('#soundEditEmoji').inputValue(), '📢');
    await host.locator('[data-act="saveSound"]').click();
    await waitNotice('Nothing changed.');
    assert.equal(state.soundPatches.length, 0);
    await setValue('#soundEditVolume', '2');
    await host.locator('[data-act="saveSound"]').click();
    await waitNotice('Volume must be 0 to 1.');
    await setValue('#soundEditVolume', '0.25');
    await setValue('#soundEditName', 'New horn');
    await setValue('#soundEditEmoji', 'none');
    await setValue('#soundEditReason', 'Fix the name');
    await host.locator('[data-act="saveSound"]').click();
    await waitUntil(() => state.soundPatches.length === 1, 8000, 'save sound');
    assert.equal(state.soundPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/soundboard-sounds/' + SOUND);
    assert.equal(state.soundPatches[0].headers['x-audit-log-reason'], 'Fix%20the%20name');
    assert.deepEqual(state.soundPatches[0].body, { name: 'New horn', volume: 0.25, emoji_id: null, emoji_name: null });
    await waitNotice('Saved sound "New horn".');
    assert.equal(await host.locator('#soundEditName').inputValue(), 'New horn');
    assert.equal(await host.locator('#soundEditVolume').inputValue(), '0.25');
    assert.equal(await host.locator('#soundEditEmoji').inputValue(), '');
    assert.equal(await host.locator('#soundEditReason').inputValue(), '');
    state.soundForbidden = true;
    await host.locator('[data-act="loadSound"]').click();
    await waitNotice('No permission to read that sound.');
    await setValue('#soundEditName', 'Other horn');
    await host.locator('[data-act="saveSound"]').click();
    await waitNotice('No permission to edit that sound.');
    state.soundForbidden = false;
    console.log('B) soundboard send and edit ok');

    // C) Voice.
    await openFold('voiceBox');
    await host.locator('[data-act="loadAllRegions"]').click();
    await waitUntil(() => state.regionReads.length === 1, 8000, 'all regions');
    assert.equal(state.regionReads[0].url, 'https://discord.com/api/v9/voice/regions');
    await waitNotice('Loaded 2 voice regions.');
    assert.match(await text('#regionList'), /Rotterdam/);
    assert.match(await text('#regionList'), /Custom/);
    await setValue('#voiceStateUser', 'bad');
    await host.locator('[data-act="loadVoiceState"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    await setValue('#voiceStateUser', '');
    await host.locator('[data-act="loadVoiceState"]').click();
    await waitUntil(() => state.voiceStateGets.length === 1, 8000, 'voice state');
    assert.equal(state.voiceStateGets[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/voice-states/@me');
    await waitNotice('Loaded voice state for Ana.');
    const stateText = await text('#voiceStateList');
    assert.match(stateText, /Ana \(300234059000000001\)/);
    assert.match(stateText, /channel 777777777777777777 · suppressed · wants to speak/);
    assert.match(stateText, /server mute · self mute · streaming · asked at 2026-12-23T00:00:00\+00:00/);
    await host.locator('#voiceStateList [data-act="copyVoiceStateUser"]').click();
    await waitNotice('User ID copied.');
    assert.equal(await copied(), USER);
    await host.locator('[data-act="suppressVoice"]').click();
    await waitUntil(() => state.voiceStatePatches.length === 1, 8000, 'suppress');
    assert.equal(state.voiceStatePatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/voice-states/@me');
    assert.deepEqual(state.voiceStatePatches[0].body, { suppress: true });
    await waitNotice('Suppress done for me.');
    await host.locator('[data-act="unsuppressVoice"]').click();
    await waitUntil(() => state.voiceStatePatches.length === 2, 8000, 'unsuppress');
    assert.deepEqual(state.voiceStatePatches[1].body, { suppress: false });
    await waitNotice('Unsuppress done for me.');
    await setValue('#voiceStateChannel', 'bad');
    await host.locator('[data-act="suppressVoice"]').click();
    await waitNotice('Channel ID must be 15 to 22 digits.');
    await setValue('#voiceStateChannel', VOICE_CHANNEL);
    await host.locator('[data-act="requestToSpeak"]').click();
    await waitUntil(() => state.voiceStatePatches.length === 3, 8000, 'request to speak');
    assert.equal(state.voiceStatePatches[2].body.channel_id, VOICE_CHANNEL);
    assert.match(state.voiceStatePatches[2].body.request_to_speak_timestamp, /^\d{4}-\d{2}-\d{2}T/);
    await waitNotice('Request to speak done for me.');
    await setValue('#voiceStateChannel', '');
    await host.locator('[data-act="clearSpeakRequest"]').click();
    await waitUntil(() => state.voiceStatePatches.length === 4, 8000, 'clear request');
    assert.deepEqual(state.voiceStatePatches[3].body, { request_to_speak_timestamp: null });
    await waitNotice('Clear request done for me.');
    await setValue('#voiceStateUser', USER);
    await host.locator('[data-act="loadVoiceState"]').click();
    await waitUntil(() => state.voiceStateGets.length === 2, 8000, 'voice state user');
    assert.equal(state.voiceStateGets[1].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/voice-states/' + USER);
    state.voiceForbidden = true;
    await host.locator('[data-act="loadVoiceState"]').click();
    await waitNotice('No permission to read that voice state.');
    await host.locator('[data-act="suppressVoice"]').click();
    await waitNotice('No permission to change that voice state.');
    state.voiceForbidden = false;
    console.log('C) voice ok');

    // D) Invites.
    await openFold('inviteBox');
    await host.locator('[data-act="loadGuildInvites"]').click();
    await waitUntil(() => state.guildInviteReads.length === 1, 8000, 'server invites');
    assert.equal(state.guildInviteReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/invites');
    await waitNotice('Loaded 2 server invites.');
    const inviteText = await text('#guildInviteList');
    assert.match(inviteText, /discord\.gg\/abc123/);
    assert.match(inviteText, /1 day · 2 of 10 uses · by Ana · #general/);
    assert.match(inviteText, /discord\.gg\/xyz789/);
    assert.match(inviteText, /never expires · no use limit · temporary/);
    await host.locator('#guildInviteList [data-act="copyGuildInvite"]').first().click();
    await waitNotice('Invite link copied.');
    assert.equal(await copied(), 'https://discord.gg/abc123');
    await host.locator('#guildInviteList [data-act="revokeGuildInvite"]').first().click();
    await waitNotice('Press revoke again to delete invite abc123.');
    assert.equal(state.inviteDeletes.length, 0);
    assert.equal(await host.locator('#guildInviteList [data-act="revokeGuildInvite"]').first().innerText(), 'sure?');
    await host.locator('#guildInviteList [data-act="revokeGuildInvite"]').first().click();
    await waitUntil(() => state.inviteDeletes.length === 1, 8000, 'revoke invite');
    assert.equal(state.inviteDeletes[0].url, 'https://discord.com/api/v9/invites/abc123');
    await waitNotice('Revoked invite abc123.');
    assert.equal(await host.locator('#guildInviteList .invite-row').count(), 1);
    assert.match(await text('#guildInviteNote'), /1 server invite\./);
    await setValue('#inviteTargetCode', 'bad code!');
    await host.locator('[data-act="loadInviteTargets"]').click();
    await waitNotice('Invite code is not valid.');
    await setValue('#inviteTargetCode', 'discord.gg/abc123');
    await host.locator('[data-act="loadInviteTargets"]').click();
    await waitUntil(() => state.targetReads.length === 1, 8000, 'target users');
    assert.equal(state.targetReads[0].url, 'https://discord.com/api/v9/invites/abc123/target-users');
    await waitNotice('Loaded 2 target users.');
    assert.match(await text('#inviteTargetList'), /user 300234059000000001/);
    assert.match(await text('#inviteTargetList'), /user 300234059000000002/);
    await setValue('#inviteTargetUser', 'bad');
    await host.locator('[data-act="addInviteTarget"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    await setValue('#inviteTargetUser', USER3);
    await host.locator('[data-act="addInviteTarget"]').click();
    await waitUntil(() => state.targetPuts.length === 1, 8000, 'add target');
    assert.equal(state.targetPuts[0].url, 'https://discord.com/api/v9/invites/abc123/target-users/' + USER3);
    await waitNotice('Added user ' + USER3 + ' to invite abc123.');
    assert.match(await text('#inviteTargetList'), /user 300234059000000003/);
    await host.locator('#inviteTargetList [data-act="removeInviteTargetRow"]').last().click();
    await waitUntil(() => state.targetDeletes.length === 1, 8000, 'remove target row');
    assert.equal(state.targetDeletes[0].url, 'https://discord.com/api/v9/invites/abc123/target-users/' + USER3);
    await waitNotice('Removed user ' + USER3 + ' from invite abc123.');
    assert.equal(await host.locator('#inviteTargetList .invite-target-row').count(), 2);
    await setValue('#inviteTargetBulk', '');
    await host.locator('[data-act="bulkAddInviteTargets"]').click();
    await waitNotice('Add user IDs in bulk first.');
    await setValue('#inviteTargetBulk', USER + ', ' + USER2);
    await host.locator('[data-act="bulkAddInviteTargets"]').click();
    await waitUntil(() => state.bulkAdds.length === 1, 8000, 'bulk add');
    assert.equal(state.bulkAdds[0].url, 'https://discord.com/api/v9/invites/abc123/target-users/bulk-add');
    assert.deepEqual(state.bulkAdds[0].body, { user_ids: [USER, USER2] });
    await waitNotice('Bulk add sent for 2 users. Press job status to check.');
    await host.locator('[data-act="bulkRemoveInviteTargets"]').click();
    await waitUntil(() => state.bulkDeletes.length === 1, 8000, 'bulk remove');
    assert.equal(state.bulkDeletes[0].url, 'https://discord.com/api/v9/invites/abc123/target-users/bulk-delete');
    assert.deepEqual(state.bulkDeletes[0].body, { user_ids: [USER, USER2] });
    await waitNotice('Bulk remove sent for 2 users. Press job status to check.');
    await host.locator('[data-act="inviteTargetJob"]').click();
    await waitUntil(() => state.jobReads.length === 1, 8000, 'job status');
    assert.equal(state.jobReads[0].url, 'https://discord.com/api/v9/invites/abc123/target-users/job-status');
    await waitNotice('job processing · 4 of 10 users.');
    state.targetForbidden = true;
    await host.locator('[data-act="loadInviteTargets"]').click();
    await waitNotice('No permission to read invite target users.');
    await host.locator('[data-act="addInviteTarget"]').click();
    await waitNotice('No permission to change invite target users.');
    await host.locator('[data-act="inviteTargetJob"]').click();
    await waitNotice('No permission to read the invite target job.');
    state.targetForbidden = false;
    state.inviteForbidden = true;
    await host.locator('[data-act="loadGuildInvites"]').click();
    await waitNotice('No permission to read server invites.');
    state.inviteForbidden = false;
    console.log('D) invites ok');

    // E) Webhooks.
    await openFold('webhooksBox');
    await host.locator('[data-act="loadGuildWebhooks"]').click();
    await waitUntil(() => state.guildWebhookReads.length === 1, 8000, 'server webhooks');
    assert.equal(state.guildWebhookReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/webhooks');
    await waitNotice('Loaded 2 server webhooks.');
    const webhookText = await text('#guildWebhookList');
    assert.match(webhookText, /Announce/);
    assert.match(webhookText, /ID 423456789012345678 · type 1 · channel 123456789012345678/);
    assert.match(webhookText, /token ready · use fills the webhook URL/);
    assert.match(webhookText, /Follower/);
    assert.match(webhookText, /no token in the reply/);
    assert.equal(await host.locator('#guildWebhookList [data-act="useGuildWebhook"]').nth(1).isDisabled(), true);
    await host.locator('#guildWebhookList [data-act="copyGuildWebhookId"]').first().click();
    await waitNotice('Webhook ID copied.');
    assert.equal(await copied(), SOUND);
    await host.locator('#guildWebhookList [data-act="useGuildWebhook"]').first().click();
    await waitNotice('Webhook "Announce" is the send webhook. Webhook mode is on.');
    assert.equal(await host.locator('#apiWebhook').inputValue(), 'https://discord.com/api/v9/webhooks/' + SOUND + '/secret-token');
    await host.locator('[data-api-mode="token"]').click();
    state.webhookForbidden = true;
    await host.locator('[data-act="loadGuildWebhooks"]').click();
    await waitNotice('No permission to read server webhooks.');
    state.webhookForbidden = false;
    console.log('E) webhooks ok');

    // F) Reload and clear saved.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host2 = page.locator('#discord-spammer-host');
    assert.equal(await host2.locator('#pollMessageId').inputValue(), '');
    assert.equal(await host2.locator('#pollAnswerId').inputValue(), '1');
    assert.equal(await host2.locator('#pollVoterLimit').inputValue(), '25');
    assert.equal(await host2.locator('#soundSendId').inputValue(), '');
    assert.equal(await host2.locator('#soundEditId').inputValue(), '');
    assert.equal(await host2.locator('#voiceStateUser').inputValue(), '');
    assert.equal(await host2.locator('#inviteTargetCode').inputValue(), '');
    assert.equal(await host2.locator('#inviteTargetBulk').inputValue(), '');
    assert.equal(await host2.locator('#pollVoterList').isVisible(), false);
    assert.equal(await host2.locator('#pollResultList').isVisible(), false);
    assert.equal(await host2.locator('#voiceStateList').isVisible(), false);
    assert.equal(await host2.locator('#guildInviteList').isVisible(), false);
    assert.equal(await host2.locator('#inviteTargetList').isVisible(), false);
    assert.equal(await host2.locator('#guildWebhookList').isVisible(), false);
    assert.match(await host2.locator('#pollsNote').textContent(), /Load the voters of one poll answer, or end the poll\./);
    assert.match(await host2.locator('#inviteTargetNote').textContent(), /Load the target users of an invite\./);
    assert.match(await host2.locator('#guildWebhookNote').textContent(), /List every webhook in the server with a saved token\./);
    await tokenSetup({ ...t, host: host2 });
    await host2.locator('[data-act="clearApi"]').click();
    assert.equal(await host2.locator('#pollMessageId').inputValue(), '');
    assert.equal(await host2.locator('#soundEditId').inputValue(), '');
    assert.equal(await host2.locator('#inviteTargetBulk').inputValue(), '');
    assert.match(await host2.locator('#pollsNote').textContent(), /Load the voters of one poll answer, or end the poll\./);
    await openFold('pollsBox');
    await host2.locator('[data-act="loadPollVoters"]').click();
    await waitNotice('Add a token in token mode to load poll voters.');
    await openFold('soundboardBox');
    await host2.locator('[data-act="loadSound"]').click();
    await waitNotice('Add a token in token mode to load a sound.');
    await openFold('voiceBox');
    await host2.locator('[data-act="loadVoiceState"]').click();
    await waitNotice('Add a token in token mode to load a voice state.');
    await openFold('inviteBox');
    await host2.locator('[data-act="loadGuildInvites"]').click();
    await waitNotice('Add a token in token mode to load server invites.');
    await host2.locator('[data-act="loadInviteTargets"]').click();
    await waitNotice('Add a token in token mode to load invite target users.');
    await openFold('webhooksBox');
    await host2.locator('[data-act="loadGuildWebhooks"]').click();
    await waitNotice('Add a token in token mode to load server webhooks.');
    console.log('F) reload and clear saved ok');

    // G) Renders.
    await tokenSetup(t);
    const clickLoad = async (act, counter, label) => {
      const before = counter.length;
      await host.locator('[data-act="' + act + '"]').click();
      await waitUntil(() => counter.length > before, 8000, label);
    };
    await openFold('pollsBox');
    await setValue('#pollMessageId', MESSAGE);
    await clickLoad('loadPollVoters', state.pollReads, 'poll voters for render');
    await host.locator('[data-act="endPoll"]').click();
    await host.locator('[data-act="endPoll"]').click();
    await waitUntil(() => state.pollExpires.length > 0, 8000, 'end poll for render');
    await openFold('soundboardBox');
    await setValue('#soundEditId', SOUND);
    await clickLoad('loadSound', state.soundGets, 'sound for render');
    await setValue('#soundEditName', 'New horn');
    await setValue('#soundEditVolume', '0.25');
    await openFold('inviteBox');
    await setValue('#inviteTargetCode', 'discord.gg/abc123');
    await clickLoad('loadInviteTargets', state.targetReads, 'targets for render');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round138-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round138-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round138-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await openFold('pollsBox');
    await host.locator('#pollsBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round138-polls-1440x900.png') });
    console.log('render: panel-round138-polls-1440x900.png');
    await openFold('soundboardBox');
    await host.locator('#soundboardBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round138-soundboard-1440x900.png') });
    console.log('render: panel-round138-soundboard-1440x900.png');
    await openFold('inviteBox');
    await host.locator('#inviteTargetList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round138-invite-targets-1440x900.png') });
    console.log('render: panel-round138-invite-targets-1440x900.png');
    assert.deepEqual(t.errors, []);
    console.log('round138 ok · polls, soundboard send and edit, voice states, invite targets and server webhooks');
    await browser.close();
  } catch (error) {
    console.error('round138 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
