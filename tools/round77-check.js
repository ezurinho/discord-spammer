'use strict';

// Round 77 end to end in headless Chromium on the preview page:
// 1) VARIABLES lines fill `{{name}}` in NEXT UP and across a dry run, including
//    nested variables and per-channel tokens.
// 2) Unknown names stay literal, mass mentions are still neutralised and the
//    variables survive a reload inside the existing config key.
// 3) UI rules: night by default, RGB swatch cycles and stops under reduced
//    motion, Check update shows the short changelog line.
// 4) Layout at 1920x1080, 1440x900 and 390x844 with renders in docs/renders.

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
      tag_name: 'v1.29.0',
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.29.0',
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('CHANGELOG.md')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/plain',
        body: '# Changelog\n\n## 1.29.0 - 2026-12-16\n\n- Template variables for repeatable messages.\n',
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: '// ==UserScript==\n// @name         Discord Spammer\n// @version      1.29.0\n// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==\n',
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
  assert.match(await text('#updateNote'), /Template variables/);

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

  // 1) Nested variables and channel tokens in the next-up preview and dry run.
  await host.locator('#apiChannel').fill(A);
  await host.locator('#apiExtra').fill(B);
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('#variables').fill('name=ana\nmsg=hi {{name}} from {channel}');
  await host.locator('#messages').fill('{{msg}} #{n}');
  await host.locator('#repeat').fill('2');
  assert.equal(await text('#varsCount'), '2 vars · name +1');
  await page.waitForFunction((channel) => {
    const el = document.querySelector('#discord-spammer-host #nextUpText');
    return el && el.textContent === 'hi ana from channel ' + channel + ' #1';
  }, A, { timeout: 5000 });
  assert.equal(
    await text('#nextUpText'),
    'hi ana from channel ' + A + ' #1',
    'next up fills nested variables and the first channel',
  );

  // Unknown names stay literal.
  await host.locator('#variables').fill('name=ana');
  await host.locator('#messages').fill('hi {{missing}} {{name}}');
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #nextUpText');
    return el && el.textContent === 'hi {{missing}} ana';
  }, null, { timeout: 5000 });

  // Mass mentions from a variable are neutralised like a literal one.
  await host.locator('#variables').fill('x=@everyone');
  await host.locator('#messages').fill('hey {{x}}');
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #nextUpText');
    return el && el.textContent.includes('hey ') && !el.textContent.includes('@everyone');
  }, null, { timeout: 5000 });

  // Variables survive a reload in the existing config key.
  await host.locator('#variables').fill('name=ana\nmsg=hi {{name}} from {channel}');
  await host.locator('#messages').fill('{{msg}} #{n}');
  await host.locator('#repeat').fill('2');
  await page.waitForTimeout(150);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  assert.equal(await host.locator('#variables').inputValue(), 'name=ana\nmsg=hi {{name}} from {channel}');
  assert.equal(await host.locator('#messages').inputValue(), '{{msg}} #{n}');

  // 2) Dry run renders variables per send across the channel rotation.
  await host.locator('#apiChannel').fill(A);
  await host.locator('#apiExtra').fill(B);
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('#tab-timing').click();
  await host.locator('#legitDelay').fill('1');
  await host.locator('#typing').evaluate((el) => {
    el.checked = false;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await host.locator('#tab-compose').click();
  await host.locator('[data-act="start"]').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && el.textContent === 'DONE';
  }, null, { timeout: 15000 });
  const log = await text('#log');
  assert.ok(log.includes(A + ' · dry run · hi ana from channel ' + A + ' #1'), 'first send fills variables in channel A: ' + log);
  assert.ok(log.includes(B + ' · dry run · hi ana from channel ' + B + ' #2'), 'second send fills variables in channel B: ' + log);

  // 3) Layout at 1920, 1440 and 390 with the variables box visible.
  await host.locator('#variables').fill('name=ana\nteam=night\nmsg=hi {{name}} from {channel}');
  await host.locator('#messages').fill('{{msg}} #{n}\nsecond line\nthird line\nfourth line');
  await host.locator('#repeat').fill('1');
  await host.locator('#tab-compose').click();
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-round77-1920x1080.png' },
    { width: 1440, height: 900, file: 'panel-round77-1440x900.png' },
    { width: 390, height: 844, file: 'panel-round77-390x844.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #variables');
      if (box && box.scrollIntoView) box.scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(240);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const r = shell.getBoundingClientRect();
      const inside = (node) => {
        const b = node.getBoundingClientRect();
        return b.left >= r.left - 0.5 && b.right <= r.right + 0.5 && b.width > 0;
      };
      const tokens = Array.from(document.querySelectorAll('#discord-spammer-host .tokens button'));
      const vars = document.querySelector('#discord-spammer-host #variables');
      const count = document.querySelector('#discord-spammer-host #varsCount');
      const next = document.querySelector('#discord-spammer-host #nextUp');
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        tokensIn: tokens.length >= 9 && tokens.every(inside),
        varsIn: vars ? inside(vars) : false,
        countIn: count ? inside(count) : false,
        nextIn: next ? inside(next) : false,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.tokensIn, `token buttons fit the panel at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.varsIn, `variables box fits at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.countIn, `vars count fits at ${size.width}: ${JSON.stringify(box)}`);
    assert.ok(box.nextIn, `next up fits at ${size.width}: ${JSON.stringify(box)}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes('test-token.payload.signature'), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round77: custom template variables and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
