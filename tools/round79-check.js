'use strict';

// Round 79 end to end in headless Chromium on the preview page:
// 1) COMPOSE shows the queue stats line (#queueStats) under the dry-run
//    preview note: lines, unique, repeated, empty and lengths.
// 2) The line updates when a line is added or dropped.
// 3) Layout at 1920x1080, 1440x900 and 390x844 with renders in docs/renders.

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
    body: JSON.stringify({ tag_name: 'v1.29.0', html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.29.0' }),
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
  await host.locator('#messages').fill(['hi {{name}}', 'hi {{name}}', '   ', '{a|b} #{n}'].join(nl));
  await page.waitForTimeout(260);

  const stats = (await host.locator('#queueStats').innerText()).trim();
  assert.match(stats, /^3 lines · 2 unique · 1 repeated/, 'stats counts lines (the board drops the blank one): ' + stats);
  assert.match(stats, /2 with tokens/, 'stats counts token lines: ' + stats);
  assert.match(stats, /1 with spintax/, 'stats counts spintax lines: ' + stats);
  assert.match(stats, /1 with variables/, 'stats counts variable lines: ' + stats);
  assert.match(stats, /avg \d+ chars · longest \d+/, 'stats measures length: ' + stats);

  // The line follows an edit: drop the whitespace line and the empty count goes.
  await host.locator('#messages').fill(['hi {{name}}', '{a|b} #{n}'].join(nl));
  await page.waitForTimeout(220);
  const after = (await host.locator('#queueStats').innerText()).trim();
  assert.match(after, /^2 lines · 2 unique/, 'stats follows edits: ' + after);
  assert.equal(after.includes('empty'), false, 'empty count goes when the line leaves: ' + after);

  await host.locator('#variables').fill('name=ana');
  await host.locator('#messages').fill(['hi {{name}} #{n}', 'second line', 'third line'].join(nl));
  await page.waitForTimeout(220);

  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-round79-1920x1080.png' },
    { width: 1440, height: 900, file: 'panel-round79-1440x900.png' },
    { width: 390, height: 844, file: 'panel-round79-390x844.png' },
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
      const node = document.querySelector('#discord-spammer-host #queueStats');
      const b = node.getBoundingClientRect();
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        statsIn: b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.width > 0,
        statsText: node.innerText.trim(),
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.statsIn, `stats line fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.match(box.statsText, /^3 lines · 3 unique/, 'stats line visible: ' + box.statsText);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round79: queue stats line, edits and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
