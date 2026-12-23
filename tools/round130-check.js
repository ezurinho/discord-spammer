'use strict';

// Round 130, real check in headless Chromium (preview.html, mock Discord):
// A) Roles: load, rows, copy, mention, empty.
// B) Private archived threads: load, rows, use, unarchive, empty.
// C) Search filters: pinned, mention user, mention role, more results, bad IDs.
// D) Reload and clear saved.
// E) Renders at 1920, 1440 and 390 px plus the roles and search folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const THREAD_PRIV = '533456789012345678';
const ROLE1 = '423456789012345678';
const ROLE2 = '433456789012345678';
const USER = '300234059000000001';
const M1 = '723456789012345678';
const M2 = '823456789012345678';
const TOKEN = 'test-token.payload.signature';

const ROLES = () => [
  { id: GUILD, name: '@everyone', color: 0, position: 0, managed: false, mentionable: false },
  { id: ROLE1, name: 'Mods', color: 16711680, position: 5, managed: true, mentionable: true },
  { id: ROLE2, name: 'News', color: 0, position: 2, managed: false, mentionable: false },
];
const PRIVATE_ARCHIVED = () => [
  {
    id: THREAD_PRIV,
    name: 'Secret Talk',
    parent_id: A,
    guild_id: GUILD,
    type: 12,
    message_count: 2,
    member_count: 3,
    thread_metadata: {
      archived: true,
      locked: false,
      auto_archive_duration: 1440,
      archive_timestamp: '2026-12-22T00:00:00.000Z',
    },
  },
];
const SEARCH_ROWS = () => [
  { id: M1, channel_id: A, content: 'hello pinned', author: { username: 'bob', global_name: 'Bob' }, timestamp: '2026-12-23T07:00:00.000Z' },
];
const SEARCH_MORE = () => [
  { id: M2, channel_id: A, content: 'hello second', author: { username: 'ann' }, timestamp: '2026-12-23T06:00:00.000Z' },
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
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'roles') {
      state.roleReads.push({ url: req.url(), headers: req.headers() });
      const rows = state.rolesEmpty ? [] : ROLES();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(rows) });
    }
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'messages' && parts[6] === 'search') {
      const q = Object.fromEntries(url.searchParams.entries());
      state.searchReads.push({ url: req.url(), headers: req.headers(), q });
      if (q.offset === '25') {
        const rows = SEARCH_MORE();
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ total_results: 2, messages: rows.map((row) => [row]) }),
        });
      }
      const rows = SEARCH_ROWS();
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ total_results: 2, messages: rows.map((row) => [row]) }),
      });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'users' && parts[6] === '@me' && parts[7] === 'threads' && parts[8] === 'archived' && parts[9] === 'private') {
      state.privateReads.push({ url: req.url(), headers: req.headers() });
      const rows = state.privateEmpty ? [] : PRIVATE_ARCHIVED();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ threads: rows, members: [], has_more: false }) });
    }
    if (req.method() === 'PATCH' && parts[3] === 'channels' && parts[4] === THREAD_PRIV) {
      const body = req.postDataJSON();
      state.privatePatches.push({ url: req.url(), headers: req.headers(), body });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: THREAD_PRIV, name: 'Secret Talk', thread_metadata: { archived: body.archived } }),
      });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: A, name: 'general', type: 0, guild_id: GUILD }),
      });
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
    roleReads: [],
    rolesEmpty: false,
    privateReads: [],
    privateEmpty: false,
    privatePatches: [],
    searchReads: [],
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, ensureAdvanced, openFold } = t;

    // A) Roles.
    await tokenSetup(t);
    await openFold('rolesBox');
    assert.match(await text('#rolesHint'), /optional · list, edit, move, colors and icons/);
    assert.match(await host.locator('#rolesNote').textContent(), /Load the server roles with a saved token\./);
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length === 1, 8000, 'roles load');
    assert.equal(state.roleReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/roles');
    assert.equal(state.roleReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 3 roles.');
    assert.match(await text('#rolesNote'), /3 roles loaded\./);
    assert.equal(await text('#rolesHint'), '3 roles · copy or mention');
    assert.equal(await host.locator('#roleList .role-row').count(), 3);
    const roleText = await text('#roleList');
    assert.match(roleText, /@Mods/);
    assert.match(roleText, /ID 423456789012345678 · color #ff0000 · managed/);
    assert.match(roleText, /position 5 · mentionable/);
    assert.match(roleText, /@everyone/);
    assert.match(roleText, /· everyone/);
    assert.match(await text('#log'), /loaded 3 roles/);
    await host.locator('[data-act="copyRoleId"][data-id="' + ROLE1 + '"]').click();
    await waitNotice('Role ID copied.');
    await page.waitForFunction((want) => window.__copied === want, ROLE1, { timeout: 5000 });
    await host.locator('[data-act="mentionRole"][data-id="' + ROLE1 + '"]').click();
    await waitNotice('Role @Mods added.');
    assert.match(await host.locator('#messages').inputValue(), new RegExp('<@&' + ROLE1 + '>'));
    state.rolesEmpty = true;
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length === 2, 8000, 'empty roles');
    await waitNotice('No roles found.');
    assert.match(await text('#rolesNote'), /No roles found\./);
    assert.equal(await host.locator('#roleList').isHidden(), true);
    assert.match(await text('#rolesHint'), /optional · list, edit, move, colors and icons/);
    state.rolesEmpty = false;
    console.log('A) roles ok');

    // B) Private archived threads.
    await openFold('threadToolBox');
    await host.locator('[data-act="loadPrivateArchivedThreads"]').click();
    await waitUntil(() => state.privateReads.length === 1, 8000, 'private archived load');
    assert.equal(state.privateReads[0].url, 'https://discord.com/api/v9/channels/' + A + '/users/@me/threads/archived/private?limit=25');
    assert.equal(state.privateReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 1 private archived thread.');
    assert.match(await text('#privateArchivedNote'), /1 private archived thread loaded\./);
    assert.equal(await host.locator('#privateArchivedList .private-archived-row').count(), 1);
    const privateText = await text('#privateArchivedList');
    assert.match(privateText, /#Secret Talk/);
    assert.match(privateText, /archived 2026-12-22/);
    assert.match(privateText, /2 messages · private/);
    await host.locator('#privateArchivedList [data-act="useThread"][data-id="' + THREAD_PRIV + '"]').click();
    await waitNotice('Thread #Secret Talk is the target.');
    assert.equal(await host.locator('#apiChannel').inputValue(), THREAD_PRIV);
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await host.locator('#privateArchivedList [data-act="unarchiveThread"][data-id="' + THREAD_PRIV + '"]').click();
    await waitUntil(() => state.privatePatches.length === 1, 8000, 'private unarchive');
    assert.equal(state.privatePatches[0].url, 'https://discord.com/api/v9/channels/' + THREAD_PRIV);
    assert.equal(state.privatePatches[0].headers.authorization, TOKEN);
    assert.deepEqual(state.privatePatches[0].body, { archived: false });
    await waitNotice('Unarchived thread #Secret Talk.');
    assert.match(await text('#log'), /unarchived thread #Secret Talk \(/);
    assert.equal(await host.locator('#privateArchivedList .private-archived-row').count(), 0);
    assert.match(await text('#privateArchivedNote'), /No private archived threads\./);
    state.privateEmpty = true;
    await host.locator('[data-act="loadPrivateArchivedThreads"]').click();
    await waitUntil(() => state.privateReads.length === 2, 8000, 'empty private archived');
    await waitNotice('No private archived threads.');
    assert.match(await text('#privateArchivedNote'), /No private archived threads\./);
    assert.equal(await host.locator('#privateArchivedList').isHidden(), true);
    state.privateEmpty = false;
    console.log('B) private archived threads ok');

    // C) Search filters.
    await openFold('searchBox');
    await setValue('#searchText', 'hello');
    await setValue('#searchPinned', 'true');
    await setValue('#searchMention', USER);
    await setValue('#searchMentionRole', ROLE1);
    assert.equal(await text('#searchHint'), 'searches "hello" in this channel · pinned · mentions ' + USER + ' · role ' + ROLE1);
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 1, 8000, 'filtered search');
    const firstSearch = state.searchReads[0];
    assert.equal(firstSearch.url, 'https://discord.com/api/v9/guilds/' + GUILD + '/messages/search?content=hello&limit=25&offset=0&channel_id=' + A + '&pinned=true&mentions=' + USER + '&mentions_role_id=' + ROLE1 + '&sort_by=timestamp&sort_order=desc');
    assert.equal(firstSearch.headers.authorization, TOKEN);
    await waitNotice('Found 1 message.');
    assert.equal(await host.locator('#searchList .search-row').count(), 1);
    await host.locator('[data-act="searchMore"]').click();
    await waitUntil(() => state.searchReads.length === 2, 8000, 'filtered search more');
    assert.equal(state.searchReads[1].q.offset, '25');
    assert.equal(state.searchReads[1].q.pinned, 'true');
    assert.equal(state.searchReads[1].q.mentions, USER);
    assert.equal(state.searchReads[1].q.mentions_role_id, ROLE1);
    await waitNotice('Added 1 more message.');
    assert.equal(await host.locator('#searchList .search-row').count(), 2);
    await setValue('#searchPinned', 'false');
    assert.match(await text('#searchHint'), /· not pinned/);
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 3, 8000, 'not pinned search');
    assert.equal(state.searchReads[2].q.pinned, 'false');
    await waitNotice('Found 1 message.');
    await setValue('#searchMention', 'abc');
    assert.match(await text('#searchHint'), /mention ID must be 15 to 22 digits/);
    await host.locator('[data-act="searchMessages"]').click();
    await waitNotice('Mention ID must be 15 to 22 digits.');
    assert.equal(state.searchReads.length, 3, 'bad mention makes no request');
    await setValue('#searchMention', USER);
    await setValue('#searchMentionRole', 'abc');
    assert.match(await text('#searchHint'), /role ID must be 15 to 22 digits/);
    await host.locator('[data-act="searchMessages"]').click();
    await waitNotice('Role ID must be 15 to 22 digits.');
    assert.equal(state.searchReads.length, 3, 'bad role makes no request');
    await setValue('#searchMentionRole', ROLE1);
    console.log('C) search filters ok');

    // D) Reload and clear saved.
    await openFold('rolesBox');
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length === 3, 8000, 'roles before reload');
    await waitNotice('Loaded 3 roles.');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadPrivateArchivedThreads"]').click();
    await waitUntil(() => state.privateReads.length === 3, 8000, 'private before reload');
    await waitNotice('Loaded 1 private archived thread.');
    await openFold('searchBox');
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 4, 8000, 'search before reload');
    await waitNotice('Found 1 message.');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#searchPinned').inputValue(), '');
    assert.equal(await host.locator('#searchMention').inputValue(), '');
    assert.equal(await host.locator('#searchMentionRole').inputValue(), '');
    assert.match(await host.locator('#searchHint').textContent(), /optional · find messages in this channel/);
    assert.match(await host.locator('#rolesHint').textContent(), /optional · list, edit, move, colors and icons/);
    assert.match(await host.locator('#rolesNote').textContent(), /Load the server roles with a saved token\./);
    assert.equal(await host.locator('#roleList .role-row').count(), 0);
    assert.match(await host.locator('#privateArchivedNote').textContent(), /Load your private archived threads with a saved token\./);
    assert.equal(await host.locator('#privateArchivedList .private-archived-row').count(), 0);
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('rolesBox');
    await openFold('threadToolBox');
    await openFold('searchBox');
    await setValue('#searchText', 'hello');
    await setValue('#searchPinned', 'true');
    await setValue('#searchMention', USER);
    await setValue('#searchMentionRole', ROLE1);
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host.locator('#searchPinned').inputValue(), '');
    assert.equal(await host.locator('#searchMention').inputValue(), '');
    assert.equal(await host.locator('#searchMentionRole').inputValue(), '');
    assert.match(await host.locator('#searchHint').textContent(), /optional · find messages in this channel/);
    assert.match(await host.locator('#rolesHint').textContent(), /optional · list, edit, move, colors and icons/);
    assert.match(await host.locator('#rolesNote').textContent(), /Load the server roles with a saved token\./);
    assert.match(await host.locator('#privateArchivedNote').textContent(), /Load your private archived threads with a saved token\./);
    await openFold('rolesBox');
    await host.locator('[data-act="loadRoles"]').click();
    await waitNotice('Add a token in token mode to load roles.');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadPrivateArchivedThreads"]').click();
    await waitNotice('Add a token in token mode to load private archived threads.');
    await openFold('searchBox');
    await setValue('#searchText', 'hello');
    await host.locator('[data-act="searchMessages"]').click();
    await waitNotice('The token must have three parts separated by dots.');
    console.log('D) reload and clear saved ok');

    // E) Renders.
    await tokenSetup(t);
    await openFold('rolesBox');
    await host.locator('[data-act="loadRoles"]').click();
    await waitUntil(() => state.roleReads.length === 4, 8000, 'roles for render');
    await waitNotice('Loaded 3 roles.');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadPrivateArchivedThreads"]').click();
    await waitUntil(() => state.privateReads.length === 4, 8000, 'private for render');
    await waitNotice('Loaded 1 private archived thread.');
    await openFold('searchBox');
    await setValue('#searchText', 'hello');
    await setValue('#searchPinned', 'true');
    await setValue('#searchMention', USER);
    await setValue('#searchMentionRole', ROLE1);
    await host.locator('[data-act="searchMessages"]').click();
    await waitUntil(() => state.searchReads.length === 5, 8000, 'search for render');
    await waitNotice('Found 1 message.');
    await setValue('#messages', '**gm chat** roles and search are ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round130-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round130-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round130-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #rolesBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const s = shellNode.getBoundingClientRect();
        const boxes = ['rolesBox', 'searchBox', 'threadToolBox'].map((id) => {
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
      const box = document.querySelector('#discord-spammer-host #rolesBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round130-roles-1440x900.png') });
    console.log('render: panel-round130-roles-1440x900.png');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #searchBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round130-search-1440x900.png') });
    console.log('render: panel-round130-search-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round130 ok · server roles, private archived threads and search filters');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round130:', error.message); process.exit(1); });
