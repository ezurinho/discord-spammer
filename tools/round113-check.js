'use strict';

// Round 113, real check in headless Chromium (preview.html, mock Discord):
// A) Poll box: hint, validation and preflight note.
// B) Poll send: JSON body, receipt note and receipt text.
// C) Poll with files: multipart payload_json carries the poll.
// D) Forum thread starter blocks a poll, then works when the poll is off.
// E) Reaction after send: success log, failure warning and send still counts.
// F) Attachment UX: thumbnails, kind badges, drag and drop, paste image and
//    text paste still works.
// G) Renders at 1920, 1440 and 390 px plus poll, react and attach views.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const FORUM = '323456789012345678';
const THREAD = '623456789012345678';
const GUILD = '111111111111111111';
const MSG1 = '723456789012345678';
const MSG2 = '823456789012345678';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl2nH0AAAAASUVORK5CYII=', 'base64');

const CHANNELS = {
  [A]: { id: A, name: 'general', type: 0, guild_id: GUILD, position: 0 },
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
  [THREAD]: { id: THREAD, name: 'My thread', type: 11, guild_id: GUILD, parent_id: FORUM },
};

function parseMultipart(raw, contentType) {
  const match = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  assert.ok(match, 'multipart content type has a boundary: ' + contentType);
  const boundary = match[1] || match[2];
  const parts = {};
  const chunks = raw.split('--' + boundary);
  for (const chunk of chunks) {
    if (!chunk || chunk === '--\r\n' || chunk === '--' || chunk === '\r\n') continue;
    const body = chunk.replace(/^\r\n/, '').replace(/\r\n$/, '');
    const split = body.indexOf('\r\n\r\n');
    if (split < 0) continue;
    const head = body.slice(0, split);
    const value = body.slice(split + 4);
    const nameMatch = /name="([^"]+)"/.exec(head);
    if (!nameMatch) continue;
    const fileMatch = /filename="([^"]*)"/.exec(head);
    parts[nameMatch[1]] = { filename: fileMatch ? fileMatch[1] : null, value };
  }
  return parts;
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
    if (message.type() === 'error' && !/status of (400|401|403|404|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/v9/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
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
    const id = parts[4];
    if (req.method() === 'POST' && parts[5] === 'threads') {
      const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
      const headers = req.headers();
      const contentType = headers['content-type'] || '';
      const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
      const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
      state.threadPosts.push({ body, raw, headers, channelId: id, multipart });
      const reply = state.threadReply(body) || {};
      return route.fulfill({
        status: reply.status || 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(reply.body || {}),
      });
    }
    if (req.method() === 'PUT' && parts[5] === 'messages' && parts[7] === 'reactions') {
      state.reactions.push({
        channelId: id,
        messageId: parts[6],
        emoji: parts[8],
        headers: req.headers(),
        url: req.url(),
      });
      const reply = state.reactionReply(parts[6]) || { status: 204, body: null };
      if (reply.status === 204) return route.fulfill({ status: 204, headers: cors });
      return route.fulfill({
        status: reply.status || 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify(reply.body || {}),
      });
    }
    if (req.method() === 'POST' && parts[5] === 'messages') {
      const raw = (req.postDataBuffer() || Buffer.alloc(0)).toString('utf8');
      const headers = req.headers();
      const contentType = headers['content-type'] || '';
      const multipart = contentType.includes('multipart/form-data') ? parseMultipart(raw, contentType) : null;
      const body = multipart ? JSON.parse(multipart.payload_json.value) : req.postDataJSON();
      state.posts.push({ body, raw, headers, channelId: id, multipart, at: Date.now() });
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
  const pickFiles = async (files) => {
    await host.locator('#attachFiles').setInputFiles(files);
  };
  return { page, context, errors, host, text, waitState, waitNotice, waitLog, setValue, setSwitch, ensureAdvanced, pickFiles };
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

async function setPoll(t, question, answers, duration, multi) {
  const { host, setValue, setSwitch } = t;
  if (!(await host.locator('#pollBox').evaluate((el) => el.open))) {
    await host.locator('#pollBox summary').click();
  }
  await setValue('#pollQuestion', question);
  await setValue('#pollAnswers', answers);
  await setValue('#pollDuration', String(duration == null ? 24 : duration));
  await setSwitch('pollMulti', multi === true);
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const state = {
    posts: [],
    threadPosts: [],
    reactions: [],
    respond: (body, count) => ({ status: 200, body: { id: count % 2 ? MSG1 : MSG2 } }),
    reactionReply: () => ({ status: 204, body: null }),
    threadReply: () => ({
      status: 200,
      body: { id: THREAD, name: 'My thread', type: 11, guild_id: GUILD, parent_id: FORUM, message: { id: MSG1 } },
    }),
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitState, waitNotice, waitLog, setValue, setSwitch, ensureAdvanced, pickFiles } = t;

    // A) Poll box: hint, validation and preflight note.
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    assert.equal(await text('#pollHint'), 'optional · question and 2 to 10 answers');
    assert.equal(await host.locator('#pollBox').evaluate((el) => el.open), false, 'the poll fold starts closed');
    await host.locator('#pollBox summary').click();
    assert.equal(await host.locator('#pollBox').evaluate((el) => el.open), true, 'the poll fold opens');
    await setValue('#messages', 'poll one');
    await setValue('#maxSends', '1');
    await setPoll(t, 'Best color?', 'green\nblue', 24, false);
    assert.equal(await text('#pollHint'), 'poll on · 2 answers · 24 h');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends a poll with 2 answers');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /sends a poll with 2 answers/);
    await setValue('#pollQuestion', '');
    assert.equal(await text('#pollHint'), 'Add a poll question.');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('poll: Add a poll question.');
    }, null, { timeout: 5000 });
    await liveSetup(t, 'rage', A);
    await setValue('#messages', 'poll one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitNotice('Add a poll question.');
    assert.equal(state.posts.length, 0, 'a bad poll stops Start before any request');
    await setPoll(t, 'Best color?', 'green\nblue', 24, false);
    await setPoll(t, 'Best color?', Array.from({ length: 11 }, (_, i) => 'a' + i).join('\n'), 24, false);
    assert.equal(await text('#pollHint'), 'Use up to 10 answers.');
    await setPoll(t, 'Best color?', 'green\n' + 'x'.repeat(56), 24, false);
    assert.equal(await text('#pollHint'), 'An answer is over 55 characters.');
    await setPoll(t, 'Best color?', 'green\nblue', 48, true);
    assert.equal(await text('#pollHint'), 'poll on · 2 answers · 48 h');
    console.log('A) poll box, validation and preflight note ok');

    // B) Poll send: JSON body, receipt note and receipt text.
    await liveSetup(t, 'rage', A);
    await setValue('#messages', 'poll one');
    await setValue('#maxSends', '1');
    await setPoll(t, 'Best color?', 'green\nblue', 48, true);
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one poll send');
    assert.match(state.posts[0].headers['content-type'], /^application\/json/, 'a poll send without files stays JSON');
    assert.deepEqual(state.posts[0].body.poll, {
      question: { text: 'Best color?' },
      answers: [{ poll_media: { text: 'green' } }, { poll_media: { text: 'blue' } }],
      duration: 48,
      allow_multiselect: true,
      layout_type: 1,
    });
    assert.match(await text('#receiptNote'), /· poll 2 answers · the receipt never includes the token\.$/);
    await host.locator('[data-act="copyReceipt"]').click();
    await waitNotice('Run receipt copied.');
    const copied = await page.evaluate(() => window.__copied || '');
    assert.match(copied, /Poll: 2 answers/, 'the receipt text names the poll answers');
    console.log('B) poll send, receipt note and receipt text ok');

    // C) Poll with files: multipart payload_json carries the poll.
    await pickFiles([{ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello file') }]);
    await waitNotice('Attached 1 file.');
    await setValue('#messages', 'poll file');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one poll file send');
    assert.ok(state.posts[0].multipart, 'the poll file send is multipart');
    assert.equal(state.posts[0].body.poll.question.text, 'Best color?');
    assert.equal(state.posts[0].body.poll.answers.length, 2);
    assert.equal(state.posts[0].multipart['files[0]'].filename, 'note.txt');
    assert.match(await text('#receiptNote'), /· 1 file · poll 2 answers · the receipt never includes the token\.$/);
    console.log('C) poll with files multipart ok');

    // D) Forum thread starter blocks a poll, then works when the poll is off.
    await liveSetup(t, 'rage', FORUM);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    await setValue('#messages', 'starter line\nsecond line');
    await host.locator('#threadName').fill('My thread');
    await host.locator('#threadTag').selectOption('111');
    state.threadPosts.length = 0;
    await host.locator('[data-act="createThread"]').click();
    await waitNotice('Polls are not supported in forum starters.');
    assert.equal(state.threadPosts.length, 0, 'a poll blocks the forum starter');
    await setPoll(t, '', '', 24, false);
    assert.equal(await text('#pollHint'), 'optional · question and 2 to 10 answers');
    await host.locator('[data-act="createThread"]').click();
    await waitNotice('Thread created: #My thread. First line sent as starter.');
    assert.equal(state.threadPosts.length, 1, 'the forum starter works with no poll');
    assert.equal(state.threadPosts[0].body.message.content, 'starter line');
    console.log('D) forum thread poll block and no-poll starter ok');

    // E) Reaction after send: success log, failure warning and send still counts.
    await liveSetup(t, 'rage', A);
    await host.locator('[data-tab="timing"]').click();
    await setValue('#reactWith', '🔥');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'react one');
    await setValue('#maxSends', '1');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('adds reaction 🔥');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /adds reaction 🔥/);
    state.posts.length = 0;
    state.reactions.length = 0;
    state.reactionReply = () => ({ status: 204, body: null });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.reactions.length, 1, 'one reaction call');
    assert.equal(state.reactions[0].channelId, A, 'the reaction uses the send channel');
    assert.equal(state.reactions[0].messageId, MSG1, 'the reaction uses the sent message ID');
    assert.equal(state.reactions[0].emoji, '%F0%9F%94%A5', 'the emoji is URL encoded in the path');
    assert.equal(state.reactions[0].headers['authorization'], TOKEN, 'the reaction token goes in the header');
    assert.equal(state.reactions[0].url.includes(TOKEN), false, 'the token is not in the reaction URL');
    assert.match(await text('#log'), /#general · reacted 🔥 · react one/);
    // Failure: 10014 warning, send still counts.
    await host.locator('[data-tab="timing"]').click();
    await setValue('#reactWith', 'nope');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'react two');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.reactions.length = 0;
    state.reactionReply = () => ({ status: 400, body: { code: 10014, message: 'Unknown Emoji' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'the send still happens');
    assert.equal(await text('#sent'), '1', 'the send still counts as sent');
    assert.match(await text('#log'), /#general · reaction failed: Unknown emoji\. Check the emoji name\./);
    state.reactionReply = () => ({ status: 204, body: null });
    console.log('E) reaction after send, failure warning and send count ok');

    // F) Attachment UX: thumbnails, kind badges, drag and drop, paste image.
    await host.locator('[data-tab="timing"]').click();
    await setValue('#reactWith', '');
    await host.locator('[data-tab="compose"]').click();
    await host.locator('[data-act="clearAttachments"]').click();
    await waitNotice('Attachments cleared.');
    await pickFiles([
      { name: 'shot.png', mimeType: 'image/png', buffer: PNG },
      { name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello file') },
    ]);
    await waitNotice('Attached 2 files.');
    assert.equal(await host.locator('#attachList .attach-thumb').count(), 1, 'the image gets a thumbnail');
    assert.match(await host.locator('#attachList .attach-thumb').getAttribute('src'), /^blob:/);
    assert.equal(await host.locator('#attachList .attach-kind').innerText(), 'TXT', 'the text file gets a kind badge');
    await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const dt = new DataTransfer();
      dt.items.add(new File(['drop body'], 'drop.txt', { type: 'text/plain' }));
      shell.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: dt }));
      shell.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
    });
    await waitNotice('Attached 1 file.');
    assert.equal(await host.locator('#attachList li').count(), 3, 'the dropped file joins the list');
    assert.equal(await host.locator('#attachBox').evaluate((el) => el.classList.contains('dragging')), false, 'the drag highlight clears');
    await page.evaluate(() => {
      const input = document.querySelector('#discord-spammer-host #messages');
      const dt = new DataTransfer();
      dt.items.add(new File([new Uint8Array([1, 2, 3])], 'pasted.png', { type: 'image/png' }));
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      input.dispatchEvent(event);
    });
    await waitNotice('Attached 1 file.');
    assert.equal(await host.locator('#attachList li').count(), 4, 'the pasted image joins the list');
    assert.equal(await host.locator('#attachList .attach-thumb').count(), 2, 'the pasted image gets a thumbnail');
    // Text paste still works.
    await setValue('#messages', '');
    await page.evaluate(() => {
      const input = document.querySelector('#discord-spammer-host #messages');
      const dt = new DataTransfer();
      dt.setData('text/plain', 'pasted text');
      const event = new Event('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: dt });
      input.dispatchEvent(event);
    });
    assert.equal(await host.locator('#messages').inputValue(), 'pasted text', 'text paste still works');
    await host.locator('[data-act="clearAttachments"]').click();
    await waitNotice('Attachments cleared.');
    assert.equal(await host.locator('#attachList li').count(), 0, 'clear empties the list');
    assert.equal(await host.locator('#attachList .attach-thumb').count(), 0, 'clear removes the thumbnails');
    console.log('F) attachment thumbnails, badges, drag, paste and text paste ok');

    // G) Renders.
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
    await setValue('#reactWith', '🔥');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', '**gm chat** the panel is *awake*\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    await setPoll(t, 'Best color?', 'green\nblue', 24, false);
    await pickFiles([
      { name: 'shot.png', mimeType: 'image/png', buffer: PNG },
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello file') },
    ]);
    await waitNotice('Attached 2 files.');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends 2 attachments') && el.textContent.includes('sends a poll with 2 answers');
    }, null, { timeout: 5000 });
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round113-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round113-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round113-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const attach = document.querySelector('#discord-spammer-host #attachBox');
        const poll = document.querySelector('#discord-spammer-host #pollBox');
        const s = shellNode.getBoundingClientRect();
        const a = attach.getBoundingClientRect();
        const p = poll.getBoundingClientRect();
        return {
          attachInside: a.left >= s.left - 1 && a.right <= s.right + 1,
          pollInside: p.left >= s.left - 1 && p.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.attachInside, true, size.file + ': the attachment box fits inside the shell');
      assert.equal(fit.pollInside, true, size.file + ': the poll box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #pollBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round113-poll-1440x900.png') });
    console.log('render: panel-round113-poll-1440x900.png');
    await host.locator('[data-tab="timing"]').click();
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #reactWith');
      const group = box && box.closest('.field-group');
      if (group && typeof group.scrollIntoView === 'function') group.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round113-react-1440x900.png') });
    console.log('render: panel-round113-react-1440x900.png');
    await host.locator('[data-tab="compose"]').click();
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #attachBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round113-attach-1440x900.png') });
    console.log('render: panel-round113-attach-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round113 ok · polls, reactions and attachment UX');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round113:', error.message); process.exit(1); });
