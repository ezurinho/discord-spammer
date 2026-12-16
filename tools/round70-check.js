'use strict';

// Round 70 end to end in headless Chromium on the preview page:
// 1) Preflight card: empty, all clear (planned sends), notes for repeats and
//    mass mentions, send window hold and inside state, live mode wording.
// 2) Recent runs export csv: seeded history survives a reload, the download is
//    named discord-spammer-runs.csv, has the header and rows, and no token.
// 3) Layout of COMPOSE with the preflight card at 1920x1080, 1366x768 and
//    360x800: inside the panel, no sideways scroll, no overlap with transport.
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
  const context = await browser.newContext({ viewport: { width: 1400, height: 900 }, acceptDownloads: true });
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
      return route.fulfill({ status: 200, contentType: 'text/plain', body: '# Changelog\n\n## 1.15.0 - 2026-12-16\n\n- Preflight and recent runs CSV.\n' });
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

  // 1) Preflight states.
  await host.locator('#messages').fill('');
  await page.waitForFunction(() => document.querySelector('#discord-spammer-host #preflightState')?.textContent === 'no queue');
  assert.equal(await text('#preflightDetail'), 'Add one message to see the run plan.');
  assert.equal(await host.locator('#preflightCard').getAttribute('data-state'), 'empty');

  await host.locator('#messages').fill('hello\nworld');
  await page.waitForFunction(() => document.querySelector('#discord-spammer-host #preflightState')?.textContent === 'all clear');
  let detail = await text('#preflightDetail');
  assert.match(detail, /^Dry run · 2 sends · ~/, 'clean dry run names planned sends: ' + detail);
  assert.match(detail, /all clear$/);
  assert.equal(await host.locator('#preflightCard').getAttribute('data-state'), 'ready');

  await host.locator('#dryRun').evaluate((el) => el.click());
  await page.waitForFunction(() => /Live send/.test(document.querySelector('#discord-spammer-host #preflightDetail')?.textContent || ''));
  await host.locator('#dryRun').evaluate((el) => el.click());

  await host.locator('#messages').fill('alpha\nbravo\nalpha\n@everyone hi');
  await host.locator('#repeat').fill('20');
  await host.locator('#maxSends').fill('5');
  await page.waitForFunction(() => /1 note|2 notes|3 notes/.test(document.querySelector('#discord-spammer-host #preflightState')?.textContent || ''));
  detail = await text('#preflightDetail');
  assert.match(detail, /1 repeated line/);
  assert.match(detail, /1 mass mention will be neutralized/);
  assert.match(detail, /run is capped at 5 sends/);
  await host.locator('#repeat').fill('1');
  await host.locator('#maxSends').fill('30');
  await host.locator('#messages').fill('hello\nworld');
  await page.waitForFunction(() => document.querySelector('#discord-spammer-host #preflightState')?.textContent === 'all clear');

  // Send window: fake clock at 20:00, window 09:00-18:00 -> held until 09:00.
  const setNow = (time) => page.evaluate((value) => {
    window.__fake = { t: value };
    window.__dsNow = () => window.__fake.t;
  }, time);
  await setNow(await page.evaluate(() => new Date(2026, 11, 15, 20, 0, 0).getTime()));
  await host.locator('#tab-timing').click();
  await host.locator('#windowFrom').fill('09:00');
  await host.locator('#windowTo').fill('18:00');
  await page.waitForFunction(() => /held outside the window until 09:00/.test(document.querySelector('#discord-spammer-host #preflightDetail')?.textContent || ''));
  detail = await text('#preflightDetail');
  assert.match(detail, /outside window/);
  await setNow(await page.evaluate(() => new Date(2026, 11, 15, 10, 0, 0).getTime()));
  await host.locator('#tab-compose').click();
  await host.locator('#repeat').fill('2');
  await page.waitForFunction(() => /inside window 09:00/.test(document.querySelector('#discord-spammer-host #preflightDetail')?.textContent || ''));
  assert.equal(await host.locator('#preflightCard').getAttribute('data-state'), 'ready');
  await host.locator('#tab-timing').click();
  await host.locator('#windowFrom').fill('');
  await host.locator('#windowTo').fill('');
  await host.locator('#tab-compose').click();
  await host.locator('#repeat').fill('1');

  // 2) Recent runs CSV.
  const seeded = [
    { at: Date.UTC(2026, 11, 16, 7, 30, 0), sent: 3, failed: 0, outcome: 'done', dryRun: true },
    { at: Date.UTC(2026, 11, 16, 6, 0, 0), sent: 0, failed: 1, outcome: 'error', dryRun: false },
  ];
  await page.evaluate((rows) => localStorage.setItem('ds.history.v1', JSON.stringify(rows)), seeded);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host #historyCard:not([hidden])');
  assert.equal(await text('#historyCount'), '2 kept');
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    host.locator('[data-act="exportHistory"]').click(),
  ]);
  assert.equal(download.suggestedFilename(), 'discord-spammer-runs.csv');
  const file = await download.path();
  const csv = fs.readFileSync(file, 'utf8');
  const lines = csv.trimEnd().split('\n');
  assert.equal(lines[0], 'finished_at,outcome,sent,failed,mode');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].includes(',done,3,0,dry run'));
  assert.ok(lines[2].includes(',error,0,1,live'));
  assert.equal(csv.includes(token), false, 'the CSV never includes the token');
  await page.waitForFunction(() => (document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('Run history exported as discord-spammer-runs.csv.'));

  // Empty history: notice, not an empty file.
  await host.locator('[data-act="clearHistory"]').click();
  await page.waitForFunction(() => /Run history cleared/.test(document.querySelector('#discord-spammer-host #notice')?.textContent || ''));
  await page.evaluate(() => localStorage.setItem('ds.history.v1', '[]'));

  // 3) Layout at three sizes, with the history card and preflight visible.
  await page.evaluate((rows) => localStorage.setItem('ds.history.v1', JSON.stringify(rows)), seeded);
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host #historyCard:not([hidden])');
  await host.locator('#messages').fill('alpha\nbravo\nalpha\n@everyone hi');
  await host.locator('#repeat').fill('20');
  await host.locator('#maxSends').fill('5');
  await host.locator('#tab-compose').click();
  const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
  const sizes = [
    { width: 1920, height: 1080, file: 'panel-preflight-1920x1080.png' },
    { width: 1366, height: 768, file: 'panel-preflight-1366x768.png' },
    { width: 360, height: 800, file: 'panel-preflight-360x800.png' },
  ];
  for (const size of sizes) {
    await page.setViewportSize({ width: size.width, height: size.height });
    await page.waitForTimeout(200);
    const box = await page.evaluate(() => {
      const shell = document.querySelector('#discord-spammer-host .shell');
      const card = document.querySelector('#discord-spammer-host #preflightCard');
      const transport = document.querySelector('#discord-spammer-host .transport');
      const history = document.querySelector('#discord-spammer-host #historyCard');
      const r = shell.getBoundingClientRect();
      const c = card.getBoundingClientRect();
      const t = transport.getBoundingClientRect();
      const h = history.getBoundingClientRect();
      const inside = (b) => b.left >= r.left - 0.5 && b.right <= r.right + 0.5;
      return {
        left: Math.round(r.left), right: Math.round(r.right),
        scroll: shell.scrollWidth, client: shell.clientWidth,
        cardIn: inside(c), transportIn: inside(t), historyIn: inside(h),
        overlap: c.top < t.bottom - 0.5 && t.top < c.bottom - 0.5,
        historyOverlap: h.top < c.bottom - 0.5 && c.top < h.bottom - 0.5,
        detailHeight: Math.round(document.querySelector('#discord-spammer-host #preflightDetail').getBoundingClientRect().height),
        state: document.querySelector('#discord-spammer-host #preflightState').textContent,
      };
    });
    assert.ok(box.left >= 0 && box.right <= size.width, `panel fits ${size.width}x${size.height}: ${JSON.stringify(box)}`);
    assert.ok(box.cardIn, `preflight card inside panel at ${size.width}`);
    assert.ok(box.transportIn, `transport inside panel at ${size.width}`);
    assert.ok(box.historyIn, `history card inside panel at ${size.width}`);
    assert.equal(box.overlap, false, `preflight does not overlap transport at ${size.width}`);
    assert.equal(box.historyOverlap, false, `history does not overlap preflight at ${size.width}`);
    assert.ok(box.scroll <= box.client + 1, `no sideways scroll at ${size.width}: ${box.scroll} > ${box.client}`);
    assert.ok(box.detailHeight > 10, `preflight detail is readable at ${size.width}`);
    assert.equal(box.state, '3 notes', `preflight state at ${size.width}`);
    await page.screenshot({ path: path.join(outDir, size.file) });
  }
  await page.setViewportSize({ width: 1400, height: 900 });
  const body = await page.evaluate(() => document.body.innerText);
  assert.equal(body.includes(token), false, 'the page shows no token');
  assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
  await browser.close();
  console.log('round70: preflight, recent runs CSV and layout pass');
})().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});
