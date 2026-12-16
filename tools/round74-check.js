'use strict';

// Round 74 end to end in headless Chromium on the preview page:
// 1) The queue filter narrows the painted rows (AND words, any case), keeps
//    the composer text intact, shows the shown count and an empty-match line,
//    and Escape clears it.
// 2) A line over 1800 characters shows the `drop over 1800` button; one click
//    removes only long lines and hides the button again.
// 3) UI rules: night by default, RGB swatch, Check update button.
// 4) Layout at 1920x1080, 1366x768 and 360x800 with the filter active.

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
      tag_name: 'v1.17.0',
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.17.0',
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('CHANGELOG.md')) {
      return route.fulfill({ status: 200, contentType: 'text/plain', body: '# Changelog\n\n## 1.17.0 - 2026-12-16\n\n- Queue filter and long-line cleanup.\n' });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: '// ==UserScript==\n// @name         Discord Spammer\n// @version      1.17.0\n// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==\n',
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

  // 1) Queue filter.
  await host.locator('#messages').fill('Alpha one\nBeta two\nGamma three');
  assert.equal(await host.locator('#queueBoard li.queue-row').count(), 3);
  const saved = await host.locator('#messages').inputValue();
  await host.locator('#queueSearch').fill('beta');
  assert.equal(await host.locator('#queueBoard li.queue-row').count(), 1, 'only the matching row stays');
  assert.match(await text('#queueBoard'), /Beta two/);
  assert.match(await text('#queueMeta'), /3 lines · .* · 1 shown/);
  assert.equal(await host.locator('#queueEmpty').isHidden(), true);
  await host.locator('#queueSearch').fill('GAMMA three');
  assert.equal(await host.locator('#queueBoard li.queue-row').count(), 1, 'every word must match');
  await host.locator('#queueSearch').fill('zzz');
  assert.equal(await host.locator('#queueBoard li.queue-row').count(), 0);
  assert.equal(await host.locator('#queueEmpty').isVisible(), true);
  assert.match(await text('#queueEmpty'), /No lines match "zzz"/);
  assert.equal(await host.locator('#messages').inputValue(), saved, 'filtering never edits the composer');
  await host.locator('#queueSearch').press('Escape');
  assert.equal(await host.locator('#queueSearch').inputValue(), '', 'Escape clears the filter');
  assert.equal(await host.locator('#queueBoard li.queue-row').count(), 3);
  assert.doesNotMatch(await text('#queueMeta'), /shown/);

  // 2) Long-line cleanup.
  const long = 'x'.repeat(1801);
  await host.locator('#messages').fill('keep one\n' + long + '\nkeep two');
  await host.locator('[data-act="dropLong"]').waitFor({ state: 'visible' });
  assert.match(await text('#queueMeta'), /1 long/);
  await host.locator('[data-act="dropLong"]').click();
  assert.equal(await host.locator('#messages').inputValue(), 'keep one\nkeep two', 'only the long line is dropped');
  assert.equal(await host.locator('[data-act="dropLong"]').isHidden(), true, 'button hides when no long line remains');
  assert.match(await text('#notice'), /Removed 1 long line\./);

  // 3) Layout at three sizes with the filter active and five rows.
  await host.locator('#messages').fill('alpha one\nbeta two\ngamma three\ndelta four\nepsilon five');
  await host.locator('#queueSearch').fill('a');
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-queue-filter-1920x1080.png' },
    { width: 1366, height: 768, file: 'panel-queue-filter-1366x768.png' },
    { width: 360, height: 800, file: 'panel-queue-filter-360x800.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(200);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const filter = document.querySelector('#discord-spammer-host .queue-filter');
      const search = document.querySelector('#discord-spammer-host #queueSearch');
      const r = shell.getBoundingClientRect();
      const f = filter.getBoundingClientRect();
      const s = search.getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        filterIn: f.left >= r.left - 0.5 && f.right <= r.right + 0.5,
        searchIn: s.left >= f.left - 0.5 && s.right <= f.right + 0.5 && s.width > 40,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.filterIn && box.searchIn, `queue filter fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round74: queue filter, long-line drop and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
