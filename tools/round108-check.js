'use strict';

// Round 108, real check in headless Chromium (preview.html, mock Discord):
// A) Template inline name: save, edit by hand, insert token, load draft and
//    reload all keep the edited lines and leave the template.
// B) Next up reads the real queue slot and the rotation channel after a
//    failed line; shuffle shows the first pick of the real queue.
// C) Pause during the channel check holds until Resume.
// D) The receipt reads the frozen run facts after a mid-run edit.
// E) Token storage: old ds.api.v1 token migrates, ds.api.v1 has no token,
//    a pending token shows the notice and Detect again adopts it.
// F) No link previews: flags 4, with silent 4100, off no flags.
// G) Per-channel rate bucket follows the next channel in the rotation.
// H) Simple mode hides the advanced timing groups; Advanced shows them.
// I) Renders at 1920, 1440 and 390 px plus TIMING Simple and Advanced.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const B = '223456789012345678';
const TOKEN = 'test-token.payload.signature';
const OTHER_TOKEN = 'other-token.payload.signature';

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|403|404|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/v9/channels/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const id = url.pathname.split('/')[4];
    if (req.method() === 'POST') {
      const body = req.postDataJSON();
      state.posts.push({ body, headers: req.headers(), channelId: id });
      const reply = state.respond(body, state.posts.length, id) || {};
      if (reply.delayMs) await new Promise((resolve) => setTimeout(resolve, reply.delayMs));
      return route.fulfill({
        status: reply.status || 200,
        contentType: 'application/json',
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Expose-Headers': '*',
          ...(reply.headers || {}),
        },
        body: JSON.stringify(reply.body || {}),
      });
    }
    const reply = state.getReply(id) || {};
    if (reply.delayMs) await new Promise((resolve) => setTimeout(resolve, reply.delayMs));
    return route.fulfill({
      status: reply.status || 200,
      contentType: 'application/json',
      body: JSON.stringify(reply.body || { id, name: id === A ? 'general' : 'second', type: 0 }),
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
  const reload = async () => {
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
  };
  return { page, context, errors, host, text, stateText, waitState, setValue, setSwitch, reload };
}

async function liveSetup(t, pace) {
  const { host, setValue, setSwitch } = t;
  await setValue('#apiChannel', A);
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
    respond: () => ({ status: 200, body: { id: 'm' } }),
    getReply: () => ({}),
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, stateText, waitState, setValue, setSwitch, reload } = t;

    // A) Template inline name and edited lines win on every path.
    await setValue('#messages', 'old one\nold two');
    await host.locator('#templateName').fill('greet');
    await host.locator('[data-act="saveTemplate"]').click();
    assert.equal(await text('#templateLine'), 'template greet \u00b7 2 lines \u00b7 fills the queue');
    assert.equal(await host.locator('#templateName').inputValue(), '', 'the name field clears after save');
    await setValue('#messages', 'edited line');
    assert.equal(await text('#templateLine'), 'template none \u00b7 1 saved', 'typing leaves the template');
    await reload();
    assert.equal(await host.locator('#messages').inputValue(), 'edited line', 'the edited line stays after reload');
    assert.equal(await text('#templateLine'), 'template none \u00b7 1 saved');
    // Pick the template again, then insert a token: the template leaves.
    await host.locator('#templatePick').selectOption('greet');
    assert.equal(await text('#templateLine'), 'template greet \u00b7 2 lines \u00b7 fills the queue');
    await host.locator('[data-token="{n}"]').click();
    assert.match(await host.locator('#messages').inputValue(), /\{n\}/);
    assert.equal(await text('#templateLine'), 'template none \u00b7 1 saved', 'insert token leaves the template');
    // Pick the template again, save a draft, load the draft: the template leaves.
    await host.locator('#templatePick').selectOption('greet');
    await setValue('#messages', 'draft line');
    await setValue('#draftName', 'mine');
    await host.locator('[data-act="saveDraft"]').click();
    await host.locator('#templatePick').selectOption('greet');
    await host.locator('[data-draft-load="mine"]').click();
    assert.equal(await host.locator('#messages').inputValue(), 'draft line');
    assert.equal(await text('#templateLine'), 'template none \u00b7 1 saved', 'load draft leaves the template');
    await reload();
    assert.equal(await host.locator('#messages').inputValue(), 'draft line', 'the draft line stays after reload');
    console.log('A) template inline name and edited lines ok');

    // B) Next up reads the real queue slot and the rotation channel.
    await liveSetup(t, 'rage');
    await setValue('#apiExtra', B);
    await setValue('#messages', 'one {channelid}\ntwo {channelid}');
    await setValue('#maxSends', '2');
    state.posts.length = 0;
    state.respond = (body, n, id) => {
      if (id === A) return { status: 400, body: { message: 'Invalid Form Body' } };
      return { status: 200, delayMs: 500, body: { id: 'm' + n } };
    };
    await host.locator('[data-act="start"]').click();
    await page.waitForFunction((want) => {
      const el = document.querySelector('#discord-spammer-host #nextUpText');
      return el && el.textContent === want;
    }, 'two ' + B, { timeout: 8000 });
    assert.equal(await text('#nextUpText'), 'two ' + B, 'next up shows the next line and the next channel');
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 2, 'one failed line and one sent line');
    assert.equal(state.posts[0].channelId, A);
    assert.equal(state.posts[1].channelId, B);
    // Shuffle idle preview shows one of the real lines.
    await setValue('#apiExtra', '');
    await setValue('#messages', 'alpha\nbravo\ncharlie');
    await host.locator('[data-mode="shuffle"]').click();
    const shuffled = await text('#nextUpText');
    assert.ok(['alpha', 'bravo', 'charlie'].includes(shuffled), 'shuffle next up is a real line: ' + shuffled);
    await host.locator('[data-mode="sequence"]').click();
    console.log('B) next up queue, rotation and shuffle ok');

    // C) Pause during the channel check holds until Resume.
    await liveSetup(t, 'rage');
    await setValue('#apiExtra', '');
    await setValue('#messages', 'pause check');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.getReply = () => ({ delayMs: 700 });
    state.respond = () => ({ status: 200, body: { id: 'p' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['STARTING'], 5000);
    await host.locator('[data-act="pause"]').click();
    await waitState(['PAUSED'], 5000);
    await page.waitForTimeout(1100);
    assert.equal(await stateText(), 'PAUSED', 'the run stays paused after the check');
    assert.equal(state.posts.length, 0, 'no send while paused during the check');
    await host.locator('[data-act="pause"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'Resume finishes the run');
    state.getReply = () => ({});
    console.log('C) pause during channel check ok');

    // D) The receipt reads the frozen run facts.
    await liveSetup(t, 'rage');
    await setValue('#messages', 'freeze one\nfreeze two');
    await setValue('#maxSends', '2');
    state.posts.length = 0;
    state.respond = () => ({ status: 200, delayMs: 350, body: { id: 'f' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['RUNNING'], 5000);
    await setValue('#apiChannel', B);
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('dryRun', true);
    await host.locator('[data-tab="compose"]').click();
    await waitState(['DONE'], 15000);
    const receiptNote = await text('#receiptNote');
    assert.match(receiptNote, /^Live send/, 'the receipt keeps the frozen mode');
    assert.equal(/Dry run/.test(receiptNote), false, 'the receipt does not turn into dry run');
    const logText = await text('#log');
    assert.match(logText, /#general \u00b7 sent \u00b7 freeze one/, 'the run keeps the frozen channel name');
    assert.equal(/#second[^\n]*freeze/.test(logText), false, 'the run does not switch to the new channel');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('dryRun', false);
    await host.locator('[data-tab="compose"]').click();
    console.log('D) frozen receipt ok');

    // E) Token storage: migration, no token in ds.api.v1, pending token.
    await page.evaluate(([id, tok]) => {
      localStorage.removeItem('ds.token.v1');
      localStorage.removeItem('ds.token.pending.v1');
      localStorage.setItem('ds.api.v1', JSON.stringify({ channelId: id, token: tok, extraChannels: '' }));
    }, [A, TOKEN]);
    await reload();
    assert.equal(await host.locator('#apiToken').inputValue(), TOKEN, 'the old token migrates to the token store');
    const stored = await page.evaluate(() => ({
      api: JSON.parse(localStorage.getItem('ds.api.v1') || '{}'),
      token: localStorage.getItem('ds.token.v1') || '',
    }));
    assert.equal('token' in stored.api, false, 'ds.api.v1 has no token');
    assert.ok(stored.token.includes(TOKEN), 'the token lives in ds.token.v1 without GM');
    await page.evaluate((tok) => {
      localStorage.setItem('ds.token.pending.v1', JSON.stringify({ token: tok, at: new Date().toISOString() }));
    }, OTHER_TOKEN);
    await reload();
    assert.equal(await text('#tokenState'), 'Another token was seen. Press Detect again to use it.');
    await host.locator('[data-act="detect"]').click();
    assert.equal(await host.locator('#apiToken').inputValue(), OTHER_TOKEN, 'Detect again adopts the pending token');
    const pendingLeft = await page.evaluate(() => localStorage.getItem('ds.token.pending.v1'));
    assert.equal(pendingLeft, null, 'the pending token clears after adopt');
    console.log('E) token storage, migration and pending token ok');

    // F) No link previews: flags 4, with silent 4100, off no flags.
    await liveSetup(t, 'rage');
    await setValue('#apiExtra', '');
    await setValue('#messages', 'link https://example.com');
    await setValue('#maxSends', '1');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('noEmbeds', true);
    await setSwitch('silent', true);
    await host.locator('[data-tab="compose"]').click();
    state.posts.length = 0;
    state.respond = () => ({ status: 200, body: { id: 'n' } });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts[0].body.flags, 4100, 'silent and no embeds combine to 4100');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('silent', false);
    await host.locator('[data-tab="compose"]').click();
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts[0].body.flags, 4, 'no embeds alone is flag 4');
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('noEmbeds', false);
    await host.locator('[data-tab="compose"]').click();
    state.posts.length = 0;
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal('flags' in state.posts[0].body, false, 'off sends no flags');
    console.log('F) no link previews flags ok');

    // G) Per-channel rate bucket follows the next channel in the rotation.
    await liveSetup(t, 'rage');
    await setValue('#apiExtra', B);
    await setValue('#messages', 'bucket one\nbucket two\nbucket three');
    await setValue('#maxSends', '3');
    state.posts.length = 0;
    state.respond = (body, n, id) => {
      if (n === 3) return { status: 200, delayMs: 600, headers: { 'X-RateLimit-Limit': '5', 'X-RateLimit-Remaining': '4', 'X-RateLimit-Reset-After': '10' }, body: { id: 'b3' } };
      if (id === A) return { status: 200, headers: { 'X-RateLimit-Limit': '5', 'X-RateLimit-Remaining': '4', 'X-RateLimit-Reset-After': '10' }, body: { id: 'b' + n } };
      return { status: 200, headers: { 'X-RateLimit-Limit': '5', 'X-RateLimit-Remaining': '1', 'X-RateLimit-Reset-After': '10' }, body: { id: 'b' + n } };
    };
    await host.locator('[data-act="start"]').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #bucket');
      return el && !el.hidden && /bucket 4\/5/.test(el.textContent);
    }, null, { timeout: 8000 });
    const bucketLine = await text('#bucket');
    assert.match(bucketLine, /bucket 4\/5/, 'the bucket follows the next channel (A), not the last one (B): ' + bucketLine);
    await waitState(['DONE'], 15000);
    await setValue('#apiExtra', '');
    console.log('G) per-channel rate bucket ok');

    // G2) Retry-After as an HTTP-date waits until that date.
    await host.locator('[data-pace="legit"]').click();
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('typing', false);
    await setSwitch('dryRun', false);
    await setValue('#legitDelay', '1');
    await setValue('#repeat', '1');
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'date wait');
    await setValue('#maxSends', '1');
    state.posts.length = 0;
    state.respond = (body, n) => (n === 1
      ? {
        status: 429,
        headers: { 'Retry-After': new Date(Date.now() + 1000).toUTCString() },
        body: { message: 'You are being rate limited.', retry_after: 0.5 },
      }
      : { status: 200, body: { id: 'd' } });
    const waitStart = Date.now();
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    const waited = Date.now() - waitStart;
    assert.ok(waited >= 900, 'the HTTP-date Retry-After waited: ' + waited + 'ms');
    assert.match(await text('#log'), /429 \u00b7 wait \d+s/);
    console.log('G2) Retry-After HTTP-date ok');

    // H) Simple mode hides the advanced timing groups; Advanced shows them.
    await host.locator('[data-tab="timing"]').click();
    assert.equal(await host.locator('#typeMin').isVisible(), false, 'Simple hides typing & breaks');
    assert.equal(await host.locator('#failLimit').isVisible(), false, 'Simple hides limits');
    assert.equal(await host.locator('#startAt').isVisible(), false, 'Simple hides schedule');
    assert.equal(await host.locator('#modeNote').isVisible(), true, 'Simple shows the mode note');
    await host.locator('#uiModeToggle').click();
    assert.equal(await host.locator('#typeMin').isVisible(), true, 'Advanced shows typing & breaks');
    assert.equal(await host.locator('#failLimit').isVisible(), true, 'Advanced shows limits');
    assert.equal(await host.locator('#startAt').isVisible(), true, 'Advanced shows schedule');
    assert.equal(await host.locator('#modeNote').isVisible(), false, 'Advanced hides the mode note');
    await host.locator('#uiModeToggle').click();
    await host.locator('[data-tab="compose"]').click();
    console.log('H) Simple and Advanced timing ok');

    // I) Renders at 1920, 1440 and 390 px plus TIMING Simple and Advanced.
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
      { width: 1920, height: 1080, file: 'panel-round108-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round108-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round108-390x844.png' },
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
      const tpl = document.querySelector('#discord-spammer-host .tpl-row');
      if (tpl && typeof tpl.scrollIntoView === 'function') tpl.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round108-template-1440x900.png') });
    console.log('render: panel-round108-template-1440x900.png');
    await host.locator('[data-tab="timing"]').click();
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round108-timing-simple-1440x900.png') });
    console.log('render: panel-round108-timing-simple-1440x900.png');
    await host.locator('#uiModeToggle').click();
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round108-timing-advanced-1440x900.png') });
    console.log('render: panel-round108-timing-advanced-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round108 ok · review fixes, no link previews and Simple mode');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round108:', error.message); process.exit(1); });
