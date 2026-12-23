'use strict';

// Round 125, real check in headless Chromium (preview.html, mock Discord):
// A) Server emoji picker: load, skip unavailable, insert at cursor, empty list.
// B) Load message: fills edit text, 404 and empty text guards, webhook hide.
// C) Thread extras: start empty thread, leave thread, name guard.
// D) Reload and clear saved reset the emoji list and edit text.
// E) Renders at 1920, 1440 and 390 px plus the threads and edit folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const MSG1 = '723456789012345678';
const MSG2 = '823456789012345678';
const MSG3 = '423456789012345678';
const T1 = '523456789012345678';
const T2 = '623456789012345678';
const NEWTHREAD = '923456789012345678';
const E1 = '111111111111111101';
const E2 = '111111111111111102';
const E3 = '111111111111111103';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const EMOJIS = () => [
  { id: E1, name: 'party', animated: false, available: true },
  { id: E2, name: 'dance', animated: true, available: true },
  { id: E3, name: 'gone', animated: false, available: false },
];
const THREADS = () => [
  { id: T1, name: 'Guide', parent_id: A, type: 11, message_count: 3, member_count: 2, thread_metadata: { archived: false, locked: false, auto_archive_duration: 1440 } },
  { id: T2, name: 'News', parent_id: A, type: 11, message_count: 5, member_count: 1, thread_metadata: { archived: false, locked: false, auto_archive_duration: 4320 } },
];

async function waitUntil(fn, timeout = 8000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('timeout: ' + label);
}

function channelInfoFor(id, state) {
  if (id === A) return { id: A, name: 'general', type: state.channelType, guild_id: state.channelGuild };
  if (id === T1) return { id: T1, name: 'Guide', type: 11, guild_id: GUILD, parent_id: A };
  if (id === T2) return { id: T2, name: 'News', type: 11, guild_id: GUILD, parent_id: A };
  if (id === NEWTHREAD) return { id: NEWTHREAD, name: 'Lobby', type: 11, guild_id: GUILD, parent_id: A };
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
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[5] === 'emojis') {
      state.emojiReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.emojis) });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[5] === 'messages' && parts.length === 7) {
      const id = parts[6];
      state.messageReads.push({ id, url: req.url(), headers: req.headers() });
      const message = state.messages[id];
      if (!message) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ code: 10008, message: 'Unknown Message' }),
        });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(message) });
    }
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
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[5] === 'threads' && parts.length === 6) {
      const body = req.postDataJSON();
      state.emptyStarts.push({ channelId: parts[4], body, headers: req.headers(), url: req.url() });
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: NEWTHREAD, name: body.name, type: body.type || 11, guild_id: GUILD }),
      });
    }
    if ((req.method() === 'PUT' || req.method() === 'DELETE') && parts[3] === 'channels' && parts[5] === 'thread-members' && parts[6] === '@me') {
      const threadId = parts[4];
      const record = { threadId, url: req.url(), headers: req.headers() };
      if (req.method() === 'PUT') {
        state.joins.push(record);
        if (!state.threadMembers.some((item) => item.thread_id === threadId)) state.threadMembers.push({ thread_id: threadId });
      } else {
        state.leaves.push(record);
        state.threadMembers = state.threadMembers.filter((item) => item.thread_id !== threadId);
      }
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    const info = channelInfoFor(parts[4], state);
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(info) });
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
    emojis: EMOJIS(),
    threads: THREADS(),
    threadMembers: [{ thread_id: T1 }],
    threadStarts: [],
    emptyStarts: [],
    threadReads: [],
    joins: [],
    leaves: [],
    emojiReads: [],
    messageReads: [],
    channelType: 0,
    channelGuild: GUILD,
    messages: {
      [MSG1]: { id: MSG1, content: 'old **text** here', author: { username: 'bob', global_name: 'Bob' }, timestamp: '2026-12-23T06:00:00.000Z' },
      [MSG2]: null,
      [MSG3]: { id: MSG3, content: '   ', author: { username: 'ann' }, timestamp: '2026-12-23T05:00:00.000Z' },
    },
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, ensureAdvanced, openFold } = t;

    // A) Server emoji picker.
    await tokenSetup(t);
    await openFold('emojiBox');
    assert.match(await text('#emojiHint'), /optional · add a server emoji/);
    assert.match(await host.locator('#emojiNote').textContent(), /Load the server emojis with a saved token\./);
    await host.locator('[data-act="loadEmojis"]').click();
    await waitUntil(() => state.emojiReads.length === 1, 8000, 'emoji read');
    assert.equal(state.emojiReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/emojis');
    assert.equal(state.emojiReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 emojis.');
    assert.match(await text('#emojiNote'), /2 emojis loaded\./);
    assert.match(await text('#emojiHint'), /2 emojis · click to add/);
    assert.equal(await host.locator('#emojiChips .tag-chip').count(), 2, 'unavailable emoji is skipped');
    const chipsText = await host.locator('#emojiChips').innerText();
    assert.match(chipsText, /:party:/);
    assert.match(chipsText, /:dance:/);
    assert.doesNotMatch(chipsText, /:gone:/);
    await setValue('#messages', 'hello world');
    await page.evaluate(() => {
      const area = document.querySelector('#discord-spammer-host #messages');
      area.focus();
      area.setSelectionRange(5, 5);
    });
    await host.locator('[data-emoji-id="' + E1 + '"]').click();
    assert.equal(await host.locator('#messages').inputValue(), 'hello<:party:' + E1 + '> world');
    await waitNotice('Emoji :party: added.');
    await host.locator('[data-emoji-id="' + E2 + '"]').click();
    assert.equal(await host.locator('#messages').inputValue(), 'hello<:party:' + E1 + '><a:dance:' + E2 + '> world');
    await waitNotice('Emoji :dance: added.');
    state.emojis = [];
    await host.locator('[data-act="loadEmojis"]').click();
    await waitUntil(() => state.emojiReads.length === 2, 8000, 'empty emoji read');
    await waitNotice('This server has no emojis.');
    assert.match(await text('#emojiNote'), /This server has no emojis\./);
    assert.equal(await host.locator('#emojiChips').isHidden(), true);
    assert.match(await text('#emojiHint'), /optional · add a server emoji/);
    state.emojis = EMOJIS();
    console.log('A) server emoji picker ok');

    // B) Load message for edit.
    await openFold('editBox');
    await setValue('#editMessageId', MSG1);
    await host.locator('[data-act="loadEditMessage"]').click();
    await waitUntil(() => state.messageReads.length === 1, 8000, 'message read');
    assert.equal(state.messageReads[0].url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + MSG1);
    assert.equal(state.messageReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded message ' + MSG1 + ' from @Bob.');
    assert.equal(await host.locator('#editText').inputValue(), 'old **text** here');
    assert.match(await text('#editHint'), /edits message 723456789012345678 · 17 chars/);
    assert.match(await text('#log'), /loaded message 723456789012345678 from @Bob/);
    await setValue('#editMessageId', MSG2);
    await host.locator('[data-act="loadEditMessage"]').click();
    await waitUntil(() => state.messageReads.length === 2, 8000, 'missing message read');
    await waitNotice('Message not found. It may be deleted.');
    assert.match(await text('#log'), /Load message failed: Message not found/);
    assert.equal(await host.locator('#editText').inputValue(), 'old **text** here', 'a failed load keeps the edit text');
    await setValue('#editMessageId', MSG3);
    await host.locator('[data-act="loadEditMessage"]').click();
    await waitUntil(() => state.messageReads.length === 3, 8000, 'empty message read');
    await waitNotice('This message has no text.');
    assert.equal(await host.locator('#editText').inputValue(), 'old **text** here');
    await setValue('#editMessageId', 'abc');
    await host.locator('[data-act="loadEditMessage"]').click();
    await waitNotice('Edit message ID must be 15 to 22 digits.');
    assert.equal(state.messageReads.length, 3, 'bad ID makes no request');
    await host.locator('[data-api-mode="webhook"]').click();
    assert.equal(await host.locator('[data-act="loadEditMessage"]').isHidden(), true, 'load message hides in webhook mode');
    await host.locator('[data-api-mode="token"]').click();
    await openFold('editBox');
    assert.equal(await host.locator('[data-act="loadEditMessage"]').isVisible(), true);
    await setValue('#editMessageId', '');
    await setValue('#editText', '');
    console.log('B) load message ok');

    // C) Thread extras.
    await openFold('threadToolBox');
    await setValue('#threadFromMessage', '');
    await setValue('#threadFromName', 'Lobby');
    await setValue('#threadFromArchive', '60');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #threadToolHint');
      return el && el.textContent.includes('starts an empty thread');
    }, null, { timeout: 5000 });
    await host.locator('[data-act="startEmptyThread"]').click();
    await waitUntil(() => state.emptyStarts.length === 1, 8000, 'empty thread start');
    const emptyStart = state.emptyStarts[0];
    assert.equal(emptyStart.url, 'https://discord.com/api/v9/channels/' + A + '/threads');
    assert.equal(emptyStart.headers.authorization, TOKEN);
    assert.deepEqual(emptyStart.body, { name: 'Lobby', type: 11, auto_archive_duration: 60 });
    await waitNotice('Started thread #Lobby. It is the target channel.');
    assert.equal(await host.locator('#apiChannel').inputValue(), NEWTHREAD);
    assert.match(await text('#apiName'), /#Lobby/);
    assert.equal(await host.locator('#threadFromName').inputValue(), '', 'name clears after empty thread start');
    assert.equal(await host.locator('#threadFromArchive').inputValue(), '');
    assert.match(await text('#threadToolHint'), /optional · start or pick a thread/);
    assert.match(await text('#log'), /started thread 923456789012345678 · Lobby/);
    await host.locator('[data-act="startEmptyThread"]').click();
    await waitNotice('Add a thread name.');
    assert.equal(state.emptyStarts.length, 1, 'empty name makes no request');
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadThreads"]').click();
    await waitUntil(() => state.threadReads.length === 1, 8000, 'thread read');
    await waitNotice('Loaded 2 threads.');
    assert.equal(await host.locator('#threadList .thread-row').count(), 2);
    assert.equal(await host.locator('[data-act="leaveThread"][data-id="' + T1 + '"]').count(), 1, 'joined row shows leave');
    assert.equal(await host.locator('[data-act="leaveThread"][data-id="' + T2 + '"]').count(), 0, 'unjoined row has no leave');
    await host.locator('[data-act="leaveThread"][data-id="' + T1 + '"]').click();
    await waitUntil(() => state.leaves.length === 1, 8000, 'leave request');
    assert.equal(state.leaves[0].url, 'https://discord.com/api/v9/channels/' + T1 + '/thread-members/@me');
    assert.equal(state.leaves[0].headers.authorization, TOKEN);
    await waitNotice('Left thread ' + T1 + '.');
    assert.match(await text('#log'), /left thread #Guide \(523456789012345678\)/);
    assert.equal(await host.locator('[data-act="leaveThread"][data-id="' + T1 + '"]').count(), 0, 'leave goes away after leaving');
    assert.equal(await host.locator('[data-act="joinThread"][data-id="' + T1 + '"]').isDisabled(), false, 'row can be joined again');
    assert.equal(await host.locator('[data-act="joinThread"][data-id="' + T1 + '"]').innerText(), 'join');
    assert.equal(state.threadMembers.some((item) => item.thread_id === T1), false);
    console.log('C) thread extras ok');

    // D) Reload and clear saved.
    state.threadMembers = [{ thread_id: T1 }];
    await setValue('#threadFromName', 'Keep me');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#emojiChips .tag-chip').count(), 0, 'emoji list stays in memory only');
    assert.match(await host.locator('#emojiNote').textContent(), /Load the server emojis with a saved token\./);
    assert.match(await text('#emojiHint'), /optional · add a server emoji/);
    assert.equal(await host.locator('#threadList .thread-row').count(), 0);
    assert.equal(await host.locator('#threadFromName').inputValue(), '');
    assert.equal(await host.locator('#editText').inputValue(), '');
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('emojiBox');
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.match(await host.locator('#emojiNote').textContent(), /Load the server emojis with a saved token\./);
    await host.locator('[data-act="loadEmojis"]').click();
    await waitNotice('Add a token in token mode to load emojis.');
    assert.match(await host.locator('#emojiNote').textContent(), /Add a token in token mode to load emojis\./);
    console.log('D) reload and clear saved ok');

    // E) Renders.
    state.emojis = EMOJIS();
    state.threads = THREADS();
    state.threadMembers = [{ thread_id: T1 }];
    await tokenSetup(t);
    await openFold('emojiBox');
    await host.locator('[data-act="loadEmojis"]').click();
    await waitNotice('Loaded 2 emojis.');
    await setValue('#messages', '**gm chat** <:party:' + E1 + '> the emoji picker is ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadThreads"]').click();
    await waitNotice('Loaded 2 threads.');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round125-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round125-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round125-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #emojiBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #emojiBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the emoji box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await setValue('#threadFromName', 'Lobby');
    await setValue('#threadFromArchive', '60');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #threadToolBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round125-threads-1440x900.png') });
    console.log('render: panel-round125-threads-1440x900.png');
    await setValue('#threadFromName', '');
    await setValue('#threadFromArchive', '');
    await openFold('editBox');
    await setValue('#editMessageId', MSG1);
    await host.locator('[data-act="loadEditMessage"]').click();
    await waitNotice('Loaded message ' + MSG1 + ' from @Bob.');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #editBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round125-edit-1440x900.png') });
    console.log('render: panel-round125-edit-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round125 ok · emoji picker, load message and thread extras');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round125:', error.message); process.exit(1); });
