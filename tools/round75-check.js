'use strict';

// Round 75 end to end in headless Chromium on the preview page:
// 1) PREFLIGHT offers drop duplicates / drop long buttons when the queue has
//    them; each click edits only the composer and the buttons go away.
// 2) Pausing a dry run shows `paused · N left · ~... to finish` in the ETA.
// 3) UI rules: night by default, RGB swatch, Check update button.
// 4) Layout at 1920x1080, 1366x768 and 390x844 with the fixes visible.

const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';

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
      tag_name: 'v1.18.0',
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.18.0',
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('CHANGELOG.md')) {
      return route.fulfill({ status: 200, contentType: 'text/plain', body: '# Changelog\n\n## 1.18.0 - 2026-12-16\n\n- Preflight quick fixes and paused ETA.\n' });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: '// ==UserScript==\n// @name         Discord Spammer\n// @version      1.18.0\n// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==\n',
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

  // 1) Preflight quick fixes.
  const long = 'x'.repeat(1801);
  await host.locator('#messages').fill('same line\nsame line\n' + long + '\nkeep me');
  await host.locator('#preflightFixes [data-fix="dedupe"]').waitFor({ state: 'visible' });
  assert.match(await text('#preflightFixes [data-fix="dedupe"]'), /drop duplicates · 1/);
  assert.match(await text('#preflightFixes [data-fix="long"]'), /drop long · 1/);
  await host.locator('#preflightFixes [data-fix="dedupe"]').click();
  assert.equal(await host.locator('#messages').inputValue(), 'same line\n' + long + '\nkeep me', 'dedupe keeps the first copy only');
  assert.equal(await host.locator('#preflightFixes [data-fix="dedupe"]').count(), 0, 'dedupe fix hides once the repeat is gone');
  await host.locator('#preflightFixes [data-fix="long"]').click();
  assert.equal(await host.locator('#messages').inputValue(), 'same line\nkeep me', 'long fix drops only the long line');
  assert.equal(await host.locator('#preflightFixes').isHidden(), true, 'no fixes remain for a clean queue');
  assert.match(await text('#notice'), /Removed 1 long line\./);

  // 2) Paused ETA names the remaining work.
  await host.locator('#apiChannel').fill(A);
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('#messages').fill('one\ntwo\nthree\nfour');
  await host.locator('#repeat').fill('1');
  await host.locator('[data-act="start"]').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && (el.textContent === 'STARTING' || el.textContent === 'RUNNING');
  }, null, { timeout: 10000 });
  await host.locator('[data-act="pause"]').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && el.textContent === 'PAUSED';
  }, null, { timeout: 10000 });
  const eta = await text('#eta');
  assert.match(eta, /^paused · [1-4] left · ~.+ to finish$/, 'paused ETA names remaining sends and estimate: ' + eta);
  await host.locator('[data-act="stop"]').click();

  // 3) Layout at three sizes with the preflight fixes visible.
  await host.locator('#messages').fill('dup\ndup\n' + long + '\nkeep');
  await host.locator('#preflightFixes [data-fix="dedupe"]').waitFor({ state: 'visible' });
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-preflight-fixes-1920x1080.png' },
    { width: 1366, height: 768, file: 'panel-preflight-fixes-1366x768.png' },
    { width: 390, height: 844, file: 'panel-preflight-fixes-390x844.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.evaluate(() => {
      const card = document.querySelector('#discord-spammer-host #preflightCard');
      if (card && card.scrollIntoView) card.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(220);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const card = document.querySelector('#discord-spammer-host #preflightCard');
      const fixes = document.querySelector('#discord-spammer-host #preflightFixes');
      const r = shell.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const f = fixes.getBoundingClientRect();
      const buttons = Array.from(fixes.querySelectorAll('button')).map((button) => button.getBoundingClientRect());
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        cardIn: c.left >= r.left - 0.5 && c.right <= r.right + 0.5,
        fixesIn: f.left >= c.left - 0.5 && f.right <= c.right + 0.5 && f.height > 0,
        buttonsIn: buttons.every((b) => b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.width > 10),
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.cardIn && box.fixesIn && box.buttonsIn, `preflight fixes fit the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round75: preflight fixes, paused ETA and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
