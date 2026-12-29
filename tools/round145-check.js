'use strict';

// Round 145, real check in headless Chromium (preview.html, mock Discord):
// A) Card: thumbnail section, collapsible items and grouped overflow links
//    in the live send body, hint, preview and clear.
// B) Card: form guards for collapsible items, overflow links and thumbnail.
// C) Group DM: add and remove recipient routes, body, notice and secret log.
// D) Shuffle queue: random order, undo, fenced blocks and short queues.
// E) Reload keeps the card extras and clears the group DM fields.
// F) Renders at 1920, 1440 and 390 px.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const MESSAGE = '1587047458529856789';
const TOKEN = 'test-token.payload.signature';

async function openPage(browser, state) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  await page.addInitScript(() => {
    try {
      window.__copied = '';
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { writeText: async (text) => { window.__copied = text; } },
      });
    } catch (_) {}
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !/status of (400|401|403|404|409|429|503)|Failed to load resource/.test(message.text())) errors.push(message.text());
  });
  await page.route('https://discord.com/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Expose-Headers': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    const parts = url.pathname.split('/');
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });
    // Text channel check.
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
      state.channelGets += 1;
      return json({ id: A, name: 'general', type: 0, guild_id: GUILD });
    }
    // Send message.
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages') {
      const body = req.postDataJSON();
      state.posts.push({ url: req.url(), headers: req.headers(), body });
      return json({ id: MESSAGE, channel_id: A });
    }
    // Group DM recipients.
    if (parts[3] === 'channels' && parts[4] === A && parts[5] === 'recipients' && parts[6] === USER2) {
      if (req.method() === 'PUT') {
        state.groupDmAdds.push({ url: req.url(), headers: req.headers(), body: req.postDataJSON() });
        return json({ id: A, recipients: [{ id: USER }, { id: USER2 }, { id: '300234059000000003' }] });
      }
      if (req.method() === 'DELETE') {
        state.groupDmRemoves.push({ url: req.url(), headers: req.headers(), body: req.postDataBuffer() ? req.postDataBuffer().toString('utf8') : '' });
        return route.fulfill({ status: 204, headers: cors, body: '' });
      }
    }
    return json({ id: A, name: 'general', type: 0, guild_id: GUILD });
  });
  await page.route('https://discord.com/api/guilds/**', (route) => route.fulfill({ status: 404, body: '' }));
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const waitNotice = async (want, timeout = 8000) => {
    try {
      await page.waitForFunction((value) => {
        const el = document.querySelector('#discord-spammer-host #notice');
        return el && el.textContent.includes(value);
      }, want, { timeout });
    } catch (error) {
      const current = await host.locator('#notice').innerText().catch(() => '');
      throw new Error('notice not found: ' + want + ' · current: ' + current);
    }
  };
  const waitState = (names, timeout = 20000) => page.waitForFunction((list) => {
    const el = document.querySelector('#discord-spammer-host #state');
    return el && list.includes(el.textContent);
  }, names, { timeout });
  const setValue = (selector, value) => page.evaluate(([sel, val]) => {
    const el = document.querySelector('#discord-spammer-host ' + sel);
    el.value = val;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, [selector, value]);
  const setSwitch = async (id, on) => {
    const box = host.locator('#' + id);
    if ((await box.isChecked()) !== on) await host.locator('label.switch:has(#' + id + ')').click();
  };
  const ensureAdvanced = async () => {
    const mode = await host.locator('.shell').getAttribute('data-ui-mode');
    if (mode !== 'advanced') await host.locator('#uiModeToggle').click();
  };
  const openFold = async (id) => {
    const box = host.locator('#' + id);
    if (!(await box.evaluate((node) => node.open))) await box.locator('summary').click();
  };
  const addCollapsible = async (label, body, description, open) => {
    await openFold('cardBox');
    await host.locator('[data-act="addCollapsible"]').click();
    const row = host.locator('#cardCollapsibleList .card-collapse-row').last();
    if (label) await row.locator('[data-card-collapse="label"]').fill(label);
    if (body) await row.locator('[data-card-collapse="text"]').fill(body);
    if (description) await row.locator('[data-card-collapse="description"]').fill(description);
    if (open) await row.locator('[data-card-collapse="expanded"]').check();
  };
  const addOverflow = async (label, url, description, group) => {
    await openFold('cardBox');
    await host.locator('[data-act="addOverflow"]').click();
    const row = host.locator('#cardOverflowList .card-overflow-row').last();
    if (label) await row.locator('[data-card-overflow="label"]').fill(label);
    if (url) await row.locator('[data-card-overflow="url"]').fill(url);
    if (description) await row.locator('[data-card-overflow="description"]').fill(description);
    if (group) await row.locator('[data-card-overflow="group"]').fill(group);
  };
  return { page, context, errors, host, text, waitNotice, waitState, setValue, setSwitch, ensureAdvanced, openFold, addCollapsible, addOverflow };
}

async function tokenSetup(t) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await host.locator('[data-tab="compose"]').click();
  await host.locator('[data-api-mode="token"]').click();
  await setValue('#apiChannel', A);
  await setValue('#apiExtra', '');
  await setValue('#apiToken', TOKEN);
  await host.locator('[data-act="checkChannel"]').click();
  await t.waitNotice('Channel checked: #general.');
  await host.locator('[data-tab="timing"]').click();
  await host.locator('[data-pace="rage"]').click();
  await setSwitch('typing', false);
  await setSwitch('dryRun', false);
  await setSwitch('crosspost', false);
  await setSwitch('pinMessage', false);
  await setSwitch('noPings', false);
  await setValue('#reactWith', '');
  await setValue('#replyTo', '');
  await setValue('#deleteAfter', '0');
  await setValue('#repeat', '1');
  await host.locator('[data-tab="compose"]').click();
}

(async () => {
  const launch = { headless: true };
  const chrome = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  if (fs.existsSync(chrome)) launch.executablePath = chrome;
  const browser = await chromium.launch(launch);
  const state = { channelGets: 0, posts: [], groupDmAdds: [], groupDmRemoves: [] };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, waitState, setValue, setSwitch, openFold, addCollapsible, addOverflow } = t;
    await tokenSetup(t);

    // A) Card extras in the live send body.
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await setValue('#cardThumb', 'https://example.com/t.png');
    await setValue('#cardThumbSize', '3');
    await setSwitch('cardThumbSpoiler', true);
    await addCollapsible('More', 'hidden **text**', 'extra', true);
    await addOverflow('Docs', 'https://example.com/docs', 'Read the docs', 'Links');
    await addOverflow('Help', 'https://example.com/help', '', 'Links');
    await addOverflow('Top', 'https://example.com/', '', '');
    await setValue('#messages', 'hello card');
    await setValue('#maxSends', '1');
    assert.equal(await text('#cardHint'), 'card on · thumbnail medium · 1 collapsible · 3 overflow links');
    assert.equal(await text('#cardPreviewMeta'), 'thumbnail medium · thumb spoiler · 1 collapsible · 3 overflow links');
    assert.match(await text('#cardPreviewItems'), /▸ More/);
    assert.match(await text('#cardPreviewItems'), /↗ Docs/);
    assert.match(await text('#cardPreviewItems'), /↗ Top/);
    assert.equal(await host.locator('#cardPreviewThumb').isVisible(), true, 'the preview thumbnail shows');
    await page.waitForFunction(() => {
      const el = document.querySelector('#discord-spammer-host #preflightDetail');
      return el && el.textContent.includes('sends a card') && el.textContent.includes('1 collapsible item') && el.textContent.includes('3 overflow links');
    }, null, { timeout: 5000 });
    await host.locator('[data-act="start"]').click();
    await waitState(['DONE'], 15000);
    assert.equal(state.posts.length, 1, 'one token send');
    const post = state.posts[0];
    assert.equal(post.headers.authorization, TOKEN);
    assert.equal(post.body.content, undefined, 'a card sends no content');
    assert.equal(post.body.flags, 32768);
    const container = post.body.components[0];
    assert.equal(container.type, 17);
    assert.deepEqual(container.components[0], {
      type: 9,
      components: [{ type: 10, content: 'hello card' }],
      accessory: { type: 11, media: { url: 'https://example.com/t.png' }, size: 3, spoiler: true },
    });
    assert.deepEqual(container.components[1], {
      type: 24,
      items: [{ label: 'More', components: [{ type: 10, content: 'hidden **text**' }], description: 'extra', expanded: true }],
    });
    assert.deepEqual(container.components[2], {
      type: 1,
      components: [{
        type: 25,
        groups: [
          {
            label: 'Links',
            components: [
              { type: 26, label: 'Docs', style: 3, url: 'https://example.com/docs', description: 'Read the docs' },
              { type: 26, label: 'Help', style: 3, url: 'https://example.com/help' },
            ],
          },
          { components: [{ type: 26, label: 'Top', style: 3, url: 'https://example.com/' }] },
        ],
      }],
    });
    assert.match(await text('#receiptNote'), /· card · the receipt never includes the token\.$/);
    await host.locator('[data-act="clearCard"]').click();
    await waitNotice('Card cleared.');
    assert.equal(await text('#cardHint'), 'optional · send as a components v2 card');
    assert.equal(await host.locator('#cardPreview').isVisible(), false, 'card preview hides');
    assert.equal(await host.locator('#cardCollapsibleList .card-collapse-row').count(), 0, 'collapsible rows clear');
    assert.equal(await host.locator('#cardOverflowList .card-overflow-row').count(), 0, 'overflow rows clear');
    console.log('A) card extras send ok');

    // B) Form guards.
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await setValue('#messages', 'guard card');
    await setValue('#maxSends', '1');
    await addCollapsible('', 'body', '', false);
    await host.locator('[data-act="start"]').click();
    await waitNotice('Collapsible item 1 needs a label.');
    await host.locator('#cardCollapsibleList .card-collapse-row').last().locator('[data-card-collapse="label"]').fill('Label');
    await host.locator('#cardCollapsibleList .card-collapse-row').last().locator('[data-card-collapse="text"]').fill('');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Collapsible item 1 needs text.');
    await host.locator('[data-act="clearCard"]').click();
    await waitNotice('Card cleared.');
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await addOverflow('Docs', 'ftp://example.com', '', '');
    await host.locator('[data-act="start"]').click();
    await waitNotice('Overflow item 1 URL must start with http:// or https://.');
    await host.locator('[data-act="clearCard"]').click();
    await waitNotice('Card cleared.');
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await setValue('#cardThumb', 'attachment://missing.png');
    assert.equal(await text('#cardHint'), 'Card thumbnail needs an attached file named missing.png.');
    await host.locator('[data-act="clearCard"]').click();
    await waitNotice('Card cleared.');
    assert.equal(state.posts.length, 1, 'no send while the card is invalid');
    console.log('B) card form guards ok');

    // C) Group DM recipients.
    await openFold('userBox');
    await setValue('#groupDmChannel', '');
    await setValue('#groupDmUser', USER2);
    await setValue('#groupDmToken', 'secret-access');
    await setValue('#groupDmNick', 'pal');
    await host.locator('[data-act="addGroupDm"]').click();
    await waitNotice('Added user ' + USER2 + ' to the group DM.');
    assert.equal(state.groupDmAdds.length, 1, 'one group DM add');
    assert.equal(state.groupDmAdds[0].url, 'https://discord.com/api/v9/channels/' + A + '/recipients/' + USER2);
    assert.equal(state.groupDmAdds[0].headers.authorization, TOKEN);
    assert.deepEqual(state.groupDmAdds[0].body, { access_token: 'secret-access', nick: 'pal' });
    const logText = await host.locator('#log').innerText().catch(() => '');
    assert.equal(logText.includes('secret-access'), false, 'the log never shows the access token');
    await host.locator('[data-act="removeGroupDm"]').click();
    await waitNotice('Removed user ' + USER2 + ' from the group DM.');
    assert.equal(state.groupDmRemoves.length, 1, 'one group DM remove');
    assert.equal(state.groupDmRemoves[0].url, 'https://discord.com/api/v9/channels/' + A + '/recipients/' + USER2);
    assert.equal(state.groupDmRemoves[0].headers.authorization, TOKEN);
    assert.equal(state.groupDmRemoves[0].body, '');
    await setValue('#groupDmUser', '');
    await host.locator('[data-act="removeGroupDm"]').click();
    await waitNotice('Add a user ID first.');
    await setValue('#groupDmUser', USER2);
    await setValue('#groupDmToken', '');
    await host.locator('[data-act="addGroupDm"]').click();
    await waitNotice('Add the user access token first.');
    console.log('C) group DM recipients ok');

    // D) Shuffle queue.
    await host.locator('[data-tab="compose"]').click();
    await setValue('#messages', 'alpha\nbravo\ncharlie\ndelta');
    await host.locator('[data-act="shuffleQueue"]').click();
    await waitNotice('Shuffled 4 lines.');
    const shuffled = await host.locator('#messages').inputValue();
    assert.notEqual(shuffled, 'alpha\nbravo\ncharlie\ndelta', 'shuffle changes the order');
    assert.deepEqual(shuffled.split('\n').sort(), ['alpha', 'bravo', 'charlie', 'delta']);
    await host.locator('[data-act="undoQueue"]').click();
    assert.equal(await host.locator('#messages').inputValue(), 'alpha\nbravo\ncharlie\ndelta', 'undo restores the order');
    await setValue('#messages', 'a\n```\nx\ny\n```\nb');
    await host.locator('[data-act="shuffleQueue"]').click();
    await waitNotice('Shuffled 3 lines.');
    const fenced = await host.locator('#messages').inputValue();
    assert.ok(fenced.includes('```\nx\ny\n```'), 'the fenced block stays whole');
    const rest = fenced.replace('```\nx\ny\n```', '').split('\n').filter(Boolean);
    assert.deepEqual(rest.sort(), ['a', 'b'], 'the two plain lines stay around the block');
    await setValue('#messages', 'only one');
    await host.locator('[data-act="shuffleQueue"]').click();
    await waitNotice('Need at least two lines to shuffle.');
    assert.equal(await host.locator('#messages').inputValue(), 'only one', 'a short queue does not change');
    await setValue('#messages', 'same\nsame');
    await host.locator('[data-act="shuffleQueue"]').click();
    await waitNotice('Need at least two different lines to shuffle.');
    console.log('D) shuffle queue ok');

    // E) Reload keeps the card extras and clears the group DM fields.
    await host.locator('[data-act="clearQueue"]').click();
    await openFold('cardBox');
    await setSwitch('cardOn', true);
    await setValue('#cardThumb', 'https://example.com/t.png');
    await setValue('#cardThumbSize', '2');
    await addCollapsible('More', 'hidden text', 'extra', false);
    await addOverflow('Docs', 'https://example.com/docs', '', 'Links');
    await page.waitForTimeout(300);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    await openFold('cardBox');
    assert.equal(await host.locator('#cardThumb').inputValue(), 'https://example.com/t.png', 'the thumbnail stays');
    assert.equal(await host.locator('#cardThumbSize').inputValue(), '2', 'the thumbnail size stays');
    assert.equal(await host.locator('#cardCollapsibleList .card-collapse-row').count(), 1, 'the collapsible row stays');
    assert.equal(await host.locator('#cardOverflowList .card-overflow-row').count(), 1, 'the overflow row stays');
    await openFold('userBox');
    assert.equal(await host.locator('#groupDmChannel').inputValue(), '', 'the group DM channel clears on reload');
    assert.equal(await host.locator('#groupDmToken').inputValue(), '', 'the access token never stays');
    console.log('E) reload keeps the card extras ok');

    // F) Renders.
    await host.locator('[data-tab="compose"]').click();
    await openFold('cardBox');
    await setValue('#messages', 'hello card');
    await host.locator('#cardPreview').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    await page.screenshot({ path: path.join(outDir, 'panel-round145-1440x900.png') });
    console.log('render: panel-round145-1440x900.png');
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round145-1920x1080.png' },
      { width: 390, height: 844, file: 'panel-round145-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    assert.deepEqual(t.errors, []);
    console.log('round145 ok · card collapsibles, overflow menus, thumbnails, group DM recipients and shuffle queue');
    await browser.close();
  } catch (error) {
    console.error('round145 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
