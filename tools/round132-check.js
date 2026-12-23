'use strict';

// Round 132, real check in headless Chromium (preview.html, mock Discord):
// A) Moderation: timeout, remove timeout, kick, ban, unban, ban list, unban row, errors, DM.
// B) Role management: create role, delete role two-step, member roles add and remove, errors.
// C) Invite upgrades: role IDs and target user IDs on create, check invite, copy, errors.
// D) Search filters: @everyone, NSFW, link host and file name, more results, errors.
// E) Reload and clear saved.
// F) Renders at 1920, 1440 and 390 px plus the moderation and roles folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const ROLE1 = '423456789012345678';
const ROLE2 = '433456789012345678';
const ROLE3 = '443456789012345678';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const TOKEN = 'test-token.payload.signature';

const ROLES = () => [
  { id: GUILD, name: '@everyone', color: 0, position: 0, managed: false, mentionable: false },
  { id: ROLE1, name: 'Mods', color: 16711680, position: 5, managed: true, mentionable: true },
  { id: ROLE2, name: 'Helpers', color: 0, position: 2, managed: false, mentionable: false },
];
const BANS = () => [
  { user: { id: USER, username: 'bob', global_name: 'Bob' }, reason: 'spam' },
  { user: { id: USER2, username: 'ann' } },
];
const INVITE = () => ({
  code: 'abc123',
  type: 0,
  guild: { id: GUILD, name: 'Test Server' },
  channel: { id: A, name: 'general', type: 0 },
  inviter: { id: USER, username: 'bob', global_name: 'Bob' },
  approximate_member_count: 120,
  approximate_presence_count: 34,
  expires_at: '2026-12-30T00:00:00+00:00',
  roles: [{ id: ROLE1, name: 'Mods' }],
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
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'bans' && parts.length === 6) {
      state.banReads.push({ url: req.url(), headers: req.headers() });
      const body = state.bansEmpty ? [] : BANS();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    }
    if (req.method() === 'PUT' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'bans' && parts[6]) {
      state.banWrites.push({ url: req.url(), headers: req.headers(), body: req.postDataJSON() });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'bans' && parts[6]) {
      state.unbans.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] && parts.length === 7) {
      state.kicks.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] && parts.length === 7) {
      state.timeouts.push({ url: req.url(), headers: req.headers(), body: req.postDataJSON() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({}) });
    }
    if ((req.method() === 'PUT' || req.method() === 'DELETE') && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] && parts[7] === 'roles' && parts[8]) {
      state.memberRoleWrites.push({ method: req.method(), url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles' && parts.length === 6) {
      state.roleReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(ROLES()) });
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles') {
      const body = req.postDataJSON();
      state.rolePosts.push({ url: req.url(), headers: req.headers(), body });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: ROLE3, name: body.name, color: body.color || 0, position: 1, managed: false, mentionable: !!body.mentionable }),
      });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles' && parts[6]) {
      state.roleDeletes.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'invites') {
      const body = req.postDataJSON();
      state.invitePosts.push({ url: req.url(), headers: req.headers(), body });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ code: 'abc123', channel: { id: A }, max_age: body.max_age, max_uses: body.max_uses, temporary: !!body.temporary }),
      });
    }
    if (req.method() === 'GET' && parts[3] === 'invites' && parts[4]) {
      state.inviteReads.push({ url: req.url(), headers: req.headers() });
      if (state.inviteMissing) {
        return route.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Unknown Invite', code: 10006 }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(INVITE()) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'messages' && parts[6] === 'search') {
      const q = Object.fromEntries(url.searchParams.entries());
      state.searchReads.push({ url: req.url(), headers: req.headers(), q });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ total_results: 0, messages: [] }) });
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
    banReads: [],
    banWrites: [],
    unbans: [],
    kicks: [],
    timeouts: [],
    memberRoleWrites: [],
    roleReads: [],
    rolePosts: [],
    roleDeletes: [],
    invitePosts: [],
    inviteReads: [],
    searchReads: [],
    bansEmpty: false,
    inviteMissing: false,
    directChannel: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold } = t;

    // A) Moderation.
    await tokenSetup(t);
    await openFold('modBox');
    assert.match(await text('#modHint'), /optional · timeout, kick, ban or unban/);
    assert.match(await host.locator('#modNote').textContent(), /Pick an action and a user ID\./);
    await host.locator('[data-act="runModAction"]').click();
    await waitNotice('Add a user ID.');
    await setValue('#modUserId', 'abc');
    assert.equal(await text('#modHint'), 'user ID must be 15 to 22 digits');
    await host.locator('[data-act="runModAction"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    await setValue('#modUserId', USER);
    assert.equal(await text('#modHint'), 'timeout user ' + USER + ' for 60 min');
    await host.locator('[data-act="runModAction"]').click();
    await waitUntil(() => state.timeouts.length === 1, 8000, 'timeout');
    assert.equal(state.timeouts[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/' + USER);
    assert.equal(state.timeouts[0].headers.authorization, TOKEN);
    assert.match(state.timeouts[0].body.communication_disabled_until, /^\d{4}-\d{2}-\d{2}T/);
    await waitNotice('Timed out user ' + USER + ' for 60 min.');
    assert.match(await text('#modNote'), new RegExp('Timed out user ' + USER + ' for 60 min\\.'));
    assert.match(await text('#log'), new RegExp('timed out user ' + USER + ' for 60 min'));
    await setValue('#modMinutes', '0');
    assert.equal(await text('#modHint'), 'timeout minutes must be 1 to 40320');
    await host.locator('[data-act="runModAction"]').click();
    await waitNotice('Timeout minutes must be 1 to 40320.');
    assert.equal(state.timeouts.length, 1, 'bad minutes makes no request');
    await setValue('#modMinutes', '60');
    await setValue('#modAction', 'untimeout');
    assert.equal(await text('#modHint'), 'remove timeout for user ' + USER);
    await host.locator('[data-act="runModAction"]').click();
    await waitUntil(() => state.timeouts.length === 2, 8000, 'untimeout');
    assert.deepEqual(state.timeouts[1].body, { communication_disabled_until: null });
    await waitNotice('Timeout removed for user ' + USER + '.');
    await setValue('#modAction', 'kick');
    assert.equal(await text('#modHint'), 'kick user ' + USER);
    await host.locator('[data-act="runModAction"]').click();
    await waitNotice('Press run action again to kick user ' + USER + '.');
    assert.equal(state.kicks.length, 0, 'first kick press makes no request');
    await host.locator('[data-act="runModAction"]').click();
    await waitUntil(() => state.kicks.length === 1, 8000, 'kick');
    assert.equal(state.kicks[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/' + USER);
    await waitNotice('Kicked user ' + USER + '.');
    assert.match(await text('#log'), new RegExp('kicked user ' + USER));
    await setValue('#modAction', 'ban');
    await setValue('#modDeleteSeconds', '3600');
    assert.equal(await text('#modHint'), 'ban user ' + USER + ' · delete 3600 s of messages');
    await host.locator('[data-act="runModAction"]').click();
    await waitNotice('Press run action again to ban user ' + USER + '.');
    assert.equal(state.banWrites.length, 0, 'first ban press makes no request');
    await host.locator('[data-act="runModAction"]').click();
    await waitUntil(() => state.banWrites.length === 1, 8000, 'ban');
    assert.equal(state.banWrites[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/bans/' + USER);
    assert.deepEqual(state.banWrites[0].body, { delete_message_seconds: 3600 });
    await waitNotice('Banned user ' + USER + '.');
    assert.match(await text('#log'), new RegExp('banned user ' + USER));
    await setValue('#modDeleteSeconds', '604801');
    assert.equal(await text('#modHint'), 'delete seconds must be 0 to 604800');
    await host.locator('[data-act="runModAction"]').click();
    await waitNotice('Delete seconds must be 0 to 604800.');
    assert.equal(state.banWrites.length, 1, 'bad delete seconds makes no request');
    await setValue('#modDeleteSeconds', '0');
    await setValue('#modAction', 'unban');
    assert.equal(await text('#modHint'), 'unban user ' + USER);
    await host.locator('[data-act="runModAction"]').click();
    await waitNotice('Press run action again to unban user ' + USER + '.');
    await host.locator('[data-act="runModAction"]').click();
    await waitUntil(() => state.unbans.length === 1, 8000, 'unban');
    assert.equal(state.unbans[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/bans/' + USER);
    await waitNotice('Unbanned user ' + USER + '.');
    await host.locator('[data-act="loadBans"]').click();
    await waitUntil(() => state.banReads.length === 1, 8000, 'load bans');
    assert.equal(state.banReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/bans?limit=25');
    assert.equal(state.banReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 bans.');
    assert.match(await text('#modNote'), /2 bans loaded\./);
    assert.equal(await host.locator('#banList .ban-row').count(), 2);
    const banText = await text('#banList');
    assert.match(banText, /@Bob/);
    assert.match(banText, new RegExp('ID ' + USER + ' · @bob'));
    assert.match(banText, /reason: spam/);
    assert.match(banText, /@ann/);
    assert.match(banText, /no reason/);
    assert.match(await text('#log'), /loaded 2 bans/);
    await host.locator('#banList [data-act="unbanRow"][data-id="' + USER + '"]').click();
    await waitNotice('Press unban again to unban user ' + USER + '.');
    assert.equal(state.unbans.length, 1, 'first row unban press makes no request');
    await host.locator('#banList [data-act="unbanRow"][data-id="' + USER + '"]').click();
    await waitUntil(() => state.unbans.length === 2, 8000, 'unban row');
    assert.equal(state.unbans[1].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/bans/' + USER);
    await waitNotice('Unbanned user ' + USER + '.');
    assert.equal(await host.locator('#banList .ban-row').count(), 1);
    state.bansEmpty = true;
    await host.locator('[data-act="loadBans"]').click();
    await waitUntil(() => state.banReads.length === 2, 8000, 'empty bans');
    await waitNotice('No bans found.');
    assert.match(await text('#modNote'), /No bans found\./);
    assert.equal(await host.locator('#banList').isHidden(), true);
    state.bansEmpty = false;
    await setValue('#modAction', 'timeout');
    state.directChannel = true;
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Direct messages are blocked.');
    await host.locator('[data-act="runModAction"]').click();
    await waitNotice('Moderation works in a server channel.');
    await host.locator('[data-act="loadBans"]').click();
    await waitNotice('Moderation works in a server channel.');
    state.directChannel = false;
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    console.log('A) moderation ok');

    // B) Role management.
    await openFold('rolesBox');
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length === 1, 8000, 'roles load');
    await waitNotice('Loaded 3 roles.');
    assert.equal(await host.locator('#roleList .role-row').count(), 3);
    assert.equal(await host.locator('#roleList [data-act="deleteRole"]').count(), 1, 'only the normal role has delete');
    assert.equal(await host.locator('#roleList [data-act="deleteRole"][data-id="' + ROLE2 + '"]').count(), 1);
    await setValue('#roleNewName', 'News');
    await setValue('#roleNewColor', '#ff0000');
    await setSwitch('roleNewHoist', true);
    await setSwitch('roleNewMentionable', true);
    await host.locator('[data-act="createRole"]').click();
    await waitUntil(() => state.rolePosts.length === 1, 8000, 'create role');
    assert.equal(state.rolePosts[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles');
    assert.equal(state.rolePosts[0].headers.authorization, TOKEN);
    assert.deepEqual(state.rolePosts[0].body, { name: 'News', color: 16711680, hoist: true, mentionable: true });
    await waitNotice('Created role @News.');
    assert.match(await text('#rolesNote'), /Created role @News\./);
    assert.match(await text('#log'), new RegExp('created role @News \\(' + ROLE3 + '\\)'));
    assert.equal(await host.locator('#roleList .role-row').count(), 4);
    assert.equal(await host.locator('#roleList [data-act="deleteRole"]').count(), 2);
    assert.equal(await host.locator('#roleNewName').inputValue(), '');
    assert.equal(await host.locator('#roleNewColor').inputValue(), '');
    assert.equal(await host.locator('#roleNewHoist').isChecked(), false);
    assert.equal(await host.locator('#roleNewMentionable').isChecked(), false);
    await host.locator('[data-act="createRole"]').click();
    await waitNotice('Add a role name.');
    assert.equal(state.rolePosts.length, 1, 'empty role name makes no request');
    await setValue('#roleNewName', 'Bad');
    await setValue('#roleNewColor', 'red');
    await host.locator('[data-act="createRole"]').click();
    await waitNotice('Color must be a hex color like #ff0000.');
    assert.equal(state.rolePosts.length, 1, 'bad color makes no request');
    await setValue('#roleNewColor', '');
    await host.locator('#roleList [data-act="deleteRole"][data-id="' + ROLE2 + '"]').click();
    await waitNotice('Press delete again to remove role @Helpers.');
    assert.equal(state.roleDeletes.length, 0, 'first delete press makes no request');
    assert.equal(await host.locator('#roleList [data-act="deleteRole"][data-id="' + ROLE2 + '"]').innerText(), 'sure?');
    await host.locator('#roleList [data-act="deleteRole"][data-id="' + ROLE2 + '"]').click();
    await waitUntil(() => state.roleDeletes.length === 1, 8000, 'delete role');
    assert.equal(state.roleDeletes[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles/' + ROLE2);
    await waitNotice('Deleted role @Helpers.');
    assert.match(await text('#rolesNote'), /Deleted role @Helpers\./);
    assert.match(await text('#log'), new RegExp('deleted role @Helpers \\(' + ROLE2 + '\\)'));
    assert.equal(await host.locator('#roleList .role-row').count(), 3);
    await setValue('#roleMemberUser', USER);
    await setValue('#roleMemberRole', ROLE1);
    await host.locator('[data-act="addMemberRole"]').click();
    await waitUntil(() => state.memberRoleWrites.length === 1, 8000, 'add member role');
    assert.equal(state.memberRoleWrites[0].method, 'PUT');
    assert.equal(state.memberRoleWrites[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/' + USER + '/roles/' + ROLE1);
    await waitNotice('Added role to user ' + USER + '.');
    assert.match(await text('#log'), new RegExp('added role ' + ROLE1 + ' to user ' + USER));
    await host.locator('[data-act="removeMemberRole"]').click();
    await waitUntil(() => state.memberRoleWrites.length === 2, 8000, 'remove member role');
    assert.equal(state.memberRoleWrites[1].method, 'DELETE');
    assert.equal(state.memberRoleWrites[1].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/' + USER + '/roles/' + ROLE1);
    await waitNotice('Removed role from user ' + USER + '.');
    assert.match(await text('#log'), new RegExp('removed role ' + ROLE1 + ' from user ' + USER));
    await setValue('#roleMemberUser', '');
    await host.locator('[data-act="addMemberRole"]').click();
    await waitNotice('Add a user ID.');
    await setValue('#roleMemberUser', 'abc');
    await host.locator('[data-act="addMemberRole"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    await setValue('#roleMemberUser', USER);
    await setValue('#roleMemberRole', '');
    await host.locator('[data-act="addMemberRole"]').click();
    await waitNotice('Add a role ID.');
    await setValue('#roleMemberRole', 'abc');
    await host.locator('[data-act="addMemberRole"]').click();
    await waitNotice('Role ID must be 15 to 22 digits.');
    assert.equal(state.memberRoleWrites.length, 2, 'bad member role input makes no request');
    await setValue('#roleMemberRole', ROLE1);
    console.log('B) role management ok');

    // C) Invite upgrades.
    await openFold('inviteBox');
    await setValue('#inviteRoleIds', ROLE1 + ', ' + ROLE2);
    await setValue('#inviteTargetUsers', USER);
    await host.locator('[data-act="createInvite"]').click();
    await waitUntil(() => state.invitePosts.length === 1, 8000, 'create invite');
    assert.equal(state.invitePosts[0].url, 'https://discord.com/api/v9/channels/' + A + '/invites');
    assert.deepEqual(state.invitePosts[0].body, {
      max_age: 86400,
      max_uses: 0,
      temporary: false,
      unique: false,
      role_ids: [ROLE1, ROLE2],
      target_user_ids: [USER],
    });
    await waitNotice('Created invite abc123.');
    assert.match(await text('#log'), /created invite abc123/);
    await setValue('#inviteRoleIds', 'abc');
    await host.locator('[data-act="createInvite"]').click();
    await waitNotice('Role IDs must be 15 to 22 digits, separated by commas.');
    assert.equal(state.invitePosts.length, 1, 'bad role IDs makes no request');
    await setValue('#inviteRoleIds', '');
    await setValue('#inviteTargetUsers', 'abc');
    await host.locator('[data-act="createInvite"]').click();
    await waitNotice('Target user IDs must be 15 to 22 digits, separated by commas.');
    assert.equal(state.invitePosts.length, 1, 'bad target user IDs makes no request');
    await setValue('#inviteTargetUsers', '');
    await host.locator('[data-act="checkInvite"]').click();
    await waitNotice('Add an invite code or link.');
    await setValue('#inviteCheckCode', 'not a link');
    await host.locator('[data-act="checkInvite"]').click();
    await waitNotice('Invite code is not valid.');
    assert.equal(state.inviteReads.length, 0, 'bad invite code makes no request');
    await setValue('#inviteCheckCode', 'discord.gg/abc123');
    await host.locator('[data-act="checkInvite"]').click();
    await waitUntil(() => state.inviteReads.length === 1, 8000, 'check invite');
    assert.equal(state.inviteReads[0].url, 'https://discord.com/api/v9/invites/abc123?with_counts=true');
    assert.equal(state.inviteReads[0].headers.authorization, TOKEN);
    await waitNotice('Invite checked: Test Server.');
    assert.match(await text('#inviteCheckNote'), /Invite checked: Test Server\./);
    assert.equal(await host.locator('#inviteCheckList .invite-check-row').count(), 1);
    const checkText = await text('#inviteCheckList');
    assert.match(checkText, /#Test Server/);
    assert.match(checkText, new RegExp('#general · ID ' + A + ' · by @Bob'));
    assert.match(checkText, /120 members · 34 online · expires 2026-12-30 · roles @Mods/);
    assert.match(await text('#log'), /checked invite abc123/);
    await host.locator('#inviteCheckList [data-act="copyInviteCheck"]').click();
    await waitNotice('Invite link copied.');
    assert.equal(await page.evaluate(() => window.__copied), 'https://discord.gg/abc123');
    state.inviteMissing = true;
    await setValue('#inviteCheckCode', 'gone123');
    await host.locator('[data-act="checkInvite"]').click();
    await waitUntil(() => state.inviteReads.length === 2, 8000, 'missing invite');
    await waitNotice('Invite not found. Check the code.');
    assert.match(await text('#inviteCheckNote'), /Invite not found\. Check the code\./);
    state.inviteMissing = false;
    await setValue('#inviteCheckCode', 'discord.gg/abc123');
    await host.locator('[data-act="checkInvite"]').click();
    await waitUntil(() => state.inviteReads.length === 3, 8000, 'check invite again');
    await waitNotice('Invite checked: Test Server.');
    console.log('C) invite upgrades ok');

    // D) Search filters.
    await openFold('searchBox');
    await setValue('#searchText', 'hello');
    await setValue('#searchEveryone', 'true');
    await setSwitch('searchNsfw', true);
    await setValue('#searchHost', 'youtube.com');
    await setValue('#searchFile', 'photo.png');
    assert.equal(await text('#searchHint'), 'searches "hello" in this channel · @everyone · nsfw · host youtube.com · file photo.png');
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 1, 8000, 'search filters');
    assert.equal(state.searchReads[0].q.mention_everyone, 'true');
    assert.equal(state.searchReads[0].q.include_nsfw, 'true');
    assert.equal(state.searchReads[0].q.link_hostname, 'youtube.com');
    assert.equal(state.searchReads[0].q.attachment_filename, 'photo.png');
    await waitNotice('No messages found.');
    await host.locator('[data-act="searchMore"]').click();
    await waitUntil(() => state.searchReads.length === 2, 8000, 'search more filters');
    assert.equal(state.searchReads[1].q.offset, '25');
    assert.equal(state.searchReads[1].q.mention_everyone, 'true');
    assert.equal(state.searchReads[1].q.include_nsfw, 'true');
    assert.equal(state.searchReads[1].q.link_hostname, 'youtube.com');
    assert.equal(state.searchReads[1].q.attachment_filename, 'photo.png');
    await waitNotice('No more results.');
    await setValue('#searchEveryone', 'false');
    await setSwitch('searchNsfw', false);
    await setValue('#searchHost', '');
    await setValue('#searchFile', '');
    assert.equal(await text('#searchHint'), 'searches "hello" in this channel · no @everyone');
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 3, 8000, 'search no everyone');
    assert.equal(state.searchReads[2].q.mention_everyone, 'false');
    assert.equal(state.searchReads[2].q.include_nsfw, undefined);
    assert.equal(state.searchReads[2].q.link_hostname, undefined);
    assert.equal(state.searchReads[2].q.attachment_filename, undefined);
    await waitNotice('No messages found.');
    await setValue('#searchHost', 'x'.repeat(257));
    assert.equal(await text('#searchHint'), 'link hostname is over 256 chars');
    await host.locator('[data-act="searchMessages"]').click();
    await waitNotice('Link hostname is over 256 characters.');
    await setValue('#searchHost', '');
    await setValue('#searchFile', 'x'.repeat(1025));
    assert.equal(await text('#searchHint'), 'file name is over 1024 chars');
    await host.locator('[data-act="searchMessages"]').click();
    await waitNotice('Attachment filename is over 1024 characters.');
    assert.equal(state.searchReads.length, 3, 'bad search filters make no request');
    await setValue('#searchFile', 'photo.png');
    await setValue('#searchEveryone', 'true');
    await setSwitch('searchNsfw', true);
    await setValue('#searchHost', 'youtube.com');
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 4, 8000, 'search filters for render');
    await waitNotice('No messages found.');
    console.log('D) search filters ok');

    // E) Reload and clear saved.
    await setValue('#modUserId', USER);
    await setValue('#modReason', 'spam');
    await setValue('#roleNewName', 'News');
    await setValue('#roleNewColor', '#ff0000');
    await setValue('#roleMemberUser', USER);
    await setValue('#roleMemberRole', ROLE1);
    await setValue('#inviteRoleIds', ROLE1);
    await setValue('#inviteTargetUsers', USER);
    await setValue('#inviteCheckCode', 'discord.gg/abc123');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#modUserId').inputValue(), '');
    assert.equal(await host.locator('#modReason').inputValue(), '');
    assert.equal(await host.locator('#modAction').inputValue(), 'timeout');
    assert.equal(await host.locator('#modMinutes').inputValue(), '60');
    assert.equal(await host.locator('#modDeleteSeconds').inputValue(), '0');
    assert.match(await host.locator('#modHint').textContent(), /optional · timeout, kick, ban or unban/);
    assert.match(await host.locator('#modNote').textContent(), /Pick an action and a user ID\./);
    assert.equal(await host.locator('#banList .ban-row').count(), 0);
    assert.equal(await host.locator('#roleNewName').inputValue(), '');
    assert.equal(await host.locator('#roleNewColor').inputValue(), '');
    assert.equal(await host.locator('#roleNewHoist').isChecked(), false);
    assert.equal(await host.locator('#roleNewMentionable').isChecked(), false);
    assert.equal(await host.locator('#roleMemberUser').inputValue(), '');
    assert.equal(await host.locator('#roleMemberRole').inputValue(), '');
    assert.equal(await host.locator('#roleList .role-row').count(), 0);
    assert.equal(await host.locator('#inviteRoleIds').inputValue(), '');
    assert.equal(await host.locator('#inviteTargetUsers').inputValue(), '');
    assert.equal(await host.locator('#inviteCheckCode').inputValue(), '');
    assert.match(await host.locator('#inviteCheckNote').textContent(), /Paste an invite code or link\./);
    assert.equal(await host.locator('#inviteCheckList .invite-check-row').count(), 0);
    assert.equal(await host.locator('#searchEveryone').inputValue(), '');
    assert.equal(await host.locator('#searchNsfw').isChecked(), false);
    assert.equal(await host.locator('#searchHost').inputValue(), '');
    assert.equal(await host.locator('#searchFile').inputValue(), '');
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('modBox');
    await openFold('rolesBox');
    await openFold('inviteBox');
    await openFold('searchBox');
    await setValue('#modUserId', USER);
    await setValue('#roleNewName', 'News');
    await setValue('#roleMemberUser', USER);
    await setValue('#inviteRoleIds', ROLE1);
    await setValue('#inviteCheckCode', 'discord.gg/abc123');
    await setValue('#searchText', 'hello');
    await setValue('#searchEveryone', 'true');
    await setSwitch('searchNsfw', true);
    await setValue('#searchHost', 'youtube.com');
    await setValue('#searchFile', 'photo.png');
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host.locator('#modUserId').inputValue(), '');
    assert.equal(await host.locator('#roleNewName').inputValue(), '');
    assert.equal(await host.locator('#roleMemberUser').inputValue(), '');
    assert.equal(await host.locator('#inviteRoleIds').inputValue(), '');
    assert.equal(await host.locator('#inviteCheckCode').inputValue(), '');
    assert.equal(await host.locator('#searchText').inputValue(), '');
    assert.equal(await host.locator('#searchEveryone').inputValue(), '');
    assert.equal(await host.locator('#searchNsfw').isChecked(), false);
    assert.equal(await host.locator('#searchHost').inputValue(), '');
    assert.equal(await host.locator('#searchFile').inputValue(), '');
    assert.match(await host.locator('#modHint').textContent(), /optional · timeout, kick, ban or unban/);
    assert.match(await host.locator('#modNote').textContent(), /Pick an action and a user ID\./);
    assert.match(await host.locator('#inviteCheckNote').textContent(), /Paste an invite code or link\./);
    await openFold('modBox');
    await setValue('#modUserId', USER);
    await host.locator('[data-act="runModAction"]').click();
    await waitNotice('Add a token in token mode to run moderation.');
    await host.locator('[data-act="loadBans"]').click();
    await waitNotice('Add a token in token mode to load bans.');
    await openFold('rolesBox');
    await setValue('#roleNewName', 'News');
    await host.locator('[data-act="createRole"]').click();
    await waitNotice('Add a token in token mode to create a role.');
    await setValue('#roleMemberUser', USER);
    await setValue('#roleMemberRole', ROLE1);
    await host.locator('[data-act="addMemberRole"]').click();
    await waitNotice('Add a token in token mode to change member roles.');
    await openFold('inviteBox');
    await setValue('#inviteCheckCode', 'discord.gg/abc123');
    await host.locator('[data-act="checkInvite"]').click();
    await waitUntil(() => state.inviteReads.length === 4, 8000, 'check invite without token');
    assert.equal(state.inviteReads[3].headers.authorization, undefined, 'check invite works without a token');
    await waitNotice('Invite checked: Test Server.');
    console.log('E) reload and clear saved ok');

    // F) Renders.
    await tokenSetup(t);
    await openFold('modBox');
    await setValue('#modUserId', USER);
    await setValue('#modAction', 'ban');
    await setValue('#modDeleteSeconds', '3600');
    await setValue('#modReason', 'spam links');
    await host.locator('[data-act="loadBans"]').click();
    await waitUntil(() => state.banReads.length === 3, 8000, 'bans for render');
    await waitNotice('Loaded 2 bans.');
    await openFold('rolesBox');
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length === 2, 8000, 'roles for render');
    await waitNotice('Loaded 3 roles.');
    await setValue('#roleNewName', 'News');
    await setValue('#roleNewColor', '#ff0000');
    await setSwitch('roleNewHoist', true);
    await setSwitch('roleNewMentionable', true);
    await host.locator('[data-act="createRole"]').click();
    await waitUntil(() => state.rolePosts.length === 2, 8000, 'create role for render');
    await waitNotice('Created role @News.');
    await setValue('#roleMemberUser', USER);
    await setValue('#roleMemberRole', ROLE1);
    await openFold('inviteBox');
    await setValue('#inviteRoleIds', ROLE1 + ', ' + ROLE2);
    await setValue('#inviteTargetUsers', USER);
    await setValue('#inviteCheckCode', 'discord.gg/abc123');
    await host.locator('[data-act="checkInvite"]').click();
    await waitUntil(() => state.inviteReads.length === 5, 8000, 'invite check for render');
    await waitNotice('Invite checked: Test Server.');
    await openFold('searchBox');
    await setValue('#searchText', 'hello');
    await setValue('#searchEveryone', 'true');
    await setSwitch('searchNsfw', true);
    await setValue('#searchHost', 'youtube.com');
    await setValue('#searchFile', 'photo.png');
    await setValue('#messages', '**gm chat** channel tools are ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round132-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round132-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round132-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #modBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const s = shellNode.getBoundingClientRect();
        const boxes = ['modBox', 'rolesBox', 'inviteBox', 'searchBox'].map((id) => {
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
      const box = document.querySelector('#discord-spammer-host #modBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round132-mod-1440x900.png') });
    console.log('render: panel-round132-mod-1440x900.png');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #rolesBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round132-roles-1440x900.png') });
    console.log('render: panel-round132-roles-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round132 ok · moderation, role management, invite upgrades and search filters');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round132:', error.message); process.exit(1); });
