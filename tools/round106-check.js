'use strict';

// Round 106, real check in headless Chromium (preview.html, mock Discord):
// A) Start delay: the run waits, can be paused during the wait, and finishes.
// B) Clear queue and remove the last row stay empty after a reload.
// C) Save draft on a bad queue shows the real error and saves nothing.
// D) {channel} shows the channel name right after Check channel.
// E) The preview and preflight cards do not rebuild during a run; refresh
//    preview forces a new render.
// F) Renders at 1920, 1440 and 390 px. No real network: GitHub routes 404.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const TOKEN = 'test-token.payload.signature';

async function openPage(browser) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (403|404|429)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/v9/channels/**', (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const id = url.pathname.split('/')[4];
    if (req.method() === 'POST') {
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'm' }) });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ id, name: 'general', type: 0, guild_id: '1' }),
    });
  });
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const state = () => text('#state');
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
  return { page, context, errors, host, text, state, waitState, setValue, setSwitch };
}

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  try {
    const t = await openPage(browser);
    const { page, host, text, state, waitState, setValue, setSwitch } = t;

    await setValue('#apiChannel', A);
    await setValue('#apiToken', TOKEN);
    await host.locator('[data-pace="legit"]').click();
    await host.locator('[data-tab="timing"]').click();
    await setSwitch('typing', false);
    await setSwitch('dryRun', true);
    await setValue('#legitDelay', '1');
    await setValue('#repeat', '1');
    await setValue('#maxSends', '2');
    await setValue('#startDelay', '2');
    await host.locator('[data-tab="compose"]').click();

    // A) Start delay: pause during the wait, resume, finish. Then a plain run.
    await setValue('#messages', 'delay one\ndelay two');
    await host.locator('[data-act="start"]').click();
    await waitState(['STARTING'], 5000);
    await host.locator('[data-act="pause"]').click();
    await waitState(['PAUSED'], 5000);
    await page.waitForTimeout(2300);
    assert.equal(await state(), 'PAUSED', 'the run stays paused during the start delay');
    assert.equal(await text('#sent'), '0', 'nothing sent while paused');
    await host.locator('[data-act="pause"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(await text('#sent'), '2', 'both lines sent after the start delay');

    await host.locator('[data-tab="timing"]').click();
    await setValue('#startDelay', '1');
    await host.locator('[data-tab="compose"]').click();
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(await text('#sent'), '2', 'a plain start delay run finishes');
    await host.locator('[data-tab="timing"]').click();
    await setValue('#startDelay', '0');
    await host.locator('[data-tab="compose"]').click();
    console.log('A) start delay ok');

    // B) Clear queue and remove the last row stay empty after a reload.
    await setValue('#messages', 'alpha\nbeta');
    await host.locator('[data-act="clearQueue"]').click();
    assert.equal(await host.locator('#messages').inputValue(), '');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#messages').inputValue(), '', 'clear queue stays empty after a reload');
    assert.equal(await host.locator('#queueBoard > li').count(), 0, 'the queue board stays empty');
    assert.equal(await host.locator('#previewBox').isVisible(), false, 'the preview hides on an empty queue');
    await setValue('#messages', 'gamma\ndelta');
    await host.locator('#queueBoard > li').nth(1).locator('.queue-del').click();
    assert.equal(await host.locator('#messages').inputValue(), 'gamma');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#messages').inputValue(), 'gamma', 'a removed row stays removed after a reload');
    await host.locator('#queueBoard > li').nth(0).locator('.queue-del').click();
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#messages').inputValue(), '', 'removing the last row stays empty after a reload');
    console.log('B) clear queue persistence ok');

    // C) Save draft on a bad queue shows the real error and saves nothing.
    await setValue('#messages', 'x'.repeat(2001));
    await setValue('#draftName', 'bad');
    await host.locator('[data-act="saveDraft"]').click();
    assert.equal(await text('#notice'), 'A message is longer than 2000 characters.');
    assert.equal(await host.locator('#draftsBox').isVisible(), false, 'no draft is saved');
    assert.deepEqual(t.errors, [], 'no page errors on a bad draft: ' + t.errors.join(' | '));
    console.log('C) save draft error ok');

    // D) {channel} shows the channel name right after Check channel.
    await setValue('#messages', 'hi {channel} in {channelid}');
    await host.locator('[data-act="checkChannel"]').click();
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #apiName');
      return el && el.textContent.includes('#general');
    }, null, { timeout: 5000 });
    assert.equal(await text('#nextUpText'), 'hi #general in ' + A);
    assert.match(await text('#previewList'), /hi #general in /);
    console.log('D) channel name in tokens ok');

    // E) The preview and preflight cards do not rebuild during a run.
    await setValue('#messages', 'cache one\ncache two');
    await setValue('#maxSends', '2');
    await host.locator('[data-pace="rage"]').click();
    const cache = await page.evaluate(async () => {
      const hostNode = document.querySelector('#discord-spammer-host');
      const preview = hostNode.querySelector('#previewList');
      const card = hostNode.querySelector('#preflightCard');
      const count = { preview: 0, preflight: 0 };
      const obs = new MutationObserver((records) => { count.preview += records.length; });
      obs.observe(preview, { childList: true, subtree: true, characterData: true, attributes: true });
      const obs2 = new MutationObserver((records) => { count.preflight += records.length; });
      obs2.observe(card, { childList: true, subtree: true, characterData: true, attributes: true });
      hostNode.querySelector('[data-act="start"]').click();
      await new Promise((resolve) => {
        const check = () => {
          const st = hostNode.querySelector('#state').textContent;
          if (st === 'DONE' || st === 'STOPPED' || st === 'ERROR') resolve();
          else setTimeout(check, 20);
        };
        check();
      });
      await new Promise((resolve) => setTimeout(resolve, 0));
      obs.disconnect();
      obs2.disconnect();
      return {
        ...count,
        previewKey: Boolean(hostNode.querySelector('#previewBox').dataset.previewKey),
        preflightKey: Boolean(card.dataset.preflightKey),
        sent: hostNode.querySelector('#sent').textContent,
      };
    });
    assert.equal(cache.sent, '2', 'the cached run sent both lines');
    assert.equal(cache.preview, 0, 'the preview list is not rebuilt during a run');
    assert.equal(cache.preflight, 0, 'the preflight card is not rebuilt during a run');
    assert.equal(cache.previewKey, true, 'the preview keeps its key');
    assert.equal(cache.preflightKey, true, 'the preflight keeps its key');
    const refreshed = await page.evaluate(async () => {
      const hostNode = document.querySelector('#discord-spammer-host');
      const preview = hostNode.querySelector('#previewList');
      let mutations = 0;
      const obs = new MutationObserver((records) => { mutations += records.length; });
      obs.observe(preview, { childList: true, subtree: true });
      hostNode.querySelector('[data-act="refreshPreview"]').click();
      await new Promise((resolve) => setTimeout(resolve, 0));
      obs.disconnect();
      return { mutations, notice: hostNode.querySelector('#notice').textContent };
    });
    assert.ok(refreshed.mutations > 0, 'refresh preview rebuilds the list');
    assert.equal(refreshed.notice, 'Preview refreshed.');
    console.log('E) preview and preflight cache ok');

    // F) Renders at 1920, 1440 and 390 px.
    await setValue('#messages', [
      '**gm chat** the panel is *awake*',
      '```js',
      'const queue = ["hi", "hello"];',
      '```',
      '> dry run keeps this safe',
      '-# made by ezur',
    ].join('\n'));
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round106-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round106-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round106-390x844.png' },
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

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round106 ok · start delay, clear queue, save draft, channel name and cache');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round106:', error.message); process.exit(1); });
