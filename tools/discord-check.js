'use strict';

// This test uses a real page URL at discord.com/channels/111/222. Playwright
// routes the page and the userscript, so the panel runs on the real host name
// without a Discord account. It also parses the userscript in a blank page.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const CID = '123456789012345678';
const pageHtml = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>general | Discord</title>
<style>
  html, body { height: 100%; margin: 0; background: #313338; color: #f2f3f5; font: 14px/1.4 "Segoe UI", system-ui, sans-serif; }
  #app-mount { display: grid; grid-template-columns: 240px minmax(0, 1fr); height: 100%; position: relative; z-index: 1; }
  aside { background: #2b2d31; border-right: 1px solid #1e1f22; padding: 16px; color: #b5bac1; }
  aside b { color: #949ba4; }
  main { padding: 20px; }
  button { font: inherit; }
  body > div:not(#app-mount) { font: 13px/1.4 "Segoe UI", system-ui, sans-serif; }
</style></head>
<body><div id="app-mount"><aside data-list-item-id="channels___1___222"><b>#</b> general</aside><main><h1>#general</h1><p>Fake Discord shell for the panel test.</p></main></div>
<script src="/discord-spammer.user.js"></script></body></html>`;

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

  const blank = await context.newPage();
  const blankErrors = [];
  blank.on('pageerror', (error) => blankErrors.push(error.message));
  await blank.setContent('<!doctype html><html><body><p>blank</p></body></html>');
  let parseError = null;
  try {
    await blank.addScriptTag({ content: source });
  } catch (error) {
    parseError = error;
  }
  await blank.waitForTimeout(250);
  assert.equal(parseError, null, 'the userscript parses in an empty context');
  assert.deepEqual(blankErrors.filter((text) => /SyntaxError/i.test(text)), [], 'no SyntaxError on a clean load');
  await blank.close();

  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => { if (message.type() === 'error') errors.push(message.text()); });
  let posts = 0;
  let firstPostFails = true;

  await context.route('https://discord.com/**', async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === '/channels/111/222' || url.pathname === '/channels/111') {
      return route.fulfill({ status: 200, contentType: 'text/html', body: pageHtml });
    }
    if (url.pathname === '/discord-spammer.user.js') {
      return route.fulfill({ status: 200, contentType: 'application/javascript', body: source });
    }
    if (url.pathname === '/api/v9/channels/' + CID) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ id: CID, type: 0, name: 'general' }),
      });
    }
    if (url.pathname === '/api/v9/channels/' + CID + '/messages') {
      posts += 1;
      if (firstPostFails) {
        firstPostFails = false;
        return route.fulfill({ status: 500, contentType: 'application/json', body: '{}' });
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'm1' }) });
    }
    return route.fulfill({ status: 404, contentType: 'text/plain', body: 'not found' });
  });

  const started = Date.now();
  await page.goto('https://discord.com/channels/111/222', { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host', { timeout: 2000 });
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 2000, 'the panel appears in under 2 seconds: ' + elapsed + ' ms');

  const host = page.locator('#discord-spammer-host');
  assert.ok(await page.locator('#app-mount').count(), 'the fake page has a Discord app root');
  assert.equal(await page.evaluate(() => Boolean(document.querySelector('#discord-spammer-host').shadowRoot)), false, 'the main mount is a normal container');
  assert.equal(await host.locator('.shell').getAttribute('data-mount'), 'light');
  assert.ok((await host.locator('[data-act="mount"]').count()) > 0, 'the mount button is in the normal DOM');
  assert.deepEqual(errors, [], 'the page loads with no console error');

  await host.locator('#messages').click();
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.keyboard.type('hello');
  assert.equal(await host.locator('#messages').inputValue(), 'hello', 'typing reaches the field');
  await page.keyboard.press('Backspace');
  assert.equal(await host.locator('#messages').inputValue(), 'hell', 'Backspace deletes one letter');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.evaluate(() => navigator.clipboard.writeText('one\r\ntwo'));
  await page.keyboard.press('Control+V');
  assert.equal(await host.locator('#messages').inputValue(), 'one\ntwo', 'paste keeps line breaks');

  await host.locator('#apiChannel').click();
  await page.keyboard.type('hola');
  await page.keyboard.press('Control+A');
  await page.keyboard.press('Backspace');
  await page.evaluate(() => navigator.clipboard.writeText(' 123 456 789 '));
  await page.keyboard.press('Control+V');
  assert.equal(await host.locator('#apiChannel').inputValue(), '123456789', 'pasted channel ID keeps digits only');

  await page.evaluate(() => {
    window.__dsPanelBlocked = 0;
    const block = (event) => {
      const field = event.composedPath ? event.composedPath()[0] : null;
      if (!field || !['apiChannel', 'apiToken', 'messages'].includes(field.id)) return;
      window.__dsPanelBlocked += 1;
      event.preventDefault();
    };
    for (const type of ['keydown', 'keypress', 'keyup', 'paste', 'cut', 'input']) {
      document.addEventListener(type, block, true);
    }
  });
  await host.locator('#messages').click();
  await page.keyboard.type(' still works');
  assert.equal(await page.evaluate(() => window.__dsPanelBlocked), 0, 'a page capture handler never sees the panel keys');
  assert.deepEqual(errors, [], 'typing and paste add no console error');

  // Discord is a SPA. A channel can open after the page load.
  const latePage = await context.newPage();
  const lateErrors = [];
  latePage.on('pageerror', (error) => lateErrors.push(error.message));
  await latePage.goto('https://discord.com/channels/111', { waitUntil: 'load' });
  await latePage.waitForTimeout(250);
  assert.equal(await latePage.locator('#discord-spammer-host').count(), 0, 'no channel path does not mount yet');
  await latePage.evaluate(() => history.pushState({}, '', '/channels/111/222'));
  await latePage.waitForSelector('#discord-spammer-host', { timeout: 2000 });
  assert.equal(await latePage.evaluate(() => Boolean(document.querySelector('#discord-spammer-host').shadowRoot)), false, 'the late channel mounts light');
  assert.deepEqual(lateErrors, [], 'the late channel mounts without a page error');
  await latePage.close();

  // A dry run sends no request. It proves the panel path before the live retry.
  await host.locator('#messages').fill('dry run');
  await host.locator('#apiChannel').fill(CID);
  await host.locator('#apiToken').fill('test-token.payload.signature');
  await host.locator('[data-act="start"]').click();
  await page.waitForFunction(() => {
    const value = document.querySelector('#discord-spammer-host').querySelector('#state').textContent;
    return value === 'DONE' || value === 'STOPPED';
  }, { timeout: 8000 });
  assert.equal(posts, 0, 'a dry run makes no API call');
  assert.deepEqual(errors, [], 'a dry run adds no console error');

  // A live run: the first POST returns 500, the retry returns 200.
  await host.locator('#maxSends').fill('1');
  await host.locator('#tab-timing').click();
  await host.locator('input#dryRun').evaluate((el) => {
    el.checked = false;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await host.locator('#legitDelay').fill('1');
  await host.locator('#tab-compose').click();
  await host.locator('#messages').fill('retry me');
  await host.locator('[data-act="start"]').click();
  await page.waitForFunction(() => {
    const value = document.querySelector('#discord-spammer-host').querySelector('#state').textContent;
    return value === 'DONE' || value === 'STOPPED';
  }, { timeout: 12000 });
  assert.equal(posts, 2, 'one failed POST is retried once');
  assert.equal(await host.locator('#sent').innerText(), '1', 'the retry sends one message');
  const unexpected = errors.filter((text) => !/500|Internal Server Error/i.test(text));
  assert.deepEqual(unexpected, [], 'the retry adds no unexpected console error');

  // A forced mount failure must leave a readable error panel, not a blank page.
  const errorPage = await context.newPage();
  const bootErrors = [];
  errorPage.on('console', (message) => { if (message.type() === 'error') bootErrors.push(message.text()); });
  await errorPage.addInitScript(() => {
    const original = Element.prototype.appendChild;
    Element.prototype.appendChild = function patchedAppend(node) {
      if (node && node.id === 'discord-spammer-host' && !node.getAttribute('data-boot-error')) {
        throw new Error('forced mount failure');
      }
      return original.call(this, node);
    };
  });
  await errorPage.goto('https://discord.com/channels/111/222', { waitUntil: 'load' });
  await errorPage.waitForSelector('#discord-spammer-host[data-boot-error]', { timeout: 3000 });
  assert.match(await errorPage.locator('#ds-boot-error-text').innerText(), /forced mount failure/, 'the boot error text is visible');
  assert.equal(await errorPage.getByRole('button', { name: 'Copy error' }).count(), 1, 'the Copy error button is visible');
  assert.ok(bootErrors.some((text) => text.includes('[Discord Spammer]')), 'the boot error uses the console prefix');
  await errorPage.close();

  console.log('discord: clean parse, panel under 2s, light DOM, typing, backspace, paste, dry run, retry, mount error and console checks pass');
  await browser.close();
})().catch((error) => { console.error(error); process.exit(1); });
