'use strict';

// Round 101, real check in headless Chromium (preview.html, mock Discord):
// queue reorder arrows swap adjacent rows, keep fenced blocks whole, move
// focus with the row and log the move; the Rage fineprint matches the code;
// renders go to docs/renders/panel-round101-*.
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
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
    const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host = page.locator('#discord-spammer-host');
    const rows = host.locator('#queueBoard > li');
    const texts = () => host.locator('#queueBoard > li .queue-text').allInnerTexts();
    const active = () => page.evaluate(() => {
      const el = document.activeElement;
      if (!el) return '';
      if (el.dataset && el.dataset.move != null) return 'move:' + el.dataset.move + ':' + el.dataset.step;
      if (el.dataset && el.dataset.remove != null) return 'remove:' + el.dataset.remove;
      return el.id || el.tagName.toLowerCase();
    });

    // 1) Arrows exist only where a move is possible.
    await host.locator('#messages').fill('alpha\nbravo\ncharlie');
    assert.equal(await rows.count(), 3, 'three rows in the board');
    assert.equal(await rows.nth(0).locator('.queue-move').count(), 1, 'first row has one arrow');
    assert.equal(await rows.nth(0).locator('.queue-move').innerText(), '↓', 'first row arrow points down');
    assert.equal(await rows.nth(1).locator('.queue-move').count(), 2, 'middle row has both arrows');
    assert.deepEqual(await rows.nth(1).locator('.queue-move').allInnerTexts(), ['↑', '↓']);
    assert.equal(await rows.nth(2).locator('.queue-move').count(), 1, 'last row has one arrow');
    assert.equal(await rows.nth(2).locator('.queue-move').innerText(), '↑', 'last row arrow points up');
    assert.equal(await rows.nth(0).locator('.queue-del').count(), 1, 'the remove button is still there');

    // 2) A click moves the row down, logs it and keeps focus on the moved row.
    await rows.nth(0).locator('.queue-move').click();
    assert.equal(await host.locator('#messages').inputValue(), 'bravo\nalpha\ncharlie', 'composer rebuilt in the new order');
    assert.deepEqual(await texts(), ['bravo', 'alpha', 'charlie'], 'board paints the new order');
    assert.equal(await host.locator('#notice').innerText(), 'Line 2 moved down.');
    assert.equal(await host.locator('#nextUpText').innerText(), 'bravo', 'next up follows the new order');
    assert.equal(await active(), 'move:1:1', 'focus stays on the moved row down arrow');

    // 3) Enter on the focused arrow moves the same line again.
    await page.keyboard.press('Enter');
    assert.equal(await host.locator('#messages').inputValue(), 'bravo\ncharlie\nalpha', 'keyboard move lands at the end');
    assert.deepEqual(await texts(), ['bravo', 'charlie', 'alpha']);
    assert.equal(await host.locator('#notice').innerText(), 'Line 3 moved down.');
    assert.equal(await active(), 'move:2:-1', 'at the end, focus falls back to the moved row up arrow');
    await page.keyboard.press('Enter');
    assert.equal(await host.locator('#messages').inputValue(), 'bravo\nalpha\ncharlie', 'keyboard up arrow restores the middle row');
    assert.equal(await host.locator('#notice').innerText(), 'Line 2 moved up.');

    // 4) A fenced code block moves as one row.
    await host.locator('#messages').fill('one\n```\nblock a\nblock b\n```\ntwo');
    assert.equal(await rows.count(), 3, 'fenced block counts as one row');
    await rows.nth(0).locator('.queue-move').click();
    assert.equal(await host.locator('#messages').inputValue(), '```\nblock a\nblock b\n```\none\ntwo', 'fenced block stays whole');
    assert.match(await rows.nth(0).locator('.queue-text').innerText(), /^``` \/ block a \/ block b \/ ```$/);
    assert.equal(await host.locator('#notice').innerText(), 'Line 2 moved down.');

    // 5) The TIMING fineprint matches the real Rage limits.
    await host.locator('#tab-timing').click();
    const fine = await host.locator('#pane-timing .fineprint').innerText();
    assert.match(fine, /Rage sends back to back with no gap, no repeat guard, no rate-limit wait, no failed-send stop and no run cap; Stop always ends it\./);
    assert.doesNotMatch(fine, /still stops on a 429|after 3 failures/);

    // 6) Renders and layout at 1920, 1440 and 390.
    await host.locator('#tab-compose').click();
    await host.locator('#messages').fill('first line\nsecond line\nthird line');
    assert.equal(await host.locator('#queueBoard > li .queue-move').count(), 4, 'two middle arrows plus one at each edge');
    const shots = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(shots, { recursive: true });
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(180);
      const layout = await page.evaluate(() => {
        const over = document.documentElement.scrollWidth > document.documentElement.clientWidth + 1;
        const panel = document.querySelector('#discord-spammer-host .shell').getBoundingClientRect();
        const board = document.querySelector('#discord-spammer-host #queueBoard').getBoundingClientRect();
        const rows = Array.from(document.querySelectorAll('#discord-spammer-host #queueBoard > li'));
        const buttons = Array.from(document.querySelectorAll('#discord-spammer-host #queueBoard .queue-move, #discord-spammer-host #queueBoard .queue-del'));
        return {
          over,
          boardIn: board.left >= panel.left - 1 && board.right <= panel.right + 1,
          rowsIn: rows.every((row) => { const r = row.getBoundingClientRect(); return r.left >= board.left - 1 && r.right <= board.right + 1; }),
          buttonsIn: buttons.every((b) => {
            const r = b.getBoundingClientRect();
            const row = b.closest('li').getBoundingClientRect();
            return r.width >= 12 && r.height >= 18 && r.left >= row.left - 1 && r.right <= row.right + 1;
          }),
          moves: buttons.filter((b) => b.classList.contains('queue-move')).length,
          noWrap: rows.every((row) => row.getBoundingClientRect().height <= 34),
        };
      });
      assert.equal(layout.over, false, 'no sideways scroll at ' + w);
      assert.equal(layout.boardIn, true, 'board inside the panel at ' + w);
      assert.equal(layout.rowsIn, true, 'rows inside the board at ' + w);
      assert.equal(layout.buttonsIn, true, 'arrows and × fit their row at ' + w);
      assert.equal(layout.moves, 4, 'four reorder arrows rendered at ' + w);
      assert.equal(layout.noWrap, true, 'rows stay one line tall at ' + w);
      await page.evaluate(() => {
        const board = document.querySelector('#discord-spammer-host #queueBoard');
        if (board && board.scrollIntoView) board.scrollIntoView({ block: 'center' });
      });
      await page.waitForTimeout(120);
      await host.screenshot({ path: path.join(shots, 'panel-round101-' + w + 'x' + h + '.png') });
    }

    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
    console.log('round101 queue reorder: arrows only at valid edges, click and keyboard moves, fenced block whole, focus follows, Rage fineprint fixed, fits 1920/1440/390');
    await context.close();
  } finally {
    await browser.close();
  }
  console.log('round101 check ok');
})().catch((e) => { console.error(e && e.stack ? e.stack : e); process.exit(1); });
