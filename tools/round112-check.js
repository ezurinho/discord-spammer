'use strict';

// Round 112, real check in headless Chromium (preview.html, mock Discord):
// A) File picker: add, size text, remove, clear and hint text.
// B) Bad list guard: too many files, a file over 20 MiB and a total over 25 MiB.
// C) Multipart send: payload_json + files[0], token in the header only, plain
//    send stays JSON, receipt note and receipt text, preflight note.
// D) Frozen files: clearing the list during a run does not change later sends.
// E) Forum thread starter with a file.
// F) Renders at 1920, 1440 and 390 px plus the attachment list and preflight.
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
const MIB = 1024 * 1024;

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
  const pickFiles = async (files) => {
    await host.locator('#attachFiles').setInputFiles(files);
  };
  const pickBigFiles = async (specs) => {
    await page.evaluate((list) => {
      const input = document.querySelector('#discord-spammer-host #attachFiles');
      const dt = new DataTransfer();
      for (const spec of list) {
        dt.items.add(new File([new ArrayBuffer(spec.size)], spec.name));
      }
      input.files = dt.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, specs);
  };
  return { page, context, errors, host, text, stateText, waitState, waitNotice, waitLog, setValue, setSwitch, ensureAdvanced, pickFiles, pickBigFiles };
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
    posts: [],
    threadPosts: [],
    respond: (body, count) => ({ status: 200, body: { id: count % 2 ? MSG1 : MSG2 } }),
    threadReply: () => ({
      status: 200,
      body: { id: THREAD, name: 'My thread', type: 11, guild_id: GUILD, parent_id: FORUM, message: { id: MSG1 } },
    }),
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitState, waitNotice, waitLog, setValue, setSwitch, ensureAdvanced, pickFiles, pickBigFiles } = t;

    // A) File picker.
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    assert.equal(await text('#attachHint'), 'optional · up to 10 files · 20 MiB each · 25 MiB total');
    assert.equal(await host.locator('[data-act="clearAttachments"]').isVisible(), false, 'clear hides with no files');
    await pickFiles([{ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello file') }]);
    await waitNotice('Attached 1 file.');
    assert.equal(await text('#attachHint'), '1 file · 10 B of 25 MiB');
    assert.equal(await host.locator('#attachList li').count(), 1, 'one file row');
    assert.equal(await host.locator('#attachList .attach-name').innerText(), 'note.txt');
    assert.equal(await host.locator('#attachList .attach-size').innerText(), '10 B');
    assert.equal(await host.locator('[data-act="clearAttachments"]').isVisible(), true, 'clear shows with a file');
    await pickFiles([{ name: 'pic.png', mimeType: 'image/png', buffer: Buffer.alloc(2048, 1) }]);
    await waitNotice('Attached 1 file.');
    assert.equal(await text('#attachHint'), '2 files · 2 KB of 25 MiB');
    assert.equal(await host.locator('#attachList li').count(), 2, 'two file rows');
    assert.deepEqual(await host.locator('#attachList .attach-name').allTextContents(), ['note.txt', 'pic.png']);
    await host.locator('#attachList [data-attach-remove="0"]').click();
    await waitNotice('Removed note.txt.');
    assert.equal(await host.locator('#attachList li').count(), 1, 'one file row after remove');
    assert.equal(await host.locator('#attachList .attach-name').innerText(), 'pic.png');
    assert.equal(await text('#attachHint'), '1 file · 2 KB of 25 MiB');
    await host.locator('[data-act="clearAttachments"]').click();
    await waitNotice('Attachments cleared.');
    assert.equal(await host.locator('#attachList li').count(), 0, 'no file rows after clear');
    assert.equal(await text('#attachHint'), 'optional · up to 10 files · 20 MiB each · 25 MiB total');
    assert.equal(await host.locator('[data-act="clearAttachments"]').isVisible(), false, 'clear hides after clear');
    console.log('A) file picker add, size, remove and clear ok');

    // B) Bad list guard.
    const eleven = [];
    for (let i = 0; i < 11; i += 1) eleven.push({ name: 'f' + i + '.txt', mimeType: 'text/plain', buffer: Buffer.from('x') });
    await pickFiles(eleven);
    await waitNotice('Attach up to 10 files.');
    assert.equal(await host.locator('#attachList li').count(), 0, '11 files are refused');
    await pickBigFiles([{ name: 'big.bin', size: 20 * MIB + 1 }]);
    await waitNotice('A file is over 20 MiB.');
    assert.equal(await host.locator('#attachList li').count(), 0, 'a file over 20 MiB is refused');
    await pickBigFiles([{ name: 'a.bin', size: 13 * MIB }, { name: 'b.bin', size: 13 * MIB }]);
    await waitNotice('Attachments are over 25 MiB in total.');
    assert.equal(await host.locator('#attachList li').count(), 0, 'a total over 25 MiB is refused');
    console.log('B) bad list guard ok');

    // C) Multipart send, preflight note, receipt note and receipt text.
    await liveSetup(t, 'rage', A);
    await setValue('#messages', 'file one');
    await setValue('#maxSends', '1');
    await pickFiles([{ name: 'note.txt', mimeType: 'text/plain', buffer: Buffer.from('hello file') }]);
    await waitNotice('Attached 1 file.');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends 1 attachment');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /sends 1 attachment/);
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one send');
    const upload = state.posts[0];
    assert.match(upload.headers['content-type'], /^multipart\/form-data; boundary=/, 'the upload is multipart with a boundary');
    assert.equal(upload.headers['authorization'], TOKEN, 'the token goes in the header');
    assert.equal(upload.raw.includes(TOKEN), false, 'the token is not in the body');
    assert.ok(upload.multipart, 'the body parses as multipart');
    assert.equal(upload.multipart.payload_json.value.includes('"content":"file one"'), true, 'payload_json carries the content');
    assert.equal(upload.body.content, 'file one');
    assert.equal(upload.body.enforce_nonce, true, 'payload_json carries enforce_nonce');
    assert.equal(typeof upload.body.nonce, 'string', 'payload_json carries a nonce');
    assert.equal(upload.multipart['files[0]'].filename, 'note.txt', 'files[0] keeps the file name');
    assert.equal(upload.multipart['files[0]'].value, 'hello file', 'files[0] carries the file bytes');
    assert.match(await text('#receiptNote'), /· 1 file · the receipt never includes the token\.$/);
    await host.locator('[data-act="copyReceipt"]').click();
    await waitNotice('Run receipt copied.');
    const copied = await page.evaluate(() => window.__copied || '');
    assert.match(copied, /Attachments: 1 file/, 'the receipt text names the attachment count');
    assert.match(copied, /Token: not included/, 'the receipt text says the token is not included');
    assert.equal(copied.includes(TOKEN), false, 'the receipt text never includes the token');
    // Plain send stays JSON.
    await host.locator('[data-act="clearAttachments"]').click();
    await waitNotice('Attachments cleared.');
    await setValue('#messages', 'plain one');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one plain send');
    assert.match(state.posts[0].headers['content-type'], /^application\/json/, 'a plain send stays JSON');
    assert.equal(state.posts[0].body.content, 'plain one');
    assert.match(await text('#receiptNote'), /^Live send · .*the receipt never includes the token\.$/);
    assert.equal(/\d+ file/.test(await text('#receiptNote')), false, 'a plain send has no file note');
    console.log('C) multipart send, plain send, preflight and receipt ok');

    // D) Frozen files: clearing the list during a run does not change later sends.
    await liveSetup(t, 'legit', A);
    await host.locator('[data-tab="timing"]').click();
    await setValue('#legitDelay', '2');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'frozen one\nfrozen two');
    await setValue('#maxSends', '2');
    await pickFiles([{ name: 'frozen.txt', mimeType: 'text/plain', buffer: Buffer.from('frozen body') }]);
    await waitNotice('Attached 1 file.');
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitLog('frozen one', 12000);
    await host.locator('[data-act="clearAttachments"]').click();
    await waitNotice('Attachments cleared.');
    assert.equal(await host.locator('#attachList li').count(), 0, 'the list is empty during the run');
    await waitState(['DONE'], 20000);
    assert.equal(state.posts.length, 2, 'two sends');
    for (const post of state.posts) {
      assert.ok(post.multipart, 'a frozen send stays multipart');
      assert.equal(post.multipart['files[0]'].filename, 'frozen.txt', 'a frozen send keeps the file');
      assert.equal(post.multipart['files[0]'].value, 'frozen body', 'a frozen send keeps the file bytes');
    }
    assert.match(await text('#receiptNote'), /· 1 file · the receipt never includes the token\.$/);
    console.log('D) frozen files ok');

    // E) Forum thread starter with a file.
    await liveSetup(t, 'rage', FORUM);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Forum channel. Use a thread ID in the forum.');
    await setValue('#messages', 'starter line\nsecond line');
    await host.locator('#threadName').fill('My thread');
    await host.locator('#threadTag').selectOption('111');
    await pickFiles([{ name: 'starter.txt', mimeType: 'text/plain', buffer: Buffer.from('thread file') }]);
    await waitNotice('Attached 1 file.');
    state.threadPosts.length = 0;
    await host.locator('[data-act="createThread"]').click();
    await waitNotice('Thread created: #My thread. First line sent as starter.');
    assert.equal(state.threadPosts.length, 1, 'one thread call');
    const thread = state.threadPosts[0];
    assert.match(thread.headers['content-type'], /^multipart\/form-data; boundary=/, 'the thread create is multipart');
    assert.equal(thread.headers['authorization'], TOKEN, 'the thread token goes in the header');
    assert.equal(thread.raw.includes(TOKEN), false, 'the thread token is not in the body');
    assert.equal(thread.body.name, 'My thread');
    assert.equal(thread.body.message.content, 'starter line');
    assert.deepEqual(thread.body.applied_tags, ['111']);
    assert.equal(thread.multipart['files[0]'].filename, 'starter.txt', 'the thread file keeps its name');
    assert.equal(thread.multipart['files[0]'].value, 'thread file', 'the thread file carries its bytes');
    assert.equal(await host.locator('#messages').inputValue(), 'second line', 'the first line leaves the queue');
    console.log('E) forum thread with a file ok');

    // F) Renders.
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
    await host.locator('[data-act="clearAttachments"]').click();
    await waitNotice('Attachments cleared.');
    await pickFiles([
      { name: 'shot.png', mimeType: 'image/png', buffer: Buffer.alloc(2048, 2) },
      { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello file') },
    ]);
    await waitNotice('Attached 2 files.');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends 2 attachments');
    }, null, { timeout: 5000 });
    assert.match(await text('#preflightDetail'), /sends 2 attachments/);
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round112-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round112-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round112-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #attachBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          attachInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.attachInside, true, size.file + ': the attachment box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #attachBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round112-attach-1440x900.png') });
    console.log('render: panel-round112-attach-1440x900.png');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #preflightCard');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round112-preflight-1440x900.png') });
    console.log('render: panel-round112-preflight-1440x900.png');

    // Reload clears the attachment list and nothing was saved.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#attachList li').count(), 0, 'a reload clears the file list');
    assert.equal(await text('#attachHint'), 'optional · up to 10 files · 20 MiB each · 25 MiB total');
    const saved = await page.evaluate(() => JSON.stringify(localStorage));
    assert.equal(saved.includes('shot.png'), false, 'the file name is not saved');
    assert.equal(saved.includes('notes.txt'), false, 'the file name is not saved');
    console.log('F) renders and reload clear ok');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round112 ok · file attachments, multipart send, frozen files and forum thread files');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round112:', error.message); process.exit(1); });
