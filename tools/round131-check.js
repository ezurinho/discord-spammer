'use strict';

// Round 131, real check in headless Chromium (preview.html, mock Discord):
// A) Channel edit: load, hint, save only changes, no changes, bad input, 403, DM.
// B) Role counts: load roles, load counts, rows, empty.
// C) Perms: channel member, implicit=false, guild role admin, zero, bad IDs.
// D) Member lookup by ID: find, row, bad ID, empty.
// E) Reload and clear saved.
// F) Renders at 1920, 1440 and 390 px plus the channel edit and perms folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const ROLE1 = '423456789012345678';
const ROLE2 = '433456789012345678';
const USER = '300234059000000001';
const TOKEN = 'test-token.payload.signature';

const ROLES = () => [
  { id: GUILD, name: '@everyone', color: 0, position: 0, managed: false, mentionable: false },
  { id: ROLE1, name: 'Mods', color: 16711680, position: 5, managed: true, mentionable: true },
  { id: ROLE2, name: 'News', color: 0, position: 2, managed: false, mentionable: false },
];
const COUNTS = () => ({ [ROLE1]: 12, [ROLE2]: 1 });
const MEMBER = () => ({
  user: { id: USER, username: 'bob', global_name: 'Bob', bot: false },
  nick: 'Bobby',
  joined_at: '2026-12-20T10:00:00.000Z',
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
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles' && parts[6] === 'member-counts') {
      state.countReads.push({ url: req.url(), headers: req.headers() });
      const body = state.countsEmpty ? {} : COUNTS();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles' && parts.length === 6) {
      state.roleReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(ROLES()) });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'permissions' && parts[6] === 'member' && parts[7] === USER) {
      const q = Object.fromEntries(url.searchParams.entries());
      state.permReads.push({ url: req.url(), headers: req.headers(), q });
      const body = state.permsZero ? { permissions: '0' } : { permissions: '3072' };
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'permissions' && parts[6] === 'role' && parts[7] === ROLE1) {
      const q = Object.fromEntries(url.searchParams.entries());
      state.permReads.push({ url: req.url(), headers: req.headers(), q });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ permissions: '8' }) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'permissions' && parts[6] === 'role' && parts[7] === ROLE1) {
      const q = Object.fromEntries(url.searchParams.entries());
      state.permReads.push({ url: req.url(), headers: req.headers(), q });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ permissions: '8' }) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] === USER) {
      state.memberReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(MEMBER()) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'channels' && parts[4] === A) {
      const body = req.postDataJSON();
      state.channelPatches.push({ url: req.url(), headers: req.headers(), body });
      if (state.saveForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          id: A,
          name: body.name || 'general',
          topic: body.topic !== undefined ? body.topic : 'Old topic',
          nsfw: body.nsfw !== undefined ? body.nsfw : false,
          rate_limit_per_user: body.rate_limit_per_user !== undefined ? body.rate_limit_per_user : 0,
        }),
      });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      state.channelGets.push({ url: req.url(), headers: req.headers() });
      const body = state.directChannel
        ? { id: A, name: 'dm', type: 1, recipients: [] }
        : { id: A, name: 'general', type: 0, guild_id: GUILD, topic: 'Old topic', nsfw: false, rate_limit_per_user: 0 };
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
    channelPatches: [],
    roleReads: [],
    countReads: [],
    permReads: [],
    memberReads: [],
    countsEmpty: false,
    permsZero: false,
    saveForbidden: false,
    directChannel: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold } = t;

    // A) Channel edit.
    await tokenSetup(t);
    state.channelGets.length = 0;
    await openFold('channelEditBox');
    assert.match(await text('#channelEditHint'), /optional · rename, topic, slowmode or nsfw/);
    assert.match(await host.locator('#channelEditNote').textContent(), /Load the target channel to edit it\./);
    await host.locator('[data-act="loadChannelEdit"]').click();
    await waitUntil(() => state.channelGets.length === 1, 8000, 'channel load');
    assert.equal(state.channelGets[0].url, 'https://discord.com/api/v9/channels/' + A);
    assert.equal(state.channelGets[0].headers.authorization, TOKEN);
    await waitNotice('Channel loaded.');
    assert.match(await text('#channelEditNote'), /Editing #general\./);
    assert.equal(await host.locator('#channelEditName').inputValue(), 'general');
    assert.equal(await host.locator('#channelEditTopic').inputValue(), 'Old topic');
    assert.equal(await host.locator('#channelEditSlow').inputValue(), '0');
    assert.equal(await host.locator('#channelEditNsfw').isChecked(), false);
    assert.equal(await text('#channelEditHint'), 'no changes yet');
    await setValue('#channelEditName', 'news');
    await setValue('#channelEditTopic', 'Fresh topic');
    await setValue('#channelEditSlow', '10');
    await setSwitch('channelEditNsfw', true);
    assert.equal(await text('#channelEditHint'), 'renames to "news" · changes the topic · slowmode 10 s · marks NSFW');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitUntil(() => state.channelPatches.length === 1, 8000, 'channel save');
    assert.equal(state.channelPatches[0].url, 'https://discord.com/api/v9/channels/' + A);
    assert.equal(state.channelPatches[0].headers.authorization, TOKEN);
    assert.deepEqual(state.channelPatches[0].body, { name: 'news', topic: 'Fresh topic', nsfw: true, rate_limit_per_user: 10 });
    await waitNotice('Channel updated.');
    assert.match(await text('#channelEditNote'), /Saved #news\./);
    assert.match(await text('#log'), /updated channel #news \(/);
    assert.equal(await text('#channelEditHint'), 'no changes yet');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Nothing changed.');
    assert.equal(state.channelPatches.length, 1, 'no changes makes no request');
    await setValue('#channelEditName', '');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Add a channel name.');
    assert.equal(state.channelPatches.length, 1, 'empty name makes no request');
    await setValue('#channelEditName', 'x'.repeat(101));
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Channel name must be 1 to 100 characters.');
    await setValue('#channelEditName', 'news');
    await setValue('#channelEditTopic', 'x'.repeat(1025));
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Topic must be 0 to 1024 characters.');
    await setValue('#channelEditTopic', 'Fresh topic');
    await setValue('#channelEditSlow', '21601');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitNotice('Slowmode must be 0 to 21600 seconds.');
    await setValue('#channelEditSlow', '10');
    state.saveForbidden = true;
    await setValue('#channelEditName', 'news2');
    await host.locator('[data-act="saveChannelEdit"]').click();
    await waitUntil(() => state.channelPatches.length === 2, 8000, 'forbidden save');
    await waitNotice('No permission to edit that channel.');
    assert.match(await text('#channelEditNote'), /No permission to edit that channel\./);
    assert.match(await text('#log'), /Channel save failed: No permission to edit that channel\./);
    state.saveForbidden = false;
    await setValue('#channelEditName', 'news');
    state.directChannel = true;
    await host.locator('[data-act="loadChannelEdit"]').click();
    await waitUntil(() => state.channelGets.length === 2, 8000, 'dm channel load');
    await waitNotice('Channel edit works in a server channel.');
    assert.match(await text('#channelEditNote'), /Channel edit works in a server channel\./);
    state.directChannel = false;
    console.log('A) channel edit ok');

    // B) Role counts.
    await openFold('rolesBox');
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length === 1, 8000, 'roles load');
    await waitNotice('Loaded 3 roles.');
    await host.locator('[data-act="loadRoleCounts"]').click();
    await waitUntil(() => state.countReads.length === 1, 8000, 'role counts load');
    assert.equal(state.countReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles/member-counts');
    assert.equal(state.countReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded role counts.');
    assert.match(await text('#rolesNote'), /2 role counts loaded\./);
    const roleText = await text('#roleList');
    assert.match(roleText, /position 5 · mentionable · 12 members/);
    assert.match(roleText, /position 2 · 1 member/);
    assert.match(await text('#log'), /loaded role counts/);
    state.countsEmpty = true;
    await host.locator('[data-act="loadRoleCounts"]').click();
    await waitUntil(() => state.countReads.length === 2, 8000, 'empty role counts');
    await waitNotice('No role counts found.');
    assert.match(await text('#rolesNote'), /No role counts found\./);
    state.countsEmpty = false;
    await host.locator('[data-act="loadRoleCounts"]').click();
    await waitUntil(() => state.countReads.length === 3, 8000, 'role counts again');
    await waitNotice('Loaded role counts.');
    console.log('B) role counts ok');

    // C) Perms.
    await openFold('permsBox');
    assert.match(await text('#permsHint'), /optional · check member or role permissions/);
    assert.match(await host.locator('#permsNote').textContent(), /Check a member or role with a saved token\./);
    await setValue('#permsId', USER);
    assert.equal(await text('#permsHint'), 'checks member ' + USER + ' in this channel');
    await host.locator('[data-act="checkPermissions"]').click();
    await waitUntil(() => state.permReads.length === 1, 8000, 'channel member perms');
    assert.equal(state.permReads[0].url, 'https://discord.com/api/v9/channels/' + A + '/permissions/member/' + USER);
    assert.equal(state.permReads[0].headers.authorization, TOKEN);
    await waitNotice('Found 2 permissions.');
    assert.match(await text('#permsNote'), /2 permissions in this channel\./);
    assert.equal(await host.locator('#permsList .perm-row').count(), 3);
    const permText = await text('#permsList');
    assert.match(permText, /2 permissions/);
    assert.match(permText, /raw 3072/);
    assert.match(permText, /View Channel/);
    assert.match(permText, /VIEW_CHANNEL/);
    assert.match(permText, /Send Messages/);
    assert.match(permText, /SEND_MESSAGES/);
    assert.match(await text('#log'), new RegExp('checked member ' + USER + ' · 2 permissions'));
    await setSwitch('permsImplicit', true);
    await host.locator('[data-act="checkPermissions"]').click();
    await waitUntil(() => state.permReads.length === 2, 8000, 'implicit false perms');
    assert.equal(state.permReads[1].url, 'https://discord.com/api/v9/channels/' + A + '/permissions/member/' + USER + '?implicit=false');
    await waitNotice('Found 2 permissions.');
    await setSwitch('permsImplicit', false);
    await setValue('#permsTarget', 'role');
    await setValue('#permsScope', 'guild');
    await setValue('#permsId', ROLE1);
    assert.equal(await text('#permsHint'), 'checks role ' + ROLE1 + ' in this server');
    await host.locator('[data-act="checkPermissions"]').click();
    await waitUntil(() => state.permReads.length === 3, 8000, 'guild role perms');
    assert.equal(state.permReads[2].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/permissions/role/' + ROLE1);
    await waitNotice('Found 1 permission.');
    assert.match(await text('#permsNote'), /Administrator · all permissions\./);
    const adminText = await text('#permsList');
    assert.match(adminText, /Administrator/);
    assert.match(adminText, /ADMINISTRATOR/);
    assert.match(adminText, /raw 8/);
    state.permsZero = true;
    await setValue('#permsTarget', 'member');
    await setValue('#permsScope', 'channel');
    await setValue('#permsId', USER);
    await host.locator('[data-act="checkPermissions"]').click();
    await waitUntil(() => state.permReads.length === 4, 8000, 'zero perms');
    await waitNotice('No permissions.');
    assert.match(await text('#permsNote'), /No permissions\./);
    assert.equal(await host.locator('#permsList').isHidden(), true);
    state.permsZero = false;
    await setValue('#permsId', 'abc');
    await host.locator('[data-act="checkPermissions"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    assert.equal(state.permReads.length, 4, 'bad user ID makes no request');
    await setValue('#permsTarget', 'role');
    await host.locator('[data-act="checkPermissions"]').click();
    await waitNotice('Role ID must be 15 to 22 digits.');
    assert.equal(state.permReads.length, 4, 'bad role ID makes no request');
    await setValue('#permsTarget', 'member');
    await setValue('#permsId', '');
    await host.locator('[data-act="checkPermissions"]').click();
    await waitNotice('Add a user or role ID.');
    assert.equal(state.permReads.length, 4, 'empty ID makes no request');
    await setValue('#permsId', USER);
    await host.locator('[data-act="checkPermissions"]').click();
    await waitUntil(() => state.permReads.length === 5, 8000, 'perms for render');
    await waitNotice('Found 2 permissions.');
    console.log('C) perms ok');

    // D) Member lookup by ID.
    await openFold('membersBox');
    await setValue('#memberLookupId', USER);
    await host.locator('[data-act="findMember"]').click();
    await waitUntil(() => state.memberReads.length === 1, 8000, 'member lookup');
    assert.equal(state.memberReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/' + USER);
    assert.equal(state.memberReads[0].headers.authorization, TOKEN);
    await waitNotice('Found @Bobby.');
    assert.match(await text('#membersNote'), /1 member loaded\./);
    assert.equal(await host.locator('#memberList .member-row').count(), 1);
    const memberText = await text('#memberList');
    assert.match(memberText, /@Bobby/);
    assert.match(memberText, new RegExp('ID ' + USER + ' · @bob'));
    assert.match(memberText, /joined 2026-12-20/);
    assert.match(await text('#log'), new RegExp('found member ' + USER));
    await setValue('#memberLookupId', 'abc');
    await host.locator('[data-act="findMember"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    assert.equal(state.memberReads.length, 1, 'bad lookup ID makes no request');
    await setValue('#memberLookupId', '');
    await host.locator('[data-act="findMember"]').click();
    await waitNotice('Add a user ID to find.');
    assert.equal(state.memberReads.length, 1, 'empty lookup ID makes no request');
    await setValue('#memberLookupId', USER);
    await host.locator('[data-act="findMember"]').click();
    await waitUntil(() => state.memberReads.length === 2, 8000, 'member lookup again');
    await waitNotice('Found @Bobby.');
    console.log('D) member lookup ok');

    // E) Reload and clear saved.
    await openFold('channelEditBox');
    await host.locator('[data-act="loadChannelEdit"]').click();
    await waitUntil(() => state.channelGets.length === 3, 8000, 'channel before reload');
    await waitNotice('Channel loaded.');
    await setValue('#channelEditName', 'news');
    await setValue('#channelEditTopic', 'Fresh topic');
    await setValue('#channelEditSlow', '10');
    await setSwitch('channelEditNsfw', true);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#channelEditName').inputValue(), '');
    assert.equal(await host.locator('#channelEditTopic').inputValue(), '');
    assert.equal(await host.locator('#channelEditSlow').inputValue(), '0');
    assert.equal(await host.locator('#channelEditNsfw').isChecked(), false);
    assert.match(await host.locator('#channelEditHint').textContent(), /optional · rename, topic, slowmode or nsfw/);
    assert.match(await host.locator('#channelEditNote').textContent(), /Load the target channel to edit it\./);
    assert.match(await host.locator('#permsHint').textContent(), /optional · check member or role permissions/);
    assert.match(await host.locator('#permsNote').textContent(), /Check a member or role with a saved token\./);
    assert.equal(await host.locator('#permsList .perm-row').count(), 0);
    assert.equal(await host.locator('#memberLookupId').inputValue(), '');
    assert.equal(await host.locator('#roleList .role-row').count(), 0);
    assert.match(await host.locator('#rolesNote').textContent(), /Load the server roles with a saved token\./);
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('channelEditBox');
    await openFold('rolesBox');
    await openFold('permsBox');
    await openFold('membersBox');
    await setValue('#channelEditName', 'news');
    await setValue('#channelEditTopic', 'Fresh topic');
    await setValue('#channelEditSlow', '10');
    await setSwitch('channelEditNsfw', true);
    await setValue('#permsId', USER);
    await setValue('#memberLookupId', USER);
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host.locator('#channelEditName').inputValue(), '');
    assert.equal(await host.locator('#channelEditTopic').inputValue(), '');
    assert.equal(await host.locator('#channelEditSlow').inputValue(), '0');
    assert.equal(await host.locator('#channelEditNsfw').isChecked(), false);
    assert.match(await host.locator('#channelEditHint').textContent(), /optional · rename, topic, slowmode or nsfw/);
    assert.match(await host.locator('#channelEditNote').textContent(), /Load the target channel to edit it\./);
    assert.equal(await host.locator('#permsId').inputValue(), '');
    assert.equal(await host.locator('#permsTarget').inputValue(), 'member');
    assert.equal(await host.locator('#permsScope').inputValue(), 'channel');
    assert.equal(await host.locator('#permsImplicit').isChecked(), false);
    assert.match(await host.locator('#permsHint').textContent(), /optional · check member or role permissions/);
    assert.match(await host.locator('#permsNote').textContent(), /Check a member or role with a saved token\./);
    assert.equal(await host.locator('#permsList .perm-row').count(), 0);
    assert.equal(await host.locator('#memberLookupId').inputValue(), '');
    assert.match(await host.locator('#rolesNote').textContent(), /Load the server roles with a saved token\./);
    await openFold('channelEditBox');
    await host.locator('[data-act="loadChannelEdit"]').click();
    await waitNotice('Add a token in token mode to load the channel.');
    await openFold('rolesBox');
    await host.locator('[data-act="loadRoleCounts"]').click();
    await waitNotice('Add a token in token mode to load role counts.');
    await openFold('permsBox');
    await setValue('#permsId', USER);
    await host.locator('[data-act="checkPermissions"]').click();
    await waitNotice('Add a token in token mode to check permissions.');
    await openFold('membersBox');
    await setValue('#memberLookupId', USER);
    await host.locator('[data-act="findMember"]').click();
    await waitNotice('Add a token in token mode to find a member.');
    console.log('E) reload and clear saved ok');

    // F) Renders.
    await tokenSetup(t);
    await openFold('rolesBox');
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length === 2, 8000, 'roles for render');
    await waitNotice('Loaded 3 roles.');
    await host.locator('[data-act="loadRoleCounts"]').click();
    await waitUntil(() => state.countReads.length === 4, 8000, 'counts for render');
    await waitNotice('Loaded role counts.');
    await openFold('channelEditBox');
    await host.locator('[data-act="loadChannelEdit"]').click();
    await waitUntil(() => state.channelGets.length === 5, 8000, 'channel for render');
    await waitNotice('Channel loaded.');
    await setValue('#channelEditName', 'news');
    await setValue('#channelEditTopic', 'Fresh topic');
    await setValue('#channelEditSlow', '10');
    await setSwitch('channelEditNsfw', true);
    await openFold('permsBox');
    await setValue('#permsId', USER);
    await host.locator('[data-act="checkPermissions"]').click();
    await waitUntil(() => state.permReads.length === 6, 8000, 'perms for render');
    await waitNotice('Found 2 permissions.');
    await openFold('membersBox');
    await setValue('#memberLookupId', USER);
    await host.locator('[data-act="findMember"]').click();
    await waitUntil(() => state.memberReads.length === 3, 8000, 'member for render');
    await waitNotice('Found @Bobby.');
    await setValue('#messages', '**gm chat** channel tools are ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round131-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round131-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round131-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #channelEditBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const s = shellNode.getBoundingClientRect();
        const boxes = ['channelEditBox', 'permsBox', 'rolesBox', 'membersBox'].map((id) => {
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
      const box = document.querySelector('#discord-spammer-host #channelEditBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round131-channel-1440x900.png') });
    console.log('render: panel-round131-channel-1440x900.png');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #permsBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round131-perms-1440x900.png') });
    console.log('render: panel-round131-perms-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round131 ok · channel edit, role counts, permission checks and member lookup');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round131:', error.message); process.exit(1); });
