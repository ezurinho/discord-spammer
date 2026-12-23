'use strict';

// Round 134, real check in headless Chromium (preview.html, mock Discord):
// A) Auto mod: list, rows, copy, toggle, delete two-step, create keyword and mention rules, errors.
// B) Channels: create text and voice, result copy, delete two-step, target delete, errors.
// C) Soundboard: list, copy, delete two-step, add from file, default sounds, errors.
// D) Welcome: load, save, enabled switch, errors.
// E) Reload and clear saved.
// F) Renders at 1920, 1440 and 390 px plus the auto mod and soundboard folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const ROLE1 = '423456789012345678';
const USER = '300234059000000001';
const RULE1 = '777777777777777777';
const RULE2 = '777777777777777778';
const RULE3 = '777777777777777779';
const RULE4 = '777777777777777780';
const CHANNEL_NEW = '123456789012345680';
const SOUND1 = '888888888888888888';
const SOUND2 = '888888888888888889';
const SOUND3 = '888888888888888890';
const TOKEN = 'test-token.payload.signature';
const HORN = Buffer.alloc(200, 1);
const HORN_B64 = HORN.toString('base64');

const AUTOMOD_RULES = () => [
  {
    id: RULE1,
    guild_id: GUILD,
    name: 'Block bad words',
    creator_id: USER,
    event_type: 1,
    trigger_type: 1,
    trigger_metadata: { keyword_filter: ['badword', 'scam*'], regex_patterns: ['(b|c)at'], allow_list: ['goodword'] },
    actions: [
      { type: 1, metadata: { custom_message: 'Keep it friendly' } },
      { type: 2, metadata: { channel_id: A } },
    ],
    enabled: true,
    exempt_roles: [ROLE1],
    exempt_channels: [A],
  },
  {
    id: RULE2,
    guild_id: GUILD,
    name: 'Mention spam',
    creator_id: USER,
    event_type: 1,
    trigger_type: 5,
    trigger_metadata: { mention_total_limit: 5 },
    actions: [{ type: 3, metadata: { duration_seconds: 600 } }],
    enabled: false,
    exempt_roles: [],
    exempt_channels: [],
  },
];
const SOUNDS = () => [
  {
    sound_id: SOUND1,
    guild_id: GUILD,
    name: 'Air horn',
    volume: 0.5,
    emoji_id: null,
    emoji_name: '🔊',
    available: true,
    user: { id: USER, username: 'bob', global_name: 'Bob' },
  },
  {
    sound_id: SOUND2,
    guild_id: GUILD,
    name: 'Quack',
    volume: 1,
    emoji_id: null,
    emoji_name: '🦆',
    available: false,
  },
];
const DEFAULT_SOUNDS = () => [
  { sound_id: '1', name: 'quack', volume: 1, emoji_id: null, emoji_name: '🦆', available: true },
  { sound_id: '2', name: 'yay', volume: 1, emoji_id: null, emoji_name: '🎉', available: true },
];
const WELCOME = () => ({
  description: 'Welcome to the server',
  welcome_channels: [
    { channel_id: A, description: 'Read the rules', emoji_id: null, emoji_name: '📜' },
    { channel_id: CHANNEL_NEW, description: 'Chat', emoji_id: ROLE1, emoji_name: null },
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
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'auto-moderation' && parts[6] === 'rules' && parts.length === 7) {
      state.autoModReads.push({ url: req.url(), headers: req.headers() });
      if (state.autoModForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.autoModEmpty ? [] : AUTOMOD_RULES()) });
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'auto-moderation' && parts[6] === 'rules' && parts.length === 7) {
      const body = req.postDataJSON();
      state.autoModPosts.push({ url: req.url(), headers: req.headers(), body });
      if (state.autoModForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      const id = state.autoModPosts.length === 1 ? RULE3 : RULE4;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          id,
          guild_id: GUILD,
          name: body.name,
          creator_id: USER,
          event_type: body.event_type,
          trigger_type: body.trigger_type,
          trigger_metadata: body.trigger_metadata || {},
          actions: body.actions,
          enabled: body.enabled === true,
          exempt_roles: body.exempt_roles || [],
          exempt_channels: body.exempt_channels || [],
        }),
      });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'auto-moderation' && parts[6] === 'rules' && parts[7]) {
      const body = req.postDataJSON();
      state.autoModPatches.push({ url: req.url(), headers: req.headers(), body });
      const base = AUTOMOD_RULES().find((item) => item.id === parts[7]) || AUTOMOD_RULES()[0];
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ ...base, id: parts[7], enabled: body.enabled === true }),
      });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'auto-moderation' && parts[6] === 'rules' && parts[7]) {
      state.autoModDeletes.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'channels' && parts.length === 6) {
      const body = req.postDataJSON();
      state.channelPosts.push({ url: req.url(), headers: req.headers(), body });
      if (state.channelForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          id: CHANNEL_NEW,
          guild_id: GUILD,
          name: body.name,
          type: body.type,
          topic: body.topic || '',
          parent_id: body.parent_id || null,
          nsfw: body.nsfw === true,
          rate_limit_per_user: body.rate_limit_per_user || 0,
          user_limit: body.user_limit || 0,
        }),
      });
    }
    if (req.method() === 'DELETE' && parts[3] === 'channels' && parts[4] && parts.length === 5) {
      state.channelDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.channelForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'soundboard-sounds' && parts.length === 6) {
      state.soundReads.push({ url: req.url(), headers: req.headers() });
      if (state.soundForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ items: state.soundsEmpty ? [] : SOUNDS() }) });
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'soundboard-sounds' && parts.length === 6) {
      const body = req.postDataJSON();
      state.soundPosts.push({ url: req.url(), headers: req.headers(), body });
      if (state.soundForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          sound_id: SOUND3,
          guild_id: GUILD,
          name: body.name,
          volume: body.volume == null ? 1 : body.volume,
          emoji_id: body.emoji_id || null,
          emoji_name: body.emoji_name || null,
          available: true,
        }),
      });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'soundboard-sounds' && parts[6]) {
      state.soundDeletes.push({ url: req.url(), headers: req.headers() });
      if (state.soundForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'GET' && parts[3] === 'soundboard-default-sounds') {
      state.defaultSoundReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(DEFAULT_SOUNDS()) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'welcome-screen' && parts.length === 6) {
      state.welcomeReads.push({ url: req.url(), headers: req.headers() });
      if (state.welcomeForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      if (state.welcomeEmpty) return route.fulfill({ status: 204, headers: cors, body: '' });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(WELCOME()) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'welcome-screen' && parts.length === 6) {
      const body = req.postDataJSON();
      state.welcomePatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.welcomeForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          description: body.description || '',
          welcome_channels: body.welcome_channels || [],
        }),
      });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      state.channelGets.push({ url: req.url(), headers: req.headers() });
      const body = state.directChannel
        ? { id: A, name: 'dm', type: 1, recipients: [] }
        : { id: A, name: 'general', type: 0, guild_id: GUILD };
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify({ id: A, name: 'general', type: 0, guild_id: GUILD }),
    });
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
    autoModReads: [],
    autoModPosts: [],
    autoModPatches: [],
    autoModDeletes: [],
    channelPosts: [],
    channelDeletes: [],
    soundReads: [],
    soundPosts: [],
    soundDeletes: [],
    defaultSoundReads: [],
    welcomeReads: [],
    welcomePatches: [],
    autoModEmpty: false,
    autoModForbidden: false,
    channelForbidden: false,
    soundForbidden: false,
    soundsEmpty: false,
    welcomeForbidden: false,
    welcomeEmpty: false,
    directChannel: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold } = t;

    // A) Auto mod.
    await tokenSetup(t);
    await openFold('autoModBox');
    assert.match(await text('#autoModHint'), /optional · list, create or edit auto mod rules/);
    assert.match(await host.locator('#autoModNote').textContent(), /Load the server auto mod rules with a saved token\./);
    await setValue('#autoModName', 'Block bad words');
    assert.equal(await text('#autoModHint'), 'creates "Block bad words" · keyword · block');
    await setValue('#autoModTrigger', 'mention');
    assert.equal(await text('#autoModHint'), 'creates "Block bad words" · mention · block');
    await setValue('#autoModAction', 'timeout');
    assert.equal(await text('#autoModHint'), 'creates "Block bad words" · mention · timeout');
    await setValue('#autoModName', '');
    assert.equal(await text('#autoModHint'), 'optional · list, create or edit auto mod rules');
    await host.locator('[data-act="loadAutoMod"]').click();
    await waitUntil(() => state.autoModReads.length === 1, 8000, 'auto mod load');
    assert.equal(state.autoModReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/auto-moderation/rules');
    assert.equal(state.autoModReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 auto mod rules.');
    assert.match(await text('#autoModNote'), /2 rules loaded\./);
    assert.equal(await host.locator('#autoModList .automod-row').count(), 2);
    const autoModText = await text('#autoModList');
    assert.match(autoModText, /Block bad words/);
    assert.match(autoModText, /ID 777777777777777777 · keyword · on · block message \+ send alert/);
    assert.match(autoModText, /keywords: badword, scam\* · 1 regex/);
    assert.match(autoModText, /1 exempt role · 1 exempt channel/);
    assert.match(autoModText, /Mention spam/);
    assert.match(autoModText, /ID 777777777777777778 · mention spam · off · timeout 10 min/);
    assert.match(autoModText, /mentions over 5/);
    assert.match(await text('#log'), /loaded 2 auto mod rules/);
    await host.locator('#autoModList .automod-row [data-act="copyAutoModId"]').first().click();
    await waitNotice('Rule ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), RULE1);
    await host.locator('#autoModList .automod-row[data-rule-id="' + RULE1 + '"] [data-act="toggleAutoMod"]').click();
    await waitUntil(() => state.autoModPatches.length === 1, 8000, 'toggle auto mod off');
    assert.equal(state.autoModPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/auto-moderation/rules/' + RULE1);
    assert.equal(state.autoModPatches[0].headers.authorization, TOKEN);
    assert.deepEqual(state.autoModPatches[0].body, { enabled: false });
    await waitNotice('Turned off rule "Block bad words".');
    assert.match(await text('#autoModList .automod-row[data-rule-id="' + RULE1 + '"]'), /keyword · off/);
    assert.equal(await host.locator('#autoModList .automod-row[data-rule-id="' + RULE1 + '"] [data-act="toggleAutoMod"]').innerText(), 'turn on');
    assert.match(await text('#log'), new RegExp('turned off auto mod rule "Block bad words" \\(' + RULE1 + '\\)'));
    await host.locator('#autoModList .automod-row[data-rule-id="' + RULE2 + '"] [data-act="toggleAutoMod"]').click();
    await waitUntil(() => state.autoModPatches.length === 2, 8000, 'toggle auto mod on');
    assert.deepEqual(state.autoModPatches[1].body, { enabled: true });
    await waitNotice('Turned on rule "Mention spam".');
    await host.locator('#autoModList .automod-row[data-rule-id="' + RULE1 + '"] [data-act="deleteAutoMod"]').click();
    await waitNotice('Press delete again to remove rule "Block bad words".');
    assert.equal(state.autoModDeletes.length, 0, 'first auto mod delete press makes no request');
    assert.equal(await host.locator('#autoModList .automod-row[data-rule-id="' + RULE1 + '"] [data-act="deleteAutoMod"]').innerText(), 'sure?');
    await host.locator('#autoModList .automod-row[data-rule-id="' + RULE1 + '"] [data-act="deleteAutoMod"]').click();
    await waitUntil(() => state.autoModDeletes.length === 1, 8000, 'delete auto mod rule');
    assert.equal(state.autoModDeletes[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/auto-moderation/rules/' + RULE1);
    await waitNotice('Deleted rule "Block bad words".');
    assert.equal(await host.locator('#autoModList .automod-row').count(), 1);
    assert.match(await text('#log'), new RegExp('deleted auto mod rule "Block bad words" \\(' + RULE1 + '\\)'));
    await setValue('#autoModName', 'Block bad words');
    await setValue('#autoModTrigger', 'keyword');
    await setValue('#autoModAction', 'block');
    await setValue('#autoModKeywords', 'badword, scam*');
    await setValue('#autoModRegex', '(b|c)at');
    await setValue('#autoModAllow', 'goodword');
    await setValue('#autoModAlertChannel', A);
    await setValue('#autoModMessage', 'Keep it friendly');
    await setValue('#autoModExemptRoles', ROLE1);
    await setValue('#autoModExemptChannels', A);
    await host.locator('[data-act="createAutoMod"]').click();
    await waitUntil(() => state.autoModPosts.length === 1, 8000, 'create keyword rule');
    assert.equal(state.autoModPosts[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/auto-moderation/rules');
    assert.equal(state.autoModPosts[0].headers.authorization, TOKEN);
    assert.deepEqual(state.autoModPosts[0].body, {
      name: 'Block bad words',
      event_type: 1,
      trigger_type: 1,
      trigger_metadata: { keyword_filter: ['badword', 'scam*'], regex_patterns: ['(b|c)at'], allow_list: ['goodword'] },
      actions: [
        { type: 1, metadata: { custom_message: 'Keep it friendly' } },
        { type: 2, metadata: { channel_id: A } },
      ],
      enabled: true,
      exempt_roles: [ROLE1],
      exempt_channels: [A],
    });
    await waitNotice('Created rule "Block bad words".');
    assert.match(await text('#autoModNote'), /Created rule "Block bad words"\./);
    assert.equal(await host.locator('#autoModList .automod-row').count(), 2);
    assert.equal(await host.locator('#autoModName').inputValue(), '');
    assert.equal(await host.locator('#autoModKeywords').inputValue(), '');
    assert.equal(await host.locator('#autoModAlertChannel').inputValue(), '');
    assert.match(await text('#log'), new RegExp('created auto mod rule "Block bad words" \\(' + RULE3 + '\\)'));
    await setValue('#autoModName', 'Mention spam');
    await setValue('#autoModTrigger', 'mention');
    await setValue('#autoModAction', 'timeout');
    await setValue('#autoModMention', '3');
    await setValue('#autoModMinutes', '15');
    await setValue('#autoModAlertChannel', A);
    await setSwitch('autoModEnabled', false);
    await host.locator('[data-act="createAutoMod"]').click();
    await waitUntil(() => state.autoModPosts.length === 2, 8000, 'create mention rule');
    assert.deepEqual(state.autoModPosts[1].body, {
      name: 'Mention spam',
      event_type: 1,
      trigger_type: 5,
      trigger_metadata: { mention_total_limit: 3 },
      actions: [
        { type: 3, metadata: { duration_seconds: 900 } },
        { type: 2, metadata: { channel_id: A } },
      ],
      enabled: false,
    });
    await waitNotice('Created rule "Mention spam".');
    assert.equal(await host.locator('#autoModList .automod-row').count(), 3);
    await setValue('#autoModName', '');
    await host.locator('[data-act="createAutoMod"]').click();
    await waitNotice('Add a rule name.');
    assert.equal(state.autoModPosts.length, 2, 'bad auto mod name makes no request');
    await setValue('#autoModName', 'Rule');
    await setValue('#autoModTrigger', 'keyword');
    await setValue('#autoModAction', 'block');
    await setValue('#autoModKeywords', '');
    await setValue('#autoModRegex', '');
    await host.locator('[data-act="createAutoMod"]').click();
    await waitNotice('Add at least one keyword or regex.');
    await setValue('#autoModKeywords', 'bad');
    await setValue('#autoModTrigger', 'spam');
    await setValue('#autoModAction', 'timeout');
    await host.locator('[data-act="createAutoMod"]').click();
    await waitNotice('Timeout works only with keyword or mention spam rules.');
    await setValue('#autoModAction', 'alert');
    await setValue('#autoModAlertChannel', '');
    await host.locator('[data-act="createAutoMod"]').click();
    await waitNotice('Add an alert channel ID.');
    await setValue('#autoModTrigger', 'mention');
    await setValue('#autoModAction', 'block');
    await setValue('#autoModMention', '0');
    await host.locator('[data-act="createAutoMod"]').click();
    await waitNotice('Mention limit must be 1 to 50.');
    assert.equal(state.autoModPosts.length, 2, 'bad auto mod input makes no request');
    state.autoModEmpty = true;
    await host.locator('[data-act="loadAutoMod"]').click();
    await waitUntil(() => state.autoModReads.length === 2, 8000, 'empty auto mod');
    await waitNotice('No auto mod rules found.');
    assert.match(await text('#autoModNote'), /No auto mod rules found\./);
    assert.equal(await host.locator('#autoModList').isHidden(), true);
    state.autoModEmpty = false;
    state.autoModForbidden = true;
    await host.locator('[data-act="loadAutoMod"]').click();
    await waitUntil(() => state.autoModReads.length === 3, 8000, 'forbidden auto mod');
    await waitNotice('No permission to read auto mod rules.');
    assert.match(await text('#autoModNote'), /No permission to read auto mod rules\./);
    state.autoModForbidden = false;
    await host.locator('[data-act="loadAutoMod"]').click();
    await waitUntil(() => state.autoModReads.length === 4, 8000, 'auto mod again');
    await waitNotice('Loaded 2 auto mod rules.');
    console.log('A) auto mod ok');

    // B) Channels.
    await openFold('channelsBox');
    assert.match(await text('#channelsHint'), /optional · create or delete a channel/);
    assert.match(await host.locator('#channelsNote').textContent(), /Create a channel or delete one with a saved token\./);
    await setValue('#channelNewName', 'new-chat');
    assert.equal(await text('#channelsHint'), 'creates #new-chat · text');
    await setValue('#channelNewType', 'voice');
    assert.equal(await text('#channelsHint'), 'creates #new-chat · voice');
    await setValue('#channelNewType', 'text');
    await setValue('#channelNewTopic', 'hello');
    await setValue('#channelNewParent', ROLE1);
    await setValue('#channelNewSlow', '10');
    await setSwitch('channelNewNsfw', true);
    await host.locator('[data-act="createChannel"]').click();
    await waitUntil(() => state.channelPosts.length === 1, 8000, 'create text channel');
    assert.equal(state.channelPosts[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/channels');
    assert.equal(state.channelPosts[0].headers.authorization, TOKEN);
    assert.deepEqual(state.channelPosts[0].body, { name: 'new-chat', type: 0, topic: 'hello', parent_id: ROLE1, rate_limit_per_user: 10, nsfw: true });
    await waitNotice('Created #new-chat.');
    assert.match(await text('#channelsNote'), new RegExp('Created #new-chat \\(' + CHANNEL_NEW + '\\)\\.'));
    assert.equal(await host.locator('#channelResult').isVisible(), true);
    assert.match(await text('#channelResult'), /#new-chat/);
    assert.match(await text('#channelResult'), new RegExp('ID ' + CHANNEL_NEW + ' · text'));
    assert.equal(await host.locator('#channelNewName').inputValue(), '');
    assert.equal(await host.locator('#channelNewTopic').inputValue(), '');
    assert.equal(await host.locator('#channelNewParent').inputValue(), '');
    assert.equal(await host.locator('#channelNewSlow').inputValue(), '0');
    assert.equal(await host.locator('#channelNewNsfw').isChecked(), false);
    assert.match(await text('#log'), new RegExp('created channel #new-chat \\(' + CHANNEL_NEW + '\\)'));
    await host.locator('[data-act="copyChannelId"]').click();
    await waitNotice('Channel ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), CHANNEL_NEW);
    await setValue('#channelNewName', 'Lounge');
    await setValue('#channelNewType', 'voice');
    await setValue('#channelNewUserLimit', '5');
    await host.locator('[data-act="createChannel"]').click();
    await waitUntil(() => state.channelPosts.length === 2, 8000, 'create voice channel');
    assert.deepEqual(state.channelPosts[1].body, { name: 'Lounge', type: 2, user_limit: 5 });
    await waitNotice('Created #Lounge.');
    assert.match(await text('#channelResult'), /#Lounge/);
    assert.match(await text('#channelResult'), new RegExp('ID ' + CHANNEL_NEW + ' · voice'));
    await setValue('#channelNewName', '');
    await host.locator('[data-act="createChannel"]').click();
    await waitNotice('Add a channel name.');
    assert.equal(state.channelPosts.length, 2, 'bad channel name makes no request');
    await setValue('#channelNewName', 'Kind');
    await setValue('#channelNewType', 'voice');
    await setValue('#channelNewTopic', 'hi');
    await host.locator('[data-act="createChannel"]').click();
    await waitNotice('Topic works only on text, announcement or forum channels.');
    await setValue('#channelNewType', 'category');
    await setValue('#channelNewTopic', '');
    await setValue('#channelNewSlow', '5');
    await host.locator('[data-act="createChannel"]').click();
    await waitNotice('Slowmode does not work on categories.');
    await setValue('#channelNewSlow', '0');
    await setSwitch('channelNewNsfw', true);
    await host.locator('[data-act="createChannel"]').click();
    await waitNotice('NSFW does not work on categories.');
    await setSwitch('channelNewNsfw', false);
    await setValue('#channelNewType', 'text');
    await setValue('#channelNewUserLimit', '5');
    await host.locator('[data-act="createChannel"]').click();
    await waitNotice('User limit works only on voice or stage channels.');
    assert.equal(state.channelPosts.length, 2, 'bad channel input makes no request');
    await setValue('#channelNewUserLimit', '0');
    await setValue('#channelDeleteId', CHANNEL_NEW);
    await setValue('#channelDeleteReason', 'old channel');
    await host.locator('[data-act="deleteChannel"]').click();
    await waitNotice('Press delete channel again to remove channel ' + CHANNEL_NEW + '.');
    assert.equal(state.channelDeletes.length, 0, 'first channel delete press makes no request');
    assert.equal(await host.locator('[data-act="deleteChannel"]').innerText(), 'sure?');
    await host.locator('[data-act="deleteChannel"]').click();
    await waitUntil(() => state.channelDeletes.length === 1, 8000, 'delete channel');
    assert.equal(state.channelDeletes[0].url, 'https://discord.com/api/v9/channels/' + CHANNEL_NEW);
    assert.equal(state.channelDeletes[0].headers['x-audit-log-reason'], 'old%20channel');
    await waitNotice('Deleted channel ' + CHANNEL_NEW + '.');
    assert.match(await text('#channelsNote'), new RegExp('Deleted channel ' + CHANNEL_NEW + '\\.'));
    assert.equal(await host.locator('#channelResult').isHidden(), true);
    assert.equal(await host.locator('#channelDeleteId').inputValue(), '');
    assert.equal(await host.locator('#channelDeleteReason').inputValue(), '');
    assert.match(await text('#log'), new RegExp('deleted channel ' + CHANNEL_NEW));
    await host.locator('[data-act="deleteChannel"]').click();
    await waitNotice('Press delete channel again to remove channel ' + A + '.');
    await host.locator('[data-act="deleteChannel"]').click();
    await waitUntil(() => state.channelDeletes.length === 2, 8000, 'delete target channel');
    assert.equal(state.channelDeletes[1].url, 'https://discord.com/api/v9/channels/' + A);
    await waitNotice('Deleted channel ' + A + '.');
    await setValue('#channelDeleteId', 'abc');
    await host.locator('[data-act="deleteChannel"]').click();
    await waitNotice('Channel ID must be 15 to 22 digits.');
    assert.equal(state.channelDeletes.length, 2, 'bad channel ID makes no request');
    await setValue('#channelDeleteId', '');
    state.channelForbidden = true;
    await setValue('#channelNewName', 'blocked');
    await host.locator('[data-act="createChannel"]').click();
    await waitUntil(() => state.channelPosts.length === 3, 8000, 'forbidden create channel');
    await waitNotice('No permission to create channels.');
    await setValue('#channelDeleteId', CHANNEL_NEW);
    await host.locator('[data-act="deleteChannel"]').click();
    await waitNotice('Press delete channel again to remove channel ' + CHANNEL_NEW + '.');
    await host.locator('[data-act="deleteChannel"]').click();
    await waitUntil(() => state.channelDeletes.length === 3, 8000, 'forbidden delete channel');
    await waitNotice('No permission to delete that channel.');
    state.channelForbidden = false;
    console.log('B) channels ok');

    // C) Soundboard.
    await openFold('soundboardBox');
    assert.match(await text('#soundboardHint'), /optional · list, add, send or edit sounds/);
    assert.match(await host.locator('#soundboardNote').textContent(), /Load the server soundboard sounds with a saved token\./);
    await setValue('#soundName', 'Air horn');
    assert.equal(await text('#soundboardHint'), 'adds "Air horn"');
    await setValue('#soundName', '');
    assert.equal(await text('#soundboardHint'), 'optional · list, add, send or edit sounds');
    await host.locator('[data-act="loadSounds"]').click();
    await waitUntil(() => state.soundReads.length === 1, 8000, 'load sounds');
    assert.equal(state.soundReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/soundboard-sounds');
    assert.equal(state.soundReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 sounds.');
    assert.match(await text('#soundboardNote'), /2 sounds loaded\./);
    assert.equal(await host.locator('#soundList .sound-row').count(), 2);
    const soundText = await text('#soundList');
    assert.match(soundText, /🔊 Air horn/);
    assert.match(soundText, new RegExp('ID ' + SOUND1 + ' · volume 50% · ready · by @Bob'));
    assert.match(soundText, /can play in voice channels/);
    assert.match(soundText, /🦆 Quack/);
    assert.match(soundText, new RegExp('ID ' + SOUND2 + ' · volume 100% · unavailable'));
    assert.match(soundText, /needs more server boosts/);
    assert.match(await text('#log'), /loaded 2 sounds/);
    await host.locator('#soundList .sound-row [data-act="copySoundId"]').first().click();
    await waitNotice('Sound ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), SOUND1);
    await host.locator('#soundList .sound-row[data-sound-id="' + SOUND1 + '"] [data-act="deleteSound"]').click();
    await waitNotice('Press delete again to remove sound "Air horn".');
    assert.equal(state.soundDeletes.length, 0, 'first sound delete press makes no request');
    assert.equal(await host.locator('#soundList .sound-row[data-sound-id="' + SOUND1 + '"] [data-act="deleteSound"]').innerText(), 'sure?');
    await host.locator('#soundList .sound-row[data-sound-id="' + SOUND1 + '"] [data-act="deleteSound"]').click();
    await waitUntil(() => state.soundDeletes.length === 1, 8000, 'delete sound');
    assert.equal(state.soundDeletes[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/soundboard-sounds/' + SOUND1);
    await waitNotice('Deleted sound "Air horn".');
    assert.equal(await host.locator('#soundList .sound-row').count(), 1);
    assert.match(await text('#log'), new RegExp('deleted soundboard sound "Air horn" \\(' + SOUND1 + '\\)'));
    await setValue('#soundName', 'Air horn');
    await setValue('#soundVolume', '50');
    await setValue('#soundEmoji', '🔊');
    await host.locator('#soundFile').setInputFiles({ name: 'horn.mp3', mimeType: 'audio/mpeg', buffer: HORN });
    await waitNotice('Sound file ready.');
    assert.match(await text('#soundFileNote'), /horn\.mp3 · 1 KB ready\./);
    await host.locator('[data-act="addSound"]').click();
    await waitUntil(() => state.soundPosts.length === 1, 8000, 'add sound');
    assert.equal(state.soundPosts[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/soundboard-sounds');
    assert.equal(state.soundPosts[0].headers.authorization, TOKEN);
    assert.deepEqual(state.soundPosts[0].body, { name: 'Air horn', sound: 'data:audio/mpeg;base64,' + HORN_B64, volume: 0.5, emoji_name: '🔊' });
    await waitNotice('Added sound "Air horn".');
    assert.match(await text('#soundboardNote'), /Added sound "Air horn"\./);
    assert.equal(await host.locator('#soundList .sound-row').count(), 2);
    assert.equal(await host.locator('#soundName').inputValue(), '');
    assert.equal(await host.locator('#soundEmoji').inputValue(), '');
    assert.match(await text('#soundFileNote'), /Pick an mp3 or ogg file up to 512 KB\./);
    assert.match(await text('#log'), new RegExp('added soundboard sound "Air horn" \\(' + SOUND3 + '\\)'));
    await host.locator('[data-act="loadDefaultSounds"]').click();
    await waitUntil(() => state.defaultSoundReads.length === 1, 8000, 'default sounds');
    assert.equal(state.defaultSoundReads[0].url, 'https://discord.com/api/v9/soundboard-default-sounds');
    await waitNotice('Loaded 2 default sounds.');
    assert.match(await text('#soundboardNote'), /2 default sounds loaded\./);
    assert.equal(await host.locator('#defaultSoundList .default-sound-row').count(), 2);
    const defaultText = await text('#defaultSoundList');
    assert.match(defaultText, /🦆 quack/);
    assert.match(defaultText, /default · volume 100%/);
    assert.match(defaultText, /🎉 yay/);
    assert.match(await text('#log'), /loaded 2 default sounds/);
    await setValue('#soundName', 'a');
    await host.locator('[data-act="addSound"]').click();
    await waitNotice('Sound name must be 2 to 32 characters.');
    await setValue('#soundName', 'Air horn');
    await host.locator('[data-act="addSound"]').click();
    await waitNotice('Pick an mp3 or ogg file first.');
    assert.equal(state.soundPosts.length, 1, 'missing sound file makes no request');
    await host.locator('#soundFile').setInputFiles({ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
    await waitNotice('Pick an mp3 or ogg file.');
    assert.match(await text('#soundFileNote'), /Pick an mp3 or ogg file\./);
    await host.locator('#soundFile').setInputFiles({ name: 'big.mp3', mimeType: 'audio/mpeg', buffer: Buffer.alloc(524289, 1) });
    await waitNotice('Sound file must be 512 KB or less.');
    assert.match(await text('#soundFileNote'), /Sound file must be 512 KB or less\./);
    await host.locator('#soundFile').setInputFiles({ name: 'horn.mp3', mimeType: 'audio/mpeg', buffer: HORN });
    await waitNotice('Sound file ready.');
    await setValue('#soundVolume', '101');
    await host.locator('[data-act="addSound"]').click();
    await waitNotice('Volume must be 0 to 100.');
    assert.equal(state.soundPosts.length, 1, 'bad volume makes no request');
    await setValue('#soundVolume', '50');
    state.soundForbidden = true;
    await host.locator('[data-act="addSound"]').click();
    await waitUntil(() => state.soundPosts.length === 2, 8000, 'forbidden add sound');
    await waitNotice('No permission to add soundboard sounds.');
    await host.locator('[data-act="loadSounds"]').click();
    await waitUntil(() => state.soundReads.length === 2, 8000, 'forbidden load sounds');
    await waitNotice('No permission to read soundboard sounds.');
    state.soundForbidden = false;
    state.soundsEmpty = true;
    await host.locator('[data-act="loadSounds"]').click();
    await waitUntil(() => state.soundReads.length === 3, 8000, 'empty sounds');
    await waitNotice('No sounds found.');
    assert.equal(await host.locator('#soundList').isHidden(), true);
    state.soundsEmpty = false;
    await host.locator('[data-act="loadSounds"]').click();
    await waitUntil(() => state.soundReads.length === 4, 8000, 'sounds again');
    await waitNotice('Loaded 2 sounds.');
    console.log('C) soundboard ok');

    // D) Welcome.
    await openFold('welcomeBox');
    assert.match(await text('#welcomeHint'), /optional · welcome screen text and channels/);
    assert.match(await host.locator('#welcomeNote').textContent(), /Load the server welcome screen with a saved token\./);
    await host.locator('[data-act="loadWelcome"]').click();
    await waitUntil(() => state.welcomeReads.length === 1, 8000, 'load welcome');
    assert.equal(state.welcomeReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/welcome-screen');
    assert.equal(state.welcomeReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded welcome screen.');
    assert.match(await text('#welcomeNote'), /Loaded welcome screen\./);
    assert.equal(await host.locator('#welcomeDesc').inputValue(), 'Welcome to the server');
    assert.equal(await host.locator('#welcomeChannels').inputValue(), A + ' | Read the rules | 📜\n' + CHANNEL_NEW + ' | Chat | ' + ROLE1);
    assert.equal(await text('#welcomeHint'), 'saves welcome screen · text 21 chars · 2 channels');
    assert.match(await text('#log'), /loaded welcome screen/);
    await setValue('#welcomeDesc', 'Hello new friends');
    await setValue('#welcomeChannels', A + ' | Read the rules | 📜\n' + CHANNEL_NEW + ' | Say hi');
    await host.locator('[data-act="saveWelcome"]').click();
    await waitUntil(() => state.welcomePatches.length === 1, 8000, 'save welcome');
    assert.equal(state.welcomePatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/welcome-screen');
    assert.equal(state.welcomePatches[0].headers.authorization, TOKEN);
    assert.deepEqual(state.welcomePatches[0].body, {
      description: 'Hello new friends',
      welcome_channels: [
        { channel_id: A, description: 'Read the rules', emoji_name: '📜' },
        { channel_id: CHANNEL_NEW, description: 'Say hi', emoji_id: null, emoji_name: null },
      ],
    });
    await waitNotice('Saved welcome screen.');
    assert.match(await text('#welcomeNote'), /Saved welcome screen\./);
    assert.equal(await host.locator('#welcomeChannels').inputValue(), A + ' | Read the rules | 📜\n' + CHANNEL_NEW + ' | Say hi');
    assert.match(await text('#log'), /saved welcome screen/);
    await setSwitch('welcomeEnabled', true);
    await host.locator('[data-act="saveWelcome"]').click();
    await waitUntil(() => state.welcomePatches.length === 2, 8000, 'save welcome enabled');
    assert.equal(state.welcomePatches[1].body.enabled, true);
    assert.equal(state.welcomePatches[1].body.description, 'Hello new friends');
    await waitUntil(async () => !(await host.locator('[data-act="saveWelcome"]').isDisabled()), 8000, 'save welcome idle');
    await waitNotice('Saved welcome screen.');
    await setValue('#welcomeDesc', 'x'.repeat(141));
    await host.locator('[data-act="saveWelcome"]').click();
    await waitNotice('Description must be 140 characters or less.');
    assert.equal(state.welcomePatches.length, 2, 'long welcome description makes no request');
    await setValue('#welcomeDesc', 'Hi');
    await setValue('#welcomeChannels', 'abc | text');
    await host.locator('[data-act="saveWelcome"]').click();
    await waitNotice('Channel ID must be 15 to 22 digits.');
    await setValue('#welcomeChannels', '123456789012345678');
    await host.locator('[data-act="saveWelcome"]').click();
    await waitNotice('Each line needs a channel ID, text and emoji, separated by |.');
    await setValue('#welcomeChannels', '123456789012345678 | ');
    await host.locator('[data-act="saveWelcome"]').click();
    await waitNotice('Add a description for each welcome channel.');
    await setValue('#welcomeChannels', '123456789012345678 | ' + 'x'.repeat(51));
    await host.locator('[data-act="saveWelcome"]').click();
    await waitNotice('Channel description must be 50 characters or less.');
    const sixLines = Array.from({ length: 6 }, (_, i) => '123456789012345' + String(i).padStart(2, '0') + ' | text').join('\n');
    await setValue('#welcomeChannels', sixLines);
    await host.locator('[data-act="saveWelcome"]').click();
    await waitNotice('Welcome screen channels must be 5 or less.');
    assert.equal(state.welcomePatches.length, 2, 'bad welcome input makes no request');
    state.welcomeForbidden = true;
    await setValue('#welcomeDesc', 'Hi');
    await setValue('#welcomeChannels', A + ' | Rules');
    await host.locator('[data-act="saveWelcome"]').click();
    await waitUntil(() => state.welcomePatches.length === 3, 8000, 'forbidden save welcome');
    await waitNotice('No permission to edit the welcome screen.');
    await host.locator('[data-act="loadWelcome"]').click();
    await waitUntil(() => state.welcomeReads.length === 2, 8000, 'forbidden load welcome');
    await waitNotice('No permission to read the welcome screen.');
    state.welcomeForbidden = false;
    state.welcomeEmpty = true;
    await host.locator('[data-act="loadWelcome"]').click();
    await waitUntil(() => state.welcomeReads.length === 3, 8000, 'empty welcome');
    await waitNotice('No welcome screen set yet.');
    assert.match(await text('#welcomeNote'), /No welcome screen set yet\./);
    assert.equal(await host.locator('#welcomeDesc').inputValue(), '');
    assert.equal(await host.locator('#welcomeChannels').inputValue(), '');
    state.welcomeEmpty = false;
    await host.locator('[data-act="loadWelcome"]').click();
    await waitUntil(() => state.welcomeReads.length === 4, 8000, 'welcome again');
    await waitNotice('Loaded welcome screen.');
    state.directChannel = true;
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Direct messages are blocked.');
    await host.locator('[data-act="loadAutoMod"]').click();
    await waitNotice('Auto mod works in a server channel.');
    await host.locator('[data-act="createAutoMod"]').click();
    await waitNotice('Auto mod works in a server channel.');
    await host.locator('[data-act="createChannel"]').click();
    await waitNotice('Channels work in a server channel.');
    await host.locator('[data-act="loadSounds"]').click();
    await waitNotice('Soundboard works in a server channel.');
    await host.locator('[data-act="addSound"]').click();
    await waitNotice('Soundboard works in a server channel.');
    await host.locator('[data-act="loadWelcome"]').click();
    await waitNotice('Welcome screen works in a server channel.');
    await host.locator('[data-act="saveWelcome"]').click();
    await waitNotice('Welcome screen works in a server channel.');
    state.directChannel = false;
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    console.log('D) welcome ok');

    // E) Reload and clear saved.
    await setValue('#autoModName', 'Block bad words');
    await setValue('#autoModKeywords', 'badword');
    await setValue('#autoModAlertChannel', A);
    await setValue('#channelNewName', 'new-chat');
    await setValue('#channelNewTopic', 'hello');
    await setValue('#channelDeleteId', CHANNEL_NEW);
    await setValue('#channelDeleteReason', 'old channel');
    await setValue('#soundName', 'Air horn');
    await setValue('#soundVolume', '50');
    await setValue('#soundEmoji', '🔊');
    await setValue('#welcomeDesc', 'Hello new friends');
    await setValue('#welcomeChannels', A + ' | Read the rules | 📜');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#autoModName').inputValue(), '');
    assert.equal(await host.locator('#autoModKeywords').inputValue(), '');
    assert.equal(await host.locator('#autoModTrigger').inputValue(), 'keyword');
    assert.equal(await host.locator('#autoModAction').inputValue(), 'block');
    assert.equal(await host.locator('#autoModMention').inputValue(), '5');
    assert.equal(await host.locator('#autoModMinutes').inputValue(), '60');
    assert.equal(await host.locator('#autoModEnabled').isChecked(), true);
    assert.match(await host.locator('#autoModHint').textContent(), /optional · list, create or edit auto mod rules/);
    assert.match(await host.locator('#autoModNote').textContent(), /Load the server auto mod rules with a saved token\./);
    assert.equal(await host.locator('#autoModList .automod-row').count(), 0);
    assert.equal(await host.locator('#channelNewName').inputValue(), '');
    assert.equal(await host.locator('#channelNewType').inputValue(), 'text');
    assert.equal(await host.locator('#channelNewTopic').inputValue(), '');
    assert.equal(await host.locator('#channelNewSlow').inputValue(), '0');
    assert.equal(await host.locator('#channelNewNsfw').isChecked(), false);
    assert.equal(await host.locator('#channelNewUserLimit').inputValue(), '0');
    assert.equal(await host.locator('#channelDeleteId').inputValue(), '');
    assert.equal(await host.locator('#channelDeleteReason').inputValue(), '');
    assert.equal(await host.locator('#channelResult').isHidden(), true);
    assert.match(await host.locator('#channelsHint').textContent(), /optional · create or delete a channel/);
    assert.match(await host.locator('#channelsNote').textContent(), /Create a channel or delete one with a saved token\./);
    assert.equal(await host.locator('#soundName').inputValue(), '');
    assert.equal(await host.locator('#soundVolume').inputValue(), '100');
    assert.equal(await host.locator('#soundEmoji').inputValue(), '');
    assert.match(await host.locator('#soundboardHint').textContent(), /optional · list, add, send or edit sounds/);
    assert.match(await host.locator('#soundboardNote').textContent(), /Load the server soundboard sounds with a saved token\./);
    assert.match(await host.locator('#soundFileNote').textContent(), /Pick an mp3 or ogg file up to 512 KB\./);
    assert.equal(await host.locator('#soundList .sound-row').count(), 0);
    assert.equal(await host.locator('#defaultSoundList .default-sound-row').count(), 0);
    assert.equal(await host.locator('#welcomeDesc').inputValue(), '');
    assert.equal(await host.locator('#welcomeChannels').inputValue(), '');
    assert.equal(await host.locator('#welcomeEnabled').isChecked(), false);
    assert.match(await host.locator('#welcomeHint').textContent(), /optional · welcome screen text and channels/);
    assert.match(await host.locator('#welcomeNote').textContent(), /Load the server welcome screen with a saved token\./);
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('autoModBox');
    await openFold('channelsBox');
    await openFold('soundboardBox');
    await openFold('welcomeBox');
    await setValue('#autoModName', 'Block bad words');
    await setValue('#channelNewName', 'new-chat');
    await setValue('#soundName', 'Air horn');
    await setValue('#welcomeDesc', 'Hello new friends');
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host.locator('#autoModName').inputValue(), '');
    assert.equal(await host.locator('#autoModKeywords').inputValue(), '');
    assert.equal(await host.locator('#autoModTrigger').inputValue(), 'keyword');
    assert.equal(await host.locator('#autoModAction').inputValue(), 'block');
    assert.equal(await host.locator('#autoModMention').inputValue(), '5');
    assert.equal(await host.locator('#autoModMinutes').inputValue(), '60');
    assert.equal(await host.locator('#autoModEnabled').isChecked(), true);
    assert.equal(await host.locator('#channelNewName').inputValue(), '');
    assert.equal(await host.locator('#channelNewType').inputValue(), 'text');
    assert.equal(await host.locator('#channelNewSlow').inputValue(), '0');
    assert.equal(await host.locator('#channelDeleteId').inputValue(), '');
    assert.equal(await host.locator('#soundName').inputValue(), '');
    assert.equal(await host.locator('#soundVolume').inputValue(), '100');
    assert.equal(await host.locator('#soundEmoji').inputValue(), '');
    assert.equal(await host.locator('#welcomeDesc').inputValue(), '');
    assert.equal(await host.locator('#welcomeChannels').inputValue(), '');
    assert.equal(await host.locator('#welcomeEnabled').isChecked(), false);
    assert.match(await host.locator('#autoModHint').textContent(), /optional · list, create or edit auto mod rules/);
    assert.match(await host.locator('#autoModNote').textContent(), /Load the server auto mod rules with a saved token\./);
    assert.match(await host.locator('#channelsHint').textContent(), /optional · create or delete a channel/);
    assert.match(await host.locator('#channelsNote').textContent(), /Create a channel or delete one with a saved token\./);
    assert.match(await host.locator('#soundboardHint').textContent(), /optional · list, add, send or edit sounds/);
    assert.match(await host.locator('#soundboardNote').textContent(), /Load the server soundboard sounds with a saved token\./);
    assert.match(await host.locator('#welcomeHint').textContent(), /optional · welcome screen text and channels/);
    assert.match(await host.locator('#welcomeNote').textContent(), /Load the server welcome screen with a saved token\./);
    await openFold('autoModBox');
    await host.locator('[data-act="loadAutoMod"]').click();
    await waitNotice('Add a token in token mode to load auto mod rules.');
    await setValue('#autoModName', 'Rule');
    await setValue('#autoModKeywords', 'bad');
    await host.locator('[data-act="createAutoMod"]').click();
    await waitNotice('Add a token in token mode to create a rule.');
    await openFold('channelsBox');
    await setValue('#channelNewName', 'new-chat');
    await host.locator('[data-act="createChannel"]').click();
    await waitNotice('Add a token in token mode to create a channel.');
    await setValue('#channelDeleteId', CHANNEL_NEW);
    await host.locator('[data-act="deleteChannel"]').click();
    await waitNotice('The token must have three parts separated by dots.');
    await openFold('soundboardBox');
    await host.locator('[data-act="loadSounds"]').click();
    await waitNotice('Add a token in token mode to load sounds.');
    await host.locator('[data-act="loadDefaultSounds"]').click();
    await waitNotice('Add a token in token mode to load default sounds.');
    await setValue('#soundName', 'Air horn');
    await host.locator('[data-act="addSound"]').click();
    await waitNotice('Add a token in token mode to add a sound.');
    await openFold('welcomeBox');
    await host.locator('[data-act="loadWelcome"]').click();
    await waitNotice('Add a token in token mode to load the welcome screen.');
    await setValue('#welcomeDesc', 'Hi');
    await host.locator('[data-act="saveWelcome"]').click();
    await waitNotice('Add a token in token mode to save the welcome screen.');
    console.log('E) reload and clear saved ok');

    // F) Renders.
    await tokenSetup(t);
    await openFold('autoModBox');
    await host.locator('[data-act="loadAutoMod"]').click();
    await waitUntil(() => state.autoModReads.length === 5, 8000, 'auto mod for render');
    await waitNotice('Loaded 2 auto mod rules.');
    await openFold('channelsBox');
    await setValue('#channelNewName', 'new-chat');
    await setValue('#channelNewTopic', 'hello');
    await host.locator('[data-act="createChannel"]').click();
    await waitUntil(() => state.channelPosts.length === 4, 8000, 'channel for render');
    await waitNotice('Created #new-chat.');
    await openFold('soundboardBox');
    await host.locator('[data-act="loadSounds"]').click();
    await waitUntil(() => state.soundReads.length === 5, 8000, 'sounds for render');
    await waitNotice('Loaded 2 sounds.');
    await host.locator('[data-act="loadDefaultSounds"]').click();
    await waitUntil(() => state.defaultSoundReads.length === 2, 8000, 'default sounds for render');
    await waitNotice('Loaded 2 default sounds.');
    await openFold('welcomeBox');
    await host.locator('[data-act="loadWelcome"]').click();
    await waitUntil(() => state.welcomeReads.length === 5, 8000, 'welcome for render');
    await waitNotice('Loaded welcome screen.');
    await setValue('#autoModName', 'Block bad words');
    await setValue('#autoModKeywords', 'badword, scam*');
    await setValue('#autoModAlertChannel', A);
    await setValue('#soundName', 'Air horn');
    await setValue('#soundVolume', '50');
    await setValue('#soundEmoji', '🔊');
    await setValue('#messages', '**gm chat** channel tools are ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round134-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round134-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round134-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #autoModBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const s = shellNode.getBoundingClientRect();
        const boxes = ['autoModBox', 'channelsBox', 'soundboardBox', 'welcomeBox'].map((id) => {
          const node = document.querySelector('#discord-spammer-host #' + id);
          const b = node.getBoundingClientRect();
          return {
            id,
            inside: b.left >= s.left - 1 && b.right <= s.right + 1,
            noSideScroll: node.scrollWidth <= node.clientWidth + 1,
          };
        });
        return {
          boxes,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      for (const box of fit.boxes) {
        assert.equal(box.inside, true, size.file + ': ' + box.id + ' fits inside the shell');
        assert.equal(box.noSideScroll, true, size.file + ': ' + box.id + ' has no sideways scroll');
      }
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #autoModBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round134-automod-1440x900.png') });
    console.log('render: panel-round134-automod-1440x900.png');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #soundboardBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round134-soundboard-1440x900.png') });
    console.log('render: panel-round134-soundboard-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round134 ok · auto mod, channels, soundboard and welcome screen');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round134:', error.message); process.exit(1); });
