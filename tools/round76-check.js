'use strict';

// Round 76 end to end in headless Chromium on the preview page:
// 1) {channel} and {channelid} fill with the channel a send really lands on,
//    across the rotation, and the next-up preview names the first channel.
// 2) A line over 2000 characters shows the split button; one click turns it
//    into messages under the limit, clears the board error and hides it.
// 3) UI rules: night by default, RGB swatch really cycles, Check update button.
// 4) Layout at 1920x1080, 1366x768, 1280x800, 1024x768 and 360x800.

const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const B = '223456789012345678';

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
      tag_name: 'v1.22.0',
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.22.0',
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('CHANGELOG.md')) {
      return route.fulfill({ status: 200, contentType: 'text/plain', body: '# Changelog\n\n## 1.22.0 - 2026-12-17\n\n- Channel tokens and split long lines.\n' });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: '// ==UserScript==\n// @name         Discord Spammer\n// @version      1.22.0\n// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==\n',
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
  await host.locator('#tab-check').click();
  await host.locator('[data-act="checkUpdate"]').click();
  await host.locator('#updateBar').waitFor({ state: 'visible' });
  assert.match(await text('#updateNote'), /Channel tokens and split long lines/);

  // RGB really cycles: the shell animation and the swatch strip are running,
  // and reduced motion stops both.
  await host.locator('#tab-timing').click();
  await host.locator('.swatch[data-theme="rgb"]').click();
  const rgb = await page.evaluate(() => {
    const shell = document.querySelector('#discord-spammer-host .shell');
    const em = document.querySelector('#discord-spammer-host .sw-rgb em');
    return {
      theme: shell.getAttribute('data-theme'),
      shellAnim: getComputedStyle(shell).animationName,
      swAnim: getComputedStyle(em).animationName,
    };
  });
  assert.equal(rgb.theme, 'rgb');
  assert.match(rgb.shellAnim, /ds-rgb-hue/, 'the rgb hue keyframe runs on the shell');
  assert.match(rgb.swAnim, /ds-rgb-slide/, 'the rgb swatch strip slides');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const reduced = await page.evaluate(() => {
    const shell = document.querySelector('#discord-spammer-host .shell');
    const em = document.querySelector('#discord-spammer-host .sw-rgb em');
    return {
      shellAnim: getComputedStyle(shell).animationName,
      swAnim: getComputedStyle(em).animationName,
    };
  });
  assert.equal(reduced.shellAnim, 'none', 'reduce-motion stops the hue cycle');
  assert.equal(reduced.swAnim, 'none', 'reduce-motion stops the swatch strip');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await host.locator('.swatch[data-theme="night"]').click();
  await host.locator('#tab-compose').click();

  // 1) Channel tokens fill per send across the rotation.
  await host.locator('#apiChannel').fill(A);
  await host.locator('#apiExtra').fill(B);
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('#messages').fill('hello {channel} {channelid}');
  await host.locator('#repeat').fill('2');
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #nextUpText');
    return el && el.textContent.includes('hello channel ' + '123456789012345678');
  }, null, { timeout: 5000 });
  const nextUp = await text('#nextUpText');
  assert.ok(nextUp.includes(A + ' ' + A), 'next up names the first channel: ' + nextUp);
  await host.locator('[data-act="start"]').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && el.textContent === 'DONE';
  }, null, { timeout: 15000 });
  const log = await text('#log');
  assert.ok(log.includes(A + ' · dry run · hello channel ' + A + ' ' + A), 'first send names channel A: ' + log);
  assert.ok(log.includes(B + ' · dry run · hello channel ' + B + ' ' + B), 'second send lands on channel B: ' + log);

  // 2) Split a line over 2000 characters.
  const long = 'word '.repeat(500).trim();
  await host.locator('#messages').fill('keep\n' + long + '\nend');
  await host.locator('[data-act="splitLong"]').waitFor({ state: 'visible' });
  assert.match(await text('#queueError'), /longer than 2000/);
  await host.locator('[data-act="splitLong"]').click();
  assert.match(await text('#notice'), /Split 1 long line into 2 messages\./);
  const splitValue = await host.locator('#messages').inputValue();
  const rows = splitValue.split('\n');
  assert.equal(rows[0], 'keep');
  assert.equal(rows[rows.length - 1], 'end');
  assert.equal(rows.length, 4);
  assert.ok(rows.every((row) => row.length <= 2000), 'every split row fits 2000 chars');
  assert.equal(rows.slice(1, -1).join(' ').split(/\s+/).join(' '), long, 'no word is lost');
  assert.equal(await host.locator('#queueError').isHidden(), true, 'the board error is gone');
  assert.equal(await host.locator('[data-act="splitLong"]').isHidden(), true, 'the split button hides when the queue fits');

  // 3) Layout at five sizes with the channel tokens in the composer.
  await host.locator('#messages').fill('hello {channel}\nsecond line\nthird line\nfourth line');
  await host.locator('#repeat').fill('1');
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-round76-1920x1080.png' },
    { width: 1366, height: 768, file: 'panel-round76-1366x768.png' },
    { width: 1280, height: 800, file: 'panel-round76-1280x800.png' },
    { width: 1024, height: 768, file: 'panel-round76-1024x768.png' },
    { width: 360, height: 800, file: 'panel-round76-360x800.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(220);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const r = shell.getBoundingClientRect();
      const inside = (node) => {
        const b = node.getBoundingClientRect();
        return b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.width > 0;
      };
      const tokens = Array.from(document.querySelectorAll('#discord-spammer-host .tokens button'));
      const tools = Array.from(document.querySelectorAll('#discord-spammer-host .queue-tools button'))
        .filter((button) => button.getBoundingClientRect().width > 0);
      const next = document.querySelector('#discord-spammer-host #nextUp');
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        tokensIn: tokens.length >= 8 && tokens.every(inside),
        toolsIn: tools.length >= 3 && tools.every(inside),
        nextIn: next ? inside(next) : false,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.tokensIn, `token buttons fit the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.toolsIn, `queue tools fit the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.nextIn, `next up fits the panel at ${size.width}: ${JSON.stringify(box)}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round76: channel tokens, split long lines and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
