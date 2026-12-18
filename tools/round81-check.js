'use strict';

// Round 81 end to end in headless Chromium on the preview page:
// 1) COMPOSE preview tools carry the `copy plan` button next to refresh.
// 2) Clicking it copies the shown lines, the stats line and the run estimate.
// 3) The copy follows edits to the composer.
// 4) Layout at 1920x1080, 1440x900 and 390x844 with renders in docs/renders.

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
  const context = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  await page.route('https://api.github.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ tag_name: 'v1.25.0', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.25.0' }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => route.fulfill({ status: 404, body: 'not found' }));

  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');

  await host.locator('#tab-compose').click();
  await host.locator('#apiChannel').fill(A);
  await host.locator('#apiExtra').fill('');
  await host.locator('#variables').fill('name=ana');
  await host.locator('#repeat').fill('1');
  const nl = String.fromCharCode(10);
  await host.locator('#messages').fill(['hi {{name}}', '{a|b} #{n}', 'third line'].join(nl));
  await page.waitForTimeout(260);

  const button = host.locator('#previewTools [data-act="copyPlan"]');
  assert.equal(await button.innerText(), 'copy plan', 'copy plan button reads as labelled');
  assert.equal(await button.isVisible(), true, 'copy plan button is visible in the preview tools');

  await button.click();
  await page.waitForTimeout(160);
  const copied = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n');
  const rows = copied.split('\n');
  assert.equal(rows[0], '01  hi ana', 'first copied row is the first shown line: ' + copied);
  assert.match(rows[1], /^02  [ab] #2$/, 'second copied row is the rendered line: ' + copied);
  assert.equal(rows[2], '03  third line', 'third copied row: ' + copied);
  assert.match(rows[3], /^3 lines · 3 unique · 1 with tokens · 1 with spintax · 1 with variables · avg \d+ chars · longest \d+$/, 'stats line copied: ' + rows[3]);
  assert.match(rows[4], /^about \d+s for 3 sends · ends about \d{1,2}:\d{2}$/, 'run estimate copied: ' + rows[4]);
  assert.equal(rows.length, 5, 'no extra rows: ' + copied);
  assert.equal((await host.locator('#notice').innerText()).trim().includes('Plan copied.'), true, 'notice confirms the copy');

  await host.locator('#messages').fill(['hi {{name}}', '{a|b} #{n}'].join(nl));
  await page.waitForTimeout(220);
  await button.click();
  await page.waitForTimeout(160);
  const again = (await page.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n').split('\n');
  assert.equal(again.length, 4, 'two lines, stats and estimate: ' + again.join(' | '));
  assert.match(again[1], /^02  [ab] #2$/);
  assert.match(again[2], /^2 lines · 2 unique/);
  assert.match(again[3], /for 2 sends/);
  await host.locator('#messages').fill(['hi {{name}}', '{a|b} #{n}', 'third line'].join(nl));
  await page.waitForTimeout(220);

  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-round81-1920x1080.png' },
    { width: 1440, height: 900, file: 'panel-round81-1440x900.png' },
    { width: 390, height: 844, file: 'panel-round81-390x844.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #previewBox');
      if (box && box.scrollIntoView) box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const r = shell.getBoundingClientRect();
      const copy = document.querySelector('#discord-spammer-host #previewTools [data-act="copyPlan"]');
      const c = copy.getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        copyIn: c.left >= r.left - 0.5 && c.right <= r.right + 0.5 && c.width > 0 && c.height > 0,
        copyText: copy.innerText.trim(),
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.copyIn, `copy plan button fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.equal(box.copyText, 'copy plan');
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round81: copy plan button, clipboard text and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
