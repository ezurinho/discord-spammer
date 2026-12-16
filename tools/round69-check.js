'use strict';

// Round 69 end to end in headless Chromium on the preview page:
// 1) Send window: a 09:00-18:00 window at 20:00 holds a dry run in WAITING
//    with the opening time in NEXT IN, the opening jump lets it finish, the
//    saved times survive a reload, and a run inside the window starts at once.
// 2) Spintax: the variation count on the queue line, one filled variant in
//    next up, and the spintax insert button.
// 3) Themes panel: the rgb swatch turns the skin on, its strip really slides,
//    the pick is kept across a reload and the pressed state follows.
// 4) Check update: the update bar with the short changelog line, or the
//    latest-version notice when nothing newer is published.
// 5) Layout of the TIMING pane with the window note and the themes panel at
//    1920x1080, 1366x768 and 360x800: inside the panel, no sideways scroll,
//    no overlap.
// The routes answer 200, so no real request leaves the machine.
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
  // The offered version is derived from package.json: the test used to pin
  // the old numbers and broke on every release bump.
  const localVersion = require(path.join(__dirname, '..', 'package.json')).version;
  const nextMinor = localVersion.replace(/^(\d+)\.(\d+)\.(\d+)$/, (_, a, b) => a + '.' + (Number(b) + 1) + '.0');
  let remote = nextMinor;
  await page.route('https://api.github.com/**', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      tag_name: 'v' + remote,
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v' + remote,
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('CHANGELOG.md')) {
      return route.fulfill({
        status: 200,
        contentType: 'text/plain',
        body: '# Changelog\n\n## ' + remote + ' - 2026-12-17\n\n- Faster window hold with a shorter wake-up.\n- A second note line that never shows.\n\n## 1.12.0 - 2026-12-16\n\n- Old note.\n',
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: '// ==UserScript==\n// @name         Discord Spammer\n// @version      ' + remote + '\n'
        + '// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n'
        + '// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n'
        + '// ==/UserScript==\n',
    });
  });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const token = 'test-token.payload.signature';
  const text = (selector) => host.locator(selector).innerText();
  const waitState = (want) => page.waitForFunction((states) => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && states.includes(el.textContent);
  }, want, { timeout: 15000 });
  const openMs = await page.evaluate(() => new Date(2026, 11, 16, 9, 0, 0, 0).getTime());
  const startMs = await page.evaluate(() => new Date(2026, 11, 15, 20, 0, 0, 0).getTime());
  const setNow = (time) => page.evaluate((value) => {
    window.__fake = { t: value };
    window.__dsNow = () => window.__fake.t;
  }, time);

  // 1) Send window.
  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill(token);
  await host.locator('#messages').fill('window one');
  await host.locator('#repeat').fill('1');
  await host.locator('#tab-timing').click();
  await host.locator('#legitDelay').fill('1');
  const typing = host.locator('#typing');
  if (await typing.isChecked()) await typing.evaluate((el) => el.click());
  assert.equal(await host.locator('#windowNote').innerText(),
    'Sends all day. Set both times to hold a run outside the window.', 'the note starts with all day');
  await host.locator('#windowFrom').fill('09:00');
  assert.match(await host.locator('#windowNote').innerText(), /Set both send from and send until/,
    'half a window asks for both times');
  await host.locator('#windowTo').fill('18:00');
  assert.equal(await host.locator('#windowNote').innerText(),
    'Sends only between 09:00 and 18:00 local time. Outside it the run shows WAITING until the window opens.');
  await setNow(startMs); // 20:00, outside the window
  await host.locator('[data-act="start"]').click();
  await waitState(['WAITING']);
  assert.equal(await host.locator('#sent').innerText(), '0', 'the run sends nothing outside the window');
  await page.waitForFunction(() => document.querySelector('#discord-spammer-host #next').textContent === '13h 00m',
    null, { timeout: 5000 });
  assert.match(await host.locator('#notice').innerText(),
    /^Outside the send window \(09:00–18:00\)\. Next open in 13h 00m\.$/);
  assert.equal(await host.locator('[data-act="pause"]').isEnabled(), true, 'pause is available during the window hold');
  assert.equal(await host.locator('[data-act="stop"]').isEnabled(), true, 'stop is available during the window hold');
  await host.locator('#tab-log').click();
  assert.ok((await text('#log')).includes('Outside the send window (09:00–18:00). Waiting 13h 00m.'),
    'the log names the window hold');
  // The window opens: the run finishes on its own.
  await page.evaluate((time) => { window.__fake.t = time; }, openMs);
  await waitState(['DONE']);
  assert.equal(await host.locator('#sent').innerText(), '1', 'the held run sends once the window opens');
  const savedWindow = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.config.v1') || '{}'));
  assert.equal(savedWindow.windowFrom, '09:00');
  assert.equal(savedWindow.windowTo, '18:00');

  // A reload keeps both window times and the note that names them.
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  await host.locator('#tab-timing').click();
  assert.equal(await host.locator('#windowFrom').inputValue(), '09:00');
  assert.equal(await host.locator('#windowTo').inputValue(), '18:00');
  assert.match(await host.locator('#windowNote').innerText(), /Sends only between 09:00 and 18:00/);

  // A window that wraps midnight allows the night and holds midday.
  await host.locator('#windowFrom').fill('22:00');
  await host.locator('#windowTo').fill('06:00');
  assert.match(await host.locator('#windowNote').innerText(), /Sends only between 22:00 and 06:00/);
  // Inside the overnight window a dry run starts at once.
  await host.locator('#tab-compose').click();
  await host.locator('#messages').fill('inside one');
  const inside = await page.evaluate(() => new Date(2026, 11, 15, 23, 0, 0, 0).getTime());
  await setNow(inside);
  await host.locator('[data-act="start"]').click();
  await waitState(['DONE']);
  assert.equal(await host.locator('#sent').innerText(), '1', 'inside the window the run goes out at once');
  await host.locator('#tab-timing').click();
  await host.locator('#windowFrom').fill('');
  await host.locator('#windowTo').fill('');

  // 2) Spintax variations.
  await host.locator('#tab-compose').click();
  await host.locator('#messages').fill('{hi|hello} {there|friend}');
  assert.equal(await host.locator('#queueCount').innerText(), '1 in queue · 4 variations',
    'the queue line counts the variations');
  const shown = await host.locator('#nextUpText').innerText();
  assert.ok(['hi there', 'hi friend', 'hello there', 'hello friend'].includes(shown.trim()),
    'next up shows one filled variation: ' + shown);
  await host.locator('[data-token="{a|b}"]').click();
  assert.match(await host.locator('#messages').inputValue(), /\{a\|b\}$/, 'the spintax button inserts {a|b}');
  assert.equal(await host.locator('#queueCount').innerText(), '1 in queue · 8 variations',
    'a second group doubles the variation count');
  await host.locator('#messages').fill('{hi|hello} {there|friend}');

  // 3) Themes panel.
  await host.locator('#tab-timing').click();
  assert.equal(await host.locator('.swatch').count(), 3, 'three swatches: night, rgb, paper');
  assert.equal(await host.locator('.swatch[data-theme="night"]').getAttribute('aria-pressed'), 'true',
    'night is the pressed swatch in the dark default');
  await host.locator('.swatch[data-theme="rgb"]').click();
  assert.equal(await host.locator('.shell').getAttribute('data-theme'), 'rgb', 'the rgb swatch turns rgb on');
  assert.equal(await host.locator('.swatch[data-theme="rgb"]').getAttribute('aria-pressed'), 'true');
  assert.equal(await host.locator('.swatch[data-theme="night"]').getAttribute('aria-pressed'), 'false');
  const motion = await page.evaluate(() => {
    const sw = document.querySelector('#discord-spammer-host .swatch[data-theme="rgb"] .sw-rgb em');
    const shell = document.querySelector('#discord-spammer-host .shell');
    return {
      swName: getComputedStyle(sw).animationName,
      shellName: getComputedStyle(shell).animationName,
      first: getComputedStyle(sw).transform,
    };
  });
  assert.ok(motion.swName.includes('ds-rgb-slide'), 'the rgb swatch strip animates: ' + motion.swName);
  assert.ok(motion.shellName.includes('ds-rgb-hue'), 'the rgb shell hue animates: ' + motion.shellName);
  await page.waitForTimeout(450);
  const moved = await page.evaluate(() => {
    const sw = document.querySelector('#discord-spammer-host .swatch[data-theme="rgb"] .sw-rgb em');
    return getComputedStyle(sw).transform;
  });
  assert.notEqual(moved, motion.first, 'the rgb swatch strip really moves: ' + motion.first + ' -> ' + moved);
  // The pick is saved across a reload.
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  assert.equal(await host.locator('.shell').getAttribute('data-theme'), 'rgb', 'rgb survives a reload');
  await host.locator('#tab-timing').click();
  assert.equal(await host.locator('.swatch[data-theme="rgb"]').getAttribute('aria-pressed'), 'true');
  await host.locator('.swatch[data-theme="paper"]').click();
  assert.equal(await host.locator('.shell').getAttribute('data-theme'), 'paper');
  await host.locator('.swatch[data-theme="night"]').click();
  assert.equal(await host.locator('.shell').getAttribute('data-theme'), 'night', 'the dark skin comes back');

  // 3b) Reduce-motion holds the rgb strip and the shell hue still.
  const quiet = await browser.newContext({ viewport: { width: 1200, height: 800 }, reducedMotion: 'reduce' });
  const quietPage = await quiet.newPage();
  await quietPage.goto(preview, { waitUntil: 'load' });
  await quietPage.waitForSelector('#discord-spammer-host');
  await quietPage.locator('#discord-spammer-host #tab-timing').click();
  await quietPage.locator('#discord-spammer-host .swatch[data-theme="rgb"]').click();
  const still = await quietPage.evaluate(() => {
    const sw = document.querySelector('#discord-spammer-host .swatch .sw-rgb em');
    const shell = document.querySelector('#discord-spammer-host .shell');
    return { sw: getComputedStyle(sw).animationName, shell: getComputedStyle(shell).animationName };
  });
  assert.equal(still.sw, 'none', 'reduce-motion stops the rgb swatch strip');
  assert.equal(still.shell, 'none', 'reduce-motion stops the shell hue cycle');
  await quiet.close();

  // 4) Check update.
  await host.locator('#tab-check').click();
  assert.equal(await host.locator('[data-act="checkUpdate"]').isVisible(), true, 'the update button is visible in CHECK');
  await host.locator('[data-act="checkUpdate"]').click();
  await page.waitForFunction(() => {
    const bar = document.querySelector('#discord-spammer-host #updateBar');
    const note = document.querySelector('#discord-spammer-host #updateNote');
    return bar && !bar.hidden && note && /Faster window hold/.test(note.textContent);
  }, null, { timeout: 10000 });
  assert.equal(await host.locator('#updateVersion').innerText(), 'v' + remote);
  assert.equal(await host.locator('#updateNote').innerText(),
    'Faster window hold with a shorter wake-up. · A second note line that never shows.',
    'the update bar shows the short changelog line of the offered version');
  assert.match(await host.locator('#updateLink').getAttribute('href'), /discord-spammer\.user\.js$/);
  assert.equal(await host.locator('#notice').innerText(),
    'Update available: v' + remote + '. Read the notes in the update bar.');
  remote = localVersion;
  await host.locator('[data-act="checkUpdate"]').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('#discord-spammer-host #notice');
    return el && /latest version/.test(el.textContent);
  }, null, { timeout: 10000 });
  assert.equal(await host.locator('#notice').innerText(), 'You are on the latest version (v' + localVersion + ').');

  // 5) Layout of the TIMING pane with the window note and the themes panel.
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  await host.locator('#tab-timing').click();
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-themes-1920x1080.png' },
    { width: 1366, height: 768, file: 'panel-themes-1366x768.png' },
    { width: 360, height: 800, file: 'panel-themes-360x800.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(200);
    await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      shell.scrollTop = 0;
    });
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const r = shell.getBoundingClientRect();
      const inside = (sel) => {
        const el = document.querySelector(sel);
        if (!el) return false;
        const b = el.getBoundingClientRect();
        return b.left >= r.left - 0.5 && b.right <= r.right + 0.5;
      };
      const rect = (sel) => document.querySelector(sel).getBoundingClientRect();
      const note = rect('#windowNote');
      const fields = rect('#windowFrom').top <= rect('#windowTo').top ? rect('#windowFrom') : rect('#windowTo');
      const themes = rect('.themes');
      const swatches = [...document.querySelectorAll('#discord-spammer-host .theme-grid .swatch')]
        .map((el) => el.getBoundingClientRect());
      return {
        left: Math.round(r.left),
        right: Math.round(r.right),
        scroll: shell.scrollWidth,
        client: shell.clientWidth,
        fieldsIn: inside('#windowFrom') && inside('#windowTo'),
        noteIn: inside('#windowNote'),
        themesIn: inside('.themes'),
        swatchIn: swatches.every((b) => b.left >= r.left - 0.5 && b.right <= r.right + 0.5),
        swatchHeight: Math.min(...swatches.map((b) => Math.round(b.height))),
        overlap: (a, b) => a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5 && a.left < b.right - 0.5 && b.left < a.right - 0.5,
        noteOverFields: note.top < fields.bottom - 0.5,
        noteOverThemes: note.top < themes.bottom - 0.5 && themes.top < note.bottom - 0.5,
        swatchOverlap: swatches.some((a, i) => swatches.some((b, j) => j > i
          && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5)),
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.fieldsIn, `window fields inside the panel at ${size.width}`);
    assert.ok(box.noteIn, `window note inside the panel at ${size.width}`);
    assert.ok(box.themesIn, `themes panel inside the panel at ${size.width}`);
    assert.ok(box.swatchIn, `swatches inside the panel at ${size.width}`);
    assert.ok(box.swatchHeight >= 24, `swatches are at least 24px tall at ${size.width}: ${box.swatchHeight}`);
    assert.equal(box.noteOverFields, false, `window note does not overlap the time fields at ${size.width}`);
    assert.equal(box.noteOverThemes, false, `window note does not overlap the themes panel at ${size.width}`);
    assert.equal(box.swatchOverlap, false, `swatches do not overlap each other at ${size.width}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll inside the panel at ${size.width}: ${box.scroll} > ${box.client}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  await page.setViewportSize({ width: 1400, height: 900 });

  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes(token), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round69: send window, spintax variations, themes panel, update button and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
