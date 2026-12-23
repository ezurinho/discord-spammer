'use strict';

// Round 135, real check in headless Chromium (preview.html, mock Discord):
// A) Server: load, card, save, preview, vanity, incidents, errors.
// B) Widget: load, save, json, invite copy, image link, image show, errors.
// C) Onboarding: load, prompts, save with prompts kept, errors.
// D) Integrations: load, copy, delete two-step, errors.
// E) Stage: start, get, update, end two-step, errors.
// F) Voice: regions, copy, set and clear status, errors.
// G) Role edit: load roles, edit button, save role, errors.
// H) Member edit: load member, save member, errors.
// I) Overwrites: load, edit button, save, delete two-step, errors.
// J) Channel move and follow, errors.
// K) Reload and clear saved.
// L) Renders at 1920, 1440 and 390 px plus the server and widget folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const ROLE = '423456789012345678';
const USER = '300234059000000001';
const INTEGRATION = '555555555555555555';
const STAGE = '666666666666666666';
const EVENT = '777777777777777777';
const WEBHOOK = '888888888888888888';
const TOKEN = 'test-token.payload.signature';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64');

const GUILD_OBJ = () => ({
  id: GUILD,
  name: 'Test server',
  description: 'A nice place',
  owner_id: USER,
  verification_level: 2,
  default_message_notifications: 1,
  explicit_content_filter: 1,
  afk_channel_id: A,
  afk_timeout: 900,
  system_channel_id: A,
  rules_channel_id: A,
  public_updates_channel_id: A,
  safety_alerts_channel_id: A,
  premium_progress_bar_enabled: true,
  premium_tier: 2,
  premium_subscription_count: 7,
  features: ['COMMUNITY', 'NEWS'],
  approximate_member_count: 120,
  approximate_presence_count: 30,
  vanity_url_code: 'test',
  incidents_data: { invites_disabled_until: null, dms_disabled_until: null },
});
const PREVIEW = () => ({
  id: GUILD,
  name: 'Test server',
  description: 'A nice place',
  features: ['COMMUNITY'],
  emojis: [{ id: '1' }, { id: '2' }],
  stickers: [{ id: '3' }],
  approximate_member_count: 120,
  approximate_presence_count: 30,
});
const WIDGET_JSON = () => ({
  id: GUILD,
  name: 'Test server',
  instant_invite: 'https://discord.com/invite/abc',
  presence_count: 9,
  channels: [{ id: A, name: 'voice', position: 1 }],
  members: [{ id: '0', username: 'bob', status: 'online' }],
});
const ONBOARDING = () => ({
  guild_id: GUILD,
  enabled: true,
  mode: 1,
  default_channel_ids: [A],
  prompts: [
    {
      id: '900000000000000001',
      type: 0,
      title: 'What do you want?',
      single_select: true,
      required: true,
      in_onboarding: true,
      options: [
        { id: '900000000000000002', title: 'Chat', description: 'Talk', channel_ids: [A], role_ids: [ROLE], emoji_name: '💬', emoji_id: null, emoji_animated: false },
      ],
    },
  ],
});
const INTEGRATIONS = () => [
  {
    id: INTEGRATION,
    name: 'Twitch',
    type: 'twitch',
    enabled: true,
    syncing: true,
    role_id: ROLE,
    expire_behavior: 1,
    expire_grace_period: 7,
    account: { id: 'abc', name: 'streamer' },
    subscriber_count: 12,
    scopes: ['identify'],
  },
];
const STAGE_OBJ = () => ({
  id: STAGE,
  guild_id: GUILD,
  channel_id: A,
  topic: 'Game night',
  privacy_level: 2,
  guild_scheduled_event_id: EVENT,
});
const REGIONS = () => [
  { id: 'us-east', name: 'US East', optimal: true, deprecated: false, custom: false },
  { id: 'old', name: 'Old', optimal: false, deprecated: true, custom: true },
];
const ROLES = () => [
  { id: GUILD, name: '@everyone', color: 0, position: 0, managed: false, mentionable: false },
  { id: ROLE, name: 'Mods', color: 16711680, position: 5, managed: false, mentionable: true },
];
const ROLE_OBJ = () => ({ id: ROLE, name: 'Mods', color: 16711680, hoist: true, mentionable: true, permissions: '1024', position: 5, managed: false });
const MEMBER_OBJ = () => ({
  user: { id: USER, username: 'bob', global_name: 'Bob', bot: false },
  nick: 'Bobby',
  mute: true,
  deaf: false,
  roles: [ROLE],
  joined_at: '2026-12-20T10:00:00.000Z',
});
const CHANNEL_OBJ = () => ({
  id: A,
  name: 'general',
  type: 0,
  guild_id: GUILD,
  permission_overwrites: [
    { id: ROLE, type: 0, allow: '3072', deny: '0' },
    { id: USER, type: 1, allow: '0', deny: '1024' },
  ],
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
    if (url.pathname === '/api/v9/users/@me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false }),
      });
    }
    const parts = url.pathname.split('/');
    const forbidden = (flag) => route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });

    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts.length === 5) {
      state.serverReads.push({ url: req.url(), headers: req.headers() });
      if (state.serverForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(GUILD_OBJ()) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts.length === 5) {
      const body = req.postDataJSON();
      state.serverPatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.serverForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ...GUILD_OBJ(), ...body, description: body.description || '' }) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'preview') {
      state.previewReads.push({ url: req.url(), headers: req.headers() });
      if (state.previewForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(PREVIEW()) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'vanity-url') {
      state.vanityReads.push({ url: req.url(), headers: req.headers() });
      if (state.vanityForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.vanityEmpty ? { code: null, uses: 0 } : { code: 'test', uses: 12 }) });
    }
    if (req.method() === 'PUT' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'incident-actions') {
      const body = req.postDataJSON();
      state.incidentPuts.push({ url: req.url(), headers: req.headers(), body });
      if (state.incidentForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'widget' && parts.length === 6) {
      state.widgetReads.push({ url: req.url(), headers: req.headers() });
      if (state.widgetForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ enabled: true, channel_id: A }) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'widget' && parts.length === 6) {
      const body = req.postDataJSON();
      state.widgetPatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.widgetForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ enabled: body.enabled === true, channel_id: body.channel_id || null }) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'widget.json') {
      state.widgetJsonReads.push({ url: req.url(), headers: req.headers() });
      if (state.widgetJsonForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(WIDGET_JSON()) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'onboarding') {
      state.onboardingReads.push({ url: req.url(), headers: req.headers() });
      if (state.onboardingForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(ONBOARDING()) });
    }
    if (req.method() === 'PUT' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'onboarding') {
      const body = req.postDataJSON();
      state.onboardingPuts.push({ url: req.url(), headers: req.headers(), body });
      if (state.onboardingForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ...ONBOARDING(), ...body }) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'integrations' && parts.length === 6) {
      state.integrationReads.push({ url: req.url(), headers: req.headers() });
      if (state.integrationForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.integrationsEmpty ? [] : INTEGRATIONS()) });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'integrations' && parts[6]) {
      state.integrationDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.integrationForbidden) return forbidden();
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'POST' && parts[3] === 'stage-instances' && parts.length === 4) {
      const body = req.postDataJSON();
      state.stagePosts.push({ url: req.url(), headers: req.headers(), body });
      if (state.stageForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ...STAGE_OBJ(), topic: body.topic, privacy_level: body.privacy_level, guild_scheduled_event_id: body.guild_scheduled_event_id || null }) });
    }
    if (req.method() === 'GET' && parts[3] === 'stage-instances' && parts[4] === A) {
      state.stageReads.push({ url: req.url(), headers: req.headers() });
      if (state.stageForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(STAGE_OBJ()) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'stage-instances' && parts[4] === A) {
      const body = req.postDataJSON();
      state.stagePatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.stageForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ...STAGE_OBJ(), topic: body.topic || STAGE_OBJ().topic, privacy_level: body.privacy_level || 2 }) });
    }
    if (req.method() === 'DELETE' && parts[3] === 'stage-instances' && parts[4] === A) {
      state.stageDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.stageForbidden) return forbidden();
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'regions') {
      state.regionReads.push({ url: req.url(), headers: req.headers() });
      if (state.regionForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(REGIONS()) });
    }
    if (req.method() === 'PUT' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'voice-status') {
      const body = req.postDataJSON();
      state.voiceStatusPuts.push({ url: req.url(), headers: req.headers(), body });
      if (state.voiceStatusForbidden) return forbidden();
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles' && parts.length === 6) {
      state.roleReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(ROLES()) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles' && parts[6] === ROLE) {
      state.roleDetailReads.push({ url: req.url(), headers: req.headers() });
      if (state.roleForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(ROLE_OBJ()) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles' && parts[6] === ROLE) {
      const body = req.postDataJSON();
      state.rolePatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.roleForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ ...ROLE_OBJ(), ...body }) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] === USER) {
      state.memberReads.push({ url: req.url(), headers: req.headers() });
      if (state.memberForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(MEMBER_OBJ()) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] === USER) {
      const body = req.postDataJSON();
      state.memberPatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.memberForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ user: { id: USER }, nick: body.nick === undefined ? 'Bobby' : body.nick, mute: body.mute === true, deaf: body.deaf === true, roles: [ROLE] }) });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      state.channelGets.push({ url: req.url(), headers: req.headers() });
      if (state.overwriteForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.directChannel ? { id: A, name: 'dm', type: 1, recipients: [] } : CHANNEL_OBJ()) });
    }
    if (req.method() === 'PUT' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'permissions' && parts[6] === ROLE) {
      const body = req.postDataJSON();
      state.overwritePuts.push({ url: req.url(), headers: req.headers(), body });
      if (state.overwriteForbidden) return forbidden();
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'DELETE' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'permissions' && parts[6] === ROLE) {
      state.overwriteDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.overwriteForbidden) return forbidden();
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'channels' && parts.length === 6) {
      const body = req.postDataJSON();
      state.channelMoves.push({ url: req.url(), headers: req.headers(), body });
      if (state.moveForbidden) return forbidden();
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'followers') {
      const body = req.postDataJSON();
      state.followPosts.push({ url: req.url(), headers: req.headers(), body });
      if (state.moveForbidden) return forbidden();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ channel_id: A, webhook_id: WEBHOOK }) });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify({ id: A, name: 'general', type: 0, guild_id: GUILD }),
    });
  });
  await page.route('https://discord.com/api/guilds/**', (route) => {
    const url = route.request().url();
    if (url.includes('/widget.png')) {
      return route.fulfill({ status: 200, contentType: 'image/png', body: PNG });
    }
    return route.fulfill({ status: 404, body: '' });
  });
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
    channelGets: [],
    serverReads: [], serverPatches: [], previewReads: [], vanityReads: [], incidentPuts: [],
    widgetReads: [], widgetPatches: [], widgetJsonReads: [],
    onboardingReads: [], onboardingPuts: [],
    integrationReads: [], integrationDeletes: [],
    stageReads: [], stagePosts: [], stagePatches: [], stageDeletes: [],
    regionReads: [], voiceStatusPuts: [],
    roleReads: [], roleDetailReads: [], rolePatches: [],
    memberReads: [], memberPatches: [],
    overwritePuts: [], overwriteDeletes: [],
    channelMoves: [], followPosts: [],
    serverForbidden: false, previewForbidden: false, vanityForbidden: false, incidentForbidden: false,
    vanityEmpty: false, widgetForbidden: false, widgetJsonForbidden: false,
    onboardingForbidden: false, integrationForbidden: false, integrationsEmpty: false,
    stageForbidden: false, regionForbidden: false, voiceStatusForbidden: false,
    roleForbidden: false, memberForbidden: false, overwriteForbidden: false, moveForbidden: false,
    directChannel: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, setSwitch, openFold } = t;
    const copied = () => page.evaluate(() => window.__copied);

    // A) Server.
    await tokenSetup(t);
    await openFold('serverBox');
    assert.match(await text('#serverHint'), /optional · server info and settings/);
    assert.match(await host.locator('#serverNote').textContent(), /Load the server info with a saved token\./);
    await host.locator('[data-act="saveServer"]').click();
    await waitNotice('Load the server first.');
    await host.locator('[data-act="loadServer"]').click();
    await waitUntil(() => state.serverReads.length === 1, 8000, 'server load');
    assert.equal(state.serverReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '?with_counts=true');
    assert.equal(state.serverReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded server "Test server".');
    assert.equal(await host.locator('#serverList .server-row').count(), 4);
    const serverText = await text('#serverList');
    assert.match(serverText, /Test server/);
    assert.match(serverText, /ID 111111111111111111 · owner 300234059000000001/);
    assert.match(serverText, /120 members · 30 online/);
    assert.match(serverText, /verification medium · boost tier 2 · 7 boosts/);
    assert.match(serverText, /features: COMMUNITY, NEWS/);
    assert.match(serverText, /A nice place/);
    assert.equal(await host.locator('#serverName').inputValue(), 'Test server');
    assert.equal(await host.locator('#serverDesc').inputValue(), 'A nice place');
    assert.equal(await host.locator('#serverVerification').inputValue(), '2');
    assert.equal(await host.locator('#serverNotifications').inputValue(), '1');
    assert.equal(await host.locator('#serverFilter').inputValue(), '1');
    assert.equal(await host.locator('#serverAfkTimeout').inputValue(), '900');
    assert.equal(await host.locator('#serverAfkChannel').inputValue(), A);
    assert.equal(await host.locator('#serverBoostBar').isChecked(), true);
    await setValue('#serverName', 'New name');
    assert.equal(await text('#serverHint'), 'saves server · New name');
    await setValue('#serverDesc', 'New text');
    await setValue('#serverVerification', '3');
    await setValue('#serverNotifications', '0');
    await setValue('#serverFilter', '2');
    await setValue('#serverAfkTimeout', '300');
    await setValue('#serverSystemChannel', '');
    await setValue('#serverRulesChannel', 'none');
    await setValue('#serverReason', 'clean up');
    await setSwitch('serverBoostBar', false);
    await host.locator('[data-act="saveServer"]').click();
    await waitUntil(() => state.serverPatches.length === 1, 8000, 'server save');
    assert.equal(state.serverPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD);
    assert.equal(state.serverPatches[0].headers['x-audit-log-reason'], 'clean%20up');
    assert.deepEqual(state.serverPatches[0].body, {
      name: 'New name',
      description: 'New text',
      verification_level: 3,
      default_message_notifications: 0,
      explicit_content_filter: 2,
      afk_timeout: 300,
      afk_channel_id: A,
      system_channel_id: null,
      rules_channel_id: null,
      public_updates_channel_id: A,
      safety_alerts_channel_id: A,
      premium_progress_bar_enabled: false,
    });
    await waitNotice('Saved server "New name".');
    assert.match(await text('#serverList'), /New name/);
    await setValue('#serverName', 'x');
    await host.locator('[data-act="saveServer"]').click();
    await waitNotice('Server name must be 2 to 100 characters.');
    await setValue('#serverName', 'New name');
    await host.locator('[data-act="loadPreview"]').click();
    await waitUntil(() => state.previewReads.length === 1, 8000, 'preview load');
    assert.equal(state.previewReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/preview');
    await waitNotice('Loaded preview for "Test server".');
    const previewText = await text('#serverPreviewList');
    assert.match(previewText, /120 members · 30 online · 2 emojis · 1 stickers/);
    assert.match(previewText, /features: COMMUNITY/);
    await host.locator('[data-act="loadVanity"]').click();
    await waitUntil(() => state.vanityReads.length === 1, 8000, 'vanity load');
    assert.equal(state.vanityReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/vanity-url');
    await waitNotice('Vanity URL: discord.gg/test · 12 uses.');
    assert.equal(await host.locator('#vanityRow').isVisible(), true);
    assert.equal(await text('#vanityCode'), 'discord.gg/test');
    assert.equal(await text('#vanityMeta'), '12 uses');
    await host.locator('[data-act="copyVanity"]').click();
    await waitNotice('Vanity link copied.');
    assert.equal(await copied(), 'https://discord.gg/test');
    await setValue('#incidentInvites', '60');
    await setValue('#incidentDms', '30');
    await host.locator('[data-act="applyIncidents"]').click();
    await waitUntil(() => state.incidentPuts.length === 1, 8000, 'incidents');
    assert.equal(state.incidentPuts[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/incident-actions');
    assert.match(state.incidentPuts[0].body.invites_disabled_until, /^\d{4}-\d{2}-\d{2}T/);
    assert.match(state.incidentPuts[0].body.dms_disabled_until, /^\d{4}-\d{2}-\d{2}T/);
    await waitNotice('invites off until');
    assert.match(await text('#serverList'), /invites off until/);
    await setValue('#incidentInvites', '0');
    await setValue('#incidentDms', '0');
    await host.locator('[data-act="applyIncidents"]').click();
    await waitUntil(() => state.incidentPuts.length === 2, 8000, 'incidents clear');
    assert.equal(state.incidentPuts[1].body.invites_disabled_until, null);
    assert.equal(state.incidentPuts[1].body.dms_disabled_until, null);
    await waitNotice('Incident locks cleared.');
    await setValue('#incidentInvites', '1441');
    await host.locator('[data-act="applyIncidents"]').click();
    await waitNotice('Invites off must be 0 to 1440 minutes.');
    await setValue('#incidentInvites', '0');
    state.serverForbidden = true;
    await host.locator('[data-act="loadServer"]').click();
    await waitNotice('No permission to read that server.');
    state.serverForbidden = false;
    console.log('A) server ok');

    // B) Widget.
    await openFold('widgetBox');
    assert.match(await text('#widgetHint'), /optional · server widget and invite/);
    await host.locator('[data-act="loadWidget"]').click();
    await waitUntil(() => state.widgetReads.length === 1, 8000, 'widget load');
    assert.equal(state.widgetReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/widget');
    await waitNotice('Widget is on · invite channel ' + A + '.');
    assert.equal(await host.locator('#widgetEnabled').isChecked(), true);
    assert.equal(await host.locator('#widgetChannel').inputValue(), A);
    assert.equal(await text('#widgetHint'), 'saves widget · channel ' + A);
    await setSwitch('widgetEnabled', false);
    await host.locator('[data-act="saveWidget"]').click();
    await waitUntil(() => state.widgetPatches.length === 1, 8000, 'widget save');
    assert.deepEqual(state.widgetPatches[0].body, { enabled: false, channel_id: A });
    await waitNotice('Saved widget: off · invite channel ' + A + '.');
    await setValue('#widgetChannel', '');
    await host.locator('[data-act="saveWidget"]').click();
    await waitUntil(() => state.widgetPatches.length === 2, 8000, 'widget clear');
    assert.deepEqual(state.widgetPatches[1].body, { enabled: false, channel_id: null });
    await waitNotice('Saved widget: off.');
    await setValue('#widgetChannel', 'abc');
    await host.locator('[data-act="saveWidget"]').click();
    await waitNotice('Widget channel ID must be 15 to 22 digits.');
    await setValue('#widgetChannel', '');
    await host.locator('[data-act="loadWidgetJson"]').click();
    await waitUntil(() => state.widgetJsonReads.length === 1, 8000, 'widget json');
    assert.equal(state.widgetJsonReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/widget.json');
    assert.equal(state.widgetJsonReads[0].headers.authorization, undefined);
    await waitNotice('Widget: 9 online · 1 voice channel.');
    const widgetText = await text('#widgetList');
    assert.match(widgetText, /Test server/);
    assert.match(widgetText, /9 online · 1 voice channel · 1 member/);
    assert.match(widgetText, /channels: voice/);
    assert.match(widgetText, /online: bob/);
    await host.locator('[data-act="copyWidgetInvite"]').click();
    await waitNotice('Widget invite copied.');
    assert.equal(await copied(), 'https://discord.com/invite/abc');
    await setValue('#widgetStyle', 'banner1');
    await host.locator('[data-act="copyWidgetImage"]').click();
    await waitNotice('Widget image link copied.');
    assert.equal(await copied(), 'https://discord.com/api/guilds/' + GUILD + '/widget.png?style=banner1');
    await host.locator('[data-act="showWidgetImage"]').click();
    await waitUntil(async () => (await host.locator('#widgetImage').getAttribute('src') || '').includes('widget.png?style=banner1'), 8000, 'widget image src');
    assert.equal(await host.locator('#widgetImage').isVisible(), true);
    await waitUntil(async () => (await host.locator('#widgetImageNote').textContent()) === 'Widget image loaded.', 8000, 'widget image load');
    state.widgetJsonForbidden = true;
    await host.locator('[data-act="loadWidgetJson"]').click();
    await waitNotice('Widget is off or the server is not found.');
    state.widgetJsonForbidden = false;
    console.log('B) widget ok');

    // C) Onboarding.
    await openFold('onboardingBox');
    assert.match(await text('#onboardingHint'), /optional · new member onboarding/);
    await host.locator('[data-act="saveOnboarding"]').click();
    await waitNotice('Load onboarding first.');
    await host.locator('[data-act="loadOnboarding"]').click();
    await waitUntil(() => state.onboardingReads.length === 1, 8000, 'onboarding load');
    assert.equal(state.onboardingReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/onboarding');
    await waitNotice('Loaded onboarding: on · advanced · 1 prompt.');
    const onboardingText = await text('#onboardingList');
    assert.match(onboardingText, /onboarding on · advanced/);
    assert.match(onboardingText, /1 default channel · 1 prompt/);
    assert.match(onboardingText, /What do you want\?/);
    assert.match(onboardingText, /multiple choice · required · single pick · 1 option/);
    assert.match(onboardingText, /Chat · roles: 423456789012345678 · channels: 123456789012345678 · emoji: 💬/);
    assert.equal(await host.locator('#onboardingEnabled').isChecked(), true);
    assert.equal(await host.locator('#onboardingMode').inputValue(), '1');
    assert.equal(await host.locator('#onboardingChannels').inputValue(), A);
    assert.equal(await text('#onboardingHint'), 'saves onboarding · on · advanced');
    await setSwitch('onboardingEnabled', false);
    await setValue('#onboardingMode', '0');
    await setValue('#onboardingChannels', A + ', 123456789012345679');
    assert.equal(await text('#onboardingHint'), 'saves onboarding · off · default');
    await host.locator('[data-act="saveOnboarding"]').click();
    await waitUntil(() => state.onboardingPuts.length === 1, 8000, 'onboarding save');
    assert.equal(state.onboardingPuts[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/onboarding');
    assert.equal(state.onboardingPuts[0].body.enabled, false);
    assert.equal(state.onboardingPuts[0].body.mode, 0);
    assert.deepEqual(state.onboardingPuts[0].body.default_channel_ids, [A, '123456789012345679']);
    assert.equal(state.onboardingPuts[0].body.prompts.length, 1);
    assert.equal(state.onboardingPuts[0].body.prompts[0].id, '900000000000000001');
    assert.equal(state.onboardingPuts[0].body.prompts[0].options[0].emoji_name, '💬');
    await waitNotice('Saved onboarding: off · default.');
    assert.match(await text('#onboardingList'), /onboarding off · default/);
    await setValue('#onboardingChannels', 'abc');
    await host.locator('[data-act="saveOnboarding"]').click();
    await waitNotice('Default channel IDs must be 15 to 22 digits.');
    await setValue('#onboardingChannels', A);
    state.onboardingForbidden = true;
    await host.locator('[data-act="loadOnboarding"]').click();
    await waitNotice('No permission to read onboarding.');
    state.onboardingForbidden = false;
    console.log('C) onboarding ok');

    // D) Integrations.
    await openFold('integrationsBox');
    await host.locator('[data-act="loadIntegrations"]').click();
    await waitUntil(() => state.integrationReads.length === 1, 8000, 'integrations load');
    assert.equal(state.integrationReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/integrations');
    await waitNotice('Loaded 1 integration.');
    const integrationText = await text('#integrationList');
    assert.match(integrationText, /Twitch/);
    assert.match(integrationText, /twitch · on · account streamer · syncing · 12 subscribers/);
    assert.match(integrationText, /ID 555555555555555555/);
    await host.locator('#integrationList [data-act="copyIntegrationId"]').click();
    await waitNotice('Integration ID copied.');
    assert.equal(await copied(), INTEGRATION);
    await setValue('#integrationReason', 'bye');
    await host.locator('#integrationList [data-act="deleteIntegration"]').click();
    await waitNotice('Press delete again to remove integration "Twitch".');
    assert.equal(await host.locator('#integrationList [data-act="deleteIntegration"]').textContent(), 'sure?');
    await host.locator('#integrationList [data-act="deleteIntegration"]').click();
    await waitUntil(() => state.integrationDeletes.length === 1, 8000, 'integration delete');
    assert.equal(state.integrationDeletes[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/integrations/' + INTEGRATION);
    assert.equal(state.integrationDeletes[0].headers['x-audit-log-reason'], 'bye');
    await waitNotice('Deleted integration "Twitch".');
    assert.equal(await host.locator('#integrationList').isVisible(), false);
    state.integrationsEmpty = true;
    await host.locator('[data-act="loadIntegrations"]').click();
    await waitNotice('No integrations found.');
    state.integrationsEmpty = false;
    state.integrationForbidden = true;
    await host.locator('[data-act="loadIntegrations"]').click();
    await waitNotice('No permission to read integrations.');
    state.integrationForbidden = false;
    console.log('D) integrations ok');

    // E) Stage.
    await openFold('stageBox');
    await setValue('#stageTopic', 'Game night');
    await setValue('#stageEvent', EVENT);
    await setSwitch('stageNotify', true);
    await setValue('#stageReason', 'start');
    await host.locator('[data-act="startStage"]').click();
    await waitUntil(() => state.stagePosts.length === 1, 8000, 'stage start');
    assert.equal(state.stagePosts[0].url, 'https://discord.com/api/v9/stage-instances');
    assert.equal(state.stagePosts[0].headers['x-audit-log-reason'], 'start');
    assert.deepEqual(state.stagePosts[0].body, { channel_id: A, topic: 'Game night', privacy_level: 2, send_start_notification: true, guild_scheduled_event_id: EVENT });
    await waitNotice('Started stage "Game night".');
    const stageText = await text('#stageList');
    assert.match(stageText, /Game night/);
    assert.match(stageText, /ID 666666666666666666 · channel 123456789012345678 · guild only/);
    assert.match(stageText, /event 777777777777777777/);
    await host.locator('[data-act="getStage"]').click();
    await waitUntil(() => state.stageReads.length === 1, 8000, 'stage get');
    assert.equal(state.stageReads[0].url, 'https://discord.com/api/v9/stage-instances/' + A);
    await waitNotice('Stage: Game night · guild only.');
    await setValue('#stageTopic', 'New topic');
    await setValue('#stagePrivacy', 'public');
    await host.locator('[data-act="updateStage"]').click();
    await waitUntil(() => state.stagePatches.length === 1, 8000, 'stage update');
    assert.deepEqual(state.stagePatches[0].body, { topic: 'New topic', privacy_level: 1 });
    await waitNotice('Updated stage "New topic".');
    assert.match(await text('#stageList'), /public/);
    await host.locator('[data-act="endStage"]').click();
    await waitNotice('Press end stage again to end the stage in channel ' + A + '.');
    assert.equal(await host.locator('[data-act="endStage"]').textContent(), 'sure?');
    await host.locator('[data-act="endStage"]').click();
    await waitUntil(() => state.stageDeletes.length === 1, 8000, 'stage end');
    assert.equal(state.stageDeletes[0].url, 'https://discord.com/api/v9/stage-instances/' + A);
    await waitNotice('Ended stage in channel ' + A + '.');
    assert.equal(await host.locator('#stageList').isVisible(), false);
    await setValue('#stageTopic', '');
    await host.locator('[data-act="startStage"]').click();
    await waitNotice('Add a stage topic.');
    await setValue('#stageTopic', 'Game night');
    await setValue('#stageEvent', 'abc');
    await host.locator('[data-act="startStage"]').click();
    await waitNotice('Event ID must be 15 to 22 digits.');
    await setValue('#stageEvent', '');
    state.stageForbidden = true;
    await host.locator('[data-act="getStage"]').click();
    await waitNotice('No permission to read the stage.');
    state.stageForbidden = false;
    console.log('E) stage ok');

    // F) Voice.
    await openFold('voiceBox');
    await host.locator('[data-act="loadRegions"]').click();
    await waitUntil(() => state.regionReads.length === 1, 8000, 'regions load');
    assert.equal(state.regionReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/regions');
    await waitNotice('Loaded 2 voice regions.');
    const regionText = await text('#regionList');
    assert.match(regionText, /US East/);
    assert.match(regionText, /us-east · best/);
    assert.match(regionText, /Old/);
    assert.match(regionText, /old · deprecated · custom/);
    await host.locator('#regionList [data-act="copyRegionId"]').first().click();
    await waitNotice('Region ID copied.');
    assert.equal(await copied(), 'us-east');
    await setValue('#voiceStatus', 'Playing games');
    await host.locator('[data-act="setVoiceStatus"]').click();
    await waitUntil(() => state.voiceStatusPuts.length === 1, 8000, 'voice status');
    assert.equal(state.voiceStatusPuts[0].url, 'https://discord.com/api/v9/channels/' + A + '/voice-status');
    assert.deepEqual(state.voiceStatusPuts[0].body, { status: 'Playing games' });
    await waitNotice('Voice status set: Playing games.');
    await host.locator('[data-act="clearVoiceStatus"]').click();
    await waitUntil(() => state.voiceStatusPuts.length === 2, 8000, 'voice clear');
    assert.deepEqual(state.voiceStatusPuts[1].body, { status: null });
    await waitNotice('Voice status cleared.');
    await setValue('#voiceStatus', 'x'.repeat(501));
    await host.locator('[data-act="setVoiceStatus"]').click();
    await waitNotice('Voice status must be 500 characters or less.');
    await setValue('#voiceStatus', '');
    state.voiceStatusForbidden = true;
    await host.locator('[data-act="setVoiceStatus"]').click();
    await waitNotice('No permission to set the voice status.');
    state.voiceStatusForbidden = false;
    console.log('F) voice ok');

    // G) Role edit.
    await openFold('rolesBox');
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length === 1, 8000, 'roles load');
    await waitNotice('Loaded 2 roles.');
    assert.equal(await host.locator('#roleList [data-act="editRole"]').count(), 1);
    await host.locator('#roleList [data-act="editRole"]').click();
    await waitUntil(() => state.roleDetailReads.length === 1, 8000, 'role detail');
    assert.equal(state.roleDetailReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles/' + ROLE);
    await waitNotice('Loaded role "Mods". Change fields and save.');
    assert.equal(await host.locator('#roleEditId').inputValue(), ROLE);
    assert.equal(await host.locator('#roleEditName').inputValue(), 'Mods');
    assert.equal(await host.locator('#roleEditColor').inputValue(), '#ff0000');
    assert.equal(await host.locator('#roleEditPerms').inputValue(), '1024');
    assert.equal(await host.locator('#roleEditHoist').isChecked(), true);
    assert.equal(await host.locator('#roleEditMentionable').isChecked(), true);
    await setValue('#roleEditName', 'Helpers');
    await setValue('#roleEditColor', '#00ff00');
    await setValue('#roleEditPerms', 'view_channel, send_messages');
    await setSwitch('roleEditHoist', false);
    await host.locator('[data-act="saveRole"]').click();
    await waitUntil(() => state.rolePatches.length === 1, 8000, 'role save');
    assert.equal(state.rolePatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles/' + ROLE);
    assert.deepEqual(state.rolePatches[0].body, { name: 'Helpers', color: 65280, hoist: false, mentionable: true, permissions: '3072' });
    await waitNotice('Saved role "Helpers".');
    assert.match(await text('#roleList'), /@Helpers/);
    await setValue('#roleEditPerms', 'bogus');
    await host.locator('[data-act="saveRole"]').click();
    await waitNotice('Unknown permission: bogus.');
    await setValue('#roleEditPerms', '3072');
    await setValue('#roleEditId', '123456789012345679');
    await host.locator('[data-act="saveRole"]').click();
    await waitNotice('Load the role first.');
    await setValue('#roleEditId', ROLE);
    state.roleForbidden = true;
    await host.locator('[data-act="loadRole"]').click();
    await waitNotice('No permission to read that role.');
    state.roleForbidden = false;
    console.log('G) role edit ok');

    // H) Member edit.
    await openFold('modBox');
    await setValue('#memberEditUser', USER);
    await host.locator('[data-act="loadMemberEdit"]').click();
    await waitUntil(() => state.memberReads.length === 1, 8000, 'member load');
    assert.equal(state.memberReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/' + USER);
    await waitNotice('Loaded member "Bobby". Change fields and save.');
    assert.equal(await host.locator('#memberEditNick').inputValue(), 'Bobby');
    assert.equal(await host.locator('#memberEditMute').isChecked(), true);
    assert.equal(await host.locator('#memberEditDeaf').isChecked(), false);
    await setValue('#memberEditNick', 'New nick');
    await setSwitch('memberEditMute', false);
    await setSwitch('memberEditDeaf', true);
    await setValue('#memberEditChannel', A);
    await setValue('#memberEditReason', 'move');
    await host.locator('[data-act="saveMemberEdit"]').click();
    await waitUntil(() => state.memberPatches.length === 1, 8000, 'member save');
    assert.equal(state.memberPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/' + USER);
    assert.equal(state.memberPatches[0].headers['x-audit-log-reason'], 'move');
    assert.deepEqual(state.memberPatches[0].body, { nick: 'New nick', mute: false, deaf: true, channel_id: A });
    await waitNotice('Saved member "Bobby".');
    await setValue('#memberEditNick', '');
    await setValue('#memberEditChannel', 'none');
    await host.locator('[data-act="saveMemberEdit"]').click();
    await waitUntil(() => state.memberPatches.length === 2, 8000, 'member clear');
    assert.deepEqual(state.memberPatches[1].body, { nick: null, mute: false, deaf: true, channel_id: null });
    await setValue('#memberEditChannel', 'abc');
    await host.locator('[data-act="saveMemberEdit"]').click();
    await waitNotice('Voice channel ID must be 15 to 22 digits.');
    await setValue('#memberEditChannel', '');
    await setValue('#memberEditUser', '123456789012345679');
    await host.locator('[data-act="saveMemberEdit"]').click();
    await waitNotice('Load the member first.');
    await setValue('#memberEditUser', USER);
    state.memberForbidden = true;
    await host.locator('[data-act="loadMemberEdit"]').click();
    await waitNotice('No permission to read members.');
    state.memberForbidden = false;
    console.log('H) member edit ok');

    // I) Overwrites.
    await openFold('permsBox');
    await host.locator('[data-act="loadOverwrites"]').click();
    await waitUntil(() => state.channelGets.length >= 1, 8000, 'overwrites load');
    await waitNotice('Loaded 2 overwrites.');
    const overwriteText = await text('#overwriteList');
    assert.match(overwriteText, /role 423456789012345678/);
    assert.match(overwriteText, /allow: VIEW_CHANNEL, SEND_MESSAGES · deny: none/);
    assert.match(overwriteText, /member 300234059000000001/);
    assert.match(overwriteText, /allow: none · deny: VIEW_CHANNEL/);
    await host.locator('#overwriteList [data-act="useOverwrite"]').first().click();
    await waitNotice('Loaded overwrite for ' + ROLE + '.');
    assert.equal(await host.locator('#overwriteChannel').inputValue(), A);
    assert.equal(await host.locator('#overwriteTarget').inputValue(), ROLE);
    assert.equal(await host.locator('#overwriteType').inputValue(), 'role');
    assert.equal(await host.locator('#overwriteAllow').inputValue(), 'VIEW_CHANNEL, SEND_MESSAGES');
    assert.equal(await host.locator('#overwriteDeny').inputValue(), '0');
    await setValue('#overwriteAllow', 'view_channel, send_messages');
    await setValue('#overwriteDeny', 'attach_files');
    await setValue('#overwriteReason', 'lock');
    await host.locator('[data-act="saveOverwrite"]').click();
    await waitUntil(() => state.overwritePuts.length === 1, 8000, 'overwrite save');
    assert.equal(state.overwritePuts[0].url, 'https://discord.com/api/v9/channels/' + A + '/permissions/' + ROLE);
    assert.equal(state.overwritePuts[0].headers['x-audit-log-reason'], 'lock');
    assert.deepEqual(state.overwritePuts[0].body, { allow: '3072', deny: '32768', type: 0 });
    await waitNotice('Saved role overwrite for ' + ROLE + '.');
    assert.match(await text('#overwriteList'), /deny: ATTACH_FILES/);
    await setValue('#overwriteAllow', 'bogus');
    await host.locator('[data-act="saveOverwrite"]').click();
    await waitNotice('Unknown permission: bogus.');
    await setValue('#overwriteAllow', '3072');
    await host.locator('[data-act="deleteOverwrite"]').click();
    await waitNotice('Press delete overwrite again to remove the overwrite for ' + ROLE + '.');
    assert.equal(await host.locator('[data-act="deleteOverwrite"]').textContent(), 'sure?');
    await host.locator('[data-act="deleteOverwrite"]').click();
    await waitUntil(() => state.overwriteDeletes.length === 1, 8000, 'overwrite delete');
    assert.equal(state.overwriteDeletes[0].url, 'https://discord.com/api/v9/channels/' + A + '/permissions/' + ROLE);
    await waitNotice('Deleted overwrite for ' + ROLE + '.');
    assert.doesNotMatch(await text('#overwriteList'), /role 423456789012345678/);
    state.overwriteForbidden = true;
    await host.locator('[data-act="loadOverwrites"]').click();
    await waitNotice('No permission to read that channel.');
    state.overwriteForbidden = false;
    console.log('I) overwrites ok');

    // J) Channel move and follow.
    await openFold('channelEditBox');
    await setValue('#channelMovePosition', '3');
    await setValue('#channelMoveParent', '123456789012345679');
    await setSwitch('channelMoveLock', true);
    await host.locator('[data-act="moveChannel"]').click();
    await waitUntil(() => state.channelMoves.length === 1, 8000, 'channel move');
    assert.equal(state.channelMoves[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/channels');
    assert.deepEqual(state.channelMoves[0].body, [{ id: A, position: 3, parent_id: '123456789012345679', lock_permissions: true }]);
    await waitNotice('Moved channel: position 3 · category 123456789012345679.');
    await setValue('#channelMovePosition', '');
    await setValue('#channelMoveParent', 'none');
    await host.locator('[data-act="moveChannel"]').click();
    await waitUntil(() => state.channelMoves.length === 2, 8000, 'channel move clear');
    assert.deepEqual(state.channelMoves[1].body, [{ id: A, parent_id: null }]);
    await waitNotice('Moved channel: no category.');
    await setValue('#channelMoveParent', '');
    await host.locator('[data-act="moveChannel"]').click();
    await waitNotice('Add a position or category first.');
    await setValue('#channelMovePosition', '1001');
    await host.locator('[data-act="moveChannel"]').click();
    await waitNotice('Position must be 0 to 1000.');
    await setValue('#channelMovePosition', '');
    await setValue('#channelFollowTarget', '123456789012345679');
    await host.locator('[data-act="followChannel"]').click();
    await waitUntil(() => state.followPosts.length === 1, 8000, 'follow channel');
    assert.equal(state.followPosts[0].url, 'https://discord.com/api/v9/channels/' + A + '/followers');
    assert.deepEqual(state.followPosts[0].body, { webhook_channel_id: '123456789012345679' });
    await waitNotice('Following channel ' + A + ' to 123456789012345679 · webhook ' + WEBHOOK + '.');
    await setValue('#channelFollowTarget', 'abc');
    await host.locator('[data-act="followChannel"]').click();
    await waitNotice('Target channel ID must be 15 to 22 digits.');
    await setValue('#channelFollowTarget', '');
    state.moveForbidden = true;
    await host.locator('[data-act="followChannel"]').click();
    await waitNotice('Target channel ID must be 15 to 22 digits.');
    await setValue('#channelFollowTarget', '123456789012345679');
    await host.locator('[data-act="followChannel"]').click();
    await waitNotice('No permission to follow that channel.');
    state.moveForbidden = false;
    console.log('J) channel move and follow ok');

    // K) Reload and clear saved.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host2 = page.locator('#discord-spammer-host');
    assert.equal(await host2.locator('#serverName').inputValue(), '');
    assert.equal(await host2.locator('#widgetChannel').inputValue(), '');
    assert.equal(await host2.locator('#stageTopic').inputValue(), '');
    assert.equal(await host2.locator('#roleEditName').inputValue(), '');
    assert.equal(await host2.locator('#overwriteTarget').inputValue(), '');
    assert.equal(await host2.locator('#serverList').isVisible(), false);
    assert.equal(await host2.locator('#widgetList').isVisible(), false);
    assert.equal(await host2.locator('#onboardingList').isVisible(), false);
    assert.equal(await host2.locator('#integrationList').isVisible(), false);
    assert.equal(await host2.locator('#stageList').isVisible(), false);
    assert.equal(await host2.locator('#regionList').isVisible(), false);
    assert.equal(await host2.locator('#overwriteList').isVisible(), false);
    assert.match(await host2.locator('#serverNote').textContent(), /Load the server info with a saved token\./);
    assert.match(await host2.locator('#widgetNote').textContent(), /Load the widget settings with a saved token\./);
    assert.match(await host2.locator('#onboardingNote').textContent(), /Load the server onboarding with a saved token\./);
    assert.match(await host2.locator('#integrationsNote').textContent(), /Load the server integrations with a saved token\./);
    assert.match(await host2.locator('#stageNote').textContent(), /Load the stage or start one with a saved token\./);
    assert.match(await host2.locator('#voiceNote').textContent(), /Load the server voice regions with a saved token\./);
    assert.match(await host2.locator('#roleEditNote').textContent(), /Press edit on a role or load one by ID\./);
    assert.match(await host2.locator('#memberEditNote').textContent(), /Load a member first, then save\./);
    assert.match(await host2.locator('#overwriteNote').textContent(), /Load the channel overwrites with a saved token\./);
    await tokenSetup({ ...t, host: host2 });
    await host2.locator('[data-act="clearApi"]').click();
    assert.equal(await host2.locator('#serverName').inputValue(), '');
    assert.equal(await host2.locator('#widgetChannel').inputValue(), '');
    assert.equal(await host2.locator('#stageTopic').inputValue(), '');
    assert.equal(await host2.locator('#roleEditName').inputValue(), '');
    assert.equal(await host2.locator('#overwriteTarget').inputValue(), '');
    assert.match(await host2.locator('#serverNote').textContent(), /Load the server info with a saved token\./);
    await openFold('serverBox');
    await host2.locator('[data-act="loadServer"]').click();
    await waitNotice('Add a token in token mode to load the server info.');
    await openFold('widgetBox');
    await host2.locator('[data-act="loadWidget"]').click();
    await waitNotice('Add a token in token mode to load the widget.');
    await openFold('onboardingBox');
    await host2.locator('[data-act="loadOnboarding"]').click();
    await waitNotice('Add a token in token mode to load onboarding.');
    await openFold('integrationsBox');
    await host2.locator('[data-act="loadIntegrations"]').click();
    await waitNotice('Add a token in token mode to load integrations.');
    await openFold('stageBox');
    await host2.locator('[data-act="getStage"]').click();
    await waitNotice('Add a token in token mode to get the stage.');
    await openFold('voiceBox');
    await host2.locator('[data-act="loadRegions"]').click();
    await waitNotice('Add a token in token mode to load voice regions.');
    await openFold('rolesBox');
    await host2.locator('[data-act="loadRole"]').click();
    await waitNotice('Add a token in token mode to load a role.');
    await openFold('modBox');
    await host2.locator('[data-act="loadMemberEdit"]').click();
    await waitNotice('Add a token in token mode to load a member.');
    await openFold('permsBox');
    await host2.locator('[data-act="loadOverwrites"]').click();
    await waitNotice('Add a token in token mode to load channel overwrites.');
    console.log('K) reload and clear saved ok');

    // L) Renders.
    await tokenSetup(t);
    const clickLoad = async (act, counter, label) => {
      const before = counter.length;
      await host.locator('[data-act="' + act + '"]').click();
      await waitUntil(() => counter.length > before, 8000, label);
    };
    await openFold('serverBox');
    await clickLoad('loadServer', state.serverReads, 'server for render');
    await waitNotice('Loaded server "Test server".');
    await clickLoad('loadPreview', state.previewReads, 'preview for render');
    await clickLoad('loadVanity', state.vanityReads, 'vanity for render');
    await openFold('widgetBox');
    await clickLoad('loadWidget', state.widgetReads, 'widget for render');
    await clickLoad('loadWidgetJson', state.widgetJsonReads, 'widget json for render');
    await openFold('onboardingBox');
    await clickLoad('loadOnboarding', state.onboardingReads, 'onboarding for render');
    await openFold('integrationsBox');
    await clickLoad('loadIntegrations', state.integrationReads, 'integrations for render');
    await openFold('stageBox');
    await clickLoad('getStage', state.stageReads, 'stage for render');
    await openFold('voiceBox');
    await clickLoad('loadRegions', state.regionReads, 'regions for render');
    await openFold('rolesBox');
    await clickLoad('loadRoles', state.roleReads, 'roles for render');
    const roleBefore = state.roleDetailReads.length;
    await host.locator('#roleList [data-act="editRole"]').click();
    await waitUntil(() => state.roleDetailReads.length > roleBefore, 8000, 'role detail for render');
    await openFold('permsBox');
    await clickLoad('loadOverwrites', state.channelGets, 'overwrites for render');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round135-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round135-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round135-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await openFold('serverBox');
    await host.locator('#serverBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round135-server-1440x900.png') });
    console.log('render: panel-round135-server-1440x900.png');
    await openFold('widgetBox');
    await host.locator('#widgetBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round135-widget-1440x900.png') });
    console.log('render: panel-round135-widget-1440x900.png');
    assert.deepEqual(t.errors, []);
    console.log('round135 ok · server, widget, onboarding, integrations, stage, voice, role edit, member edit, overwrites and channel move');
    await browser.close();
  } catch (error) {
    console.error('round135 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
