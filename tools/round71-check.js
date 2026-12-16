'use strict';

// Round 71 end to end in headless Chromium on the preview page:
// 1) Window-aware runway/ETA with a fake page clock: a queue that would cross
//    the 10:00 close plans the hold and names the finish time; inside the
//    window the same queue is the plain spacing; the runway re-plans when the
//    minute moves.
// 2) A dry run held by the window (after the gap, not at the top of the loop)
//    names the hold in the ETA, holds the second send and finishes on open.
// 3) Legit jitter: the field saves, the mode hint and the runway detail name
//    the spread, and the ETA keeps the base delay.
// 4) UI rules: night by default, rgb swatch, Check update button.
// 5) TIMING layout with the jitter field at 1920x1080, 1366x768, 360x800.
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
      tag_name: 'v1.15.0',
      html_url: 'https://github.com/ezurinho/discord-spammer/releases/tag/v1.15.0',
    }),
  }));
  await page.route('https://raw.githubusercontent.com/**', (route) => {
    const url = route.request().url();
    if (url.endsWith('CHANGELOG.md')) {
      return route.fulfill({ status: 200, contentType: 'text/plain', body: '# Changelog\n\n## 1.15.0 - 2026-12-16\n\n- Window-aware ETA and legit jitter.\n' });
    }
    return route.fulfill({
      status: 200,
      contentType: 'text/plain',
      body: '// ==UserScript==\n// @name         Discord Spammer\n// @version      1.15.0\n// @updateURL    https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// @downloadURL  https://raw.githubusercontent.com/ezurinho/discord-spammer/main/discord-spammer.user.js\n// ==/UserScript==\n',
    });
  });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const token = 'test-token.payload.signature';
  const ms = (d) => page.evaluate((parts) => new Date(parts[0], parts[1], parts[2], parts[3], parts[4], parts[5], 0).getTime(), d);
  const setNow = (time) => page.evaluate((value) => {
    window.__fake = { t: value };
    window.__dsNow = () => window.__fake.t;
  }, time);
  const waitState = (want) => page.waitForFunction((states) => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && states.includes(el.textContent);
  }, want, { timeout: 15000 });
  const waitFor = (selector, rx, msg) => page.waitForFunction(([sel, src]) => {
    const el = document.querySelector('#discord-spammer-host ' + sel);
    return el && new RegExp(src).test(el.textContent);
  }, [selector, rx.source], { timeout: 8000 }).catch(() => {
    throw new Error('timeout waiting for ' + selector + ' ' + msg);
  });

  // 0) The UI rules still hold: night is the default and the controls exist.
  assert.equal(await page.evaluate(() => document.querySelector('#discord-spammer-host .shell').getAttribute('data-theme')), 'night', 'night theme is the default');
  assert.equal(await host.locator('.swatch').count(), 3, 'three theme swatches');
  assert.equal(await host.locator('[data-act="checkUpdate"]').count(), 1, 'the Check update button is visible');

  // 1) Window-aware runway and ETA.
  const close = await ms([2026, 11, 15, 9, 59, 50]);
  await setNow(close);
  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill(token);
  await host.locator('#messages').fill('one\ntwo\nthree\nfour\nfive');
  await host.locator('#repeat').fill('1');
  await host.locator('#tab-timing').click();
  await host.locator('#legitDelay').fill('10');
  await host.locator('#breakEvery').fill('0');
  const typing = host.locator('#typing');
  if (await typing.isChecked()) await typing.evaluate((el) => el.click());
  await host.locator('#windowFrom').fill('09:00');
  await host.locator('#windowTo').fill('10:00');
  // 09:59:50 with a 10 s delay: the second send lands on the 10:00 close, so
  // it holds until tomorrow 09:00 (23 h 00 m 10 s from now).
  await waitFor('#runwayDetail', /held 23h 00m outside the window/, 'window hold');
  assert.match(await text('#runwayLabel'), /^5 sends · ~23h 00m · hold 23h 00m$/);
  assert.equal(await text('#runwayEnd'), '~23h 00m');
  assert.match(await text('#runwayDetail'), /Ends ~tomorrow 09:00\./);
  assert.equal(await text('#eta'), '~23h 00m planned', 'the idle ETA subtracts the window');
  assert.equal(await host.locator('#runwayTrack .runway-tick').count(), 5, 'five planned sends on the strip');

  // Inside the window the same queue is the plain spacing.
  const inside = await ms([2026, 11, 16, 9, 0, 5]);
  await setNow(inside);
  await waitFor('#runwayLabel', /^5 sends · ~40s$/, 'plain spacing inside the window');
  assert.doesNotMatch(await text('#runwayDetail'), /held/, 'no hold inside the window');
  assert.equal(await text('#eta'), '~40s planned', 'the idle ETA inside the window is the plain spacing');

  // 2) Legit jitter: field, hint, detail; the ETA keeps the base delay.
  await host.locator('#jitter').fill('20');
  await waitFor('#runwayDetail', /±20%/, 'jitter in the detail');
  assert.equal(await text('#modeHint'), '10s delay ±20%');
  assert.equal(await text('#eta'), '~40s planned', 'the ETA uses the base delay, not the spread');
  const savedJitter = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.config.v1') || '{}').jitter);
  assert.equal(savedJitter, 20, 'the jitter field is saved with the config');
  await host.locator('#jitter').fill('0');

  // 3) A dry run that crosses the close: after the gap the run holds, the ETA
  // names the window, and it finishes once the window opens.
  await host.locator('#tab-compose').click();
  await setNow(close);
  await waitFor('#runwayLabel', /^5 sends · ~23h 00m/, 'runway plans the hold again');
  await host.locator('[data-act="start"]').click();
  await waitState(['RUNNING']);
  // The first send goes out at 09:59:50; the gap reaches 10:00:00, outside the
  // window, so the run must hold before the second send.
  const gapEnd = await ms([2026, 11, 15, 10, 0, 0]);
  await page.evaluate((time) => { window.__fake.t = time; }, gapEnd);
  await waitState(['WAITING']);
  assert.equal(await text('#sent'), '1', 'the run holds before the second send, not after it');
  await waitFor('#eta', /^~23h 00m left$/, 'the run ETA includes the window hold');
  await host.locator('#tab-log').click();
  assert.ok((await text('#log')).includes('Outside the send window (09:00\u201310:00).'), 'the log names the window hold');
  // The window opens; let the clock run fast so the 10 s gaps after it finish
  // inside the test budget.
  const openAt = await ms([2026, 11, 16, 9, 1, 0]);
  await page.evaluate((time) => {
    window.__fake.t = time;
    window.__dsNow = () => {
      window.__fake.t += 3000;
      return window.__fake.t;
    };
  }, openAt);
  await waitState(['DONE']);
  assert.equal(await text('#sent'), '5', 'the held run sends the rest of the queue once the window opens');
  const hist = await page.evaluate(() => JSON.parse(localStorage.getItem('ds.history.v1') || '[]'));
  assert.equal(hist[0].sent, 5, 'the finished run is kept in the history');
  await host.locator('#tab-timing').click();
  await host.locator('#windowFrom').fill('');
  await host.locator('#windowTo').fill('');

  // 4) Layout of the TIMING pane with the jitter field.
  await setNow(await ms([2026, 11, 16, 10, 0, 0]));
  await host.locator('#jitter').fill('20');
  await host.locator('#tab-timing').click();
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  fs.mkdirSync(outDir, { recursive: true });
  for (const size of [
    { width: 1920, height: 1080, file: 'panel-timing-1920x1080.png' },
    { width: 1366, height: 768, file: 'panel-timing-1366x768.png' },
    { width: 360, height: 800, file: 'panel-timing-360x800.png' },
  ]) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(200);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const jitter = document.querySelector('#discord-spammer-host #jitter');
      const themes = document.querySelector('#discord-spammer-host .themes');
      const r = shell.getBoundingClientRect();
      const j = jitter.getBoundingClientRect();
      const t = themes.getBoundingClientRect();
      const inside = (b) => b.left >= r.left - 0.5 && b.right <= r.right + 0.5;
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        jitterIn: inside(j), themesIn: inside(t),
        overlap: j.top < t.bottom - 0.5 && t.top < j.bottom - 0.5,
        jitterWidth: Math.round(j.width), jitterHeight: Math.round(j.height),
        jitterValue: jitter.value,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.jitterIn && box.themesIn, `jitter and themes inside the panel at ${size.width}`);
    assert.equal(box.overlap, false, `jitter field does not overlap the themes at ${size.width}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.jitterWidth >= 60 && box.jitterHeight >= 20, `jitter input is usable at ${size.width}: ${JSON.stringify(box)}`);
    assert.equal(box.jitterValue, '20');
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  await page.setViewportSize({ width: 1400, height: 900 });
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes(token), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round71: window-aware ETA, legit jitter and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
