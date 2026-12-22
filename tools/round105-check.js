'use strict';

// Round 105, real check in headless Chromium (preview.html, mock Discord):
// find and replace in the queue, the undo button, the Discord look preview,
// and renders at 1920, 1440 and 390 px. No real network: GitHub routes 404.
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
  const errors = [];
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error' && !/status of (403|404|429)|Failed to load resource/.test(message.text())) errors.push(message.text());
    });
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
    const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host = page.locator('#discord-spammer-host');
    const shell = host.locator('.shell');
    const text = (selector) => host.locator(selector).innerText();
    const messages = () => host.locator('#messages').inputValue();
    const queue = 'Hello ana\nhello bob\n```\nhello code\n```';

    // 1) Find and replace: open the row, count hits, replace all, undo.
    await host.locator('#messages').fill(queue);
    await host.locator('[data-act="toggleReplace"]').click();
    assert.equal(await host.locator('#replaceBox').isVisible(), true, 'the replace row opens');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'replaceFind', 'the find field gets focus');
    assert.equal(await text('#replaceHint'), 'type to find');
    assert.equal(await host.locator('[data-act="replaceAll"]').isDisabled(), true, 'replace all is off with no text');
    await host.locator('#replaceFind').fill('hello');
    assert.equal(await text('#replaceHint'), '3 hits in 3 lines');
    assert.equal(await host.locator('[data-act="replaceAll"]').isDisabled(), false);
    await host.locator('#replaceWith').fill('hi');
    await host.locator('[data-act="replaceAll"]').click();
    assert.equal(await messages(), 'hi ana\nhi bob\n```\nhi code\n```');
    assert.equal(await text('#notice'), 'Replaced 3 in 3 lines.');
    assert.equal(await host.locator('[data-act="undoQueue"]').isVisible(), true, 'undo shows after a replace');
    assert.equal(await host.locator('[data-act="undoQueue"]').getAttribute('title'), 'Undo replace all');
    await host.locator('[data-act="undoQueue"]').click();
    assert.equal(await messages(), queue, 'undo puts the queue back');
    assert.equal(await text('#notice'), 'Undid replace all.');
    assert.equal(await host.locator('[data-act="undoQueue"]').isVisible(), false, 'undo hides when the list is empty');

    // 2) Match case: only the exact case changes. Enter runs replace all.
    await host.locator('#replaceFind').fill('hello');
    await host.locator('[data-act="replaceCase"]').click();
    assert.equal(await host.locator('[data-act="replaceCase"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await text('#replaceHint'), '2 hits in 2 lines');
    await host.locator('#replaceWith').fill('hey');
    await host.locator('#replaceFind').press('Enter');
    assert.equal(await messages(), 'Hello ana\nhey bob\n```\nhey code\n```');
    assert.equal(await text('#notice'), 'Replaced 2 in 2 lines.');
    await host.locator('[data-act="undoQueue"]').click();
    assert.equal(await messages(), queue);
    await host.locator('[data-act="replaceCase"]').click();
    assert.equal(await host.locator('[data-act="replaceCase"]').getAttribute('aria-pressed'), 'false');

    // 3) Undo for clear, remove and move; typing clears the undo list.
    await host.locator('[data-act="clearQueue"]').click();
    assert.equal(await messages(), '');
    assert.equal(await text('#notice'), 'Queue cleared.');
    await host.locator('[data-act="undoQueue"]').click();
    assert.equal(await messages(), queue);
    assert.equal(await text('#notice'), 'Undid clear queue.');
    await host.locator('#queueBoard > li').nth(1).locator('.queue-del').click();
    assert.equal(await messages(), 'Hello ana\n```\nhello code\n```');
    await host.locator('[data-act="undoQueue"]').click();
    assert.equal(await messages(), queue);
    await host.locator('#queueBoard > li').nth(0).locator('.queue-move').first().click();
    assert.equal(await messages(), 'hello bob\nHello ana\n```\nhello code\n```');
    await host.locator('[data-act="undoQueue"]').click();
    assert.equal(await messages(), queue);
    await host.locator('[data-act="clearQueue"]').click();
    await host.locator('#messages').fill('typed after clear');
    assert.equal(await host.locator('[data-act="undoQueue"]').isVisible(), false, 'typing clears the undo list');
    await host.locator('#messages').fill(queue);

    // 4) Escape closes the replace row and returns focus to its button.
    await host.locator('#replaceFind').press('Escape');
    assert.equal(await host.locator('#replaceBox').isVisible(), false);
    assert.equal(await host.locator('[data-act="toggleReplace"]').getAttribute('aria-expanded'), 'false');
    assert.equal(await page.evaluate(() => document.activeElement.getAttribute('data-act')), 'toggleReplace');

    // 5) Discord look: bold, italic, underline, strike, spoiler, code, quote,
    // heading, subtext, list and a masked link.
    await host.locator('#messages').fill([
      '**bold** *it* __under__ ~~gone~~ ||secret|| `code`',
      '```js',
      'const x = 1;',
      '```',
      '> quote line',
      '# Big head',
      '-# small note',
      '- list item',
      '[site](https://example.com)',
    ].join('\n'));
    await host.locator('[data-act="formatPreview"]').click();
    assert.equal(await host.locator('[data-act="formatPreview"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await host.locator('#previewList .md-b').first().innerText(), 'bold');
    assert.equal(await host.locator('#previewList .md-i').first().innerText(), 'it');
    assert.equal(await host.locator('#previewList .md-u').first().innerText(), 'under');
    assert.equal(await host.locator('#previewList .md-s').first().innerText(), 'gone');
    assert.equal(await host.locator('#previewList .md-sp').first().innerText(), 'secret');
    assert.equal(await host.locator('#previewList .md-code').first().innerText(), 'code');
    assert.equal(await host.locator('#previewList .md-pre').first().innerText(), 'const x = 1;');
    assert.equal(await host.locator('#previewList .md-quote').first().innerText(), 'quote line');
    assert.equal(await host.locator('#previewList .md-head').first().innerText(), 'Big head');
    assert.equal(await host.locator('#previewList .md-sub').first().innerText(), 'small note');
    assert.match(await host.locator('#previewList .md-item').first().innerText(), /list item/);
    assert.equal(await host.locator('#previewList .md-link').first().innerText(), 'site');
    assert.equal(await host.locator('#previewList .md-link').first().getAttribute('title'), 'https://example.com');
    const boldWeight = await host.locator('#previewList .md-b').first().evaluate((el) => getComputedStyle(el).fontWeight);
    assert.ok(Number(boldWeight) >= 700, 'bold text is bold: ' + boldWeight);
    const spoilerColor = await host.locator('#previewList .md-sp').first().evaluate((el) => getComputedStyle(el).color);
    assert.equal(spoilerColor, 'rgba(0, 0, 0, 0)', 'the spoiler text is hidden until hover');

    // 6) The look is saved and comes back after a reload.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('[data-act="formatPreview"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await host.locator('#previewList .md-b').first().innerText(), 'bold');

    // 7) Renders with the replace row open and the Discord look on.
    await host.locator('#messages').fill([
      '**gm chat** the panel is *awake*',
      '```js',
      'const queue = ["hi", "hello"];',
      '```',
      '> dry run keeps this safe',
      '-# made by ezur',
      '||secret|| and `code` and [docs](https://example.com)',
    ].join('\n'));
    await host.locator('[data-act="toggleReplace"]').click();
    await host.locator('#replaceFind').fill('chat');
    await host.locator('#replaceWith').fill('general');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round105-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round105-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round105-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #previewBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const replace = document.querySelector('#discord-spammer-host #replaceBox');
        const preview = document.querySelector('#discord-spammer-host #previewBox');
        const s = shellNode.getBoundingClientRect();
        const r = replace.getBoundingClientRect();
        const p = preview.getBoundingClientRect();
        return {
          replaceInside: r.left >= s.left - 1 && r.right <= s.right + 1,
          previewInside: p.left >= s.left - 1 && p.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.replaceInside, true, size.file + ': the replace row fits inside the shell');
      assert.equal(fit.previewInside, true, size.file + ': the preview fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }

    if (errors.length) throw new Error('page errors: ' + errors.join(' | '));
    console.log('round105 ok · replace, undo and discord look');
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round105:', error.message); process.exit(1); });
