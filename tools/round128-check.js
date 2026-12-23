'use strict';

// Round 128, real check in headless Chromium (preview.html, mock Discord):
// A) Search: filters, target channel, copy, edit, more results, whole server, indexing, empty.
// B) Threads: archive active, load archived, unarchive, use archived.
// C) Webhooks: create, list, use, delete, saved URL clear, already gone, empty; reload and clear saved.
// D) Renders at 1920, 1440 and 390 px plus the search and webhooks folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const OTHER = '223456789012345678';
const THREAD_ACT = '523456789012345678';
const THREAD_OLD = '533456789012345678';
const M1 = '723456789012345678';
const M2 = '823456789012345678';
const M3 = '923456789012345678';
const M4 = '1023456789012345678';
const USER = '300234059000000001';
const WEBHOOK1 = '423456789012345678';
const WEBHOOK2 = '433456789012345678';
const NEWHOOK = '443456789012345678';
const TOKEN = 'test-token.payload.signature';
const SEARCH_ROWS = () => [
  { id: M1, channel_id: A, content: 'hello file', author: { username: 'bob', global_name: 'Bob' }, timestamp: '2026-12-23T07:00:00.000Z' },
  { id: M2, channel_id: A, content: 'hello again', author: { username: 'ann' }, timestamp: '2026-12-23T06:00:00.000Z' },
];
const SEARCH_MORE = () => [
  { id: M3, channel_id: A, content: 'hello third', author: { username: 'carl' }, timestamp: '2026-12-23T05:00:00.000Z' },
];
const SEARCH_WHOLE = () => [
  { id: M1, channel_id: A, content: 'hello file', author: { username: 'bob', global_name: 'Bob' }, timestamp: '2026-12-23T07:00:00.000Z' },
  { id: M4, channel_id: OTHER, content: 'hello other', author: { username: 'dee' }, timestamp: '2026-12-23T04:00:00.000Z' },
];
const ACTIVE = () => [
  { id: THREAD_ACT, name: 'Guide Talk', parent_id: A, guild_id: GUILD, type: 11, message_count: 3, member_count: 1, thread_metadata: { archived: false, locked: false, auto_archive_duration: 1440 } },
];
const ARCHIVED = () => [
  { id: THREAD_OLD, name: 'Old Talk', parent_id: A, guild_id: GUILD, type: 11, message_count: 4, member_count: 2, thread_metadata: { archived: true, locked: true, auto_archive_duration: 1440, archive_timestamp: '2026-12-22T00:00:00.000Z' } },
];
const WEBHOOKS = () => [
  { id: WEBHOOK1, type: 1, channel_id: A, guild_id: GUILD, name: 'News', token: 'secret-token' },
  { id: WEBHOOK2, type: 1, channel_id: A, guild_id: GUILD, name: 'NoToken' },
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
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'messages' && parts[6] === 'search') {
      const q = Object.fromEntries(url.searchParams.entries());
      state.searchReads.push({ url: req.url(), headers: req.headers(), q });
      if (state.searchIndexing) {
        return route.fulfill({
          status: 202,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ message: 'Index not yet available. Try again later', code: 110000, documents_indexed: 0, retry_after: 2 }),
        });
      }
      if (state.searchNoResults) {
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ total_results: 0, messages: [] }) });
      }
      if (!q.channel_id) {
        const rows = SEARCH_WHOLE();
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ total_results: rows.length, messages: rows.map((row) => [row]) }),
        });
      }
      if (q.offset === '0') {
        const rows = SEARCH_ROWS();
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ total_results: 3, messages: rows.map((row) => [row]) }),
        });
      }
      if (q.offset === '25' && state.searchMore) {
        const rows = SEARCH_MORE();
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ total_results: 3, messages: rows.map((row) => [row]) }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ total_results: 3, messages: [] }) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'threads' && parts[6] === 'active') {
      state.activeReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ threads: state.activeThreads, members: [] }) });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'threads' && parts[6] === 'archived' && parts[7] === 'public') {
      state.archivedReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ threads: state.archivedData, members: [], has_more: false }) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'channels' && parts[4] && parts.length === 5) {
      const body = req.postDataJSON();
      state.patches.push({ id: parts[4], url: req.url(), headers: req.headers(), body });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: parts[4], name: parts[4] === THREAD_OLD ? 'Old Talk' : 'Guide Talk', thread_metadata: { archived: body.archived } }),
      });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'webhooks') {
      state.webhookReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.webhooks) });
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'webhooks') {
      const body = req.postDataJSON();
      state.webhookCreates.push({ url: req.url(), headers: req.headers(), body });
      const created = { id: NEWHOOK, type: 1, channel_id: A, guild_id: GUILD, name: body.name, token: 'new-secret-token' };
      state.webhooks.push(created);
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(created) });
    }
    if (req.method() === 'DELETE' && parts[3] === 'webhooks' && parts[4]) {
      const id = parts[4];
      state.webhookDeletes.push({ id, url: req.url(), headers: req.headers() });
      if (state.webhookGone) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ code: 10015, message: 'Unknown Webhook' }),
        });
      }
      state.webhooks = state.webhooks.filter((row) => row.id !== id);
      return route.fulfill({ status: 204, headers: cors, body: '' });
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
  const waitNotice = (want, timeout = 8000) => page.waitForFunction((value) => {
    const el = document.querySelector('#discord-spammer-host #notice');
    return el && el.textContent.includes(value);
  }, want, { timeout });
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
    searchReads: [],
    activeReads: [],
    archivedReads: [],
    patches: [],
    webhookReads: [],
    webhookCreates: [],
    webhookDeletes: [],
    searchMore: true,
    searchIndexing: false,
    searchNoResults: false,
    webhookGone: false,
    activeThreads: ACTIVE(),
    archivedData: ARCHIVED(),
    webhooks: WEBHOOKS(),
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold } = t;

    // A) Search.
    await tokenSetup(t);
    await openFold('searchBox');
    assert.match(await text('#searchHint'), /optional · find messages in this channel/);
    assert.match(await host.locator('#searchNote').textContent(), /Search the target channel with a saved token\./);
    await host.locator('[data-act="searchMessages"]').click();
    await waitNotice('Add search text.');
    await setValue('#searchAuthor', 'abc');
    assert.match(await text('#searchHint'), /author ID must be 15 to 22 digits/);
    await setValue('#searchAuthor', '');
    await setValue('#searchText', 'hello');
    assert.equal(await text('#searchHint'), 'searches "hello" in this channel');
    await setValue('#searchHas', 'file');
    assert.equal(await text('#searchHint'), 'searches "hello" in this channel · has file');
    await setValue('#searchSort', 'oldest');
    assert.equal(await text('#searchHint'), 'searches "hello" in this channel · has file · oldest');
    await setValue('#searchSort', 'newest');
    await setValue('#searchHas', '');
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 1, 8000, 'search read');
    const firstSearch = state.searchReads[0];
    assert.equal(firstSearch.url, 'https://discord.com/api/v9/guilds/' + GUILD + '/messages/search?content=hello&limit=25&offset=0&channel_id=' + A + '&sort_by=timestamp&sort_order=desc');
    assert.equal(firstSearch.headers.authorization, TOKEN);
    await waitNotice('Found 2 messages.');
    assert.match(await text('#searchNote'), /2 results · 3 total\./);
    assert.equal(await host.locator('#searchList .search-row').count(), 2);
    const searchText = await text('#searchList');
    assert.match(searchText, /@Bob · #general/);
    assert.match(searchText, /hello file/);
    assert.match(searchText, /@ann · #general/);
    assert.match(await text('#log'), /searched "hello" · 2 results/);
    assert.equal(await host.locator('[data-act="searchEdit"][data-id="' + M1 + '"]').count(), 1);
    await host.locator('[data-act="copySearchId"][data-id="' + M1 + '"]').click();
    await waitNotice('Message ID copied.');
    await page.waitForFunction((want) => window.__copied === want, M1, { timeout: 5000 });
    await host.locator('[data-act="searchEdit"][data-id="' + M1 + '"]').click();
    await waitNotice('Edit target filled.');
    assert.equal(await host.locator('#editMessageId').inputValue(), M1);
    await host.locator('[data-act="searchMore"]').click();
    await waitUntil(() => state.searchReads.length === 2, 8000, 'search more');
    assert.equal(state.searchReads[1].q.offset, '25');
    await waitNotice('Added 1 more message.');
    assert.equal(await host.locator('#searchList .search-row').count(), 3);
    assert.match(await text('#searchNote'), /3 results · 3 total\./);
    await host.locator('[data-act="searchMore"]').click();
    await waitUntil(() => state.searchReads.length === 3, 8000, 'search more empty');
    assert.equal(state.searchReads[2].q.offset, '50');
    await waitNotice('No more results.');
    assert.match(await text('#searchNote'), /3 results · no more results\./);
    await setSwitch('searchWhole', true);
    assert.match(await text('#searchHint'), /in the whole server/);
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 4, 8000, 'whole server search');
    assert.equal(state.searchReads[3].q.channel_id, undefined);
    await waitNotice('Found 2 messages.');
    assert.equal(await host.locator('#searchList .search-row').count(), 2);
    assert.equal(await host.locator('[data-act="searchEdit"][data-id="' + M4 + '"]').count(), 0, 'other channel row has no edit button');
    assert.equal(await host.locator('[data-act="copySearchId"][data-id="' + M4 + '"]').count(), 1);
    assert.match(await text('#searchList'), new RegExp('channel ' + OTHER));
    state.searchIndexing = true;
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 5, 8000, 'indexing search');
    await waitNotice('Search index is not ready. Try again in 2 s.');
    assert.match(await text('#searchNote'), /Search index is not ready\. Try again in 2 s\./);
    assert.match(await text('#log'), /Search failed/);
    state.searchIndexing = false;
    state.searchNoResults = true;
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 6, 8000, 'empty search');
    await waitNotice('No messages found.');
    assert.match(await text('#searchNote'), /No messages found\./);
    assert.equal(await host.locator('#searchList').isHidden(), true);
    state.searchNoResults = false;
    await setSwitch('searchWhole', false);
    await setValue('#searchAuthor', 'abc');
    await host.locator('[data-act="searchMessages"]').click();
    await waitNotice('Author ID must be 15 to 22 digits.');
    assert.equal(state.searchReads.length, 6, 'bad author makes no request');
    await setValue('#searchAuthor', '');
    console.log('A) message search ok');

    // B) Threads archive and archived list.
    await openFold('threadToolBox');
    await host.locator('[data-act="loadThreads"]').click();
    await waitUntil(() => state.activeReads.length === 1, 8000, 'active threads');
    await waitNotice('Loaded 1 thread.');
    assert.equal(await host.locator('#threadList .thread-row').count(), 1);
    assert.equal(await host.locator('[data-act="archiveThread"][data-id="' + THREAD_ACT + '"]').count(), 1);
    await host.locator('[data-act="archiveThread"][data-id="' + THREAD_ACT + '"]').click();
    await waitUntil(() => state.patches.length === 1, 8000, 'archive patch');
    const archivePatch = state.patches[0];
    assert.equal(archivePatch.url, 'https://discord.com/api/v9/channels/' + THREAD_ACT);
    assert.equal(archivePatch.headers.authorization, TOKEN);
    assert.deepEqual(archivePatch.body, { archived: true });
    await waitNotice('Archived thread #Guide Talk.');
    assert.match(await text('#log'), /archived thread #Guide Talk \(/);
    assert.equal(await host.locator('#threadList .thread-row').count(), 0);
    assert.match(await text('#threadListNote'), /No active threads\./);
    await host.locator('[data-act="loadArchivedThreads"]').click();
    await waitUntil(() => state.archivedReads.length === 1, 8000, 'archived read');
    assert.equal(state.archivedReads[0].url, 'https://discord.com/api/v9/channels/' + A + '/threads/archived/public?limit=25');
    assert.equal(state.archivedReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 1 archived thread.');
    assert.match(await text('#archivedNote'), /1 archived thread loaded\./);
    assert.equal(await host.locator('#archivedList .archived-row').count(), 1);
    const archivedText = await text('#archivedList');
    assert.match(archivedText, /#Old Talk/);
    assert.match(archivedText, /archived 2026-12-22/);
    assert.match(archivedText, /4 messages · locked/);
    await host.locator('[data-act="unarchiveThread"][data-id="' + THREAD_OLD + '"]').click();
    await waitUntil(() => state.patches.length === 2, 8000, 'unarchive patch');
    const unarchivePatch = state.patches[1];
    assert.equal(unarchivePatch.url, 'https://discord.com/api/v9/channels/' + THREAD_OLD);
    assert.deepEqual(unarchivePatch.body, { archived: false });
    await waitNotice('Unarchived thread #Old Talk.');
    assert.match(await text('#log'), /unarchived thread #Old Talk \(/);
    assert.equal(await host.locator('#archivedList .archived-row').count(), 0);
    assert.match(await text('#archivedNote'), /No archived threads\./);
    state.archivedData = [];
    await host.locator('[data-act="loadArchivedThreads"]').click();
    await waitUntil(() => state.archivedReads.length === 2, 8000, 'empty archived read');
    await waitNotice('No archived threads.');
    assert.match(await text('#archivedNote'), /No archived threads\./);
    assert.equal(await host.locator('#archivedList').isHidden(), true);
    state.archivedData = ARCHIVED();
    await host.locator('[data-act="loadArchivedThreads"]').click();
    await waitUntil(() => state.archivedReads.length === 3, 8000, 'archived read again');
    await waitNotice('Loaded 1 archived thread.');
    await host.locator('[data-act="useThread"][data-id="' + THREAD_OLD + '"]').click();
    await waitNotice('Thread #Old Talk is the target.');
    assert.equal(await host.locator('#apiChannel').inputValue(), THREAD_OLD);
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    console.log('B) archived threads ok');

    // C) Webhooks.
    await openFold('webhooksBox');
    assert.match(await text('#webhooksHint'), /optional · create or list channel webhooks/);
    assert.match(await host.locator('#webhooksNote').textContent(), /Load the channel webhooks with a saved token\./);
    await setValue('#webhookNewName', 'News');
    assert.equal(await text('#webhooksHint'), 'creates webhook "News"');
    await setValue('#webhookNewName', 'Clyde bot');
    assert.match(await text('#webhooksHint'), /name cannot contain clyde or discord/);
    await host.locator('[data-act="createWebhook"]').click();
    await waitNotice('Webhook name cannot contain clyde or discord.');
    assert.equal(state.webhookCreates.length, 0, 'bad name makes no request');
    await setValue('#webhookNewName', '');
    await host.locator('[data-act="createWebhook"]').click();
    await waitNotice('Add a webhook name.');
    await setValue('#webhookNewName', 'News');
    await host.locator('[data-act="createWebhook"]').click();
    await waitUntil(() => state.webhookCreates.length === 1, 8000, 'webhook create');
    const created = state.webhookCreates[0];
    assert.equal(created.url, 'https://discord.com/api/v9/channels/' + A + '/webhooks');
    assert.equal(created.headers.authorization, TOKEN);
    assert.deepEqual(created.body, { name: 'News' });
    await waitNotice('Created webhook "News".');
    assert.match(await text('#log'), new RegExp('created webhook ' + NEWHOOK + ' · News'));
    assert.equal(await host.locator('#webhookNewName').inputValue(), '');
    assert.match(await text('#webhooksHint'), /optional · create or list channel webhooks/);
    await host.locator('[data-act="loadWebhooks"]').click();
    await waitUntil(() => state.webhookReads.length === 1, 8000, 'webhook read');
    assert.equal(state.webhookReads[0].url, 'https://discord.com/api/v9/channels/' + A + '/webhooks');
    assert.equal(state.webhookReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 3 webhooks.');
    assert.match(await text('#webhooksNote'), /3 webhooks loaded\./);
    assert.equal(await host.locator('#webhookList .webhook-row').count(), 3);
    const webhookText = await text('#webhookList');
    assert.match(webhookText, /News/);
    assert.match(webhookText, /NoToken/);
    assert.match(webhookText, /token ready · use fills the webhook URL/);
    assert.match(webhookText, /no token in the reply/);
    assert.equal(await host.locator('[data-act="useWebhook"][data-id="' + WEBHOOK2 + '"]').isDisabled(), true);
    await host.locator('[data-act="useWebhook"][data-id="' + WEBHOOK1 + '"]').click();
    await waitNotice('Webhook "News" is the send webhook. Webhook mode is on.');
    assert.equal(await host.locator('#apiWebhook').inputValue(), 'https://discord.com/api/v9/webhooks/' + WEBHOOK1 + '/secret-token');
    assert.equal(await host.locator('[data-api-mode="webhook"]').getAttribute('aria-pressed'), 'true');
    assert.match(await text('#log'), /Webhook "News" set as the send webhook\./);
    assert.equal((await text('#log')).includes('secret-token'), false, 'webhook token never goes to the log');
    assert.equal((await text('#notice')).includes('secret-token'), false, 'webhook token never goes to the notice');
    await host.locator('[data-api-mode="token"]').click();
    await waitNotice('Token mode. Sends go through the Discord API with your token.');
    await openFold('webhooksBox');
    await host.locator('[data-act="deleteWebhook"][data-id="' + WEBHOOK1 + '"]').click();
    await waitNotice('Press delete again to remove webhook "News".');
    assert.equal(await host.locator('[data-act="deleteWebhook"][data-id="' + WEBHOOK1 + '"]').innerText(), 'sure?');
    assert.equal(state.webhookDeletes.length, 0, 'first delete press makes no request');
    await host.locator('[data-act="deleteWebhook"][data-id="' + WEBHOOK1 + '"]').click();
    await waitUntil(() => state.webhookDeletes.length === 1, 8000, 'webhook delete');
    assert.equal(state.webhookDeletes[0].url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK1);
    assert.equal(state.webhookDeletes[0].headers.authorization, TOKEN);
    await waitNotice('Deleted webhook "News". The saved webhook URL was cleared.');
    assert.equal(await host.locator('#apiWebhook').inputValue(), '', 'saved webhook URL cleared');
    assert.match(await text('#log'), new RegExp('deleted webhook ' + WEBHOOK1 + ' · News'));
    assert.match(await text('#webhooksNote'), /2 webhooks loaded\./);
    state.webhookGone = true;
    await host.locator('[data-act="deleteWebhook"][data-id="' + WEBHOOK2 + '"]').click();
    await host.locator('[data-act="deleteWebhook"][data-id="' + WEBHOOK2 + '"]').click();
    await waitUntil(() => state.webhookDeletes.length === 2, 8000, 'gone webhook delete');
    await waitNotice('Webhook was already gone.');
    assert.match(await text('#webhooksNote'), /1 webhook loaded\./);
    state.webhookGone = false;
    await host.locator('[data-act="deleteWebhook"][data-id="' + NEWHOOK + '"]').click();
    await host.locator('[data-act="deleteWebhook"][data-id="' + NEWHOOK + '"]').click();
    await waitUntil(() => state.webhookDeletes.length === 3, 8000, 'last webhook delete');
    await waitNotice('Deleted webhook "News".');
    assert.match(await text('#webhooksNote'), /No channel webhooks\./);
    assert.equal(await host.locator('#webhookList').isHidden(), true);
    console.log('C) webhooks ok');

    // D) Reload and clear saved.
    state.activeThreads = ACTIVE();
    state.archivedData = ARCHIVED();
    state.webhooks = WEBHOOKS();
    await openFold('searchBox');
    await setValue('#searchText', 'hello');
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 7, 8000, 'search before reload');
    await waitNotice('Found 2 messages.');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadArchivedThreads"]').click();
    await waitUntil(() => state.archivedReads.length === 4, 8000, 'archived before reload');
    await waitNotice('Loaded 1 archived thread.');
    await openFold('webhooksBox');
    await host.locator('[data-act="loadWebhooks"]').click();
    await waitUntil(() => state.webhookReads.length === 2, 8000, 'webhooks before reload');
    await waitNotice('Loaded 2 webhooks.');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#searchText').inputValue(), '');
    assert.equal(await host.locator('#searchAuthor').inputValue(), '');
    assert.equal(await host.locator('#searchHas').inputValue(), '');
    assert.equal(await host.locator('#searchSort').inputValue(), 'newest');
    assert.equal(await host.locator('#searchWhole').isChecked(), false);
    assert.match(await host.locator('#searchHint').textContent(), /optional · find messages in this channel/);
    assert.match(await host.locator('#searchNote').textContent(), /Search the target channel with a saved token\./);
    assert.equal(await host.locator('#searchList .search-row').count(), 0);
    assert.match(await host.locator('#archivedNote').textContent(), /Load the archived threads with a saved token\./);
    assert.equal(await host.locator('#archivedList .archived-row').count(), 0);
    assert.match(await host.locator('#webhooksNote').textContent(), /Load the channel webhooks with a saved token\./);
    assert.equal(await host.locator('#webhookList .webhook-row').count(), 0);
    assert.equal(await host.locator('#webhookNewName').inputValue(), '');
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('searchBox');
    await setValue('#searchText', 'hello');
    await setValue('#searchAuthor', 'abc');
    await setValue('#searchHas', 'file');
    await setValue('#searchSort', 'oldest');
    await setSwitch('searchWhole', true);
    await openFold('webhooksBox');
    await setValue('#webhookNewName', 'abc');
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host.locator('#searchText').inputValue(), '');
    assert.equal(await host.locator('#searchAuthor').inputValue(), '');
    assert.equal(await host.locator('#searchHas').inputValue(), '');
    assert.equal(await host.locator('#searchSort').inputValue(), 'newest');
    assert.equal(await host.locator('#searchWhole').isChecked(), false);
    assert.equal(await host.locator('#webhookNewName').inputValue(), '');
    assert.match(await host.locator('#searchHint').textContent(), /optional · find messages in this channel/);
    assert.match(await host.locator('#webhooksHint').textContent(), /optional · create or list channel webhooks/);
    assert.match(await host.locator('#searchNote').textContent(), /Search the target channel with a saved token\./);
    assert.match(await host.locator('#archivedNote').textContent(), /Load the archived threads with a saved token\./);
    assert.match(await host.locator('#webhooksNote').textContent(), /Load the channel webhooks with a saved token\./);
    await openFold('searchBox');
    await host.locator('[data-act="searchMore"]').click();
    await waitNotice('Search messages first.');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadArchivedThreads"]').click();
    await waitNotice('Add a token in token mode to load archived threads.');
    assert.match(await host.locator('#archivedNote').textContent(), /Add a token in token mode to load archived threads\./);
    await openFold('webhooksBox');
    await host.locator('[data-act="loadWebhooks"]').click();
    await waitNotice('Add a token in token mode to load webhooks.');
    assert.match(await host.locator('#webhooksNote').textContent(), /Add a token in token mode to load webhooks\./);
    console.log('D) reload and clear saved ok');

    // E) Renders.
    state.activeThreads = ACTIVE();
    state.archivedData = ARCHIVED();
    state.webhooks = WEBHOOKS();
    state.searchMore = true;
    await tokenSetup(t);
    await openFold('searchBox');
    await setValue('#searchText', 'hello');
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 8, 8000, 'search for render');
    await waitNotice('Found 2 messages.');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadArchivedThreads"]').click();
    await waitUntil(() => state.archivedReads.length === 5, 8000, 'archived for render');
    await waitNotice('Loaded 1 archived thread.');
    await openFold('webhooksBox');
    await host.locator('[data-act="loadWebhooks"]').click();
    await waitUntil(() => state.webhookReads.length === 3, 8000, 'webhooks for render');
    await waitNotice('Loaded 2 webhooks.');
    await setValue('#messages', '**gm chat** search and webhooks are ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round128-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round128-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round128-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #searchBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const s = shellNode.getBoundingClientRect();
        const boxes = ['searchBox', 'webhooksBox', 'threadToolBox'].map((id) => {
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
      const box = document.querySelector('#discord-spammer-host #searchBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round128-search-1440x900.png') });
    console.log('render: panel-round128-search-1440x900.png');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #webhooksBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round128-webhooks-1440x900.png') });
    console.log('render: panel-round128-webhooks-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round128 ok · message search, archived threads and channel webhooks');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round128:', error.message); process.exit(1); });
