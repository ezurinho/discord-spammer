'use strict';

// Round 124, real check in headless Chromium (preview.html, mock Discord):
// A) Thread from message: guards, POST body, target switch.
// B) Active threads: load rows, use a thread and join it; empty list.
// C) Reload clears fields and list; clear saved resets note and blocks loads.
// D) Renders at 1920, 1440 and 390 px plus the thread form.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const MSG1 = '723456789012345678';
const THREAD2 = '823456789012345678';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const THREADS = () => [
  { id: MSG1, name: 'Guide', parent_id: A, type: 11, message_count: 3, member_count: 2, thread_metadata: { archived: false, locked: false, auto_archive_duration: 1440 } },
  { id: THREAD2, name: 'News', parent_id: A, type: 11, message_count: 5, member_count: 1, thread_metadata: { archived: false, locked: false, auto_archive_duration: 4320 } },
];

async function waitUntil(fn, timeout = 8000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('timeout: ' + label);
}

function channelInfoFor(id) {
  if (id === A) return { id: A, name: 'general', type: 0, guild_id: GUILD, position: 0 };
  if (id === MSG1) return { id: MSG1, name: 'Guide Talk', type: 11, guild_id: GUILD, parent_id: A };
  if (id === THREAD2) return { id: THREAD2, name: 'News', type: 11, guild_id: GUILD, parent_id: A };
  return { id, name: 'general', type: 0, guild_id: GUILD };
}

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    try {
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
        body: JSON.stringify({ id: USER_ID, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false }),
      });
    }
    const parts = url.pathname.split('/');
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[5] === 'threads' && parts[6] === 'active') {
      state.threadReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ threads: state.threads, members: state.threadMembers }),
      });
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[5] === 'messages' && parts[7] === 'threads') {
      const body = req.postDataJSON();
      state.threadStarts.push({ channelId: parts[4], messageId: parts[6], body, headers: req.headers(), url: req.url() });
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: parts[6], name: body.name, type: 11, guild_id: GUILD }),
      });
    }
    if (req.method() === 'PUT' && parts[3] === 'channels' && parts[5] === 'thread-members' && parts[6] === '@me') {
      const threadId = parts[4];
      state.joins.push({ threadId, url: req.url(), headers: req.headers() });
      if (!state.threadMembers.some((item) => item.thread_id === threadId)) state.threadMembers.push({ thread_id: threadId });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    const info = channelInfoFor(parts[4]);
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify(info),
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
    threads: THREADS(),
    threadMembers: [{ thread_id: MSG1 }],
    threadStarts: [],
    threadReads: [],
    joins: [],
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, ensureAdvanced, openFold } = t;

    // A) Thread from message: guards, POST body, target switch.
    await tokenSetup(t);
    await openFold('threadToolBox');
    assert.match(await text('#threadToolHint'), /optional · start or pick a thread/);
    await host.locator('[data-act="startThreadFromMessage"]').click();
    await waitNotice('Thread message ID must be 15 to 22 digits.');
    await setValue('#threadFromMessage', 'abc');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #threadToolHint');
      return el && el.textContent.includes('message ID must be 15 to 22 digits');
    }, null, { timeout: 5000 });
    await setValue('#threadFromMessage', MSG1);
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #threadToolHint');
      return el && el.textContent.includes('add a thread name');
    }, null, { timeout: 5000 });
    await host.locator('[data-act="startThreadFromMessage"]').click();
    await waitNotice('Add a thread name.');
    await setValue('#threadFromName', 'Guide Talk');
    await setValue('#threadFromArchive', '1440');
    await page.waitForFunction((id) => {
      const el = document.querySelector('#discord-spammer-host #threadToolHint');
      return el && el.textContent.includes('starts a thread on message ' + id);
    }, MSG1, { timeout: 5000 });
    await host.locator('[data-act="startThreadFromMessage"]').click();
    await waitUntil(() => state.threadStarts.length === 1, 8000, 'thread start request');
    const start = state.threadStarts[0];
    assert.equal(start.channelId, A);
    assert.equal(start.messageId, MSG1);
    assert.equal(start.url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + MSG1 + '/threads');
    assert.equal(start.headers.authorization, TOKEN);
    assert.equal(start.headers['content-type'], 'application/json');
    assert.deepEqual(start.body, { name: 'Guide Talk', auto_archive_duration: 1440 });
    await waitNotice('Started thread #Guide Talk. It is the target channel.');
    assert.equal(await host.locator('#apiChannel').inputValue(), MSG1, 'the new thread becomes the target');
    assert.match(await text('#apiName'), /#Guide Talk/);
    assert.match(await text('#log'), /started thread/);
    assert.equal(await host.locator('#threadFromMessage').inputValue(), '', 'message ID clears after start');
    assert.equal(await host.locator('#threadFromName').inputValue(), '', 'name clears after start');
    assert.match(await text('#threadToolHint'), /optional · start or pick a thread/);
    // Back to the main channel for the active thread list.
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    console.log('A) thread from message ok');

    // B) Active threads: load rows, use a thread and join it; empty list.
    await host.locator('[data-act="loadThreads"]').click();
    await waitUntil(() => state.threadReads.length === 1, 8000, 'thread read');
    assert.equal(state.threadReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/threads/active');
    assert.equal(state.threadReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 threads.');
    assert.equal(await host.locator('#threadList .thread-row').count(), 2, 'two thread rows');
    assert.match(await text('#threadListNote'), /2 threads loaded\./);
    const listText = await host.locator('#threadList').innerText();
    assert.match(listText, /#Guide/);
    assert.match(listText, /#News/);
    assert.match(listText, /3 messages · joined/);
    assert.equal(await host.locator('[data-act="joinThread"][data-id="' + MSG1 + '"]').isDisabled(), true, 'joined thread has a disabled join button');
    assert.equal(await host.locator('[data-act="joinThread"][data-id="' + THREAD2 + '"]').innerText(), 'join');
    await host.locator('[data-act="useThread"][data-id="' + THREAD2 + '"]').click();
    await waitNotice('Thread #News is the target.');
    assert.equal(await host.locator('#apiChannel').inputValue(), THREAD2, 'use sets the thread as target');
    assert.match(await text('#apiName'), /#News/);
    assert.match(await text('#log'), /Target set to thread #News/);
    await host.locator('[data-act="joinThread"][data-id="' + THREAD2 + '"]').click();
    await waitUntil(() => state.joins.length === 1, 8000, 'join request');
    assert.equal(state.joins[0].threadId, THREAD2);
    assert.equal(state.joins[0].url, 'https://discord.com/api/v9/channels/' + THREAD2 + '/thread-members/@me');
    assert.equal(state.joins[0].headers.authorization, TOKEN);
    await waitNotice('Joined thread ' + THREAD2 + '.');
    assert.match(await text('#log'), /joined thread #News/);
    assert.equal(await host.locator('[data-act="joinThread"][data-id="' + THREAD2 + '"]').isDisabled(), true, 'the row shows joined');
    assert.match(await host.locator('#threadList').innerText(), /5 messages · joined/);
    state.threads = [];
    await host.locator('[data-act="loadThreads"]').click();
    await waitUntil(() => state.threadReads.length === 2, 8000, 'empty thread read');
    await waitNotice('No active threads.');
    assert.match(await text('#threadListNote'), /No active threads\./);
    assert.equal(await host.locator('#threadList .thread-row').count(), 0);
    state.threads = THREADS();
    console.log('B) active threads ok');

    // C) Reload clears fields and list; clear saved resets note and blocks loads.
    state.threads = THREADS();
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await host.locator('[data-act="loadThreads"]').click();
    await waitNotice('Loaded 2 threads.');
    await setValue('#threadFromMessage', MSG1);
    await setValue('#threadFromName', 'Keep me');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#threadFromMessage').inputValue(), '', 'message ID stays in memory only');
    assert.equal(await host.locator('#threadFromName').inputValue(), '', 'thread name stays in memory only');
    assert.equal(await host.locator('#threadList .thread-row').count(), 0, 'thread rows stay in memory only');
    assert.equal(await host.locator('#threadList').isHidden(), true);
    assert.match(await host.locator('#threadListNote').textContent(), /Load the active threads with a saved token\./);
    assert.match(await text('#threadToolHint'), /optional · start or pick a thread/);
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('threadToolBox');
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.match(await host.locator('#threadListNote').textContent(), /Load the active threads with a saved token\./);
    await host.locator('[data-act="loadThreads"]').click();
    await waitNotice('Add a token in token mode to load threads.');
    console.log('C) reload and clear saved ok');

    // D) Renders.
    state.threads = THREADS();
    state.threadMembers = [{ thread_id: MSG1 }];
    await tokenSetup(t);
    await openFold('threadToolBox');
    await host.locator('[data-act="loadThreads"]').click();
    await waitNotice('Loaded 2 threads.');
    await setValue('#messages', '**gm chat** the thread list is ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round124-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round124-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round124-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #threadToolBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #threadToolBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the thread box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await setValue('#threadFromMessage', MSG1);
    await setValue('#threadFromName', 'Guide Talk');
    await setValue('#threadFromArchive', '1440');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #threadToolBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round124-thread-1440x900.png') });
    console.log('render: panel-round124-thread-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round124 ok · thread from message, active threads and join');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round124:', error.message); process.exit(1); });
