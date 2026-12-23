'use strict';

// Round 126, real check in headless Chromium (preview.html, mock Discord):
// A) Bulk delete from recent messages: pick rows, two-step arm, guard and send.
// B) Invites: create, copy, list, copy row, revoke, already gone and empty list.
// C) Reload and clear saved reset both tools and their option fields.
// D) Renders at 1920, 1440 and 390 px plus the invites and recent folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const M1 = '723456789012345678';
const M2 = '823456789012345678';
const M3 = '923456789012345678';
const CODE1 = 'AbCd1234';
const CODE2 = 'XyZ98765';
const NEWCODE = 'NewCode42';
const USER_ID = '300234059000000001';
const TOKEN = 'test-token.payload.signature';
const RECENT = () => [
  { id: M1, content: 'first message', author: { username: 'bob', global_name: 'Bob' }, timestamp: '2026-12-23T07:00:00.000Z' },
  { id: M2, content: 'second message', author: { username: 'ann' }, timestamp: '2026-12-23T06:00:00.000Z' },
  { id: M3, content: 'third message', author: { username: 'carl' }, timestamp: '2026-12-23T05:00:00.000Z' },
];
const INVITES = () => [
  { code: CODE1, channel: { id: A }, uses: 1, max_uses: 5, max_age: 86400, temporary: false, created_at: '2026-12-22T00:00:00+00:00', expires_at: '2026-12-23T00:00:00+00:00' },
  { code: CODE2, channel: { id: A }, uses: 0, max_uses: 0, max_age: 0, temporary: true, created_at: '2026-12-22T01:00:00+00:00', expires_at: null },
];

async function waitUntil(fn, timeout = 8000, label = 'condition') {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    if (await fn()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error('timeout: ' + label);
}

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
  await page.route('https://discord.com/api/v9/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const cors = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': '*',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
      'Access-Control-Expose-Headers': '*',
    };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/api/v9/users/@me') {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: USER_ID, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false }),
      });
    }
    const parts = url.pathname.split('/');
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages' && parts.length === 6) {
      state.recentReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.recent) });
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages' && parts[6] === 'bulk-delete') {
      const body = req.postDataJSON();
      state.bulkDeletes.push({ body, headers: req.headers(), url: req.url() });
      if (state.bulkReject) {
        return route.fulfill({
          status: 400,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ message: 'You can only bulk delete messages that are under 14 days old.' }),
        });
      }
      const ids = Array.isArray(body.messages) ? body.messages : [];
      state.recent = state.recent.filter((row) => !ids.includes(row.id));
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'invites') {
      state.inviteReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(state.invites) });
    }
    if (req.method() === 'POST' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'invites') {
      const body = req.postDataJSON();
      state.inviteCreates.push({ body, headers: req.headers(), url: req.url() });
      return route.fulfill({
        status: 201,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          code: NEWCODE,
          channel: { id: A },
          uses: 0,
          max_uses: body.max_uses,
          max_age: body.max_age,
          temporary: body.temporary,
          created_at: '2026-12-23T08:00:00+00:00',
        }),
      });
    }
    if (req.method() === 'DELETE' && parts[3] === 'invites' && parts[4]) {
      const code = parts[4];
      state.inviteDeletes.push({ code, headers: req.headers(), url: req.url() });
      if (state.inviteGone) {
        return route.fulfill({
          status: 404,
          contentType: 'application/json',
          headers: cors,
          body: JSON.stringify({ code: 10006, message: 'Unknown Invite' }),
        });
      }
      state.invites = state.invites.filter((row) => row.code !== code);
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify({ code }) });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      headers: cors,
      body: JSON.stringify({ id: A, name: 'general', type: 0, guild_id: GUILD }),
    });
  });
  await page.route('https://api.github.com/**', (r) => r.fulfill({ status: 404, body: '{}' }));
  await page.route('https://raw.githubusercontent.com/**', (r) => r.fulfill({ status: 404, body: 'nf' }));
  const url = pathToFileURL(path.resolve(__dirname, '..', 'preview.html')).href + '?preview=1&path=%2Fchannels%2F111%2F222';
  await page.goto(url, { waitUntil: 'load' });
  await page.waitForSelector('#discord-spammer-host .shell');
  const host = page.locator('#discord-spammer-host');
  const text = (selector) => host.locator(selector).innerText();
  const waitNotice = (want, timeout = 8000) => page.waitForFunction((value) => {
    const el = document.querySelector('#discord-spammer-host #notice');
    return el && el.textContent.includes(value);
  }, want, { timeout });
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
  return { page, context, errors, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold };
}

async function tokenSetup(t) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await host.locator('[data-tab="compose"]').click();
  await host.locator('[data-api-mode="token"]').click();
  await setValue('#apiChannel', A);
  await setValue('#apiExtra', '');
  await setValue('#apiToken', TOKEN);
  await host.locator('[data-act="checkToken"]').click();
  await t.waitNotice('Token belongs to @ezur.');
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
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || undefined,
    args: ['--no-sandbox'],
  });
  const state = {
    recent: RECENT(),
    invites: INVITES(),
    recentReads: [],
    bulkDeletes: [],
    inviteReads: [],
    inviteCreates: [],
    inviteDeletes: [],
    bulkReject: false,
    inviteGone: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold } = t;

    // A) Bulk delete from recent messages.
    await tokenSetup(t);
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length === 1, 8000, 'recent read');
    await waitNotice('Loaded 3 messages.');
    assert.equal(await host.locator('#recentList .recent-row').count(), 3);
    assert.equal(await host.locator('#recentList .recent-pick').count(), 3);
    assert.equal(await host.locator('#recentBulkRow').isVisible(), true, 'bulk row shows with rows');
    assert.match(await text('#recentPickNote'), /Pick 2 or more messages\./);
    await host.locator('[data-act="bulkDelete"]').click();
    await waitNotice('Pick at least 2 messages to delete.');
    await host.locator('.recent-pick[data-recent-pick="' + M1 + '"]').check();
    assert.match(await text('#recentPickNote'), /1 message picked/);
    await host.locator('[data-act="bulkDelete"]').click();
    await waitNotice('Pick at least 2 messages to delete.');
    assert.equal(state.bulkDeletes.length, 0, 'one pick makes no request');
    await host.locator('.recent-pick[data-recent-pick="' + M2 + '"]').check();
    assert.match(await text('#recentPickNote'), /2 messages picked/);
    await host.locator('[data-act="bulkDelete"]').click();
    await waitNotice('Press delete picked again to remove 2 messages.');
    assert.equal(await host.locator('[data-act="bulkDelete"]').innerText(), 'sure?');
    assert.equal(state.bulkDeletes.length, 0, 'first press makes no request');
    await host.locator('.recent-pick[data-recent-pick="' + M2 + '"]').uncheck();
    assert.equal(await host.locator('[data-act="bulkDelete"]').innerText(), 'delete picked', 'pick change disarms');
    assert.match(await text('#recentPickNote'), /1 message picked/);
    await host.locator('.recent-pick[data-recent-pick="' + M2 + '"]').check();
    state.bulkReject = true;
    await host.locator('[data-act="bulkDelete"]').click();
    await host.locator('[data-act="bulkDelete"]').click();
    await waitUntil(() => state.bulkDeletes.length === 1, 8000, 'bulk reject');
    await waitNotice('Discord answered 400: You can only bulk delete messages that are under 14 days old.');
    assert.match(await text('#log'), /Bulk delete failed/);
    assert.equal(await host.locator('#recentList .recent-row').count(), 3, 'failed delete keeps rows');
    assert.equal(await host.locator('[data-act="bulkDelete"]').innerText(), 'delete picked');
    state.bulkReject = false;
    await host.locator('[data-act="bulkDelete"]').click();
    await host.locator('[data-act="bulkDelete"]').click();
    await waitUntil(() => state.bulkDeletes.length === 2, 8000, 'bulk delete');
    const bulk = state.bulkDeletes[1];
    assert.equal(bulk.url, 'https://discord.com/api/v9/channels/' + A + '/messages/bulk-delete');
    assert.equal(bulk.headers.authorization, TOKEN);
    assert.deepEqual(bulk.body, { messages: [M1, M2] });
    await waitNotice('Deleted 2 messages.');
    assert.match(await text('#log'), /deleted 2 messages/);
    assert.equal(await host.locator('#recentList .recent-row').count(), 1, 'deleted rows leave the list');
    assert.match(await text('#recentNote'), /1 message loaded\./);
    assert.match(await text('#recentPickNote'), /Pick 2 or more messages\./);
    assert.equal(await host.locator('#recentBulkRow').isVisible(), true);
    console.log('A) bulk delete from recent ok');

    // B) Channel invites.
    await openFold('inviteBox');
    assert.match(await text('#inviteHint'), /optional · create or list channel invites/);
    assert.match(await host.locator('#inviteNote').textContent(), /Load the channel invites with a saved token\./);
    await setValue('#inviteMaxAge', '3600');
    await setValue('#inviteMaxUses', '5');
    await setSwitch('inviteTemporary', true);
    await setSwitch('inviteUnique', true);
    await host.locator('[data-act="createInvite"]').click();
    await waitUntil(() => state.inviteCreates.length === 1, 8000, 'invite create');
    const created = state.inviteCreates[0];
    assert.equal(created.url, 'https://discord.com/api/v9/channels/' + A + '/invites');
    assert.equal(created.headers.authorization, TOKEN);
    assert.deepEqual(created.body, { max_age: 3600, max_uses: 5, temporary: true, unique: true });
    await waitNotice('Created invite ' + NEWCODE + '.');
    assert.equal(await host.locator('#inviteResult').isVisible(), true);
    assert.equal(await host.locator('#inviteLink').innerText(), 'discord.gg/' + NEWCODE);
    assert.match(await text('#inviteMeta'), /1 hour · 0 of 5 uses · temporary/);
    assert.match(await text('#log'), /created invite NewCode42/);
    await host.locator('[data-act="copyInvite"]').click();
    await page.waitForFunction((want) => window.__copied === want, 'https://discord.gg/' + NEWCODE, { timeout: 5000 });
    await waitNotice('Invite link copied.');
    await setValue('#inviteMaxUses', '101');
    await host.locator('[data-act="createInvite"]').click();
    await waitNotice('Invite max uses must be between 0 and 100.');
    assert.equal(state.inviteCreates.length, 1, 'bad max uses makes no request');
    await setValue('#inviteMaxUses', '0');
    await setSwitch('inviteTemporary', false);
    await setSwitch('inviteUnique', false);
    await setValue('#inviteMaxAge', '86400');
    await host.locator('[data-act="loadInvites"]').click();
    await waitUntil(() => state.inviteReads.length === 1, 8000, 'invite read');
    assert.equal(state.inviteReads[0].url, 'https://discord.com/api/v9/channels/' + A + '/invites');
    assert.equal(state.inviteReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 invites.');
    assert.match(await text('#inviteNote'), /2 invites loaded\./);
    assert.equal(await host.locator('#inviteList .invite-row').count(), 2);
    const listText = await host.locator('#inviteList').innerText();
    assert.match(listText, /discord\.gg\/AbCd1234/);
    assert.match(listText, /1 day · 1 of 5 uses/);
    assert.match(listText, /discord\.gg\/XyZ98765/);
    assert.match(listText, /never expires · no use limit · temporary/);
    await host.locator('[data-act="createInvite"]').click();
    await waitUntil(() => state.inviteCreates.length === 2, 8000, 'second invite create');
    await waitNotice('Created invite ' + NEWCODE + '.');
    assert.equal(await host.locator('#inviteList .invite-row').count(), 3, 'new invite joins the loaded list');
    assert.match(await text('#inviteNote'), /3 invites loaded\./);
    await host.locator('[data-act="copyInviteRow"][data-code="' + CODE1 + '"]').click();
    await page.waitForFunction((want) => window.__copied === want, 'https://discord.gg/' + CODE1, { timeout: 5000 });
    await waitNotice('Invite link copied.');
    await host.locator('[data-act="revokeInvite"][data-code="' + CODE1 + '"]').click();
    await waitNotice('Press revoke again to delete invite ' + CODE1 + '.');
    assert.equal(await host.locator('[data-act="revokeInvite"][data-code="' + CODE1 + '"]').innerText(), 'sure?');
    assert.equal(state.inviteDeletes.length, 0, 'first revoke press makes no request');
    await host.locator('[data-act="revokeInvite"][data-code="' + CODE1 + '"]').click();
    await waitUntil(() => state.inviteDeletes.length === 1, 8000, 'invite delete');
    assert.equal(state.inviteDeletes[0].url, 'https://discord.com/api/v9/invites/' + CODE1);
    assert.equal(state.inviteDeletes[0].headers.authorization, TOKEN);
    await waitNotice('Revoked invite ' + CODE1 + '.');
    assert.match(await text('#log'), /revoked invite AbCd1234/);
    assert.equal(await host.locator('#inviteList .invite-row').count(), 2);
    assert.match(await text('#inviteNote'), /2 invites loaded\./);
    state.inviteGone = true;
    await host.locator('[data-act="revokeInvite"][data-code="' + CODE2 + '"]').click();
    await host.locator('[data-act="revokeInvite"][data-code="' + CODE2 + '"]').click();
    await waitUntil(() => state.inviteDeletes.length === 2, 8000, 'gone invite delete');
    await waitNotice('Invite was already gone.');
    assert.equal(await host.locator('#inviteList .invite-row').count(), 1, 'gone invite leaves the list');
    state.inviteGone = false;
    state.invites = [];
    await host.locator('[data-act="loadInvites"]').click();
    await waitUntil(() => state.inviteReads.length === 2, 8000, 'empty invite read');
    await waitNotice('No channel invites.');
    assert.match(await text('#inviteNote'), /No channel invites\./);
    assert.equal(await host.locator('#inviteList').isHidden(), true);
    console.log('B) channel invites ok');

    // C) Reload and clear saved.
    await setValue('#inviteMaxUses', '7');
    await setValue('#inviteMaxAge', '0');
    await setSwitch('inviteTemporary', true);
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#recentList .recent-row').count(), 0);
    assert.equal(await host.locator('#recentBulkRow').isHidden(), true);
    assert.match(await host.locator('#recentNote').textContent(), /Load the last messages with a saved token\./);
    assert.equal(await host.locator('#inviteList .invite-row').count(), 0);
    assert.equal(await host.locator('#inviteResult').isHidden(), true);
    assert.match(await host.locator('#inviteNote').textContent(), /Load the channel invites with a saved token\./);
    assert.equal(await host.locator('#inviteMaxUses').inputValue(), '0');
    assert.equal(await host.locator('#inviteTemporary').isChecked(), false);
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('inviteBox');
    await setValue('#inviteMaxUses', '7');
    await setValue('#inviteMaxAge', '0');
    await setSwitch('inviteTemporary', true);
    await setSwitch('inviteUnique', true);
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.match(await host.locator('#inviteNote').textContent(), /Load the channel invites with a saved token\./);
    assert.match(await host.locator('#recentNote').textContent(), /Load the last messages with a saved token\./);
    assert.equal(await host.locator('#inviteMaxUses').inputValue(), '0', 'clear saved resets invite options');
    assert.equal(await host.locator('#inviteMaxAge').inputValue(), '86400');
    assert.equal(await host.locator('#inviteTemporary').isChecked(), false);
    assert.equal(await host.locator('#inviteUnique').isChecked(), false);
    await host.locator('[data-act="loadInvites"]').click();
    await waitNotice('Add a token in token mode to load invites.');
    assert.match(await host.locator('#inviteNote').textContent(), /Add a token in token mode to load invites\./);
    await host.locator('[data-act="createInvite"]').click();
    await waitNotice('The token must have three parts separated by dots.');
    console.log('C) reload and clear saved ok');

    // D) Renders.
    state.recent = RECENT();
    state.invites = INVITES();
    await tokenSetup(t);
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitNotice('Loaded 3 messages.');
    await host.locator('.recent-pick[data-recent-pick="' + M1 + '"]').check();
    await host.locator('.recent-pick[data-recent-pick="' + M2 + '"]').check();
    await openFold('inviteBox');
    await host.locator('[data-act="loadInvites"]').click();
    await waitNotice('Loaded 2 invites.');
    await setSwitch('inviteTemporary', true);
    await setValue('#inviteMaxUses', '5');
    await setValue('#inviteMaxAge', '3600');
    await host.locator('[data-act="createInvite"]').click();
    await waitNotice('Created invite ' + NEWCODE + '.');
    await setValue('#messages', '**gm chat** invite link is ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round126-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round126-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round126-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #inviteBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const box = document.querySelector('#discord-spammer-host #inviteBox');
        const s = shellNode.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        return {
          boxInside: b.left >= s.left - 1 && b.right <= s.right + 1,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      assert.equal(fit.boxInside, true, size.file + ': the invite box fits inside the shell');
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #recentBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round126-recent-1440x900.png') });
    console.log('render: panel-round126-recent-1440x900.png');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #inviteBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round126-invites-1440x900.png') });
    console.log('render: panel-round126-invites-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round126 ok · bulk delete from recent and channel invites');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round126:', error.message); process.exit(1); });
