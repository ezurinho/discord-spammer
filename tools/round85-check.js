'use strict';

// Round 85 end to end in headless Chromium on the preview page:
// 1) The timeline line paints under the run mix line from the default config.
// 2) It follows the gap and the run cap without a reload.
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
    const el = document.querySelector('#discord-spammer-host #timeline');
    return el ? { text: el.textContent, shown: getComputedStyle(el).display !== 'none' } : null;
  });
  assert.ok(first, 'the timeline line is in the panel');
  assert.equal(first.shown, true, 'the timeline line shows');
  assert.match(first.text, /^timeline 0:00 \d+ sends/, 'default timeline: ' + first.text);
  assert.match(first.text, / \u00b7 ends \d+:\d\d$/, 'default timeline end: ' + first.text);

  // 2) Follows the gap and the run cap.
  const slow = await page.evaluate(() => {
    const el = document.querySelector('#discord-spammer-host #legitDelay');
    el.value = '20';
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  });
  assert.ok(slow);
  await page.waitForTimeout(260);
  const slowText = await page.evaluate(() => document.querySelector('#discord-spammer-host #timeline').textContent);
  assert.notEqual(slowText, first.text, 'timeline follows the gap: ' + slowText);

  await host.locator('#maxSends').fill('2');
  await page.waitForTimeout(260);
  const capText = await page.evaluate(() => document.querySelector('#discord-spammer-host #timeline').textContent);
  assert.match(capText, /0:00 2 sends|0:00 1 send/, 'timeline follows the cap: ' + capText);

  await host.locator('#maxSends').fill('30');
  await page.waitForTimeout(200);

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
    { width: 1920, height: 1080, file: 'panel-round85-1920x1080.png' },
    { width: 1440, height: 900, file: 'panel-round85-1440x900.png' },
    { width: 390, height: 844, file: 'panel-round85-390x844.png' },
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
      const line = document.querySelector('#discord-spammer-host #timeline').getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        lineIn: line.left >= r.left - 0.5 && line.right <= r.right + 0.5 && line.width > 0 && line.height > 0,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.lineIn, `timeline line fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round85: timeline line, follows gap/cap, layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
