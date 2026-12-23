'use strict';

// Round 111, real check in headless Chromium (preview.html, mock Discord):
// A) Delete sent: receipt button deletes the messages of the last live run,
//    handles an already gone message and hides the button.
// B) Delete after send: a live send is deleted after the delay, a failed
//    delete warns without failing the send, and the receipt button retries it.
// C) Clear errors: an archived thread reply shows the short sentence.
// D) Channel filter and forum archive time.
// E) Renders at 1920, 1440 and 390 px plus the receipt delete button, delete
//    after field, channel filter and forum archive select.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const B = '223456789012345678';
const FORUM = '323456789012345678';
const NEWS = '523456789012345678';
const THREAD = '623456789012345678';
const GUILD = '111111111111111111';
const MSG1 = '723456789012345678';
const MSG2 = '823456789012345678';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';

const CHANNELS = {
  [A]: { id: A, name: 'general', type: 0, guild_id: GUILD, position: 0 },
  [B]: { id: B, name: 'second', type: 0, guild_id: GUILD, position: 1 },
  [FORUM]: {
    id: FORUM,
    name: 'forum',
    type: 15,
    guild_id: GUILD,
    position: 4,
    flags: 16,
    available_tags: [
      { id: '111', name: 'news' },
      { id: '222', name: 'help' },
    ],
  },
  [NEWS]: { id: NEWS, name: 'news', type: 5, guild_id: GUILD, position: 5 },
  [THREAD]: { id: THREAD, name: 'My thread', type: 11, guild_id: GUILD, parent_id: FORUM },
};

const GUILD_CHANNELS = [A, B, FORUM, NEWS].map((id) => CHANNELS[id]);

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|401|403|404|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/v9/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,DELETE,OPTIONS',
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
    if (url.pathname === '/api/v9/guilds/' + GUILD + '/channels') {
      state.guildCalls += 1;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(GUILD_CHANNELS),
      });
    }
    const parts = url.pathname.split('/');
    const id = parts[4];
    if (req.method() === 'POST' && parts[5] === 'threads') {
      const body = req.postDataJSON();
      state.threadPosts.push({ body, headers: req.headers(), channelId: id });
      const reply = state.threadReply(body) || {};
      return route.fulfill({
        status: reply.status || 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(reply.body || {}),
      });
    }
    if (req.method() === 'DELETE' && parts[5] === 'messages' && parts[6]) {
      state.deletes.push({ channelId: id, messageId: parts[6], headers: req.headers() });
      const reply = state.deleteReply(parts[6]) || { status: 204, body: null };
      if (reply.status === 204) return route.fulfill({ status: 204, headers: cors });
      return route.fulfill({
        status: reply.status || 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(reply.body || {}),
      });
    }
    if (req.method() === 'POST' && parts[5] === 'messages' && parts[7] === 'crosspost') {
      state.crossposts.push({ channelId: id, messageId: parts[6], headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ id: parts[6] }) });
    }
    if (req.method() === 'POST' && parts[5] === 'messages') {
      const body = req.postDataJSON();
      state.posts.push({ body, headers: req.headers(), channelId: id, at: Date.now() });
      const reply = state.respond(body, state.posts.length, id) || {};
      return route.fulfill({
        status: reply.status || 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(reply.body || {}),
      });
    }
    const info = CHANNELS[id] || { id, name: 'general', type: 0, guild_id: GUILD };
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
  const stateText = () => text('#state');
  const waitState = (names, timeout = 20000) => page.waitForFunction((list) => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && list.includes(el.textContent);
  }, names, { timeout });
  const waitNotice = (want, timeout = 8000) => page.waitForFunction((value) => {
    const el = document.querySelector('#discord-spammer-host #notice');
    return el && el.textContent.includes(value);
  }, want, { timeout });
  const waitLog = (want, timeout = 8000) => page.waitForFunction((value) => {
    const el = document.querySelector('#discord-spammer-host #log');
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
  return { page, context, errors, host, text, stateText, waitState, waitNotice, waitLog, setValue, setSwitch, ensureAdvanced };
}

async function liveSetup(t, pace, channel) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await setValue('#apiChannel', channel || A);
  await setValue('#apiExtra', '');
  await setValue('#apiToken', TOKEN);
  await host.locator('[data-pace="' + pace + '"]').click();
  await host.locator('[data-tab="timing"]').click();
  await setSwitch('typing', false);
  await setSwitch('dryRun', false);
  await setValue('#legitDelay', '1');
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
    guildCalls: 0,
    posts: [],
    deletes: [],
    threadPosts: [],
    crossposts: [],
    respond: (body, count) => ({ status: 200, body: { id: count % 2 ? MSG1 : MSG2 } }),
    deleteReply: () => ({ status: 204, body: null }),
    threadReply: () => ({
      status: 200,
      body: { id: THREAD, name: 'My thread', type: 11, guild_id: GUILD, parent_id: FORUM, message: { id: MSG1 } },
    }),
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitState, waitNotice, waitLog, setValue, setSwitch, ensureAdvanced } = t;

    // A) Delete sent: two messages, then an already gone message.
    await liveSetup(t, 'rage', A);
    await setValue('#messages', 'one\ntwo');
    await setValue('#maxSends', '2');
    state.posts.length = 0;
    state.deletes.length = 0;
    state.respond = (body, count) => ({ status: 200, body: { id: count % 2 ? MSG1 : MSG2 } });
    state.deleteReply = () => ({ status: 204, body: null });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    const deleteButton = host.locator('[data-act="deleteSent"]');
    await deleteButton.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await deleteButton.innerText(), 'delete sent · 2', 'the receipt button names the sent count');
    await deleteButton.click();
    await waitNotice('Deleted 2 sent messages.');
    assert.equal(state.deletes.length, 2, 'two delete calls');
    assert.deepEqual(state.deletes.map((row) => row.messageId), [MSG1, MSG2], 'the delete uses the sent message IDs');
    assert.equal(state.deletes[0].channelId, A, 'the delete uses the send channel');
    assert.equal(state.deletes[0].headers['authorization'], TOKEN, 'the delete token goes in the header');
    assert.equal(state.deletes[0].headers['authorization'].includes('?'), false, 'the token is not in the URL');
    assert.equal(await deleteButton.isVisible(), false, 'the button hides after all deletes');
    assert.match(await text('#log'), /#general · deleted · one/);
    assert.match(await text('#log'), /#general · deleted · two/);
    assert.match(await text('#receiptNote'), /Deleted 2 sent messages\./);
    // Already gone: 404 code 10008 counts as done.
    await setValue('#messages', 'gone one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.deletes.length = 0;
    state.deleteReply = () => ({ status: 404, body: { code: 10008, message: 'Unknown Message' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    await deleteButton.waitFor({ state: 'visible', timeout: 5000 });
    await deleteButton.click();
    await waitNotice('1 already gone.');
    assert.equal(state.deletes.length, 1, 'one delete call for the gone message');
    assert.match(await text('#log'), /#general · already deleted · gone one/);
    assert.equal(await deleteButton.isVisible(), false, 'the button hides after an already gone message');
    console.log('A) delete sent, already gone and button hide ok');

    // B) Delete after send: success, failure warning and retry.
    await liveSetup(t, 'rage', A);
    await host.locator('[data-tab="timing"]').click();
    await setValue('#deleteAfter', '1');
    assert.match(await text('#deleteNote'), /Each sent message is deleted after 1 s\./);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'auto one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.deletes.length = 0;
    state.respond = () => ({ status: 200, body: { id: MSG1 } });
    state.deleteReply = () => ({ status: 204, body: null });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    await waitLog('#general · deleted · auto one', 6000);
    assert.equal(state.deletes.length, 1, 'one auto delete call');
    assert.equal(state.deletes[0].messageId, MSG1, 'the auto delete uses the sent message ID');
    assert.equal(await deleteButton.isVisible(), false, 'the auto deleted message leaves the receipt list');
    assert.match(await text('#receiptNote'), /delete after 1s/);
    // Failure: 403 warning, send still counts, button stays for retry.
    await setValue('#messages', 'auto two');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.deletes.length = 0;
    state.deleteReply = () => ({ status: 403, body: { message: 'Missing Permissions' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    await waitLog('#general · delete failed: No permission to delete that message.', 6000);
    assert.equal(await text('#sent'), '1', 'the send still counts as sent');
    await deleteButton.waitFor({ state: 'visible', timeout: 5000 });
    assert.equal(await deleteButton.innerText(), 'delete sent · 1', 'the failed message stays for retry');
    state.deleteReply = () => ({ status: 204, body: null });
    await deleteButton.click();
    await waitNotice('Deleted 1 sent message.');
    assert.equal(await deleteButton.isVisible(), false, 'the retry hides the button');
    console.log('B) delete after send, failure warning and retry ok');

    // C) Clear errors: archived thread reply.
    await liveSetup(t, 'rage', A);
    await host.locator('[data-tab="timing"]').click();
    await setValue('#deleteAfter', '0');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'archived one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.respond = () => ({ status: 400, body: { code: 50083, message: 'Thread is archived' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.match(await text('#log'), /Thread is archived\. Send to an open thread\./);
    assert.equal(await text('#receiptFailed'), '1', 'the archived thread line failed');
    state.respond = (body, count) => ({ status: 200, body: { id: count % 2 ? MSG1 : MSG2 } });
    console.log('C) archived thread error message ok');

    // D) Channel filter and forum archive time.
    await setValue('#apiChannel', A);
    await setValue('#apiToken', TOKEN);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await host.locator('[data-act="listChannels"]').click();
    await waitNotice('Channel list loaded: 4 channels. Pick one.');
    assert.equal(await text('#channelPickHint'), '4 channels');
    await setValue('#channelPickFilter', 'news');
    await page.waitForFunction(() => document.querySelectorAll('#discord-spammer-host #guildChannelPick option').length === 2);
    assert.deepEqual(await host.locator('#guildChannelPick option').allTextContents(), ['pick a channel', '#news · announcement']);
    assert.equal(await text('#channelPickHint'), '1 of 4 channels');
    await setValue('#channelPickFilter', '');
    await page.waitForFunction(() => document.querySelectorAll('#discord-spammer-host #guildChannelPick option').length === 5);
    assert.equal(await text('#channelPickHint'), '4 channels');
    await host.locator('#guildChannelPick').selectOption(B);
    await waitNotice('Channel checked: #second.');
    assert.equal(await host.locator('#channelPickRow').isVisible(), false, 'the picker hides after a pick');
    assert.equal(await host.locator('#channelPickFilter').inputValue(), '', 'the filter clears after a pick');
    // Forum archive time.
    await setValue('#apiChannel', FORUM);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    assert.equal(await host.locator('#threadArchive').isVisible(), true, 'the archive select shows');
    await setValue('#messages', 'starter line\nsecond line');
    await host.locator('#threadName').fill('My thread');
    await host.locator('#threadTag').selectOption('111');
    await host.locator('#threadArchive').selectOption('1440');
    await host.locator('[data-act="createThread"]').click();
    await waitNotice('Thread created: #My thread. First line sent as starter.');
    assert.equal(state.threadPosts.length, 1, 'one thread call');
    assert.equal(state.threadPosts[0].body.auto_archive_duration, 1440, 'the archive time goes in the body');
    assert.equal(await host.locator('#threadArchive').inputValue(), '', 'the archive select resets');
    console.log('D) channel filter and forum archive time ok');

    // E) Renders.
    await ensureAdvanced();
    await setValue('#apiChannel', A);
    await setValue('#apiExtra', '');
    await setValue('#apiToken', TOKEN);
    await host.locator('[data-act="checkToken"]').click();
    await page.waitForFunction((want) => {
      const el = document.querySelector('#discord-spammer-host #apiUser');
      return el && el.textContent === want;
    }, 'Account @ezur \u00b7 ID ' + USER_ID, { timeout: 8000 });
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('crosspost', false);
    await setValue('#deleteAfter', '0');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', '**gm chat** the panel is *awake*\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    state.posts.length = 0;
    state.deletes.length = 0;
    state.respond = (body, count) => ({ status: 200, body: { id: count % 2 ? MSG1 : MSG2 } });
    state.deleteReply = () => ({ status: 204, body: null });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    await host.locator('[data-act="deleteSent"]').waitFor({ state: 'visible', timeout: 5000 });
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round111-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round111-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round111-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #receiptCard');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const receipt = document.querySelector('#discord-spammer-host #receiptCard');
        const s = shellNode.getBoundingClientRect();
        const r = receipt.getBoundingClientRect();
        return {
          receiptInside: r.left >= s.left - 1 && r.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.receiptInside, true, size.file + ': the receipt fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await host.locator('[data-act="deleteSent"]').click();
    await waitNotice('Deleted 2 sent messages.');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #receiptCard');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round111-delete-1440x900.png') });
    console.log('render: panel-round111-delete-1440x900.png');
    // Cleanup field render.
    await host.locator('[data-tab="timing"]').click();
    await setValue('#deleteAfter', '5');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #deleteAfter');
      const group = box && box.closest('.field-group');
      if (group && typeof group.scrollIntoView === 'function') group.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round111-cleanup-1440x900.png') });
    console.log('render: panel-round111-cleanup-1440x900.png');
    // Filter render.
    await host.locator('[data-tab="compose"]').click();
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await host.locator('[data-act="listChannels"]').click();
    await waitNotice('Channel list loaded: 4 channels. Pick one.');
    await setValue('#channelPickFilter', 'news');
    await page.waitForFunction(() => document.querySelectorAll('#discord-spammer-host #guildChannelPick option').length === 2);
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #channelPickRow');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round111-filter-1440x900.png') });
    console.log('render: panel-round111-filter-1440x900.png');
    // Archive render.
    await setValue('#apiChannel', FORUM);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    await setValue('#messages', 'starter line\nsecond line');
    await host.locator('#threadName').fill('My thread');
    await host.locator('#threadTag').selectOption('111');
    await host.locator('#threadArchive').selectOption('1440');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #threadBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round111-archive-1440x900.png') });
    console.log('render: panel-round111-archive-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round111 ok · delete sent, delete after send, clear errors, filter and archive');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round111:', error.message); process.exit(1); });
