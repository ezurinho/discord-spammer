'use strict';

// The preview page has no Discord client. This test drives the real panel in
// Chromium: keyboard tabs, the hidden-tab hold, the cadence chart and the
// setup check. Set PLAYWRIGHT_PATH and CHROME_PATH when both live outside the
// repo. CI does not run this file; it needs a local browser.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const context = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    permissions: ['clipboard-read', 'clipboard-write'],
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  const apiCalls = [];
  page.on('request', (request) => {
    if (request.url().startsWith('https://discord.com/api/v9/')) apiCalls.push(request.url());
  });
  const preview = pathToFileURL(path.join(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(preview, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');

  const host = page.locator('#discord-spammer-host');
  assert.equal(await page.evaluate(() => Boolean(document.querySelector('#discord-spammer-host').shadowRoot)), false, 'light DOM is the default mount');
  assert.equal(await host.locator('.shell').getAttribute('data-mount'), 'light');
  assert.equal(await host.locator('#queueBoard > li').count(), 3, 'queue board shows three rows');
  assert.equal(await host.locator('#budgetQueue').innerText(), '3', 'the budget reads the queue size');
  assert.match(await host.locator('#budgetState').innerText(), /fits|over limit|hot pace/);
  const firstQueueLine = await host.locator('#queueBoard > li .queue-text').first().innerText();
  assert.equal(await host.locator('#nextUpText').innerText(), firstQueueLine, 'next up shows the first queued line');
  assert.match(await host.locator('#nextUpPass').innerText(), /line 1\/3 · pass 1/, 'next up names the line and pass');
  assert.match(await host.locator('#nextUpMeta').innerText(), /\d+ chars at the next send/);
  assert.match(await host.locator('#queueMeta').innerText(), /3 lines · 81 chars/);
  assert.equal(await host.locator('#queueRepeats').isVisible(), false, 'unique lines show no repeat warning');
  assert.equal(await host.locator('#readyToken').innerText(), 'missing');
  assert.equal(await host.locator('#readyChannel').innerText(), 'missing');
  assert.equal(await host.locator('#readyQueue').innerText(), '3 lines');
  // Simple mode (the default) hides the readiness nav, so switch to Advanced
  // (where the three ready-step buttons live) before clicking step 03.
  await host.locator('#uiModeToggle').click();
  await host.locator('[data-goto="messages"]').click();
  assert.equal(await page.evaluate(() => document.activeElement.id), 'messages');
  const queueError = () => host.locator('#queueError');
  await host.locator('#messages').fill('x'.repeat(2001));
  assert.equal(await queueError().isVisible(), true, 'queue error is visible');
  assert.match(await queueError().innerText(), /longer than 2000/);
  assert.equal(await host.locator('#messages').getAttribute('aria-invalid'), 'true');
  await host.locator('#messages').fill('alpha\nbravo\ncharlie');
  assert.equal(await queueError().isVisible(), false, 'queue error clears');
  assert.equal(await host.locator('#queueBoard > li').count(), 3);
  assert.match(await host.locator('#queueMeta').innerText(), /3 lines · 17 chars/);
  await host.locator('#messages').fill('alpha\nbravo\nalpha');
  assert.equal(await host.locator('#queueRepeats').isVisible(), true, 'a repeated line is named');
  assert.match(await host.locator('#queueRepeats').innerText(), /1 repeat · Line 3 repeats line 1/);
  await host.locator('#messages').fill('alpha\nbravo\ncharlie');
  assert.equal(await host.locator('#presetGrid .preset').count(), 36, '36 presets mounted');
  assert.match(await host.locator('.shell').getAttribute('role'), /region/);
  assert.ok(await host.locator('.preset').first().getAttribute('aria-label'));
  assert.equal(await host.locator('.preset code').first().getAttribute('aria-hidden'), 'true');
  const text = (selector) => host.locator(selector).innerText();
  const state = () => text('#state');
  const waitState = (value) => page.waitForFunction(
    (wanted) => {
      const node = document.querySelector('#discord-spammer-host');
      const root = node && node.shadowRoot ? node.shadowRoot : document;
      return root.querySelector('#state').textContent === wanted;
    },
    value,
    { timeout: 8000 },
  );

  assert.equal(await host.locator('#paceBars > i').count(), 12, 'twelve pace buckets');
  assert.match(await text('#paceLabel'), /No sends/);
  assert.match(await text('#pacePlan'), /plan peak 3\/min/);
  assert.equal(await host.locator('#runwayTrack > i').count(), 3, 'three runway ticks');
  assert.match(await text('#runwayLabel'), /3 sends · ~/);
  assert.match(await text('#runwayDetail'), /3s legit delay/);
  assert.equal(await host.locator('#holdHidden').count(), 0, 'the old hold switch is gone');

  // The fields must work when a document handler cancels every key that looks
  // like it came from the panel host. Discord does this in the real page.
  await page.evaluate(() => {
    window.__dsPanelKeys = 0;
    window.__dsPanelBlocked = 0;
    const block = (event) => {
      const field = event.composedPath ? event.composedPath()[0] : null;
      if (!field || !['apiChannel', 'apiToken', 'messages'].includes(field.id)) return;
      window.__dsPanelKeys += 1;
      window.__dsPanelBlocked += 1;
      event.preventDefault();
    };
    for (const type of ['keydown', 'keypress', 'keyup', 'paste', 'cut', 'input']) {
      document.addEventListener(type, block, true);
    }
  });
  const activeId = () => page.evaluate(() => {
    const node = document.querySelector('#discord-spammer-host');
    if (node && node.shadowRoot && node.shadowRoot.activeElement) return node.shadowRoot.activeElement.id;
    return document.activeElement ? document.activeElement.id : '';
  });
  await host.locator('#messages').click();
  assert.equal(await activeId(), 'messages', 'click focuses the message box');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  assert.equal(await host.locator('#messages').inputValue(), '', 'the preview text clears');
  await page.keyboard.type('hola');
  assert.equal(await host.locator('#messages').inputValue(), 'hola', 'typing reaches the message box');
  await page.keyboard.press('Backspace');
  assert.equal(await host.locator('#messages').inputValue(), 'hol', 'Backspace deletes one letter');
  await page.keyboard.press('Control+A');
  assert.deepEqual(
    await host.locator('#messages').evaluate((el) => [el.selectionStart, el.selectionEnd]),
    [0, 3],
    'Ctrl+A selects all',
  );
  await page.keyboard.press('Backspace');
  assert.equal(await host.locator('#messages').inputValue(), '', 'Ctrl+A then Backspace clears');
  await page.evaluate(() => navigator.clipboard.writeText('copy me'));
  await page.keyboard.press('Control+V');
  assert.equal(await host.locator('#messages').inputValue(), 'copy me', 'real Ctrl+V pastes');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+C');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'copy me', 'Ctrl+C copies the selection');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+X');
  assert.equal(await host.locator('#messages').inputValue(), '', 'Ctrl+X cuts the selection');
  assert.equal(await page.evaluate(() => navigator.clipboard.readText()), 'copy me', 'Ctrl+X writes the clipboard');
  await page.evaluate(() => navigator.clipboard.writeText('one\r\ntwo\nthree'));
  await page.keyboard.press('Control+V');
  assert.equal(await host.locator('#messages').inputValue(), 'one\ntwo\nthree', 'real paste keeps line breaks');
  await host.locator('#apiChannel').click();
  await page.keyboard.type('hola');
  assert.equal(await host.locator('#apiChannel').inputValue(), 'hola', 'typing reaches the channel field');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.evaluate(() => navigator.clipboard.writeText(' 123 456 789 '));
  await page.keyboard.press('Control+V');
  assert.equal(await host.locator('#apiChannel').inputValue(), '123456789', 'pasted channel ID keeps digits only');
  await host.locator('#apiChannel').focus();
  await page.keyboard.press('Tab');
  assert.equal(await activeId(), 'apiExtra', 'Tab moves to the extra channels field');
  await page.keyboard.press('Tab');
  assert.equal(await activeId(), 'apiToken', 'Tab moves to the token field');
  await host.locator('#apiChannel').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Control+C');
  assert.equal(await page.evaluate(() => window.__dsPanelBlocked), 0, 'Discord never sees a panel key');
  await host.locator('[data-act="useChannel"]').click();
  assert.equal(await host.locator('#apiChannel').inputValue(), '222', 'Use open channel fills the open channel ID');

  await host.locator('#tab-compose').focus();
  await page.keyboard.press('ArrowRight');
  assert.equal(await activeId(), 'tab-timing');
  assert.equal(await host.locator('#pane-timing').isVisible(), true);
  assert.equal(await host.locator('#tab-compose').getAttribute('tabindex'), '-1');
  await page.keyboard.press('End');
  assert.equal(await activeId(), 'tab-check');
  await page.keyboard.press('Home');
  assert.equal(await activeId(), 'tab-compose');

  await host.locator('#messages').fill('hold one\nhold two');
  await host.locator('#maxSends').fill('2');
  await host.locator('#tab-timing').click();
  await host.locator('#legitDelay').fill('1');
  await host.locator('#typeMin').fill('120');
  await host.locator('#typeMax').fill('120');
  await host.locator('#typing').evaluate((el) => {
    el.checked = false;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await host.locator('#tab-compose').click();
  await host.locator('[data-act="start"]').click();
  assert.equal(await state(), 'STANDBY');
  assert.match(await text('#notice'), /token|Channel ID/i);
  await host.locator('#apiChannel').fill('123456789012345678');
  await host.locator('#apiToken').fill('test-token.payload.signature');
  assert.equal(await host.locator('#apiToken').getAttribute('type'), 'password');
  await host.locator('[data-act="start"]').click();
  await waitState('RUNNING');
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.waitForTimeout(2600);
  assert.notEqual(await state(), 'PAUSED', 'a hidden tab does not pause the run');
  const clock = await page.evaluate(() => window.__dsClock);
  assert.equal(clock.mode, 'worker', 'the run uses the worker clock');
  assert.ok(clock.ticks > 1, 'the worker sent more than one tick');
  await waitState('DONE');
  assert.equal(await text('#sent'), '2');
  assert.equal(await host.locator('#receiptCard').isVisible(), true, 'the run receipt is visible after a run');
  assert.match(await text('#receiptSummary'), /2 sent · 0 failed/);
  assert.equal(await host.locator('#receiptSent').innerText(), '2');
  assert.match(await text('#receiptNote'), /never includes the token/);
  await host.locator('[data-act="copyReceipt"]').click();
  await page.waitForTimeout(100);
  assert.match(await page.evaluate(() => navigator.clipboard.readText()), /Discord Spammer run receipt/);
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  assert.match(await text('#cadenceAvg'), /gaps|Avg/);
  assert.match(await text('#cadencePeak'), /peak/);
  assert.match(await text('#paceLabel'), /2 in the last 60s/);
  assert.match(await text('#pacePlan'), /plan peak 2\/min/);
  assert.match(await text('#paceData'), /Soft cap 20/);

  // Rematch: the receipt starts the same queue again and hides itself.
  await host.locator('[data-act="runAgain"]').click();
  await waitState('RUNNING');
  assert.equal(await host.locator('#receiptCard').isVisible(), false, 'run again hides the receipt');
  await host.locator('[data-act="stop"]').click();
  await waitState('STOPPED');

  // A pause during the gap wait must hold the loop, not end it: Resume has to
  // finish the run instead of leaving the panel on a dead `running` state.
  await host.locator('[data-act="start"]').click();
  await waitState('RUNNING');
  await host.locator('[data-act="pause"]').click();
  await waitState('PAUSED');
  await page.waitForTimeout(4200);
  assert.equal(await state(), 'PAUSED', 'the run waits while paused');
  await host.locator('[data-act="pause"]').click();
  await waitState('DONE');
  assert.equal(await text('#sent'), '2', 'resume finishes the same run');
  assert.ok((await page.locator('#composer').innerText()).trim() === '', 'composer empty');
  assert.equal(apiCalls.length, 0, 'dry run made no API call');
  assert.ok(!(await text('#log')).includes('test-token.payload.signature'), 'token is not in the log');
  assert.match(await text('#tokenState'), /Manual token saved/);
  await host.locator('[data-act="showToken"]').click();
  assert.equal(await host.locator('#apiToken').getAttribute('type'), 'text');
  await host.locator('[data-act="showToken"]').click();
  assert.equal(await host.locator('#apiToken').getAttribute('type'), 'password');

  await host.locator('#tab-check').click();
  await page.waitForTimeout(800);
  assert.equal(await host.locator('#doctorList > li').count(), 17);
  assert.match(await host.locator('#doctorList').innerText(), /Next up[\s\S]*(chars · line|no next message)/);
  assert.match(await host.locator('#doctorList').innerText(), /Queue repeats[\s\S]*(no repeats|repeat)/);
  assert.match(await host.locator('#doctorList').innerText(), /Queue budget[\s\S]*queued/);
  assert.ok((await text('#doctorSummary')).includes('checked'));
  assert.ok((await text('#doctorNext')).length > 0);
  assert.match(await host.locator('#doctorList').innerText(), /Panel mount[\s\S]*light DOM/);
  assert.match(await host.locator('#doctorList').innerText(), /Last run[\s\S]*2 sent · 0 failed/);

  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host');
  await page.waitForTimeout(200);
  assert.equal(await host.locator('#apiChannel').inputValue(), '123456789012345678');
  assert.equal(await host.locator('#apiToken').inputValue(), 'test-token.payload.signature');
  assert.equal(await host.locator('#apiToken').getAttribute('type'), 'password');

  await host.locator('[data-pace="rage"]').click();
  assert.equal(await host.locator('#maxSends').getAttribute('max'), '2000');
  assert.match(await text('#modeHint'), /no delay/);
  await host.locator('[data-pace="legit"]').click();
  assert.equal(await host.locator('#maxSends').getAttribute('max'), '200');

  await host.locator('#tab-compose').click();
  await host.locator('#repeat').fill('0');
  await host.locator('#maxSends').fill('1');
  await host.locator('#messages').fill('repeat forever');
  await host.locator('[data-act="start"]').click();
  await page.waitForFunction(() => {
    const node = document.querySelector('#discord-spammer-host');
    const root = node && node.shadowRoot ? node.shadowRoot : document;
    const value = root.querySelector('#sent');
    return Boolean(value) && Number(value.textContent) >= 1;
  }, { timeout: 8000 });
  assert.equal(await state(), 'RUNNING');
  await host.locator('[data-act="stop"]').click();
  await waitState('STOPPED');

  await host.locator('#tab-compose').click();
  await host.locator('#repeat').fill('1');
  await host.locator('#maxSends').fill('5');
  await host.locator('#messages').fill('r1\nr2\nr3\nr4\nr5');
  await host.locator('[data-pace="rage"]').click();
  await host.locator('[data-act="start"]').click();
  await waitState('DONE');
  const rageRate = Number((await text('#rate')).replace(/[^0-9]/g, ''));
  assert.ok(rageRate >= 60, 'rage rate is a real number: ' + rageRate);
  assert.match(await host.locator('#rate').getAttribute('title'), /60s sliding window/);
  await host.locator('[data-pace="legit"]').click();

  await host.locator('#tab-presets').click();
  assert.equal(await host.locator('[data-preset]').count(), 36);
  assert.match(await text('#presetCount'), /36 pieces/);
  await host.locator('#presetSearch').fill('star');
  const starCount = await host.locator('[data-preset]').count();
  assert.ok(starCount > 0 && starCount < 36, 'search narrows the list');
  assert.match(await text('#presetCount'), /of 36/);
  await host.locator('#presetSearch').fill('zzzz');
  assert.equal(await host.locator('[data-preset]').count(), 0);
  assert.equal(await host.locator('#presetEmpty').isVisible(), true);
  await host.locator('#presetSearch').fill('');
  assert.equal(await host.locator('[data-preset]').count(), 36);
  const clipped = await host.locator('.preset code, .preset pre').evaluateAll((nodes) => nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).length);
  assert.equal(clipped, 0, 'no preset art is clipped on desktop');
  await host.locator('[data-preset="text-ezur"]').click();
  assert.match(await host.locator('#messages').inputValue(), /```[\s\S]*████/);
  await host.locator('#tab-compose').click();
  await host.locator('[data-act="clearApi"]').click();
  assert.equal(await host.locator('#apiChannel').inputValue(), '');
  assert.equal(await host.locator('#apiToken').inputValue(), '');
  assert.match(await text('#apiName'), /Add a channel ID/);
  assert.match(await text('#log'), /cleared/);

  await page.setViewportSize({ width: 360, height: 800 });
  await page.waitForTimeout(200);
  await host.locator('#tab-compose').click();
  await page.evaluate(() => {
    const node = document.querySelector('#discord-spammer-host');
    const root = node && node.shadowRoot ? node.shadowRoot : node;
    root.querySelector('.shell').scrollTop = 0;
  });
  await page.screenshot({ path: path.join(__dirname, '..', 'docs', 'panel-360x800.png') });
  await host.locator('#tab-presets').click();
  await host.locator('#presetSearch').fill('star');
  const mobileClipped = await host.locator('.preset code, .preset pre').evaluateAll((nodes) => nodes.filter((node) => node.scrollWidth > node.clientWidth + 1).length);
  assert.equal(mobileClipped, 0, 'no preset art is clipped on mobile');
  const shortTargets = await host.locator('button, .update-bar a').evaluateAll((nodes) => nodes.filter((node) => node.getClientRects().length && node.getBoundingClientRect().height < 24).length);
  assert.equal(shortTargets, 0, 'visible targets are at least 24px tall');
  const layout = await page.evaluate(() => {
    const node = document.querySelector('#discord-spammer-host');
    const root = node && node.shadowRoot ? node.shadowRoot : node;
    const shell = root.querySelector('.shell');
    const panel = shell.getBoundingClientRect();
    const rects = [...shell.querySelector('.content').children]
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
    return {
      left: panel.left,
      right: panel.right,
      scroll: document.documentElement.scrollWidth,
      overlap,
      overflow: rects.filter((r) => r.right > panel.right + 1 || r.left < panel.left - 1).length,
    };
  });
  assert.ok(layout.left >= -0.5 && layout.right <= 360.5, 'the panel fits inside 360: ' + layout.left + '..' + layout.right);
  assert.ok(layout.scroll <= 360, 'no sideways scroll at 360: ' + layout.scroll);
  assert.equal(layout.overlap, 0, 'no section overlap at 360');
  assert.equal(layout.overflow, 0, 'no section leaves the panel at 360');
  const box = await host.boundingBox();
  assert.ok(box.y >= 0 && box.y + box.height <= 800, 'fits 360x800');
  // Shadow DOM is optional. The main mount is the normal container above.
  assert.equal(await page.evaluate(() => Boolean(document.querySelector('#discord-spammer-host').shadowRoot)), false, 'the main mount stays light');
  await host.locator('#tab-check').click();
  await page.waitForTimeout(200);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load' }).catch(() => {}),
    page.evaluate(() => {
      document.querySelector('#discord-spammer-host [data-act="mount"]').click();
    }),
  ]);
  await page.waitForSelector('#discord-spammer-host');
  assert.equal(await page.evaluate(() => Boolean(document.querySelector('#discord-spammer-host').shadowRoot)), true, 'shadow mount is available as an option');
  assert.equal(await host.locator('.shell').getAttribute('data-mount'), 'shadow');
  assert.match(await host.locator('#mountNote').innerText(), /Shadow DOM is optional/);
  await host.locator('#tab-check').click();
  await page.waitForTimeout(300);
  assert.match(await host.locator('#doctorList').innerText(), /Panel mount[\s\S]*shadow DOM/);
  await Promise.all([
    page.waitForNavigation({ waitUntil: 'load' }).catch(() => {}),
    page.evaluate(() => {
      document.querySelector('#discord-spammer-host').shadowRoot.querySelector('[data-act="mount"]').click();
    }),
  ]);
  await page.waitForSelector('#discord-spammer-host');
  assert.equal(await page.evaluate(() => Boolean(document.querySelector('#discord-spammer-host').shadowRoot)), false, 'the panel returns to light DOM');
  assert.equal(await host.locator('.shell').getAttribute('data-mount'), 'light');
  assert.match(await host.locator('#mountNote').innerText(), /main mount/);
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('browser: keyboard, paste, queue board, readiness, light DOM main mount, optional shadow, use open channel, runway, tabs, mode, rate, repeat 0, preset search, run receipt, token and setup check pass');
})().catch((error) => { console.error(error); process.exit(1); });
