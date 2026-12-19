'use strict';

// Round 83 end to end in headless Chromium on the preview page:
// 1) The dry-run line paints under the gap range line from the default timing.
// 2) It follows a timing change (legit delay, jitter) without a reload.
// 3) The Simple / Advanced toggle still works.
// 4) Layout at 1920x1080, 1440x900 and 390x844 with renders in docs/renders.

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
    body: JSON.stringify({ tag_name: 'v1.29.0', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.29.0' }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => route.fulfill({ status: 404, body: 'not found' }));

  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');

  // 1) Default line.
  const first = await page.evaluate(() => {
    const el = document.querySelector('#discord-spammer-host #dryRunLine');
    return el ? { text: el.textContent, shown: getComputedStyle(el).display !== 'none' } : null;
  });
  assert.ok(first, 'the dry-run line is in the panel');
  assert.equal(first.shown, true, 'the dry-run line shows');
  assert.equal(first.text, 'dry-run 1h \u00b7 rate ~378 sends \u00b7 cap 30/run \u00b7 avg gap 3.9s \u00b7 last at 59m 42s', 'default dry-run: ' + first.text);

  // 2) Follows a timing change.
  await host.locator('#tab-timing').click();
  await host.locator('#legitDelay').fill('10');
  await page.waitForTimeout(260);
  const slower = await page.evaluate(() => document.querySelector('#discord-spammer-host #dryRunLine').textContent);
  assert.equal(slower, 'dry-run 1h \u00b7 rate ~218 sends \u00b7 cap 30/run \u00b7 avg gap 10.9s \u00b7 last at 59m 41s', 'dry-run follows the delay: ' + slower);
  await host.locator('#jitter').fill('20');
  await page.waitForTimeout(260);
  const jittered = await page.evaluate(() => document.querySelector('#discord-spammer-host #dryRunLine').textContent);
  assert.equal(jittered, slower, 'jitter keeps the mean gap: ' + jittered);
  await host.locator('#legitDelay').fill('3');
  await host.locator('#jitter').fill('0');
  await page.waitForTimeout(200);
  await host.locator('#tab-compose').click();

  // 3) Simple / Advanced toggle still works.
  const modeBefore = await page.evaluate(() => document.querySelector('#discord-spammer-host .shell').dataset.uiMode);
  await host.locator('#uiModeToggle').click();
  await page.waitForTimeout(260);
  const modeAfter = await page.evaluate(() => document.querySelector('#discord-spammer-host .shell').dataset.uiMode);
  assert.equal(modeBefore, 'simple', 'fresh install starts simple');
  assert.equal(modeAfter, 'advanced', 'the header toggle flips to advanced');
  await host.locator('#uiModeToggle').click();
  await page.waitForTimeout(260);

  // 4) Layout at three sizes with renders.
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-round83-1920x1080.png' },
    { width: 1440, height: 900, file: 'panel-round83-1440x900.png' },
    { width: 390, height: 844, file: 'panel-round83-390x844.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      if (shell) shell.scrollTop = 0;
    });
    await page.waitForTimeout(240);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const r = shell.getBoundingClientRect();
      const dry = document.querySelector('#discord-spammer-host #dryRunLine').getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        dryIn: dry.left >= r.left - 0.5 && dry.right <= r.right + 0.5 && dry.width > 0 && dry.height > 0,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.dryIn, `dry-run line fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round83: dry-run send estimate, follows timing, layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
