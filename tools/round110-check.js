'use strict';

// Round 110, real check in headless Chromium (preview.html, mock Discord):
// A) Server channel list: guard before a check, list, picker, pick a channel
//    and auto Check channel.
// B) Forum thread starter: tag guard, starter message, new thread ID, first
//    line leaves the queue, undo, empty queue guard and media channel box.
// C) Announcement publish: crosspost after a send in an announcement channel,
//    skip on a text channel, warning on a publish failure.
// D) Renders at 1920, 1440 and 390 px plus the channel picker, forum thread
//    box and publish switch.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const B = '223456789012345678';
const FORUM = '323456789012345678';
const MEDIA = '423456789012345678';
const NEWS = '523456789012345678';
const THREAD = '623456789012345678';
const VOICE = '823456789012345678';
const CATEGORY = '923456789012345678';
const GUILD = '111111111111111111';
const MSG = '723456789012345678';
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
  [MEDIA]: { id: MEDIA, name: 'media', type: 16, guild_id: GUILD, position: 6, flags: 0, available_tags: [] },
  [NEWS]: { id: NEWS, name: 'news', type: 5, guild_id: GUILD, position: 5 },
  [THREAD]: { id: THREAD, name: 'My thread', type: 11, guild_id: GUILD, parent_id: FORUM },
  [VOICE]: { id: VOICE, name: 'voice', type: 2, guild_id: GUILD, position: 2 },
  [CATEGORY]: { id: CATEGORY, name: 'cat', type: 4, guild_id: GUILD, position: 3 },
};

const GUILD_CHANNELS = [A, B, VOICE, CATEGORY, FORUM, NEWS, MEDIA].map((id) => CHANNELS[id]);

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
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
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
    if (req.method() === 'POST' && parts[5] === 'messages' && parts[7] === 'crosspost') {
      state.crossposts.push({ channelId: id, messageId: parts[6], headers: req.headers() });
      const reply = state.crosspostReply(parts[6]) || {};
      return route.fulfill({
        status: reply.status || 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(reply.body || {}),
      });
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
  return { page, context, errors, host, text, stateText, waitState, waitNotice, setValue, setSwitch, ensureAdvanced };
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
    threadPosts: [],
    crossposts: [],
    respond: () => ({ status: 200, body: { id: MSG } }),
    threadReply: () => ({
      status: 200,
      body: { id: THREAD, name: 'My thread', type: 11, guild_id: GUILD, parent_id: FORUM, message: { id: MSG } },
    }),
    crosspostReply: () => ({ status: 200, body: { id: MSG } }),
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, stateText, waitState, waitNotice, setValue, setSwitch, ensureAdvanced } = t;

    // A) Server channel list: guard, list, picker, pick and auto check.
    await setValue('#apiToken', TOKEN);
    await setValue('#apiChannel', A);
    await host.locator('[data-act="listChannels"]').click();
    await waitNotice('Check a server channel first. Then list channels.');
    assert.equal(state.guildCalls, 0, 'no list call before a checked channel');
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await host.locator('[data-act="listChannels"]').click();
    await waitNotice('Channel list loaded: 5 channels. Pick one.');
    assert.equal(state.guildCalls, 1, 'one guild channel call');
    assert.equal(await host.locator('#channelPickRow').isVisible(), true, 'the picker row shows');
    const options = await host.locator('#guildChannelPick option').allTextContents();
    assert.deepEqual(options, ['pick a channel', '#general', '#second', '#forum · forum', '#news · announcement', '#media · media']);
    assert.equal(options.some((label) => label.includes('voice') || label.includes('cat')), false, 'voice and category are left out');
    await host.locator('#guildChannelPick').selectOption(B);
    await waitNotice('Channel checked: #second.');
    assert.equal(await host.locator('#apiChannel').inputValue(), B, 'the picker fills the channel ID');
    assert.equal(await text('#apiName'), '#second · channel ready');
    assert.match(await text('#log'), /Channel list loaded: 5 channels\./);
    assert.equal((await text('#log')).includes(TOKEN), false, 'the log hides the token');
    console.log('A) server channel list and picker ok');

    // B) Forum thread starter: tag guard, starter message, new ID, queue edit, undo.
    await setValue('#apiChannel', FORUM);
    assert.equal(await host.locator('#channelPickRow').isVisible(), false, 'the picker hides when the channel ID changes');
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    assert.equal(await host.locator('#threadBox').isVisible(), true, 'the thread box shows for a forum');
    assert.equal(await host.locator('#threadTagField').isVisible(), true, 'the tag field shows when tags exist');
    assert.equal(await text('.thread-hint'), 'This forum needs a tag. The first queue line starts the thread.');
    const tagOptions = await host.locator('#threadTag option').allTextContents();
    assert.deepEqual(tagOptions, ['pick a tag', 'news', 'help']);
    await setValue('#messages', 'starter line\nsecond line');
    await host.locator('[data-act="createThread"]').click();
    await waitNotice('This forum needs a tag. Pick one.');
    assert.equal(state.threadPosts.length, 0, 'no thread call without a tag');
    await host.locator('#threadName').fill('My thread');
    await host.locator('#threadTag').selectOption('111');
    await host.locator('[data-act="createThread"]').click();
    await waitNotice('Thread created: #My thread. First line sent as starter.');
    assert.equal(state.threadPosts.length, 1, 'one thread call');
    assert.deepEqual(state.threadPosts[0].body, {
      name: 'My thread',
      message: { content: 'starter line' },
      applied_tags: ['111'],
    });
    assert.equal(state.threadPosts[0].headers['authorization'], TOKEN, 'the token goes in the header');
    assert.equal(await host.locator('#apiChannel').inputValue(), THREAD, 'the new thread ID becomes the channel ID');
    assert.equal(await host.locator('#messages').inputValue(), 'second line', 'the first line leaves the queue');
    assert.equal(await host.locator('#threadBox').isVisible(), false, 'the thread box hides on a thread');
    assert.match(await text('#apiName'), /#My thread · public thread · channel ready/);
    assert.match(await text('#log'), new RegExp('Thread created in #forum: #My thread \\(' + THREAD + '\\)\\.'));
    await host.locator('[data-act="undoQueue"]').click();
    assert.equal(await host.locator('#messages').inputValue(), 'starter line\nsecond line', 'undo puts the first line back');
    assert.equal(await text('#notice'), 'Undid create thread.');
    // Empty queue guard on a forum.
    await setValue('#apiChannel', FORUM);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    await setValue('#messages', '');
    await host.locator('[data-act="createThread"]').click();
    await waitNotice('Add a message first. The first line starts the thread.');
    assert.equal(state.threadPosts.length, 1, 'no thread call on an empty queue');
    // Media channel shows the same box and hides the tag field.
    await setValue('#apiChannel', MEDIA);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Media channel. Use a thread ID in the channel.');
    assert.equal(await host.locator('#threadBox').isVisible(), true, 'the thread box shows for a media channel');
    assert.equal(await host.locator('#threadTagField').isVisible(), false, 'no tag field when the channel has no tags');
    console.log('B) forum thread starter, tag guard and media box ok');

    // C) Announcement publish: crosspost, skip on text, warning on failure.
    await liveSetup(t, 'rage', NEWS);
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('crosspost', true);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'news one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.crossposts.length = 0;
    state.respond = () => ({ status: 200, body: { id: MSG } });
    state.crosspostReply = () => ({ status: 200, body: { id: MSG } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one send');
    assert.equal(state.crossposts.length, 1, 'one crosspost');
    assert.equal(state.crossposts[0].channelId, NEWS);
    assert.equal(state.crossposts[0].messageId, MSG, 'the crosspost uses the sent message ID');
    assert.equal(state.crossposts[0].headers['authorization'], TOKEN, 'the crosspost token goes in the header');
    assert.match(await text('#log'), /#news · published · news one/);
    // Text channel: the switch is on but no crosspost call.
    const beforePublished = ((await text('#log')).match(/ · published · /g) || []).length;
    await liveSetup(t, 'rage', A);
    await setValue('#messages', 'text one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.crossposts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one send on text');
    assert.equal(state.crossposts.length, 0, 'no crosspost on a text channel');
    const afterPublished = ((await text('#log')).match(/ · published · /g) || []).length;
    assert.equal(afterPublished, beforePublished, 'no published log on a text channel');
    // Announcement channel with a failing crosspost: warning, send still done.
    await liveSetup(t, 'rage', NEWS);
    await setValue('#messages', 'news two');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.crossposts.length = 0;
    state.crosspostReply = () => ({ status: 403, body: { message: 'Missing Permissions' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'the send still happens');
    assert.equal(state.crossposts.length, 1, 'the crosspost was tried');
    assert.match(await text('#log'), /#news · publish failed: No permission to publish in that channel\./);
    assert.equal(await text('#sent'), '1', 'the send still counts as sent');
    console.log('C) announcement publish, skip and failure warning ok');

    // D) Renders at 1920, 1440 and 390 px plus picker, thread box and switch.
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
    await host.locator('[data-act="listChannels"]').click();
    await waitNotice('Channel list loaded: 5 channels. Pick one.');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('crosspost', false);
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', [
      '**gm chat** the panel is *awake*',
      '```js',
      'const queue = ["hi", "hello"];',
      '```',
      '> dry run keeps this safe',
      '-# made by ezur',
    ].join('\n'));
    await setValue('#variables', '');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round110-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round110-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round110-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #previewBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const preview = document.querySelector('#discord-spammer-host #previewBox');
        const s = shellNode.getBoundingClientRect();
        const p = preview.getBoundingClientRect();
        return {
          previewInside: p.left >= s.left - 1 && p.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.previewInside, true, size.file + ': the preview fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await host.locator('[data-tab="compose"]').click();
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #apiBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round110-channels-1440x900.png') });
    console.log('render: panel-round110-channels-1440x900.png');
    await setValue('#apiChannel', FORUM);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    await setValue('#messages', 'starter line\nsecond line');
    await host.locator('#threadName').fill('My thread');
    await host.locator('#threadTag').selectOption('111');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #threadBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round110-thread-1440x900.png') });
    console.log('render: panel-round110-thread-1440x900.png');
    await setValue('#apiChannel', NEWS);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #news.');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('crosspost', true);
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #crosspost');
      const group = box && box.closest('.field-group');
      if (group && typeof group.scrollIntoView === 'function') group.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round110-publish-1440x900.png') });
    console.log('render: panel-round110-publish-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round110 ok · server channels, forum threads and announcement publish');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round110:', error.message); process.exit(1); });
