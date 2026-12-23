'use strict';

// Round 133, real check in headless Chromium (preview.html, mock Discord):
// A) Audit log: filters, rows, copy, empty, bad ID, 403, DM.
// B) Bulk ban and prune: guards, two-step, bodies, failed users, count and run.
// C) Events: list, users, create voice and external, start, end, cancel, delete, errors.
// D) Reload and clear saved.
// E) Renders at 1920, 1440 and 390 px plus the audit log and events folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const ROLE1 = '423456789012345678';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const EVENT1 = '555555555555555555';
const EVENT2 = '555555555555555556';
const EVENT3 = '555555555555555557';
const EVENT4 = '555555555555555558';
const TOKEN = 'test-token.payload.signature';

const AUDIT = () => ({
  audit_log_entries: [
    { id: '1300000000000000000', action_type: 22, user_id: USER, target_id: USER2, reason: 'spam', changes: [{ key: 'a' }, { key: 'b' }] },
    { id: '1300000000000000001', action_type: 25, user_id: USER, target_id: ROLE1 },
  ],
  users: [{ id: USER, username: 'bob', global_name: 'Bob' }],
});
const EVENTS = () => [
  {
    id: EVENT1,
    guild_id: GUILD,
    channel_id: A,
    name: 'Game night',
    description: 'Bring snacks',
    scheduled_start_time: '2026-12-31T18:00:00.000Z',
    scheduled_end_time: '2026-12-31T20:00:00.000Z',
    status: 1,
    entity_type: 2,
    user_count: 5,
  },
  {
    id: EVENT2,
    guild_id: GUILD,
    channel_id: null,
    name: 'Meetup',
    scheduled_start_time: '2027-01-05T18:00:00.000Z',
    scheduled_end_time: '2027-01-05T20:00:00.000Z',
    status: 1,
    entity_type: 3,
    entity_metadata: { location: 'Park' },
    user_count: 2,
  },
];
const EVENT_USERS = () => [
  { user: { id: USER, username: 'bob', global_name: 'Bob' } },
  { user: { id: USER2, username: 'ann', bot: true } },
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
    if (url.pathname === '/api/v9/users/@me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false }),
      });
    }
    const parts = url.pathname.split('/');
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'audit-logs') {
      const q = Object.fromEntries(url.searchParams.entries());
      state.auditReads.push({ url: req.url(), headers: req.headers(), q });
      if (state.auditForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      const body = state.auditEmpty ? { audit_log_entries: [], users: [] } : AUDIT();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'bulk-ban') {
      const body = req.postDataJSON();
      state.bulkBans.push({ url: req.url(), headers: req.headers(), body });
      if (state.bulkForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ banned_users: [USER], failed_users: [USER2] }),
      });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'prune') {
      const q = Object.fromEntries(url.searchParams.entries());
      state.pruneReads.push({ url: req.url(), headers: req.headers(), q });
      if (state.pruneForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      const pruned = state.pruneNull ? null : state.pruneZero ? 0 : 7;
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ pruned }) });
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'prune') {
      const body = req.postDataJSON();
      state.prunePosts.push({ url: req.url(), headers: req.headers(), body });
      if (state.pruneForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      const pruned = state.pruneNull ? null : 4;
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ pruned }) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'scheduled-events' && parts.length === 6) {
      state.eventReads.push({ url: req.url(), headers: req.headers() });
      if (state.eventsForbidden) {
        return route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.eventsEmpty ? [] : EVENTS()) });
    }
    if (req.method() === 'POST' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'scheduled-events' && parts.length === 6) {
      const body = req.postDataJSON();
      state.eventPosts.push({ url: req.url(), headers: req.headers(), body });
      const id = state.eventPosts.length === 1 ? EVENT3 : EVENT4;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          id,
          guild_id: GUILD,
          channel_id: body.channel_id,
          name: body.name,
          description: body.description || '',
          scheduled_start_time: body.scheduled_start_time,
          scheduled_end_time: body.scheduled_end_time || '',
          status: 1,
          entity_type: body.entity_type,
          entity_metadata: body.entity_metadata,
          user_count: 0,
        }),
      });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'scheduled-events' && parts[7] === 'users') {
      state.eventUserReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.eventUsersEmpty ? [] : EVENT_USERS()) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'scheduled-events' && parts[6]) {
      const body = req.postDataJSON();
      state.eventPatches.push({ url: req.url(), headers: req.headers(), body });
      const base = EVENTS().find((item) => item.id === parts[6]) || EVENTS()[0];
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ ...base, id: parts[6], status: body.status }),
      });
    }
    if (req.method() === 'DELETE' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'scheduled-events' && parts[6]) {
      state.eventDeletes.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 204, headers: cors, body: '' });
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
    auditReads: [],
    bulkBans: [],
    pruneReads: [],
    prunePosts: [],
    eventReads: [],
    eventPosts: [],
    eventPatches: [],
    eventDeletes: [],
    eventUserReads: [],
    auditEmpty: false,
    auditForbidden: false,
    bulkForbidden: false,
    pruneForbidden: false,
    pruneZero: false,
    pruneNull: false,
    eventsEmpty: false,
    eventsForbidden: false,
    eventUsersEmpty: false,
    directChannel: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold } = t;

    // A) Audit log.
    await tokenSetup(t);
    await openFold('auditBox');
    assert.match(await text('#auditHint'), /optional · see who did what/);
    assert.match(await host.locator('#auditNote').textContent(), /Load the server audit log with a saved token\./);
    await setValue('#auditAction', '22');
    assert.equal(await text('#auditHint'), 'action: member banned');
    await setValue('#auditUserId', USER);
    assert.equal(await text('#auditHint'), 'action: member banned · user ' + USER);
    await setValue('#auditUserId', 'abc');
    assert.equal(await text('#auditHint'), 'user ID must be 15 to 22 digits');
    await host.locator('[data-act="loadAuditLog"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    assert.equal(state.auditReads.length, 0, 'bad user ID makes no request');
    await setValue('#auditUserId', USER);
    await host.locator('[data-act="loadAuditLog"]').click();
    await waitUntil(() => state.auditReads.length === 1, 8000, 'audit load');
    assert.equal(state.auditReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/audit-logs?limit=25&action_type=22&user_id=' + USER);
    assert.equal(state.auditReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 audit entries.');
    assert.match(await text('#auditNote'), /2 audit entries loaded\./);
    assert.equal(await host.locator('#auditList .audit-row').count(), 2);
    const auditText = await text('#auditList');
    assert.match(auditText, /Member banned/);
    assert.match(auditText, /by @Bob · target /);
    assert.match(auditText, /reason: spam/);
    assert.match(auditText, /2 changes/);
    assert.match(auditText, /Member role updated/);
    assert.match(await text('#log'), /loaded 2 audit entries/);
    await host.locator('#auditList .audit-row [data-act="copyAuditTarget"]').first().click();
    await waitNotice('Target ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), USER2);
    state.auditEmpty = true;
    await host.locator('[data-act="loadAuditLog"]').click();
    await waitUntil(() => state.auditReads.length === 2, 8000, 'empty audit');
    await waitNotice('No audit entries found.');
    assert.match(await text('#auditNote'), /No audit entries found\./);
    assert.equal(await host.locator('#auditList').isHidden(), true);
    state.auditEmpty = false;
    state.auditForbidden = true;
    await host.locator('[data-act="loadAuditLog"]').click();
    await waitUntil(() => state.auditReads.length === 3, 8000, 'forbidden audit');
    await waitNotice('No permission to read the audit log.');
    assert.match(await text('#auditNote'), /No permission to read the audit log\./);
    state.auditForbidden = false;
    await host.locator('[data-act="loadAuditLog"]').click();
    await waitUntil(() => state.auditReads.length === 4, 8000, 'audit again');
    await waitNotice('Loaded 2 audit entries.');
    console.log('A) audit log ok');

    // B) Bulk ban and prune.
    await openFold('modBox');
    await host.locator('[data-act="bulkBan"]').click();
    await waitNotice('Add at least one user ID.');
    await setValue('#bulkBanIds', 'abc');
    await host.locator('[data-act="bulkBan"]').click();
    await waitNotice('User IDs must be 15 to 22 digits, separated by commas.');
    assert.equal(state.bulkBans.length, 0, 'bad bulk ban IDs make no request');
    await setValue('#bulkBanIds', USER + ', ' + USER2);
    await setValue('#bulkBanSeconds', '3600');
    await host.locator('[data-act="bulkBan"]').click();
    await waitNotice('Press bulk ban again to ban 2 users.');
    assert.equal(state.bulkBans.length, 0, 'first bulk ban press makes no request');
    assert.equal(await host.locator('[data-act="bulkBan"]').innerText(), 'sure?');
    await host.locator('[data-act="bulkBan"]').click();
    await waitUntil(() => state.bulkBans.length === 1, 8000, 'bulk ban');
    assert.equal(state.bulkBans[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/bulk-ban');
    assert.equal(state.bulkBans[0].headers.authorization, TOKEN);
    assert.deepEqual(state.bulkBans[0].body, { user_ids: [USER, USER2], delete_message_seconds: 3600 });
    await waitNotice('Banned 1 user. Failed: 1.');
    assert.match(await text('#modNote'), /Banned 1 user\. Failed: 1\./);
    assert.match(await text('#log'), /bulk banned 1 user · failed 1/);
    await setValue('#bulkBanSeconds', '604801');
    await host.locator('[data-act="bulkBan"]').click();
    await waitNotice('Delete seconds must be 0 to 604800.');
    assert.equal(state.bulkBans.length, 1, 'bad bulk ban seconds make no request');
    await setValue('#bulkBanSeconds', '0');
    state.bulkForbidden = true;
    await host.locator('[data-act="bulkBan"]').click();
    await waitNotice('Press bulk ban again to ban 2 users.');
    await host.locator('[data-act="bulkBan"]').click();
    await waitUntil(() => state.bulkBans.length === 2, 8000, 'forbidden bulk ban');
    await waitNotice('No permission to bulk ban users.');
    state.bulkForbidden = false;
    await setValue('#pruneDays', '0');
    await host.locator('[data-act="countPrune"]').click();
    await waitNotice('Prune days must be 1 to 30.');
    assert.equal(state.pruneReads.length, 0, 'bad prune days make no request');
    await setValue('#pruneDays', '14');
    await setValue('#pruneRoles', ROLE1);
    await host.locator('[data-act="countPrune"]').click();
    await waitUntil(() => state.pruneReads.length === 1, 8000, 'prune count');
    assert.equal(state.pruneReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/prune?days=14&include_roles=' + ROLE1);
    assert.equal(state.pruneReads[0].headers.authorization, TOKEN);
    await waitNotice('7 members would be removed.');
    assert.match(await text('#modNote'), /7 members would be removed\./);
    assert.match(await text('#log'), /prune count: 7 after 14 days/);
    state.pruneZero = true;
    await host.locator('[data-act="countPrune"]').click();
    await waitUntil(() => state.pruneReads.length === 2, 8000, 'zero prune count');
    await waitNotice('No members would be removed.');
    state.pruneZero = false;
    await host.locator('[data-act="runPrune"]').click();
    await waitNotice('Press run prune again to remove inactive members.');
    assert.equal(state.prunePosts.length, 0, 'first run prune press makes no request');
    assert.equal(await host.locator('[data-act="runPrune"]').innerText(), 'sure?');
    await host.locator('[data-act="runPrune"]').click();
    await waitUntil(() => state.prunePosts.length === 1, 8000, 'run prune');
    assert.equal(state.prunePosts[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/prune');
    assert.deepEqual(state.prunePosts[0].body, { days: 14, compute_prune_count: true, include_roles: [ROLE1] });
    await waitNotice('Pruned 4 members.');
    assert.match(await text('#modNote'), /Pruned 4 members\./);
    assert.match(await text('#log'), /pruned 4 members after 14 days/);
    state.pruneNull = true;
    await host.locator('[data-act="runPrune"]').click();
    await waitNotice('Press run prune again to remove inactive members.');
    await host.locator('[data-act="runPrune"]').click();
    await waitUntil(() => state.prunePosts.length === 2, 8000, 'null prune');
    await waitNotice('Prune started.');
    state.pruneNull = false;
    state.pruneForbidden = true;
    await host.locator('[data-act="countPrune"]').click();
    await waitUntil(() => state.pruneReads.length === 3, 8000, 'forbidden prune count');
    await waitNotice('No permission to count prune.');
    state.pruneForbidden = false;
    console.log('B) bulk ban and prune ok');

    // C) Events.
    await openFold('eventsBox');
    assert.match(await text('#eventsHint'), /optional · list, create or edit server events/);
    assert.match(await host.locator('#eventsNote').textContent(), /Load the server events with a saved token\./);
    await host.locator('[data-act="loadEvents"]').click();
    await waitUntil(() => state.eventReads.length === 1, 8000, 'events load');
    assert.equal(state.eventReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/scheduled-events?with_user_count=true');
    assert.equal(state.eventReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 events.');
    assert.match(await text('#eventsNote'), /2 events loaded\./);
    assert.equal(await host.locator('#eventList .event-row').count(), 2);
    const eventText = await text('#eventList');
    assert.match(eventText, /Game night/);
    assert.match(eventText, new RegExp('ID ' + EVENT1 + ' · voice · scheduled'));
    assert.match(eventText, new RegExp('starts 2026-12-31 18:00 · ends 20:00 · 5 interested · channel ' + A));
    assert.match(eventText, /Meetup/);
    assert.match(eventText, new RegExp('ID ' + EVENT2 + ' · external · scheduled'));
    assert.match(eventText, /starts 2027-01-05 18:00 · ends 20:00 · 2 interested · at Park/);
    assert.match(await text('#log'), /loaded 2 events/);
    await host.locator('#eventList .event-row [data-act="copyEventId"]').first().click();
    await waitNotice('Event ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), EVENT1);
    await host.locator('#eventList .event-row [data-act="eventUsers"]').first().click();
    await waitUntil(() => state.eventUserReads.length === 1, 8000, 'event users');
    assert.equal(state.eventUserReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/scheduled-events/' + EVENT1 + '/users?limit=100&with_member=true');
    await waitNotice('Loaded 2 event users.');
    assert.match(await text('#eventUserNote'), /2 users interested in "Game night"\./);
    assert.equal(await host.locator('#eventUserList .event-user-row').count(), 2);
    const userText = await text('#eventUserList');
    assert.match(userText, /@Bob/);
    assert.match(userText, new RegExp('ID ' + USER + ' · @bob'));
    assert.match(userText, /@ann/);
    assert.match(userText, /· bot/);
    assert.match(await text('#log'), /loaded 2 event users/);
    await host.locator('#eventUserList .event-user-row [data-act="copyEventUserId"]').first().click();
    await waitNotice('User ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), USER);
    state.eventUsersEmpty = true;
    await host.locator('#eventList .event-row [data-act="eventUsers"]').first().click();
    await waitUntil(() => state.eventUserReads.length === 2, 8000, 'empty event users');
    await waitNotice('No users interested.');
    assert.match(await text('#eventUserNote'), /No users interested\./);
    assert.equal(await host.locator('#eventUserList').isHidden(), true);
    state.eventUsersEmpty = false;
    await host.locator('[data-act="createEvent"]').click();
    await waitNotice('Add an event name.');
    await setValue('#eventName', 'Game night');
    await setValue('#eventDesc', 'Bring snacks');
    await setValue('#eventStart', 'not a date');
    await host.locator('[data-act="createEvent"]').click();
    await waitNotice('Start time is not valid.');
    await setValue('#eventStart', '2026-12-31T18:00:00Z');
    await setValue('#eventEnd', '2026-12-31T20:00:00Z');
    await setValue('#eventType', 'voice');
    await setValue('#eventChannel', '');
    await host.locator('[data-act="createEvent"]').click();
    await waitNotice('Add a channel ID.');
    await setValue('#eventChannel', A);
    assert.match(await text('#eventsHint'), /creates "Game night" · voice/);
    await host.locator('[data-act="createEvent"]').click();
    await waitUntil(() => state.eventPosts.length === 1, 8000, 'create voice event');
    assert.equal(state.eventPosts[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/scheduled-events');
    assert.equal(state.eventPosts[0].headers.authorization, TOKEN);
    assert.deepEqual(state.eventPosts[0].body, {
      name: 'Game night',
      privacy_level: 2,
      scheduled_start_time: '2026-12-31T18:00:00.000Z',
      entity_type: 2,
      description: 'Bring snacks',
      channel_id: A,
      scheduled_end_time: '2026-12-31T20:00:00.000Z',
    });
    await waitNotice('Created event "Game night".');
    assert.match(await text('#eventsNote'), /Created event "Game night"\./);
    assert.match(await text('#log'), new RegExp('created event "Game night" \\(' + EVENT3 + '\\)'));
    assert.equal(await host.locator('#eventList .event-row').count(), 3);
    assert.equal(await host.locator('#eventName').inputValue(), '');
    assert.equal(await host.locator('#eventDesc').inputValue(), '');
    assert.equal(await host.locator('#eventStart').inputValue(), '');
    assert.equal(await host.locator('#eventEnd').inputValue(), '');
    assert.equal(await host.locator('#eventChannel').inputValue(), '');
    assert.equal(await host.locator('#eventLocation').inputValue(), '');
    await setValue('#eventName', 'Meetup');
    await setValue('#eventStart', '2027-01-05T18:00:00Z');
    await setValue('#eventType', 'external');
    await setValue('#eventLocation', 'Park');
    await host.locator('[data-act="createEvent"]').click();
    await waitNotice('Add an end time.');
    await setValue('#eventEnd', '2027-01-05T20:00:00Z');
    await setValue('#eventLocation', '');
    await host.locator('[data-act="createEvent"]').click();
    await waitNotice('Add a location.');
    await setValue('#eventLocation', 'Park');
    assert.match(await text('#eventsHint'), /creates "Meetup" · external at Park/);
    await host.locator('[data-act="createEvent"]').click();
    await waitUntil(() => state.eventPosts.length === 2, 8000, 'create external event');
    assert.deepEqual(state.eventPosts[1].body, {
      name: 'Meetup',
      privacy_level: 2,
      scheduled_start_time: '2027-01-05T18:00:00.000Z',
      entity_type: 3,
      scheduled_end_time: '2027-01-05T20:00:00.000Z',
      channel_id: null,
      entity_metadata: { location: 'Park' },
    });
    await waitNotice('Created event "Meetup".');
    assert.equal(await host.locator('#eventList .event-row').count(), 4);
    await host.locator('#eventList .event-row[data-event-id="' + EVENT1 + '"] [data-act="startEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 1, 8000, 'start event');
    assert.equal(state.eventPatches[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/scheduled-events/' + EVENT1);
    assert.equal(state.eventPatches[0].headers.authorization, TOKEN);
    assert.deepEqual(state.eventPatches[0].body, { status: 2 });
    await waitNotice('Started event "Game night".');
    assert.match(await text('#log'), new RegExp('started event "Game night" \\(' + EVENT1 + '\\)'));
    assert.equal(await host.locator('#eventList .event-row[data-event-id="' + EVENT1 + '"] [data-act="endEvent"]').count(), 1);
    await host.locator('#eventList .event-row[data-event-id="' + EVENT1 + '"] [data-act="endEvent"]').click();
    await waitNotice('Press end again to end event "Game night".');
    assert.equal(state.eventPatches.length, 1, 'first end press makes no request');
    assert.equal(await host.locator('#eventList .event-row[data-event-id="' + EVENT1 + '"] [data-act="endEvent"]').innerText(), 'sure?');
    await host.locator('#eventList .event-row[data-event-id="' + EVENT1 + '"] [data-act="endEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 2, 8000, 'end event');
    assert.deepEqual(state.eventPatches[1].body, { status: 3 });
    await waitNotice('Ended event "Game night".');
    assert.equal(await host.locator('#eventList .event-row[data-event-id="' + EVENT1 + '"] [data-act="endEvent"]').count(), 0);
    await host.locator('#eventList .event-row[data-event-id="' + EVENT2 + '"] [data-act="cancelEvent"]').click();
    await waitNotice('Press cancel again to cancel event "Meetup".');
    assert.equal(state.eventPatches.length, 2, 'first cancel press makes no request');
    await host.locator('#eventList .event-row[data-event-id="' + EVENT2 + '"] [data-act="cancelEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 3, 8000, 'cancel event');
    assert.deepEqual(state.eventPatches[2].body, { status: 4 });
    await waitNotice('Canceled event "Meetup".');
    assert.equal(await host.locator('#eventList .event-row[data-event-id="' + EVENT2 + '"] [data-act="startEvent"]').count(), 0);
    await host.locator('#eventList .event-row[data-event-id="' + EVENT2 + '"] [data-act="deleteEvent"]').click();
    await waitNotice('Press delete again to remove event "Meetup".');
    assert.equal(state.eventDeletes.length, 0, 'first delete press makes no request');
    await host.locator('#eventList .event-row[data-event-id="' + EVENT2 + '"] [data-act="deleteEvent"]').click();
    await waitUntil(() => state.eventDeletes.length === 1, 8000, 'delete event');
    assert.equal(state.eventDeletes[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/scheduled-events/' + EVENT2);
    await waitNotice('Deleted event "Meetup".');
    assert.match(await text('#log'), new RegExp('deleted event "Meetup" \\(' + EVENT2 + '\\)'));
    assert.equal(await host.locator('#eventList .event-row').count(), 3);
    state.eventsEmpty = true;
    await host.locator('[data-act="loadEvents"]').click();
    await waitUntil(() => state.eventReads.length === 2, 8000, 'empty events');
    await waitNotice('No events found.');
    assert.match(await text('#eventsNote'), /No events found\./);
    assert.equal(await host.locator('#eventList').isHidden(), true);
    state.eventsEmpty = false;
    state.eventsForbidden = true;
    await host.locator('[data-act="loadEvents"]').click();
    await waitUntil(() => state.eventReads.length === 3, 8000, 'forbidden events');
    await waitNotice('No permission to read events.');
    state.eventsForbidden = false;
    await host.locator('[data-act="loadEvents"]').click();
    await waitUntil(() => state.eventReads.length === 4, 8000, 'events again');
    await waitNotice('Loaded 2 events.');
    await setValue('#eventName', 'Game night');
    await setValue('#eventStart', '2026-12-31T18:00:00Z');
    await setValue('#eventType', 'voice');
    await setValue('#eventChannel', A);
    state.directChannel = true;
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Direct messages are blocked.');
    await host.locator('[data-act="loadAuditLog"]').click();
    await waitNotice('Audit log works in a server channel.');
    await host.locator('[data-act="loadEvents"]').click();
    await waitNotice('Events work in a server channel.');
    await host.locator('[data-act="createEvent"]').click();
    await waitNotice('Events work in a server channel.');
    state.directChannel = false;
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    console.log('C) events ok');

    // D) Reload and clear saved.
    await setValue('#auditAction', '22');
    await setValue('#auditUserId', USER);
    await setValue('#bulkBanIds', USER);
    await setValue('#bulkBanSeconds', '3600');
    await setValue('#pruneDays', '14');
    await setValue('#pruneRoles', ROLE1);
    await setValue('#eventName', 'Game night');
    await setValue('#eventDesc', 'Bring snacks');
    await setValue('#eventStart', '2026-12-31T18:00:00Z');
    await setValue('#eventEnd', '2026-12-31T20:00:00Z');
    await setValue('#eventType', 'external');
    await setValue('#eventChannel', A);
    await setValue('#eventLocation', 'Park');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#auditAction').inputValue(), '');
    assert.equal(await host.locator('#auditUserId').inputValue(), '');
    assert.match(await host.locator('#auditHint').textContent(), /optional · see who did what/);
    assert.match(await host.locator('#auditNote').textContent(), /Load the server audit log with a saved token\./);
    assert.equal(await host.locator('#auditList .audit-row').count(), 0);
    assert.equal(await host.locator('#bulkBanIds').inputValue(), '');
    assert.equal(await host.locator('#bulkBanSeconds').inputValue(), '0');
    assert.equal(await host.locator('#pruneDays').inputValue(), '7');
    assert.equal(await host.locator('#pruneRoles').inputValue(), '');
    assert.equal(await host.locator('#eventName').inputValue(), '');
    assert.equal(await host.locator('#eventDesc').inputValue(), '');
    assert.equal(await host.locator('#eventStart').inputValue(), '');
    assert.equal(await host.locator('#eventEnd').inputValue(), '');
    assert.equal(await host.locator('#eventType').inputValue(), 'voice');
    assert.equal(await host.locator('#eventChannel').inputValue(), '');
    assert.equal(await host.locator('#eventLocation').inputValue(), '');
    assert.match(await host.locator('#eventsHint').textContent(), /optional · list, create or edit server events/);
    assert.match(await host.locator('#eventsNote').textContent(), /Load the server events with a saved token\./);
    assert.match(await host.locator('#eventUserNote').textContent(), /Press users on an event to see who is interested\./);
    assert.equal(await host.locator('#eventList .event-row').count(), 0);
    assert.equal(await host.locator('#eventUserList .event-user-row').count(), 0);
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('auditBox');
    await openFold('modBox');
    await openFold('eventsBox');
    await setValue('#auditAction', '22');
    await setValue('#auditUserId', USER);
    await setValue('#bulkBanIds', USER);
    await setValue('#pruneDays', '14');
    await setValue('#eventName', 'Game night');
    await setValue('#eventStart', '2026-12-31T18:00:00Z');
    await setValue('#eventType', 'external');
    await setValue('#eventLocation', 'Park');
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host.locator('#auditAction').inputValue(), '');
    assert.equal(await host.locator('#auditUserId').inputValue(), '');
    assert.equal(await host.locator('#bulkBanIds').inputValue(), '');
    assert.equal(await host.locator('#bulkBanSeconds').inputValue(), '0');
    assert.equal(await host.locator('#pruneDays').inputValue(), '7');
    assert.equal(await host.locator('#pruneRoles').inputValue(), '');
    assert.equal(await host.locator('#eventName').inputValue(), '');
    assert.equal(await host.locator('#eventStart').inputValue(), '');
    assert.equal(await host.locator('#eventType').inputValue(), 'voice');
    assert.equal(await host.locator('#eventLocation').inputValue(), '');
    assert.match(await host.locator('#auditHint').textContent(), /optional · see who did what/);
    assert.match(await host.locator('#auditNote').textContent(), /Load the server audit log with a saved token\./);
    assert.match(await host.locator('#eventsHint').textContent(), /optional · list, create or edit server events/);
    assert.match(await host.locator('#eventsNote').textContent(), /Load the server events with a saved token\./);
    assert.match(await host.locator('#eventUserNote').textContent(), /Press users on an event to see who is interested\./);
    await openFold('auditBox');
    await host.locator('[data-act="loadAuditLog"]').click();
    await waitNotice('Add a token in token mode to load the audit log.');
    await openFold('modBox');
    await setValue('#bulkBanIds', USER);
    await host.locator('[data-act="bulkBan"]').click();
    await waitNotice('Add a token in token mode to run moderation.');
    await host.locator('[data-act="countPrune"]').click();
    await waitNotice('Add a token in token mode to run moderation.');
    await host.locator('[data-act="runPrune"]').click();
    await waitNotice('Add a token in token mode to run moderation.');
    await openFold('eventsBox');
    await host.locator('[data-act="loadEvents"]').click();
    await waitNotice('Add a token in token mode to load events.');
    await setValue('#eventName', 'Game night');
    await setValue('#eventStart', '2026-12-31T18:00:00Z');
    await setValue('#eventChannel', A);
    await host.locator('[data-act="createEvent"]').click();
    await waitNotice('Add a token in token mode to create an event.');
    console.log('D) reload and clear saved ok');

    // E) Renders.
    await tokenSetup(t);
    await openFold('auditBox');
    await setValue('#auditAction', '22');
    await setValue('#auditUserId', USER);
    await host.locator('[data-act="loadAuditLog"]').click();
    await waitUntil(() => state.auditReads.length === 5, 8000, 'audit for render');
    await waitNotice('Loaded 2 audit entries.');
    await openFold('modBox');
    await setValue('#bulkBanIds', USER + ', ' + USER2);
    await setValue('#bulkBanSeconds', '3600');
    await setValue('#pruneDays', '14');
    await setValue('#pruneRoles', ROLE1);
    await openFold('eventsBox');
    await host.locator('[data-act="loadEvents"]').click();
    await waitUntil(() => state.eventReads.length === 5, 8000, 'events for render');
    await waitNotice('Loaded 2 events.');
    await host.locator('#eventList .event-row [data-act="eventUsers"]').first().click();
    await waitUntil(() => state.eventUserReads.length === 3, 8000, 'event users for render');
    await waitNotice('Loaded 2 event users.');
    await setValue('#eventName', 'Game night');
    await setValue('#eventDesc', 'Bring snacks');
    await setValue('#eventStart', '2026-12-31T18:00:00Z');
    await setValue('#eventEnd', '2026-12-31T20:00:00Z');
    await setValue('#eventType', 'voice');
    await setValue('#eventChannel', A);
    await setValue('#messages', '**gm chat** channel tools are ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round133-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round133-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round133-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #auditBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const s = shellNode.getBoundingClientRect();
        const boxes = ['auditBox', 'modBox', 'eventsBox'].map((id) => {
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
      const box = document.querySelector('#discord-spammer-host #auditBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round133-audit-1440x900.png') });
    console.log('render: panel-round133-audit-1440x900.png');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #eventsBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round133-events-1440x900.png') });
    console.log('render: panel-round133-events-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round133 ok · audit log, bulk ban, prune and scheduled events');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round133:', error.message); process.exit(1); });
