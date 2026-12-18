'use strict';

// Round 84 end to end in headless Chromium on the preview page:
// 1) The run mix line paints under the dry-run line from the default config.
// 2) It follows the repeat, the run limit and the mode without a reload.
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
    body: JSON.stringify({ tag_name: 'v1.28.0', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.28.0' }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => route.fulfill({ status: 404, body: 'not found' }));

  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');

  // 1) Default line.
  const first = await page.evaluate(() => {
    const el = document.querySelector('#discord-spammer-host #runMix');
    return el ? { text: el.textContent, shown: getComputedStyle(el).display !== 'none' } : null;
  });
  assert.ok(first, 'the run mix line is in the panel');
  assert.equal(first.shown, true, 'the run mix line shows');
  assert.equal(first.text, 'mix \u00b7 3 sends \u00b7 3 lines \u00b7 1\u00d7 each', 'default mix: ' + first.text);

  // 2) Follows the repeat, the run limit and the mode.
  await host.locator('#repeat').fill('0');
  await host.locator('#maxSends').fill('20');
  await page.waitForTimeout(260);
  const twenty = await page.evaluate(() => document.querySelector('#discord-spammer-host #runMix').textContent);
  assert.equal(twenty, 'mix \u00b7 20 sends \u00b7 3 lines \u00b7 7\u00d7 \u00b7 7\u00d7 \u00b7 6\u00d7', 'mix follows repeat and limit: ' + twenty);

  await host.locator('[data-mode="random"]').click();
  await page.waitForTimeout(260);
  const random = await page.evaluate(() => document.querySelector('#discord-spammer-host #runMix').textContent);
  assert.equal(random, 'mix \u00b7 20 sends \u00b7 3 lines \u00b7 random pick each send', 'random mode names the pick: ' + random);

  await host.locator('[data-mode="sequence"]').click();
  await host.locator('#repeat').fill('1');
  await host.locator('#maxSends').fill('30');
  await page.waitForTimeout(260);
  const back = await page.evaluate(() => document.querySelector('#discord-spammer-host #runMix').textContent);
  assert.equal(back, 'mix \u00b7 3 sends \u00b7 3 lines \u00b7 1\u00d7 each', 'back to the default: ' + back);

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
    { width: 1920, height: 1080, file: 'panel-round84-1920x1080.png' },
    { width: 1440, height: 900, file: 'panel-round84-1440x900.png' },
    { width: 390, height: 844, file: 'panel-round84-390x844.png' },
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
      const mix = document.querySelector('#discord-spammer-host #runMix').getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        mixIn: mix.left >= r.left - 0.5 && mix.right <= r.right + 0.5 && mix.width > 0 && mix.height > 0,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.mixIn, `run mix line fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round84: run mix line, follows repeat/limit/mode, layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
