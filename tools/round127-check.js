'use strict';

// Round 127, real check in headless Chromium (preview.html, mock Discord):
// A) Reactions: quick chip, add, remove, clear emoji, clear all, errors, users, remove user.
// B) Recent messages: load older with before, dedupe, empty page, pick all, unpick all, bulk delete.
// C) Reload and clear saved reset both tools.
// D) Renders at 1920, 1440 and 390 px plus the reactions and older folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const M1 = '723456789012345678';
const M2 = '823456789012345678';
const M3 = '923456789012345678';
const M4 = '1023456789012345678';
const M5 = '1123456789012345678';
const USER1 = '300234059000000001';
const USER2 = '300234059000000002';
const TOKEN = 'test-token.payload.signature';
const RECENT = () => [
  { id: M1, content: 'first message', author: { username: 'bob', global_name: 'Bob' }, timestamp: '2026-12-23T07:00:00.000Z' },
  { id: M2, content: 'second message', author: { username: 'ann' }, timestamp: '2026-12-23T06:00:00.000Z' },
  { id: M3, content: 'third message', author: { username: 'carl' }, timestamp: '2026-12-23T05:00:00.000Z' },
];
const OLDER = () => [
  { id: M3, content: 'third message', author: { username: 'carl' }, timestamp: '2026-12-23T05:00:00.000Z' },
  { id: M4, content: 'fourth message', author: { username: 'dee' }, timestamp: '2026-12-23T04:00:00.000Z' },
  { id: M5, content: 'fifth message', author: { username: 'eve' }, timestamp: '2026-12-23T03:00:00.000Z' },
];
const USERS = () => [
  { id: USER1, username: 'bob', global_name: 'Bob', bot: false },
  { id: USER2, username: 'ann', bot: true },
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
        body: JSON.stringify({ id: USER1, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false }),
      });
    }
    const parts = url.pathname.split('/');
    if (parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages' && parts[7] === 'reactions') {
      const messageId = parts[6];
      const emoji = parts[8] ? decodeURIComponent(parts[8]) : '';
      const tail = parts[9] || '';
      if (req.method() === 'GET' && emoji && !tail) {
        state.reactionReads.push({ url: req.url(), headers: req.headers(), messageId, emoji });
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.reactionUsers) });
      }
      if (req.method() === 'PUT' && tail === '@me') {
        state.reactionActions.push({ method: 'PUT', kind: 'add', url: req.url(), headers: req.headers(), messageId, emoji });
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
      if (req.method() === 'DELETE') {
        let kind = 'all';
        if (tail === '@me') kind = 'remove';
        else if (tail) kind = 'user';
        else if (emoji) kind = 'emoji';
        state.reactionActions.push({ method: 'DELETE', kind, url: req.url(), headers: req.headers(), messageId, emoji, userId: kind === 'user' ? tail : '' });
        if (state.reactionDenied && kind === 'all') {
          return route.fulfill({
            status: 403,
            contentType: 'application/json',
            headers: cors,
            body: JSON.stringify({ code: 50013, message: 'Missing Permissions' }),
          });
        }
        if (kind === 'user') state.reactionUsers = state.reactionUsers.filter((user) => user.id !== tail);
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages' && parts[6] === 'bulk-delete') {
      const body = req.postDataJSON();
      state.bulkDeletes.push({ body, headers: req.headers(), url: req.url() });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages' && parts.length === 6) {
      const before = url.searchParams.get('before');
      state.recentReads.push({ url: req.url(), headers: req.headers(), before });
      const rows = before ? state.older : state.recent;
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(rows) });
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
    recent: RECENT(),
    older: OLDER(),
    reactionUsers: USERS(),
    recentReads: [],
    reactionReads: [],
    reactionActions: [],
    bulkDeletes: [],
    reactionDenied: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, ensureAdvanced, openFold } = t;

    // A) Reactions.
    await tokenSetup(t);
    await openFold('reactionBox');
    assert.match(await text('#reactionHint'), /optional · add or clear reactions/);
    assert.match(await host.locator('#reactionNote').textContent(), /Load the users who reacted with a saved token\./);
    await setValue('#reactMessageId', 'abc');
    assert.match(await text('#reactionHint'), /message ID must be 15 to 22 digits/);
    await setValue('#reactMessageId', M1);
    assert.equal(await text('#reactionHint'), 'message ' + M1 + ' · add an emoji');
    await host.locator('[data-act="quickEmoji"][data-emoji="🔥"]').click();
    assert.equal(await host.locator('#reactEmoji').inputValue(), '🔥');
    assert.equal(await host.locator('[data-act="quickEmoji"][data-emoji="🔥"]').getAttribute('aria-pressed'), 'true');
    await waitNotice('Emoji 🔥 filled.');
    assert.equal(await text('#reactionHint'), 'message ' + M1 + ' · 🔥');
    await host.locator('[data-act="addReaction"]').click();
    await waitUntil(() => state.reactionActions.length === 1, 8000, 'add reaction');
    const added = state.reactionActions[0];
    assert.equal(added.method, 'PUT');
    assert.equal(added.kind, 'add');
    assert.equal(added.url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + M1 + '/reactions/%F0%9F%94%A5/@me');
    assert.equal(added.headers.authorization, TOKEN);
    await waitNotice('Reaction 🔥 added.');
    assert.match(await text('#log'), /added reaction 🔥 to message /);
    await host.locator('[data-act="removeReaction"]').click();
    await waitUntil(() => state.reactionActions.length === 2, 8000, 'remove reaction');
    assert.equal(state.reactionActions[1].method, 'DELETE');
    assert.equal(state.reactionActions[1].kind, 'remove');
    assert.equal(state.reactionActions[1].url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + M1 + '/reactions/%F0%9F%94%A5/@me');
    await waitNotice('Reaction 🔥 removed.');
    assert.match(await text('#log'), /removed reaction 🔥 from message /);
    await host.locator('[data-act="clearReactionEmoji"]').click();
    await waitNotice('Press clear emoji again to remove every 🔥 reaction on message ' + M1 + '.');
    assert.equal(await host.locator('[data-act="clearReactionEmoji"]').innerText(), 'sure?');
    assert.equal(state.reactionActions.length, 2, 'first clear emoji press makes no request');
    await host.locator('[data-act="clearReactionEmoji"]').click();
    await waitUntil(() => state.reactionActions.length === 3, 8000, 'clear emoji');
    assert.equal(state.reactionActions[2].method, 'DELETE');
    assert.equal(state.reactionActions[2].kind, 'emoji');
    assert.equal(state.reactionActions[2].url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + M1 + '/reactions/%F0%9F%94%A5');
    await waitNotice('Cleared 🔥 reactions on message ' + M1 + '.');
    assert.match(await text('#log'), /cleared 🔥 reactions on message /);
    await host.locator('[data-act="clearReactions"]').click();
    await waitNotice('Press clear all again to remove every reaction on message ' + M1 + '.');
    assert.equal(await host.locator('[data-act="clearReactions"]').innerText(), 'sure?');
    assert.equal(state.reactionActions.length, 3, 'first clear all press makes no request');
    state.reactionDenied = true;
    await host.locator('[data-act="clearReactions"]').click();
    await waitUntil(() => state.reactionActions.length === 4, 8000, 'clear all denied');
    assert.equal(state.reactionActions[3].kind, 'all');
    assert.equal(state.reactionActions[3].url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + M1 + '/reactions');
    await waitNotice('Missing permission in that channel.');
    assert.match(await text('#log'), /Clear reactions failed/);
    assert.equal(await host.locator('[data-act="clearReactions"]').innerText(), 'clear all');
    state.reactionDenied = false;
    await host.locator('[data-act="clearReactions"]').click();
    await host.locator('[data-act="clearReactions"]').click();
    await waitUntil(() => state.reactionActions.length === 5, 8000, 'clear all ok');
    await waitNotice('Cleared all reactions on message ' + M1 + '.');
    assert.match(await text('#log'), /cleared all reactions on message /);
    await host.locator('[data-act="loadReactionUsers"]').click();
    await waitUntil(() => state.reactionReads.length === 1, 8000, 'reaction users read');
    const usersRead = state.reactionReads[0];
    assert.equal(usersRead.url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + M1 + '/reactions/%F0%9F%94%A5?limit=25');
    assert.equal(usersRead.headers.authorization, TOKEN);
    await waitNotice('Loaded 2 users.');
    assert.match(await text('#reactionNote'), /2 users reacted with 🔥\./);
    assert.equal(await host.locator('#reactionUsers .reaction-row').count(), 2);
    const listText = await text('#reactionUsers');
    assert.match(listText, /@Bob/);
    assert.match(listText, /@ann · bot/);
    assert.match(listText, new RegExp(USER1));
    await host.locator('[data-act="removeUserReaction"][data-id="' + USER1 + '"]').click();
    await waitNotice('Press remove again to remove 🔥 from user ' + USER1 + '.');
    assert.equal(await host.locator('[data-act="removeUserReaction"][data-id="' + USER1 + '"]').innerText(), 'sure?');
    assert.equal(state.reactionActions.length, 5, 'first remove user press makes no request');
    await host.locator('[data-act="removeUserReaction"][data-id="' + USER1 + '"]').click();
    await waitUntil(() => state.reactionActions.length === 6, 8000, 'remove user reaction');
    assert.equal(state.reactionActions[5].kind, 'user');
    assert.equal(state.reactionActions[5].url, 'https://discord.com/api/v9/channels/' + A + '/messages/' + M1 + '/reactions/%F0%9F%94%A5/' + USER1);
    await waitNotice('Removed 🔥 reaction of user ' + USER1 + '.');
    assert.match(await text('#log'), /removed 🔥 reaction of user /);
    assert.equal(await host.locator('#reactionUsers .reaction-row').count(), 1);
    assert.match(await text('#reactionNote'), /1 user reacted with 🔥\./);
    state.reactionUsers = [];
    await host.locator('[data-act="loadReactionUsers"]').click();
    await waitUntil(() => state.reactionReads.length === 2, 8000, 'empty reaction users read');
    await waitNotice('No users reacted with 🔥.');
    assert.match(await text('#reactionNote'), /No users reacted with 🔥\./);
    assert.equal(await host.locator('#reactionUsers').isHidden(), true);
    await setValue('#reactEmoji', '');
    await host.locator('[data-act="addReaction"]').click();
    await waitNotice('Add an emoji.');
    assert.equal(state.reactionActions.length, 6, 'empty emoji makes no request');
    console.log('A) reaction tools ok');

    // B) Older pages and pick all.
    await openFold('recentBox');
    await host.locator('[data-act="loadOlder"]').click();
    await waitNotice('Load recent messages first.');
    assert.equal(state.recentReads.length, 0, 'load older before load recent makes no request');
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length === 1, 8000, 'recent read');
    await waitNotice('Loaded 3 messages.');
    assert.equal(await host.locator('#recentList .recent-row').count(), 3);
    await host.locator('[data-act="loadOlder"]').click();
    await waitUntil(() => state.recentReads.length === 2, 8000, 'older read');
    const olderRead = state.recentReads[1];
    assert.equal(olderRead.before, M3);
    assert.equal(olderRead.url, 'https://discord.com/api/v9/channels/' + A + '/messages?limit=10&before=' + M3);
    assert.equal(olderRead.headers.authorization, TOKEN);
    await waitNotice('Added 2 older messages.');
    assert.match(await text('#recentNote'), /5 messages loaded · older added\./);
    assert.equal(await host.locator('#recentList .recent-row').count(), 5, 'duplicate row is dropped and the two older rows join');
    assert.match(await text('#recentList'), /fourth message/);
    assert.match(await text('#recentList'), /fifth message/);
    state.older = [];
    await host.locator('[data-act="loadOlder"]').click();
    await waitUntil(() => state.recentReads.length === 3, 8000, 'empty older read');
    assert.equal(state.recentReads[2].before, M5);
    await waitNotice('No older messages.');
    assert.match(await text('#recentNote'), /5 messages loaded · no older messages\./);
    assert.equal(await host.locator('#recentList .recent-row').count(), 5);
    assert.equal(await host.locator('[data-act="pickAllRecent"]').innerText(), 'pick all');
    await host.locator('.recent-pick[data-recent-pick="' + M1 + '"]').check();
    assert.match(await text('#recentPickNote'), /1 message picked/);
    await host.locator('[data-act="pickAllRecent"]').click();
    await waitNotice('Picked 5 messages.');
    assert.equal(await host.locator('#recentList .recent-pick:checked').count(), 5);
    assert.equal(await host.locator('[data-act="pickAllRecent"]').innerText(), 'unpick all');
    assert.equal(await host.locator('[data-act="bulkDelete"]').innerText(), 'delete picked');
    assert.match(await text('#recentPickNote'), /5 messages picked/);
    await host.locator('[data-act="pickAllRecent"]').click();
    await waitNotice('Picked messages cleared.');
    assert.equal(await host.locator('#recentList .recent-pick:checked').count(), 0);
    assert.equal(await host.locator('[data-act="pickAllRecent"]').innerText(), 'pick all');
    assert.match(await text('#recentPickNote'), /Pick 2 or more messages\./);
    await host.locator('[data-act="pickAllRecent"]').click();
    await waitNotice('Picked 5 messages.');
    await host.locator('[data-act="bulkDelete"]').click();
    await waitNotice('Press delete picked again to remove 5 messages.');
    await host.locator('[data-act="bulkDelete"]').click();
    await waitUntil(() => state.bulkDeletes.length === 1, 8000, 'bulk delete all');
    assert.deepEqual(state.bulkDeletes[0].body, { messages: [M1, M2, M3, M4, M5] });
    assert.equal(state.bulkDeletes[0].url, 'https://discord.com/api/v9/channels/' + A + '/messages/bulk-delete');
    await waitNotice('Deleted 5 messages.');
    assert.equal(await host.locator('#recentList .recent-row').count(), 0);
    assert.equal(await host.locator('#recentBulkRow').isHidden(), true);
    console.log('B) older pages and pick all ok');

    // C) Reload and clear saved.
    state.recent = RECENT();
    state.older = OLDER();
    state.reactionUsers = USERS();
    await openFold('reactionBox');
    await setValue('#reactMessageId', M1);
    await setValue('#reactEmoji', '🔥');
    await host.locator('[data-act="loadReactionUsers"]').click();
    await waitUntil(() => state.reactionReads.length === 3, 8000, 'users before reload');
    await waitNotice('Loaded 2 users.');
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length === 4, 8000, 'recent before reload');
    await waitNotice('Loaded 3 messages.');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#reactMessageId').inputValue(), '');
    assert.equal(await host.locator('#reactEmoji').inputValue(), '');
    assert.match(await host.locator('#reactionHint').textContent(), /optional · add or clear reactions/);
    assert.match(await host.locator('#reactionNote').textContent(), /Load the users who reacted with a saved token\./);
    assert.equal(await host.locator('#reactionUsers .reaction-row').count(), 0);
    assert.equal(await host.locator('#recentList .recent-row').count(), 0);
    assert.match(await host.locator('#recentNote').textContent(), /Load the last messages with a saved token\./);
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('reactionBox');
    await setValue('#reactMessageId', M1);
    await host.locator('[data-act="quickEmoji"][data-emoji="🎉"]').click();
    await host.locator('[data-act="loadReactionUsers"]').click();
    await waitUntil(() => state.reactionReads.length === 4, 8000, 'users before clear');
    await waitNotice('Loaded 2 users.');
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host.locator('#reactMessageId').inputValue(), '');
    assert.equal(await host.locator('#reactEmoji').inputValue(), '');
    assert.equal(await host.locator('[data-act="quickEmoji"][data-emoji="🎉"]').getAttribute('aria-pressed'), 'false');
    assert.match(await host.locator('#reactionHint').textContent(), /optional · add or clear reactions/);
    assert.match(await host.locator('#reactionNote').textContent(), /Load the users who reacted with a saved token\./);
    assert.equal(await host.locator('#reactionUsers').isHidden(), true);
    assert.match(await host.locator('#recentNote').textContent(), /Load the last messages with a saved token\./);
    await host.locator('[data-act="loadReactionUsers"]').click();
    await waitNotice('The token must have three parts separated by dots.');
    await openFold('recentBox');
    await host.locator('[data-act="loadOlder"]').click();
    await waitNotice('Add a token in token mode to load recent messages.');
    assert.match(await host.locator('#recentNote').textContent(), /Add a token in token mode to load recent messages\./);
    console.log('C) reload and clear saved ok');

    // D) Renders.
    state.recent = RECENT();
    state.older = OLDER();
    state.reactionUsers = USERS();
    await tokenSetup(t);
    await openFold('reactionBox');
    await setValue('#reactMessageId', M1);
    await host.locator('[data-act="quickEmoji"][data-emoji="🔥"]').click();
    await host.locator('[data-act="loadReactionUsers"]').click();
    await waitUntil(() => state.reactionReads.length === 5, 8000, 'users for render');
    await waitNotice('Loaded 2 users.');
    await setValue('#messages', '**gm chat** reactions are ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round127-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round127-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round127-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #reactionBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #reactionBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
          boxNoSideScroll: box.scrollWidth <= box.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the reaction box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      assert.equal(fit.boxNoSideScroll, true, size.file + ': the reaction box has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #reactionBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round127-reactions-1440x900.png') });
    console.log('render: panel-round127-reactions-1440x900.png');
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length === 5, 8000, 'recent for render');
    await waitNotice('Loaded 3 messages.');
    await host.locator('[data-act="loadOlder"]').click();
    await waitUntil(() => state.recentReads.length === 6, 8000, 'older for render');
    await waitNotice('Added 2 older messages.');
    await host.locator('[data-act="pickAllRecent"]').click();
    await waitNotice('Picked 5 messages.');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #recentBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round127-older-1440x900.png') });
    console.log('render: panel-round127-older-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round127 ok · reaction tools, older messages and pick all');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round127:', error.message); process.exit(1); });
