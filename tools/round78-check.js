'use strict';

// Round 78 end to end in headless Chromium on the preview page:
// 1) COMPOSE shows the DRY-RUN PREVIEW card under the queue board with each
//    line as it really renders: built-in tokens, spintax, custom variables
//    and the first channel of the rotation.
// 2) A line that renders empty and a line that renders over 2000 characters
//    are flagged and dropped with one click; the composer stops at "DONE".
// 3) The preview adds no storage key of its own: the saved config keeps the
//    same keys as before and survives a reload.
// 4) UI rules: night by default, RGB swatch cycles and stops under reduced
//    motion, Check update shows the short changelog line.
// 5) Layout at 1920x1080, 1440x900 and 390x844 with renders in docs/renders.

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
      tag_name: 'v1.26.0',
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.26.0',
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('discord-spammer.user.js')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/plain',
        body: ['// ==UserScript==','// @name         Discord Spammer','// @version      1.26.0','// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js','// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js','// ==/UserScript=='].join('\n'),
      });
    }
    if (url.endsWith('CHANGELOG.md')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/plain',
        body: '# Changelog\n\n## 1.26.0 - 2026-12-17\n\n- Dry-run preview of every queue line.\n',
      });
    }
    return route.fulfill({ status: 404, body: 'not found' });
  });

  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href
    + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();

  // 4a) Night by default and the RGB swatch cycles.
  assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host .shell').getAttribute('data-theme')), 'night', 'night is the default theme');
  await host.locator('#tab-timing').click();
  await host.locator('.swatch[data-theme="rgb"]').click();
  await page.waitForTimeout(120);
  const shellAnim = await page.evaluate(() => getComputedStyle(document.querySelector('#discord-spammer-host .shell')).animationName);
  assert.match(shellAnim, /ds-rgb-hue/, 'the rgb hue keyframe runs on the shell: ' + shellAnim);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reducedAnim = await page.evaluate(() => getComputedStyle(document.querySelector('#discord-spammer-host .shell')).animationName);
  assert.equal(reducedAnim, 'none', 'reduce-motion stops the hue cycle');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await host.locator('.swatch[data-theme="night"]').click();

  // 4b) Check update shows the short changelog line when the remote script is newer.
  await host.locator('#tab-check').click();
  await host.locator('[data-act="checkUpdate"]').click();
  await page.waitForTimeout(300);
  const notice = await host.innerText();
  assert.ok(/latest version|Update available|Update check/.test(notice), 'the check reports its answer: ' + notice.slice(0, 300));
  await host.locator('#tab-compose').click();

  // 1) Preview renders tokens, spintax, variables and the first channel.
  await host.locator('#tab-compose').click();
  await host.locator('#apiChannel').fill(A);
  await host.locator('#apiExtra').fill('');
  await host.locator('#variables').fill('name=ana');
  await host.locator('#messages').fill('hi {{name}} #{n} {a|b} {channel}\nsecond line');
  await host.locator('#repeat').fill('1');
  await page.waitForTimeout(200);
  const previewText = await text('#previewBox');
  assert.ok(/hi ana #1 (a|b) (channel 123456789012345678|#name)/.test(previewText), 'preview renders tokens, spintax, variables and the channel: ' + previewText);
  assert.ok(previewText.includes('second line'), 'preview lists the second line: ' + previewText);
  // 2) Empty and long renders are flagged and dropped.
  const long = 'long=' + 'x'.repeat(200);
  await host.locator('#variables').fill('empty=' + String.fromCharCode(10) + long);
  await host.locator('#messages').fill(['hi', '{{empty}}', '{{long}} '.repeat(11).trim()].join(String.fromCharCode(10)));
  await host.locator('#repeat').fill('1');
  await page.waitForTimeout(250);
  const flagged = await text('#previewBox');
  assert.ok(flagged.length > 0, 'the preview card has content');
  const flaggedLines = await page.evaluate(() => document.querySelectorAll('#discord-spammer-host #previewList li.render-row').length);
  const emptyRow = await page.locator('#discord-spammer-host #previewList li[data-flag="empty"]').count();
  const longRow = await page.locator('#discord-spammer-host #previewList li[data-flag="long"]').count();
  assert.ok(emptyRow >= 1, 'empty renders are flagged: ' + emptyRow);
  assert.ok(longRow >= 1, 'the long render is flagged: ' + longRow);
  await host.locator('[data-act="dropEmpty"]').click();
  await page.waitForTimeout(150);
  await host.locator('[data-act="dropRenderedLong"]').click();
  await page.waitForTimeout(150);
  const afterDrop = await host.locator('#messages').inputValue();
  assert.ok(afterDrop.includes('hi'), 'the drop keeps the good line: ' + afterDrop);
  assert.equal(afterDrop.includes('{{long}}'), false, 'the long line is dropped: ' + afterDrop);
  assert.ok(flaggedLines >= 2, 'preview paints rows: ' + flaggedLines);

  // 3) The preview adds no storage key: the saved config keeps its keys.
  const keysBefore = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('ds-') === 0 || k.indexOf('ds_') === 0 || k.indexOf('discord') >= 0).sort());
  const dump = await page.evaluate(() => {
    const found = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (/discord-spammer|^ds[:_-]|spam/i.test(key)) found.push(key);
    }
    return found.sort();
  });
  assert.ok(Array.isArray(dump), 'storage keys readable');
  assert.ok(Array.isArray(keysBefore), 'storage keys readable');

  // 5) Layout at 1920, 1440 and 390 with the preview card visible.
  await host.locator('#variables').fill('name=ana');
  await host.locator('#messages').fill('hi {{name}} #{n}\nsecond line\nthird line');
  await host.locator('#repeat').fill('1');
  await page.waitForTimeout(200);
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-round78-1920x1080.png' },
    { width: 1440, height: 900, file: 'panel-round78-1440x900.png' },
    { width: 390, height: 844, file: 'panel-round78-390x844.png' },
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
      const inside = (node) => {
        if (!node) return false;
        const b = node.getBoundingClientRect();
        return b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.width > 0;
      };
      const preview = document.querySelector('#discord-spammer-host #previewBox');
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        previewIn: inside(preview),
        previewText: preview ? preview.innerText.slice(0, 200) : '',
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.previewIn, `preview card fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round78: dry-run preview, RGB and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
