'use strict';

// Round 103, real check in headless Chromium (preview.html, mock Discord):
// the header progress line, the plan details fold, the setup hint that shows
// while the token or channel is missing, the sticky notice, the grouped
// timing tab with dark time inputs, the clear queue button, the log and check
// tab badges, and the status card border per run state. Renders go to
// docs/renders/panel-ui-*.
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
    page.on('console', (message) => { if (message.type() === 'error' && !/status of (403|404|429)|Failed to load resource/.test(message.text())) errors.push(message.text()); });
    await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
    await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
    const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
    await page.goto(url, { waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host = page.locator('#discord-spammer-host');
    const shell = host.locator('.shell');
    const text = (selector) => host.locator(selector).innerText();
    const state = () => text('#state');
    const waitState = (want, timeout) => page.waitForFunction((wanted) => {
      const node = document.querySelector('#discord-spammer-host');
      const root = node && node.shadowRoot ? node.shadowRoot : document;
      const el = root.querySelector('#state');
      return el && el.textContent === wanted;
    }, want, { timeout: timeout || 12000 });

    // 1) Simple mode: plan details folded, setup hint names what is missing.
    assert.equal(await shell.getAttribute('data-ui-mode'), 'simple');
    assert.equal(await host.locator('#planMore').evaluate((el) => el.open), false, 'plan details start folded in Simple');
    assert.equal(await shell.getAttribute('data-ready'), 'partial');
    assert.equal(await host.locator('.readiness').isVisible(), false, 'Simple keeps the readiness strip hidden');
    assert.equal(await host.locator('#setupHint').isVisible(), true, 'the setup hint shows while token and channel are missing');
    assert.equal(await text('#setupHint'), 'setup: add a token and a channel ID in Compose');
    assert.equal(await text('#readyToken'), 'missing');
    assert.equal(await shell.getAttribute('data-state'), 'idle');
    const idleBorder = await host.locator('.status-card').evaluate((el) => getComputedStyle(el).borderColor);
    await host.locator('#setupHint').click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'apiToken', 'the setup hint jumps to the token field');

    // 2) Once setup is ready the hint folds away in Simple mode.
    await host.locator('#apiChannel').fill('123456789012345678');
    assert.equal(await text('#setupHint'), 'setup: add a token in Compose');
    await host.locator('#apiToken').fill('test-token.payload.signature');
    assert.equal(await shell.getAttribute('data-ready'), 'all');
    assert.equal(await host.locator('#setupHint').isVisible(), false, 'the hint hides when everything is ready');
    await host.locator('#messages').fill('first line\nsecond line\nthird line');
    assert.equal(await host.locator('#queueBoard > li').count(), 3);

    // 3) The notice floats above the scroll while the queue board is in view.
    await page.evaluate(() => {
      document.querySelector('#discord-spammer-host #queueBoard').scrollIntoView({ block: 'center' });
    });
    await page.waitForTimeout(150);
    await host.locator('#queueBoard > li').nth(0).locator('.queue-move').click();
    assert.equal(await text('#notice'), 'Line 2 moved down.');
    const toast = await page.evaluate(() => {
      const node = document.querySelector('#discord-spammer-host');
      const root = node && node.shadowRoot ? node.shadowRoot : document;
      const notice = root.querySelector('#notice').getBoundingClientRect();
      const panel = root.querySelector('.shell').getBoundingClientRect();
      return {
        inPanel: notice.top >= panel.top && notice.bottom <= panel.bottom + 1,
        inView: notice.top >= 0 && notice.bottom <= window.innerHeight + 1,
        scrolled: root.querySelector('.shell').scrollTop,
        position: getComputedStyle(root.querySelector('#notice')).position,
      };
    });
    assert.equal(toast.position, 'sticky', 'the notice is sticky');
    assert.equal(toast.inPanel, true, 'the notice stays inside the panel');
    assert.equal(toast.inView, true, 'the notice stays in the viewport while scrolled');
    assert.ok(toast.scrolled > 100, 'the panel is scrolled down to the queue board: ' + toast.scrolled);

    // 4) Clear queue empties the composer in one click.
    await host.locator('[data-act="clearQueue"]').click();
    assert.equal(await host.locator('#messages').inputValue(), '');
    assert.equal(await text('#notice'), 'Queue cleared.');
    assert.equal(await host.locator('#queueBoard > li').count(), 0);
    await host.locator('[data-act="clearQueue"]').click();
    assert.equal(await text('#notice'), 'Queue is already empty.');
    await host.locator('#messages').fill('first line\nsecond line\nthird line');

    // 5) Timing groups its fields and styles the native time inputs.
    await host.locator('#tab-timing').click();
    assert.equal(await host.locator('#pane-timing .group-head').count(), 5, 'five timing groups');
    // The schedule group is advanced-only, so open Advanced to measure it.
    await host.locator('#uiModeToggle').click();
    const timeField = await page.evaluate(() => {
      const node = document.querySelector('#discord-spammer-host');
      const root = node && node.shadowRoot ? node.shadowRoot : document;
      const el = root.querySelector('#startAt');
      const style = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      return {
        bg: style.backgroundColor,
        color: style.color,
        scheme: style.colorScheme,
        height: Math.round(rect.height),
        width: Math.round(rect.width),
      };
    });
    assert.notEqual(timeField.bg, 'rgba(0, 0, 0, 0)', 'the time field has a surface');
    assert.notEqual(timeField.bg, 'rgb(255, 255, 255)', 'the time field is not the white native box');
    assert.match(timeField.scheme, /dark/);
    assert.ok(timeField.height >= 30, 'the time field is tall enough: ' + timeField.height);
    assert.ok(timeField.width > 100, 'the time field spans its column');
    await host.locator('#uiModeToggle').click();

    // 6) Advanced opens the plan details and swaps the hint for the checklist.
    await host.locator('#uiModeToggle').click();
    assert.equal(await shell.getAttribute('data-ui-mode'), 'advanced');
    assert.equal(await host.locator('#planMore').evaluate((el) => el.open), true, 'plan details open in Advanced');
    assert.equal(await host.locator('.readiness').isVisible(), true, 'Advanced keeps the checklist');
    assert.equal(await host.locator('#setupHint').isVisible(), false, 'Advanced hides the compact setup hint');
    await host.locator('#uiModeToggle').click();
    assert.equal(await host.locator('#planMore').evaluate((el) => el.open), false, 'Simple folds the plan details again');

    // 7) A dry run lights the header hairline and the status card border.
    await host.locator('#legitDelay').fill('1');
    await host.locator('#tab-compose').click();
    await host.locator('#repeat').fill('1');
    await host.locator('#maxSends').fill('10');
    await page.evaluate(() => { document.querySelector('#discord-spammer-host .shell').scrollTop = 0; });
    await host.locator('[data-act="start"]').click();
    await waitState('RUNNING');
    await page.waitForFunction(() => {
      const node = document.querySelector('#discord-spammer-host');
      const root = node && node.shadowRoot ? node.shadowRoot : document;
      const el = root.querySelector('#sent');
      return el && Number(el.textContent) >= 1;
    }, null, { timeout: 8000 });
    await page.waitForTimeout(350);
    const running = await page.evaluate(() => {
      const node = document.querySelector('#discord-spammer-host');
      const root = node && node.shadowRoot ? node.shadowRoot : document;
      const shellEl = root.querySelector('.shell');
      const bar = root.querySelector('#barProgress');
      const card = root.querySelector('.status-card');
      const matrix = new DOMMatrixReadOnly(getComputedStyle(bar).transform);
      return {
        state: shellEl.dataset.state,
        scale: matrix.a,
        border: getComputedStyle(card).borderColor,
        barHeight: Math.round(bar.getBoundingClientRect().height),
      };
    });
    assert.equal(running.state, 'running');
    assert.ok(running.scale > 0, 'the header hairline follows the run progress: ' + running.scale);
    assert.ok(running.barHeight >= 2, 'the hairline is visible');
    assert.notEqual(running.border, idleBorder, 'the status card border changes while running');
    await waitState('DONE');
    assert.equal(await shell.getAttribute('data-state'), 'done');

    // 8) A stopped run writes a warn entry and the LOG tab badge counts it.
    await host.locator('#messages').fill('hold one\nhold two');
    await host.locator('[data-act="start"]').click();
    await waitState('RUNNING');
    await host.locator('[data-act="stop"]').click();
    await waitState('STOPPED');
    assert.equal(await host.locator('#logBadge').isVisible(), true, 'the log badge shows after a warn entry');
    assert.ok(Number(await text('#logBadge')) >= 1, 'the log badge counts the failed entries');

    // 9) The CHECK tab badge counts the doctor warnings.
    await host.locator('#tab-check').click();
    await page.waitForFunction(() => document.querySelectorAll('#discord-spammer-host #doctorList > li').length > 0, null, { timeout: 8000 });
    assert.equal(await host.locator('#checkBadge').isVisible(), true, 'the check badge shows after the doctor run');
    const checkCount = Number(await text('#checkBadge'));
    assert.ok(checkCount >= 1, 'the check badge counts the warnings: ' + checkCount);

    // 10) Renders at three sizes plus timing, running and paper.
    const shots = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(shots, { recursive: true });
    await host.locator('#tab-compose').click();
    await host.locator('#messages').fill('first line\nsecond line\nthird line');
    await host.locator('#repeat').fill('1');
    await page.evaluate(() => { document.querySelector('#discord-spammer-host .shell').scrollTop = 0; });
    for (const [w, h] of [[1920, 1080], [1440, 900], [390, 844], [360, 800]]) {
      await page.setViewportSize({ width: w, height: h });
      await page.waitForTimeout(200);
      const layout = await page.evaluate(() => {
        const node = document.querySelector('#discord-spammer-host');
        const root = node && node.shadowRoot ? node.shadowRoot : document;
        const shellEl = root.querySelector('.shell');
        const panel = shellEl.getBoundingClientRect();
        const rects = [...shellEl.querySelector('.content').children]
          .filter((el) => el.getClientRects().length)
          .map((el) => el.getBoundingClientRect());
        let overlap = 0;
        for (let i = 0; i < rects.length; i += 1) {
          for (let j = i + 1; j < rects.length; j += 1) {
            const dx = Math.min(rects[i].right, rects[j].right) - Math.max(rects[i].left, rects[j].left);
            const dy = Math.min(rects[i].bottom, rects[j].bottom) - Math.max(rects[i].top, rects[j].top);
            if (dx > 1 && dy > 1) overlap += 1;
          }
        }
        const rows = [...root.querySelectorAll('#queueBoard > li')].map((li) => li.getBoundingClientRect().height);
        const name = root.querySelector('.name').getBoundingClientRect();
        const actions = root.querySelector('.top-actions').getBoundingClientRect();
        return {
          left: panel.left, right: panel.right, top: panel.top, bottom: panel.bottom,
          scroll: document.documentElement.scrollWidth,
          overlap,
          maxRow: rows.length ? Math.max(...rows) : 0,
          headerOk: name.right <= actions.left + 0.5,
        };
      });
      assert.ok(layout.left >= -0.5 && layout.right <= w + 0.5, `panel fits ${w}x${h}: ${layout.left}..${layout.right}`);
      assert.ok(layout.top >= -0.5 && layout.bottom <= h + 0.5, `panel fits vertically at ${w}x${h}`);
      assert.ok(layout.scroll <= w, `no sideways scroll at ${w}: ${layout.scroll}`);
      assert.equal(layout.overlap, 0, `no section overlap at ${w}`);
      assert.ok(layout.maxRow <= 34, `queue rows stay one line tall at ${w}: ${layout.maxRow}`);
      assert.equal(layout.headerOk, true, `the header title does not hit the buttons at ${w}`);
      await page.screenshot({ path: path.join(shots, 'panel-ui-' + w + 'x' + h + '.png') });
    }
    await host.locator('#uiModeToggle').click();
    await page.waitForTimeout(150);
    const wideHeader = await page.evaluate(() => {
      const node = document.querySelector('#discord-spammer-host');
      const root = node && node.shadowRoot ? node.shadowRoot : document;
      const name = root.querySelector('.name').getBoundingClientRect();
      const actions = root.querySelector('.top-actions').getBoundingClientRect();
      return name.right <= actions.left + 0.5;
    });
    assert.equal(wideHeader, true, 'the header title does not hit the buttons in Advanced at 360');
    await host.locator('#uiModeToggle').click();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.setViewportSize({ width: 1440, height: 900 });
    await host.locator('#tab-timing').click();
    await page.evaluate(() => { document.querySelector('#discord-spammer-host .shell').scrollTop = 0; });
    await page.waitForTimeout(200);
    await host.screenshot({ path: path.join(shots, 'panel-ui-timing-1440x900.png') });
    await host.locator('.swatch[data-theme="paper"]').click();
    await page.evaluate(() => { document.querySelector('#discord-spammer-host .shell').scrollTop = 0; });
    await page.waitForTimeout(200);
    await host.screenshot({ path: path.join(shots, 'panel-ui-paper-1440x900.png') });
    await host.locator('.swatch[data-theme="night"]').click();
    await host.locator('#tab-compose').click();
    await page.evaluate(() => { document.querySelector('#discord-spammer-host .shell').scrollTop = 0; });
    await host.locator('[data-act="start"]').click();
    await waitState('RUNNING');
    await page.waitForTimeout(350);
    await page.evaluate(() => { document.querySelector('#discord-spammer-host .shell').scrollTop = 0; });
    await page.waitForTimeout(120);
    await host.screenshot({ path: path.join(shots, 'panel-ui-running-1440x900.png') });
    await host.locator('[data-act="stop"]').click();
    await waitState('STOPPED');
    assert.deepEqual(errors, [], 'no page errors: ' + errors.join(' | '));
    await browser.close();
    console.log('round103 ui pass: header hairline, plan details, setup checklist, sticky notice, grouped timing, styled time inputs, clear queue, tab badges, state card and renders pass');
  } catch (error) {
    await browser.close().catch(() => {});
    throw error;
  }
})().catch((error) => { console.error(error && error.stack ? error.stack : error); process.exit(1); });
