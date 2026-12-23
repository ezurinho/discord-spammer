'use strict';

// Round 139, real check in headless Chromium (preview.html, mock Discord):
// A) Roles: gradient colors, icon, emoji, edit, clear icon, move up and down, errors.
// B) Events: edit row, load event, save changed fields, type change, cover image, errors.
// C) Auto mod: edit row, load rule, save trigger, actions, exempt lists, state, errors.
// D) Webhooks: edit row, load webhook, save name, avatar, channel, clear avatar, errors.
// E) User: my DMs list, copy, use, errors.
// F) Reload and clear saved.
// G) Renders at 1920, 1440 and 390 px plus the roles, events, auto mod, webhooks and my DMs folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const A2 = '123456789012345679';
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const MESSAGE = '323456789012345678';
const ROLE = '323456789012345678';
const ROLE2 = '423456789012345678';
const ROLE3 = '323456789012345679';
const EVENT = '523456789012345678';
const RULE = '623456789012345678';
const WEBHOOK = '723456789012345678';
const GROUP = '823456789012345678';
const TOKEN = 'test-token.payload.signature';
const PNG_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const PNG_BUFFER = Buffer.from(PNG_BASE64, 'base64');
const PNG_URI = 'data:image/png;base64,' + PNG_BASE64;

const CHANNEL_OBJ = () => ({ id: A, name: 'general', type: 0, guild_id: GUILD });
const ROLE_OBJ = () => ({
  id: ROLE,
  name: 'Mods',
  color: 16711680,
  colors: { primary_color: 16711680, secondary_color: 65280, tertiary_color: null },
  hoist: true,
  mentionable: true,
  permissions: '1024',
  position: 5,
  managed: false,
});
const EVENT_OBJ = () => ({
  id: EVENT,
  guild_id: GUILD,
  channel_id: null,
  name: 'Game night',
  description: 'Bring snacks',
  scheduled_start_time: '2026-12-31T18:00:00.000Z',
  scheduled_end_time: '2026-12-31T20:00:00.000Z',
  status: 1,
  entity_type: 3,
  entity_metadata: { location: 'Park' },
  user_count: 5,
  creator_id: USER,
  creator: { id: USER, username: 'ana', global_name: 'Ana' },
  image: 'coverhash',
});
const RULE_OBJ = () => ({
  id: RULE,
  guild_id: GUILD,
  name: 'Block bad words',
  creator_id: USER,
  event_type: 1,
  trigger_type: 1,
  trigger_metadata: { keyword_filter: ['badword', 'scam*'], regex_patterns: ['(b|c)at'], allow_list: ['goodword'] },
  actions: [{ type: 1, metadata: { custom_message: 'Keep it friendly' } }, { type: 2, metadata: { channel_id: A } }],
  enabled: true,
  exempt_roles: [ROLE],
  exempt_channels: [A],
});
const WEBHOOK_OBJ = () => ({ id: WEBHOOK, type: 1, name: 'Announce', channel_id: A, guild_id: GUILD, avatar: 'oldhash' });
const DM_LIST = () => [
  { id: A, type: 1, recipients: [{ id: USER, username: 'ana', global_name: 'Ana' }], last_message_id: MESSAGE },
  { id: GROUP, type: 3, name: 'Squad', recipients: [{ id: USER, username: 'ana' }, { id: USER2, username: 'bob', global_name: 'Bob' }] },
];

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
    const empty = () => route.fulfill({ status: 204, headers: cors, body: '' });

    // Account check.
    if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me' && parts.length === 5) {
      return json({ id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false });
    }

    // My DMs.
    if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me' && parts[5] === 'channels' && parts.length === 6) {
      state.dmReads.push({ url: req.url(), headers: req.headers() });
      if (state.dmForbidden) return forbidden();
      return json(DM_LIST());
    }

    // Channel check and channel read.
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      return json(CHANNEL_OBJ());
    }

    // Roles.
    if (parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles') {
      if (req.method() === 'GET' && parts.length === 6) {
        state.roleReads.push({ url: req.url(), headers: req.headers() });
        if (state.roleForbidden) return forbidden();
        return json(state.rolesList);
      }
      if (req.method() === 'POST' && parts.length === 6) {
        const body = req.postDataJSON();
        state.roleCreates.push({ url: req.url(), headers: req.headers(), body });
        if (state.roleForbidden) return forbidden();
        const role = {
          id: state.roleCreates.length === 1 ? '923456789012345678' : '923456789012345679',
          name: body.name,
          color: body.color || 0,
          colors: body.colors || { primary_color: body.color || 0, secondary_color: null, tertiary_color: null },
          hoist: body.hoist === true,
          icon: body.icon || null,
          unicode_emoji: body.unicode_emoji || null,
          mentionable: body.mentionable === true,
          permissions: '0',
          position: 10 + state.roleCreates.length,
          managed: false,
        };
        state.rolesList.push(role);
        return json(role);
      }
      if (req.method() === 'PATCH' && parts.length === 6) {
        const body = req.postDataJSON();
        state.roleMoves.push({ url: req.url(), headers: req.headers(), body });
        if (state.roleForbidden) return forbidden();
        for (const item of body) {
          const row = state.rolesList.find((role) => role.id === item.id);
          if (row) row.position = item.position;
        }
        return json(state.rolesList);
      }
      if (req.method() === 'GET' && parts.length === 7) {
        state.roleGets.push({ url: req.url(), headers: req.headers() });
        if (state.roleForbidden) return forbidden();
        return json(ROLE_OBJ());
      }
      if (req.method() === 'PATCH' && parts.length === 7) {
        const body = req.postDataJSON();
        state.rolePatches.push({ url: req.url(), headers: req.headers(), body });
        if (state.roleForbidden) return forbidden();
        const merged = { ...ROLE_OBJ(), ...body };
        if (body.colors) merged.colors = body.colors;
        if (body.icon === null) merged.icon = null;
        if (body.unicode_emoji === null) merged.unicode_emoji = null;
        if (body.unicode_emoji) merged.unicode_emoji = body.unicode_emoji;
        if (body.icon) merged.icon = 'newhash';
        const row = state.rolesList.find((role) => role.id === ROLE);
        if (row) Object.assign(row, merged);
        return json(merged);
      }
    }

    // Scheduled events.
    if (parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'scheduled-events') {
      if (req.method() === 'GET' && parts.length === 6) {
        state.eventReads.push({ url: req.url(), headers: req.headers() });
        if (state.eventForbidden) return forbidden();
        return json([EVENT_OBJ()]);
      }
      if (req.method() === 'GET' && parts.length === 7) {
        state.eventGets.push({ url: req.url(), headers: req.headers() });
        if (state.eventForbidden) return forbidden();
        return json(EVENT_OBJ());
      }
      if (req.method() === 'PATCH' && parts.length === 7) {
        const body = req.postDataJSON();
        state.eventPatches.push({ url: req.url(), headers: req.headers(), body });
        if (state.eventForbidden) return forbidden();
        const merged = { ...EVENT_OBJ(), ...body };
        if (body.entity_metadata) merged.entity_metadata = body.entity_metadata;
        if (body.image === null) merged.image = null;
        if (body.image) merged.image = 'newcover';
        return json(merged);
      }
    }

    // Auto mod rules.
    if (parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'auto-moderation' && parts[6] === 'rules') {
      if (req.method() === 'GET' && parts.length === 7) {
        state.autoModReads.push({ url: req.url(), headers: req.headers() });
        if (state.autoModForbidden) return forbidden();
        return json([state.ruleObj]);
      }
      if (req.method() === 'GET' && parts.length === 8) {
        state.autoModGets.push({ url: req.url(), headers: req.headers() });
        if (state.autoModForbidden) return forbidden();
        return json(state.ruleObj);
      }
      if (req.method() === 'PATCH' && parts.length === 8) {
        const body = req.postDataJSON();
        state.autoModPatches.push({ url: req.url(), headers: req.headers(), body });
        if (state.autoModForbidden) return forbidden();
        state.ruleObj = {
          ...state.ruleObj,
          ...body,
          trigger_metadata: body.trigger_metadata || state.ruleObj.trigger_metadata,
          actions: body.actions || state.ruleObj.actions,
        };
        return json(state.ruleObj);
      }
    }

    // Webhooks.
    if (parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'webhooks' && parts.length === 6 && req.method() === 'GET') {
      state.guildWebhookReads.push({ url: req.url(), headers: req.headers() });
      if (state.webhookForbidden) return forbidden();
      return json([state.webhookObj]);
    }
    if (parts[3] === 'webhooks' && parts[4] === WEBHOOK) {
      if (req.method() === 'GET') {
        state.webhookGets.push({ url: req.url(), headers: req.headers() });
        if (state.webhookForbidden) return forbidden();
        return json(state.webhookObj);
      }
      if (req.method() === 'PATCH') {
        const body = req.postDataJSON();
        state.webhookPatches.push({ url: req.url(), headers: req.headers(), body });
        if (state.webhookForbidden) return forbidden();
        state.webhookObj = { ...state.webhookObj, ...body };
        if (body.avatar === null) state.webhookObj.avatar = null;
        if (body.avatar) state.webhookObj.avatar = 'newavatar';
        return json(state.webhookObj);
      }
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
  const waitSaveIdle = async (act) => {
    await page.waitForTimeout(120);
    await page.waitForFunction((name) => {
      const b = document.querySelector('#discord-spammer-host [data-act="' + name + '"]');
      return b && !b.disabled && b.textContent.trim() !== 'Saving...';
    }, act, { timeout: 8000 });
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
  const setFile = (selector, name) => host.locator(selector).setInputFiles({ name, mimeType: 'image/png', buffer: PNG_BUFFER });
  const ensureAdvanced = async () => {
    const mode = await host.locator('.shell').getAttribute('data-ui-mode');
    if (mode !== 'advanced') await host.locator('#uiModeToggle').click();
  };
  const openFold = async (id) => {
    const box = host.locator('#' + id);
    if (!(await box.evaluate((node) => node.open))) await box.locator('summary').click();
  };
  return { page, context, errors, host, text, waitNotice, waitSaveIdle, setValue, setSwitch, setFile, ensureAdvanced, openFold };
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
    roleReads: [], roleGets: [], roleCreates: [], rolePatches: [], roleMoves: [],
    eventReads: [], eventGets: [], eventPatches: [],
    autoModReads: [], autoModGets: [], autoModPatches: [],
    guildWebhookReads: [], webhookGets: [], webhookPatches: [],
    dmReads: [],
    roleForbidden: false, eventForbidden: false, autoModForbidden: false, webhookForbidden: false, dmForbidden: false,
    ruleObj: RULE_OBJ(),
    webhookObj: WEBHOOK_OBJ(),
    rolesList: [
      { id: GUILD, name: '@everyone', color: 0, position: 0, managed: false, mentionable: false },
      ROLE_OBJ(),
      { id: ROLE2, name: 'News', color: 0, colors: { primary_color: 0, secondary_color: null, tertiary_color: null }, icon: 'abc123', position: 2, managed: false, mentionable: false },
      { id: ROLE3, name: 'Fire', color: 0, unicode_emoji: '🔥', position: 1, managed: false, mentionable: false },
    ],
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, waitSaveIdle, setValue, setSwitch, setFile, openFold } = t;
    const copied = () => page.evaluate(() => window.__copied);
    await tokenSetup(t);

    // A) Roles.
    await openFold('rolesBox');
    assert.match(await text('#rolesHint'), /optional · list, edit, move, colors and icons/);
    const roleReadsBefore = state.roleReads.length;
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length > roleReadsBefore, 8000, 'load roles');
    await waitNotice('Loaded 4 roles.');
    const roleText = await text('#roleList');
    assert.match(roleText, /@Mods/);
    assert.match(roleText, /gradient #ff0000 → #00ff00/);
    assert.match(roleText, /@News/);
    assert.match(roleText, /icon/);
    assert.match(roleText, /@Fire/);
    assert.match(roleText, /🔥/);
    assert.equal(await host.locator('#roleList [data-act="moveRoleUp"]').count(), 2);
    assert.equal(await host.locator('#roleList [data-act="moveRoleDown"]').count(), 2);
    await setValue('#roleNewName', 'Sunset');
    await setValue('#roleNewColor', 'red');
    await host.locator('[data-act="createRole"]').click();
    await waitNotice('Color must be a hex color like #ff0000.');
    await setValue('#roleNewColor', '#ff0000,#00ff00,#0000ff');
    await host.locator('[data-act="createRole"]').click();
    await waitNotice('Holographic gradient must be #a9c9ff,#ffbbec,#ffc3a0.');
    await setValue('#roleNewColor', '#ff0000,#00ff00');
    await setValue('#roleNewEmoji', '🔥');
    await setFile('#roleNewIcon', 'icon.png');
    await waitNotice('Role icon ready.');
    assert.match(await text('#roleNewIconNote'), /icon\.png · 1 KB ready\./);
    await host.locator('[data-act="createRole"]').click();
    await waitNotice('Pick a role icon or an emoji, not both.');
    await setValue('#roleNewEmoji', '');
    await host.locator('[data-act="createRole"]').click();
    await waitUntil(() => state.roleCreates.length === 1, 8000, 'create role gradient');
    assert.equal(state.roleCreates[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles');
    assert.deepEqual(state.roleCreates[0].body, {
      name: 'Sunset',
      color: 16711680,
      colors: { primary_color: 16711680, secondary_color: 65280 },
      hoist: false,
      mentionable: false,
      icon: PNG_URI,
    });
    await waitNotice('Created role @Sunset.');
    assert.match(await text('#roleNewIconNote'), /Pick a PNG, JPG or GIF file up to 256 KB/);
    await setValue('#roleNewName', 'Fire');
    await setValue('#roleNewColor', '');
    await setValue('#roleNewEmoji', '🔥');
    await host.locator('[data-act="createRole"]').click();
    await waitUntil(() => state.roleCreates.length === 2, 8000, 'create role emoji');
    assert.deepEqual(state.roleCreates[1].body, { name: 'Fire', hoist: false, mentionable: false, unicode_emoji: '🔥', icon: null });
    await waitNotice('Created role @Fire.');
    await host.locator('#roleList [data-act="editRole"]').first().click();
    await waitUntil(() => state.roleGets.length === 1, 8000, 'load role');
    assert.equal(state.roleGets[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles/' + ROLE);
    await waitNotice('Loaded role "Mods". Change fields and save.');
    assert.equal(await host.locator('#roleEditColor').inputValue(), '#ff0000,#00ff00');
    assert.equal(await host.locator('#roleEditEmoji').inputValue(), '');
    await setValue('#roleEditColor', '#00ff00');
    await host.locator('[data-act="saveRole"]').click();
    await waitUntil(() => state.rolePatches.length === 1, 8000, 'save role color');
    await waitSaveIdle('saveRole');
    assert.equal(state.rolePatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles/' + ROLE);
    assert.deepEqual(state.rolePatches[0].body, {
      name: 'Mods',
      color: 65280,
      colors: { primary_color: 65280, secondary_color: null },
      hoist: true,
      mentionable: true,
      permissions: '1024',
    });
    await waitNotice('Saved role "Mods".');
    await host.locator('[data-act="clearRoleIcon"]').click();
    await waitNotice('Icon will be removed on save.');
    assert.match(await text('#roleEditIconNote'), /Icon will be removed on save\./);
    await host.locator('[data-act="saveRole"]').click();
    await waitUntil(() => state.rolePatches.length === 2, 8000, 'save role clear icon');
    await waitSaveIdle('saveRole');
    await waitNotice('Saved role "Mods".');
    assert.equal(state.rolePatches[1].body.icon, null);
    await setValue('#roleEditEmoji', '🔥');
    await host.locator('[data-act="saveRole"]').click();
    await waitUntil(() => state.rolePatches.length === 3, 8000, 'save role emoji');
    await waitSaveIdle('saveRole');
    await waitNotice('Saved role "Mods".');
    assert.equal(state.rolePatches[2].body.unicode_emoji, '🔥');
    assert.equal(state.rolePatches[2].body.icon, null);
    await setValue('#roleEditEmoji', 'none');
    await host.locator('[data-act="saveRole"]').click();
    await waitUntil(() => state.rolePatches.length === 4, 8000, 'save role clear emoji');
    await waitSaveIdle('saveRole');
    await waitNotice('Saved role "Mods".');
    assert.equal(state.rolePatches[3].body.unicode_emoji, null);
    await setValue('#roleEditColor', 'red');
    await host.locator('[data-act="saveRole"]').click();
    await waitNotice('Color must be a hex color like #ff0000.');
    await setValue('#roleEditColor', '#ff0000,#00ff00');
    await setValue('#roleEditEmoji', '🔥');
    await setFile('#roleEditIcon', 'edit.png');
    await waitNotice('Role icon ready.');
    await host.locator('[data-act="saveRole"]').click();
    await waitNotice('Pick a role icon or an emoji, not both.');
    await setValue('#roleEditEmoji', '');
    await host.locator('[data-act="saveRole"]').click();
    await waitUntil(() => state.rolePatches.length === 5, 8000, 'save role icon');
    await waitSaveIdle('saveRole');
    await waitNotice('Saved role "Mods".');
    assert.equal(state.rolePatches[4].body.icon, PNG_URI);
    assert.equal(state.rolePatches[4].body.unicode_emoji, null);
    await host.locator('#roleList .role-row[data-role-id="' + ROLE3 + '"] [data-act="moveRoleUp"]').click();
    await waitUntil(() => state.roleMoves.length === 1, 8000, 'move role up');
    assert.equal(state.roleMoves[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles');
    assert.deepEqual(state.roleMoves[0].body, [{ id: ROLE3, position: 2 }, { id: ROLE2, position: 1 }]);
    await waitNotice('Moved role @Fire to position 2.');
    await host.locator('#roleList .role-row[data-role-id="' + ROLE + '"] [data-act="moveRoleDown"]').click();
    await waitUntil(() => state.roleMoves.length === 2, 8000, 'move role down');
    assert.deepEqual(state.roleMoves[1].body, [{ id: ROLE, position: 2 }, { id: ROLE3, position: 5 }]);
    await waitNotice('Moved role @Mods to position 2.');
    state.roleForbidden = true;
    await host.locator('[data-act="loadRole"]').click();
    await waitNotice('No permission to read that role.');
    await setValue('#roleEditName', 'Other');
    await host.locator('[data-act="saveRole"]').click();
    await waitNotice('No permission to edit that role.');
    state.roleForbidden = false;
    console.log('A) roles ok');

    // B) Events.
    await openFold('eventsBox');
    const eventReadsBefore = state.eventReads.length;
    await host.locator('[data-act="loadEvents"]').click();
    await waitUntil(() => state.eventReads.length > eventReadsBefore, 8000, 'load events');
    await waitNotice('Loaded 1 event.');
    await host.locator('#eventList [data-act="editEvent"]').first().click();
    await waitNotice('Editing event "Game night". Change fields and save.');
    assert.equal(await host.locator('#eventEditId').inputValue(), EVENT);
    assert.equal(await host.locator('#eventEditName').inputValue(), 'Game night');
    assert.equal(await host.locator('#eventEditDesc').inputValue(), 'Bring snacks');
    assert.equal(await host.locator('#eventEditStart').inputValue(), '2026-12-31T18:00:00.000Z');
    assert.equal(await host.locator('#eventEditEnd').inputValue(), '2026-12-31T20:00:00.000Z');
    assert.equal(await host.locator('#eventEditType').inputValue(), 'external');
    assert.equal(await host.locator('#eventEditLocation').inputValue(), 'Park');
    assert.match(await text('#eventEditImageNote'), /This event has a cover image\./);
    await host.locator('[data-act="saveEvent"]').click();
    await waitNotice('Nothing changed.');
    assert.equal(state.eventPatches.length, 0);
    await setValue('#eventEditName', 'Big game night');
    await setValue('#eventEditReason', 'new plan');
    await host.locator('[data-act="saveEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 1, 8000, 'save event name');
    await waitSaveIdle('saveEvent');
    assert.equal(state.eventPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/scheduled-events/' + EVENT);
    assert.equal(state.eventPatches[0].headers['x-audit-log-reason'], 'new%20plan');
    assert.deepEqual(state.eventPatches[0].body, { name: 'Big game night' });
    await waitNotice('Saved event "Big game night".');
    await setValue('#eventEditType', 'voice');
    await setValue('#eventEditChannel', A);
    await host.locator('[data-act="saveEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 2, 8000, 'save event voice');
    await waitSaveIdle('saveEvent');
    assert.deepEqual(state.eventPatches[1].body, { entity_type: 2, channel_id: A });
    await setValue('#eventEditType', 'external');
    await setValue('#eventEditLocation', 'Park');
    await host.locator('[data-act="saveEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 3, 8000, 'save event external');
    await waitSaveIdle('saveEvent');
    assert.deepEqual(state.eventPatches[2].body, {
      entity_type: 3,
      channel_id: null,
      scheduled_end_time: '2026-12-31T20:00:00.000Z',
      entity_metadata: { location: 'Park' },
    });
    await setFile('#eventEditImage', 'cover.png');
    await waitNotice('Cover image ready.');
    assert.match(await text('#eventEditImageNote'), /cover\.png · 1 KB ready\./);
    await host.locator('[data-act="saveEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 4, 8000, 'save event image');
    await waitSaveIdle('saveEvent');
    assert.deepEqual(state.eventPatches[3].body, { image: PNG_URI });
    await host.locator('[data-act="clearEventImage"]').click();
    await waitNotice('Cover image will be removed on save.');
    assert.match(await text('#eventEditImageNote'), /Cover image will be removed on save\./);
    await host.locator('[data-act="saveEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 5, 8000, 'save event clear image');
    await waitSaveIdle('saveEvent');
    assert.deepEqual(state.eventPatches[4].body, { image: null });
    await setValue('#eventEditName', '');
    await host.locator('[data-act="saveEvent"]').click();
    await waitNotice('Add an event name.');
    await setValue('#eventEditName', 'Game night');
    await setValue('#eventEditEnd', '');
    await host.locator('[data-act="saveEvent"]').click();
    await waitNotice('Add an end time.');
    await setValue('#eventEditEnd', '2026-12-31T20:00:00.000Z');
    await setValue('#eventEditLocation', '');
    await host.locator('[data-act="saveEvent"]').click();
    await waitNotice('Add a location.');
    await setValue('#eventEditLocation', 'Park');
    await setValue('#eventEditType', 'voice');
    await setValue('#eventEditChannel', '');
    await host.locator('[data-act="saveEvent"]').click();
    await waitNotice('Add a channel ID.');
    await setValue('#eventEditType', 'external');
    await setValue('#eventEditStart', '2026-12-31T21:00:00Z');
    await host.locator('[data-act="saveEvent"]').click();
    await waitNotice('End time must be after the start time.');
    await setValue('#eventEditStart', '2026-12-31T18:00:00.000Z');
    await setValue('#eventEditId', 'bad');
    await host.locator('[data-act="loadEvent"]').click();
    await waitNotice('Event ID must be 15 to 22 digits.');
    await setValue('#eventEditId', EVENT);
    await host.locator('[data-act="loadEvent"]').click();
    await waitUntil(() => state.eventGets.length === 1, 8000, 'load event');
    assert.equal(state.eventGets[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/scheduled-events/' + EVENT + '?with_user_count=true');
    await waitNotice('Loaded event "Game night". Change fields and save.');
    state.eventForbidden = true;
    await host.locator('[data-act="loadEvent"]').click();
    await waitNotice('No permission to read that event.');
    await setValue('#eventEditName', 'Other');
    await host.locator('[data-act="saveEvent"]').click();
    await waitNotice('No permission to edit that event.');
    state.eventForbidden = false;
    console.log('B) events ok');

    // C) Auto mod.
    await openFold('autoModBox');
    const autoModReadsBefore = state.autoModReads.length;
    await host.locator('[data-act="loadAutoMod"]').click();
    await waitUntil(() => state.autoModReads.length > autoModReadsBefore, 8000, 'load auto mod');
    await waitNotice('Loaded 1 auto mod rule.');
    await host.locator('#autoModList [data-act="editAutoMod"]').first().click();
    await waitNotice('Editing rule "Block bad words". Change fields and save.');
    assert.equal(await host.locator('#autoModEditId').inputValue(), RULE);
    assert.equal(await host.locator('#autoModEditName').inputValue(), 'Block bad words');
    assert.equal(await host.locator('#autoModEditAction').inputValue(), 'block');
    assert.equal(await host.locator('#autoModEditKeywords').inputValue(), 'badword, scam*');
    assert.equal(await host.locator('#autoModEditRegex').inputValue(), '(b|c)at');
    assert.equal(await host.locator('#autoModEditAllow').inputValue(), 'goodword');
    assert.equal(await host.locator('#autoModEditAlertChannel').inputValue(), A);
    assert.equal(await host.locator('#autoModEditMessage').inputValue(), 'Keep it friendly');
    assert.equal(await host.locator('#autoModEditExemptRoles').inputValue(), ROLE);
    assert.equal(await host.locator('#autoModEditExemptChannels').inputValue(), A);
    assert.equal(await host.locator('#autoModEditEnabled').isChecked(), true);
    await host.locator('[data-act="saveAutoModRule"]').click();
    await waitNotice('Nothing changed.');
    assert.equal(state.autoModPatches.length, 0);
    await setValue('#autoModEditName', 'Block bad words 2');
    await setValue('#autoModEditAction', 'timeout');
    await setValue('#autoModEditMinutes', '30');
    await setValue('#autoModEditReason', 'tune');
    await host.locator('[data-act="saveAutoModRule"]').click();
    await waitUntil(() => state.autoModPatches.length === 1, 8000, 'save auto mod');
    await waitSaveIdle('saveAutoModRule');
    assert.equal(state.autoModPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/auto-moderation/rules/' + RULE);
    assert.equal(state.autoModPatches[0].headers['x-audit-log-reason'], 'tune');
    assert.deepEqual(state.autoModPatches[0].body, {
      name: 'Block bad words 2',
      trigger_metadata: { keyword_filter: ['badword', 'scam*'], regex_patterns: ['(b|c)at'], allow_list: ['goodword'] },
      event_type: 1,
      actions: [{ type: 3, metadata: { duration_seconds: 1800 } }, { type: 2, metadata: { channel_id: A } }],
      exempt_roles: [ROLE],
      exempt_channels: [A],
      enabled: true,
    });
    await waitNotice('Saved rule "Block bad words 2".');
    await setSwitch('autoModEditEnabled', false);
    await host.locator('[data-act="saveAutoModRule"]').click();
    await waitUntil(() => state.autoModPatches.length === 2, 8000, 'save auto mod off');
    await waitSaveIdle('saveAutoModRule');
    assert.equal(state.autoModPatches[1].body.enabled, false);
    await waitNotice('Saved rule "Block bad words 2".');
    await setValue('#autoModEditName', '');
    await host.locator('[data-act="saveAutoModRule"]').click();
    await waitNotice('Add a rule name.');
    await setValue('#autoModEditName', 'Block bad words 2');
    await setValue('#autoModEditAction', 'alert');
    await setValue('#autoModEditAlertChannel', '');
    await host.locator('[data-act="saveAutoModRule"]').click();
    await waitNotice('Add an alert channel ID.');
    await setValue('#autoModEditAction', 'block');
    await setValue('#autoModEditAlertChannel', A);
    await setValue('#autoModEditExemptRoles', 'bad');
    await host.locator('[data-act="saveAutoModRule"]').click();
    await waitNotice('Exempt role IDs must be 15 to 22 digits, separated by commas.');
    await setValue('#autoModEditExemptRoles', ROLE);
    await setValue('#autoModEditId', 'bad');
    await host.locator('[data-act="loadAutoModRule"]').click();
    await waitNotice('Rule ID must be 15 to 22 digits.');
    await setValue('#autoModEditId', RULE);
    await host.locator('[data-act="loadAutoModRule"]').click();
    await waitUntil(() => state.autoModGets.length === 1, 8000, 'load auto mod rule');
    assert.equal(state.autoModGets[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/auto-moderation/rules/' + RULE);
    await waitNotice('Loaded rule "Block bad words 2". Change fields and save.');
    state.autoModForbidden = true;
    await host.locator('[data-act="loadAutoModRule"]').click();
    await waitNotice('No permission to read auto mod rules.');
    await setValue('#autoModEditName', 'Other');
    await host.locator('[data-act="saveAutoModRule"]').click();
    await waitNotice('No permission to edit auto mod rules.');
    state.autoModForbidden = false;
    console.log('C) auto mod ok');

    // D) Webhooks.
    await openFold('webhooksBox');
    const guildWebhookReadsBefore = state.guildWebhookReads.length;
    await host.locator('[data-act="loadGuildWebhooks"]').click();
    await waitUntil(() => state.guildWebhookReads.length > guildWebhookReadsBefore, 8000, 'load server webhooks');
    await waitNotice('Loaded 1 server webhook.');
    await host.locator('#guildWebhookList [data-act="editGuildWebhook"]').first().click();
    await waitNotice('Editing webhook "Announce". Change fields and save.');
    assert.equal(await host.locator('#webhookEditId').inputValue(), WEBHOOK);
    assert.equal(await host.locator('#webhookEditName').inputValue(), 'Announce');
    assert.equal(await host.locator('#webhookEditChannel').inputValue(), A);
    assert.match(await text('#webhookEditNote'), /This webhook has an avatar\./);
    await host.locator('[data-act="saveWebhook"]').click();
    await waitNotice('Nothing changed.');
    assert.equal(state.webhookPatches.length, 0);
    await setValue('#webhookEditName', 'Announce 2');
    await setValue('#webhookEditChannel', A2);
    await setValue('#webhookEditReason', 'move');
    await host.locator('[data-act="saveWebhook"]').click();
    await waitUntil(() => state.webhookPatches.length === 1, 8000, 'save webhook');
    await waitSaveIdle('saveWebhook');
    assert.equal(state.webhookPatches[0].url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK);
    assert.equal(state.webhookPatches[0].headers['x-audit-log-reason'], 'move');
    assert.deepEqual(state.webhookPatches[0].body, { name: 'Announce 2', channel_id: A2 });
    await waitNotice('Saved webhook "Announce 2".');
    await setFile('#webhookEditAvatar', 'avatar.png');
    await waitNotice('Avatar ready.');
    assert.match(await text('#webhookEditNote'), /avatar\.png · 1 KB ready\./);
    await host.locator('[data-act="saveWebhook"]').click();
    await waitUntil(() => state.webhookPatches.length === 2, 8000, 'save webhook avatar');
    await waitSaveIdle('saveWebhook');
    assert.deepEqual(state.webhookPatches[1].body, { avatar: PNG_URI });
    await waitNotice('Saved webhook "Announce 2".');
    await host.locator('[data-act="clearWebhookAvatar"]').click();
    await waitNotice('Avatar will be removed on save.');
    assert.match(await text('#webhookEditNote'), /Avatar will be removed on save\./);
    await host.locator('[data-act="saveWebhook"]').click();
    await waitUntil(() => state.webhookPatches.length === 3, 8000, 'save webhook clear avatar');
    await waitSaveIdle('saveWebhook');
    assert.deepEqual(state.webhookPatches[2].body, { avatar: null });
    await waitNotice('Saved webhook "Announce 2".');
    await setValue('#webhookEditName', 'Discord bot');
    await host.locator('[data-act="saveWebhook"]').click();
    await waitNotice('Webhook name cannot contain clyde or discord.');
    await setValue('#webhookEditName', 'Announce 2');
    await setValue('#webhookEditChannel', 'bad');
    await host.locator('[data-act="saveWebhook"]').click();
    await waitNotice('Channel ID is not valid.');
    await setValue('#webhookEditChannel', A2);
    await setValue('#webhookEditId', 'bad');
    await host.locator('[data-act="loadWebhook"]').click();
    await waitNotice('Webhook ID must be 15 to 22 digits.');
    await setValue('#webhookEditId', WEBHOOK);
    await host.locator('[data-act="loadWebhook"]').click();
    await waitUntil(() => state.webhookGets.length === 1, 8000, 'load webhook');
    assert.equal(state.webhookGets[0].url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK);
    await waitNotice('Loaded webhook "Announce 2". Change fields and save.');
    state.webhookForbidden = true;
    await host.locator('[data-act="loadWebhook"]').click();
    await waitNotice('No permission to read that webhook.');
    await setValue('#webhookEditName', 'Other');
    await host.locator('[data-act="saveWebhook"]').click();
    await waitNotice('No permission to edit that webhook.');
    state.webhookForbidden = false;
    console.log('D) webhooks ok');

    // E) My DMs.
    await openFold('userBox');
    await host.locator('[data-act="loadDms"]').click();
    await waitUntil(() => state.dmReads.length === 1, 8000, 'load my DMs');
    assert.equal(state.dmReads[0].url, 'https://discord.com/api/v9/users/@me/channels');
    assert.equal(state.dmReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 DM channels.');
    const dmText = await text('#dmAllList');
    assert.match(dmText, /Ana/);
    assert.match(dmText, /ID 123456789012345678 · dm · 1 person/);
    assert.match(dmText, /Squad/);
    assert.match(dmText, /group dm · 2 people/);
    assert.match(dmText, /ana, Bob/);
    await host.locator('#dmAllList [data-act="copyDmRow"]').first().click();
    await waitNotice('DM channel ID copied.');
    assert.equal(await copied(), A);
    await host.locator('#dmAllList [data-act="useDmRow"]').first().click();
    await waitNotice('DM channel ' + A + ' is the target.');
    assert.equal(await host.locator('#apiChannel').inputValue(), A);
    state.dmForbidden = true;
    await host.locator('[data-act="loadDms"]').click();
    await waitNotice('No permission to read your DMs.');
    state.dmForbidden = false;
    console.log('E) my DMs ok');

    // F) Reload and clear saved.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host2 = page.locator('#discord-spammer-host');
    assert.equal(await host2.locator('#roleNewEmoji').inputValue(), '');
    assert.equal(await host2.locator('#roleEditEmoji').inputValue(), '');
    assert.equal(await host2.locator('#eventEditId').inputValue(), '');
    assert.equal(await host2.locator('#autoModEditId').inputValue(), '');
    assert.equal(await host2.locator('#webhookEditId').inputValue(), '');
    assert.equal(await host2.locator('#roleList').isVisible(), false);
    assert.equal(await host2.locator('#eventList').isVisible(), false);
    assert.equal(await host2.locator('#autoModList').isVisible(), false);
    assert.equal(await host2.locator('#guildWebhookList').isVisible(), false);
    assert.equal(await host2.locator('#dmAllList').isVisible(), false);
    assert.match(await host2.locator('#roleNewIconNote').textContent(), /Pick a PNG, JPG or GIF file up to 256 KB/);
    assert.match(await host2.locator('#eventEditNote').textContent(), /Press edit on an event or load one by ID\./);
    assert.match(await host2.locator('#autoModEditNote').textContent(), /Load a rule first, then save\./);
    assert.match(await host2.locator('#webhookEditNote').textContent(), /Press edit on a webhook or load one by ID\./);
    assert.match(await host2.locator('#dmAllNote').textContent(), /List your DM and group DM channels with a saved token\./);
    await tokenSetup({ ...t, host: host2 });
    await host2.locator('[data-act="clearApi"]').click();
    assert.equal(await host2.locator('#roleNewEmoji').inputValue(), '');
    assert.equal(await host2.locator('#eventEditId').inputValue(), '');
    assert.equal(await host2.locator('#autoModEditId').inputValue(), '');
    assert.equal(await host2.locator('#webhookEditId').inputValue(), '');
    assert.match(await host2.locator('#roleNewIconNote').textContent(), /Pick a PNG, JPG or GIF file up to 256 KB/);
    await openFold('rolesBox');
    await host2.locator('[data-act="loadRole"]').click();
    await waitNotice('Add a token in token mode to load a role.');
    await openFold('eventsBox');
    await host2.locator('[data-act="loadEvent"]').click();
    await waitNotice('Add a token in token mode to load an event.');
    await openFold('autoModBox');
    await host2.locator('[data-act="loadAutoModRule"]').click();
    await waitNotice('Add a token in token mode to load a rule.');
    await openFold('webhooksBox');
    await host2.locator('[data-act="loadWebhook"]').click();
    await waitNotice('Add a token in token mode to load a webhook.');
    await openFold('userBox');
    await host2.locator('[data-act="loadDms"]').click();
    await waitNotice('Add a token in token mode to load your DMs.');
    console.log('F) reload and clear saved ok');

    // G) Renders.
    await tokenSetup(t);
    const clickLoad = async (act, counter, label) => {
      const before = counter.length;
      await host.locator('[data-act="' + act + '"]').click();
      await waitUntil(() => counter.length > before, 8000, label);
    };
    await openFold('rolesBox');
    await clickLoad('loadRoles', state.roleReads, 'roles for render');
    await host.locator('#roleList [data-act="editRole"]').first().click();
    await waitUntil(() => state.roleGets.length > 1, 8000, 'role for render');
    await setValue('#roleNewName', 'Sunset');
    await setValue('#roleNewColor', '#ff0000,#00ff00');
    await openFold('eventsBox');
    await clickLoad('loadEvents', state.eventReads, 'events for render');
    await host.locator('#eventList [data-act="editEvent"]').first().click();
    await openFold('autoModBox');
    await clickLoad('loadAutoMod', state.autoModReads, 'auto mod for render');
    await host.locator('#autoModList [data-act="editAutoMod"]').first().click();
    await openFold('webhooksBox');
    await clickLoad('loadGuildWebhooks', state.guildWebhookReads, 'webhooks for render');
    await host.locator('#guildWebhookList [data-act="editGuildWebhook"]').first().click();
    await openFold('userBox');
    await clickLoad('loadDms', state.dmReads, 'DMs for render');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round139-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round139-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round139-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await openFold('rolesBox');
    await host.locator('#rolesBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round139-roles-1440x900.png') });
    console.log('render: panel-round139-roles-1440x900.png');
    await openFold('eventsBox');
    await host.locator('#eventsBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round139-events-1440x900.png') });
    console.log('render: panel-round139-events-1440x900.png');
    await openFold('autoModBox');
    await host.locator('#autoModBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round139-automod-1440x900.png') });
    console.log('render: panel-round139-automod-1440x900.png');
    await openFold('webhooksBox');
    await host.locator('#webhooksBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round139-webhooks-1440x900.png') });
    console.log('render: panel-round139-webhooks-1440x900.png');
    await openFold('userBox');
    await host.locator('#dmAllList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round139-my-dms-1440x900.png') });
    console.log('render: panel-round139-my-dms-1440x900.png');
    assert.deepEqual(t.errors, []);
    console.log('round139 ok · role extras, event edit, auto mod edit, webhook edit and my DMs');
    await browser.close();
  } catch (error) {
    console.error('round139 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
