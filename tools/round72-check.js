'use strict';

// Round 72 end to end in headless Chromium on the preview page:
// 1) Save the composer as a named draft, load it back, keep it across a reload,
//    delete it, and never touch the token or send a message.
// 2) The saved run list paints an outcome breakdown line above the rows.
// 3) UI rules: night by default, RGB swatch, Check update button.
// 4) Layout at 1920x1080, 1366x768 and 360x800 with the drafts card visible.

const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 } });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('https://api.github.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      tag_name: 'v1.15.0',
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.15.0',
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('CHANGELOG.md')) {
      return route.fulfill({ status: 200, contentType: 'text/plain', body: '# Changelog\n\n## 1.15.0 - 2026-12-16\n\n- Drafts and history breakdown.\n' });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: '// ==UserScript==\n// @name         Discord Spammer\n// @version      1.15.0\n// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==\n',
    });
  });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();

  // 0) UI rules still hold.
  assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host .shell').getAttribute('data-theme')), 'night', 'night theme is the default');
  assert.equal(await host.locator('.swatch').count(), 3, 'three theme swatches');
  assert.equal(await host.locator('[data-act="checkUpdate"]').count(), 1, 'the Check update button is visible');

  // 1) Drafts: save, list, load, reload, delete.
  await host.locator('#messages').fill('First line\nSecond line');
  await host.locator('#draftName').fill('promo');
  await host.locator('[data-act="saveDraft"]').click();
  await host.locator('#draftsBox').waitFor({ state: 'visible' });
  assert.match(await text('#draftList'), /promo[\s\S]*2 lines · 22 chars[\s\S]*load[\s\S]*delete/);
  assert.equal(await text('#draftsCount'), '1 kept');
  let stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.drafts.v1') || '[]'));
  assert.equal(stored.length, 1);
  assert.equal(stored[0].name, 'promo');
  assert.equal(stored[0].text, 'First line\nSecond line');
  assert.equal(await host.locator('#draftName').inputValue(), '', 'the name box clears after saving');

  await host.locator('#messages').fill('something else');
  await host.locator('[data-draft-load="promo"]').click();
  assert.equal(await host.locator('#messages').inputValue(), 'First line\nSecond line', 'load puts the draft back in the composer');
  assert.match(await text('#notice'), /Draft loaded: promo/);

  await host.locator('#draftName').fill('quick');
  await host.locator('[data-act="saveDraft"]').click();
  assert.equal(await text('#draftsCount'), '2 kept');
  assert.match(await text('#draftList'), /quick[\s\S]*promo/);

  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  assert.equal(await text('#draftsCount'), '2 kept', 'drafts survive a reload');
  assert.equal(await host.locator('#draftList .draft-row').count(), 2);

  await host.locator('[data-draft-delete="promo"]').click();
  assert.equal(await text('#draftsCount'), '1 kept');
  assert.doesNotMatch(await text('#draftList'), /promo/);
  stored = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.drafts.v1') || '[]'));
  assert.deepEqual(stored.map((row) => row.name), ['quick']);

  // 2) History breakdown painted from the saved rows after a reload.
  const rows = [
    { at: 1797400000000, sent: 3, failed: 0, outcome: 'done', dryRun: true },
    { at: 1797390000000, sent: 2, failed: 1, outcome: 'error', dryRun: false },
  ];
  await page.evaluate((value) => localStorage.setItem('ds.history.v1', JSON.stringify(value)), rows);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  assert.equal(await text('#historySummary'), '2 runs · 5 sent · 1 failed · 1 done · 1 error · 1 dry · 1 live');
  assert.equal(await host.locator('#historyList li').count(), 2);
  assert.equal(await host.locator('#historySummary').isVisible(), true);

  // 3) Layout at three sizes with drafts and history visible.
  await host.locator('#tab-log').click();
  await host.locator('#tab-compose').click();
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-drafts-1920x1080.png' },
    { width: 1366, height: 768, file: 'panel-drafts-1366x768.png' },
    { width: 360, height: 800, file: 'panel-drafts-360x800.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(200);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const drafts = document.querySelector('#discord-spammer-host #draftsBox');
      const row = document.querySelector('#discord-spammer-host .draft-row');
      const r = shell.getBoundingClientRect();
      const d = drafts.getBoundingClientRect();
      const w = row.getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        draftsIn: d.left >= r.left - 0.5 && d.right <= r.right + 0.5,
        rowIn: w.left >= d.left - 0.5 && w.right <= d.right + 0.5,
        draftsWidth: Math.round(d.width),
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.draftsIn && box.rowIn, `drafts row inside the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round72: drafts, history breakdown and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
