'use strict';

// Round 96, real check in headless Chromium (preview.html, nothing leaves the
// machine): the recent-runs card has an `export json` button that downloads
// discord-spammer-runs.json with the saved rows newest first, and the history
// head with four controls still fits at 1920, 1440 and 390 px with no
// sideways scroll. Renders go to docs/renders/panel-round96-*.png.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

(async () => {
  const browser = await chromium.launch({ headless: true, executablePath: process.env.CHROME_PATH || undefined, args: ['--no-sandbox'] });
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/Failed to load resource|status of 404/.test(m.text())) errors.push(m.text());
    });
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
    const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host = page.locator('#discord-spammer-host');
    const text = (selector) => host.locator(selector).innerText();

    const seeded = [
      { at: Date.UTC(2026, 11, 16, 7, 30, 0), sent: 3, failed: 0, outcome: 'done', dryRun: true },
      { at: Date.UTC(2026, 11, 16, 6, 0, 0), sent: 0, failed: 1, outcome: 'error', dryRun: false },
    ];
    await page.evaluate((rows) => localStorage.setItem('ds.history.v1', JSON.stringify(rows)), seeded);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host #historyCard:not([hidden])');
    assert.equal(await text('#historyCount'), '2 kept');
    assert.equal(await host.locator('[data-act="exportHistoryJson"]').innerText(), 'export json');

    const [download] = await Promise.all([
      page.waitForEvent('download'),
      host.locator('[data-act="exportHistoryJson"]').click(),
    ]);
    assert.equal(download.suggestedFilename(), 'discord-spammer-runs.json');
    const file = await download.path();
    const raw = fs.readFileSync(file, 'utf8');
    assert.ok(raw.endsWith('}\n]\n'), 'pretty printed with a trailing newline');
    const rows = JSON.parse(raw);
    assert.equal(rows.length, 2);
    assert.match(rows[0].finished_at, /^2026-12-16T/);
    assert.equal(rows[0].outcome, 'done');
    assert.equal(rows[0].sent, 3);
    assert.equal(rows[0].failed, 0);
    assert.equal(rows[0].mode, 'dry run');
    assert.equal(rows[1].outcome, 'error');
    assert.equal(rows[1].mode, 'live');
    assert.deepEqual(Object.keys(rows[0]), ['finished_at', 'outcome', 'sent', 'failed', 'mode']);
    await page.waitForFunction(() => (document.querySelector('#discord-spammer-host #notice')?.textContent || '').includes('Run history exported as discord-spammer-runs.json.'));
    assert.match(await text('#log'), /Run history exported as discord-spammer-runs\.json · 2 runs\./);

    // The history head (4 controls) stays inside the card at every width.
    const shots = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(shots, { recursive: true });
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(150);
      const over = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
      assert.equal(over, false, 'sideways scroll at ' + w);
      const fit = await page.evaluate(() => {
        const card = document.querySelector('#discord-spammer-host #historyCard').getBoundingClientRect();
        const head = document.querySelector('#discord-spammer-host #historyCard .history-head').getBoundingClientRect();
        return { cardRight: Math.round(card.right), headRight: Math.round(head.right), headLeft: Math.round(head.left), cardLeft: Math.round(card.left) };
      });
      assert.ok(fit.headRight <= fit.cardRight + 1, 'history head inside the card at ' + w + ': ' + JSON.stringify(fit));
      assert.ok(fit.headLeft >= fit.cardLeft - 1, 'history head not past the left edge at ' + w + ': ' + JSON.stringify(fit));
      await host.screenshot({ path: path.join(shots, 'panel-round96-' + w + 'x' + h + '.png') });
    }
    // Empty history: notice, not an empty file.
    await host.locator('[data-act="clearHistory"]').click();
    await page.waitForFunction(() => /Run history cleared/.test(document.querySelector('#discord-spammer-host #notice')?.textContent || ''));
    await host.locator('[data-act="exportHistoryJson"]').dispatchEvent('click');
    await page.waitForFunction(() => /No runs to export yet/.test(document.querySelector('#discord-spammer-host #notice')?.textContent || ''));
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
    console.log('round96 history json: 2 rows, "discord-spammer-runs.json", fits 1920/1440/390');
    await context.close();
  } finally {
    await browser.close();
  }
  console.log('round96 check ok');
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
