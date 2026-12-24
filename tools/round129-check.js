'use strict';

// Round 129, real check in headless Chromium (preview.html, mock Discord):
// A) Members: search, copy, mention, empty, bad input.
// B) Thread edit: load, change name, lock, archive and slowmode, save, no changes, non-thread.
// C) Thread members: load, add, remove with second press, empty, non-thread.
// D) Reload and clear saved.
// E) Renders at 1920, 1440 and 390 px plus the members and thread folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const THREAD = '523456789012345678';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const USER3 = '300234059000000003';
const TOKEN = 'test-token.payload.signature';

const MEMBERS = () => [
  { user: { id: USER, username: 'bob', global_name: 'Bob', bot: false }, nick: 'Bobby', joined_at: '2026-12-01T00:00:00.000Z' },
  { user: { id: USER2, username: 'ann', global_name: 'Ann', bot: true }, nick: null, joined_at: '2026-12-02T00:00:00.000Z' },
];
const THREAD_MEMBERS = () => [
  { id: THREAD, user_id: USER, join_timestamp: '2026-12-20T00:00:00.000Z', flags: 1, member: { nick: 'Bobby', user: { username: 'bob', global_name: 'Bob', bot: false } } },
  { id: THREAD, user_id: USER2, join_timestamp: '2026-12-21T00:00:00.000Z', flags: 0, member: { user: { username: 'ann', bot: true } } },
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
        body: JSON.stringify({ id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false }),
      });
    }
    const parts = url.pathname.split('/');
    if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] === 'search') {
      const q = Object.fromEntries(url.searchParams.entries());
      state.memberReads.push({ url: req.url(), headers: req.headers(), q });
      const rows = state.memberEmpty ? [] : MEMBERS();
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(rows) });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === THREAD && parts.length === 5) {
      state.threadReads.push({ url: req.url(), headers: req.headers() });
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          id: THREAD,
          name: state.threadName,
          type: 11,
          guild_id: GUILD,
          parent_id: A,
          rate_limit_per_user: state.slowmode,
          thread_metadata: { archived: false, locked: state.locked, auto_archive_duration: state.archive },
        }),
      });
    }
    if (req.method() === 'PATCH' && parts[3] === 'channels' && parts[4] === THREAD) {
      const body = req.postDataJSON();
      state.threadPatches.push({ url: req.url(), headers: req.headers(), body });
      if (body.name !== undefined) state.threadName = body.name;
      if (body.locked !== undefined) state.locked = body.locked;
      if (body.auto_archive_duration !== undefined) state.archive = body.auto_archive_duration;
      if (body.rate_limit_per_user !== undefined) state.slowmode = body.rate_limit_per_user;
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({
          id: THREAD,
          name: state.threadName,
          rate_limit_per_user: state.slowmode,
          thread_metadata: { archived: false, locked: state.locked, auto_archive_duration: state.archive },
        }),
      });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === THREAD && parts[5] === 'thread-members') {
      const q = Object.fromEntries(url.searchParams.entries());
      state.memberListReads.push({ url: req.url(), headers: req.headers(), q });
      const rows = state.memberListEmpty ? [] : state.members;
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(rows) });
    }
    if (req.method() === 'PUT' && parts[3] === 'channels' && parts[4] === THREAD && parts[5] === 'thread-members' && parts[6]) {
      state.memberAdds.push({ url: req.url(), headers: req.headers(), userId: parts[6] });
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'DELETE' && parts[3] === 'channels' && parts[4] === THREAD && parts[5] === 'thread-members' && parts[6]) {
      state.memberRemoves.push({ url: req.url(), headers: req.headers(), userId: parts[6] });
      state.members = state.members.filter((row) => row.user_id !== parts[6]);
      return route.fulfill({ status: 204, headers: cors, body: '' });
    }
    if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: cors,
        body: JSON.stringify({ id: A, name: 'general', type: 0, guild_id: GUILD }),
      });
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
    memberReads: [],
    memberEmpty: false,
    threadReads: [],
    threadPatches: [],
    memberListReads: [],
    memberListEmpty: false,
    memberAdds: [],
    memberRemoves: [],
    threadName: 'Guide Talk',
    locked: false,
    archive: 1440,
    slowmode: 0,
    members: THREAD_MEMBERS(),
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, setSwitch, ensureAdvanced, openFold } = t;

    // A) Member search.
    await tokenSetup(t);
    await openFold('membersBox');
    assert.match(await text('#membersHint'), /optional · find or list server members/);
    assert.match(await host.locator('#membersNote').textContent(), /Search the server members with a saved token\./);
    await host.locator('[data-act="searchMembers"]').click();
    await waitNotice('Add a member name to search.');
    await setValue('#memberQuery', 'bob');
    assert.equal(await text('#membersHint'), 'searches "bob" in this server');
    await host.locator('[data-act="searchMembers"]').click();
    await waitUntil(() => state.memberReads.length === 1, 8000, 'member search');
    const firstSearch = state.memberReads[0];
    assert.equal(firstSearch.url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members/search?query=bob&limit=25');
    assert.equal(firstSearch.headers.authorization, TOKEN);
    await waitNotice('Found 2 members.');
    assert.match(await text('#membersNote'), /2 members loaded\./);
    assert.equal(await host.locator('#memberList .member-row').count(), 2);
    const memberText = await text('#memberList');
    assert.match(memberText, /@Bobby/);
    assert.match(memberText, /ID 300234059000000001 · @bob/);
    assert.match(memberText, /joined 2026-12-01/);
    assert.match(memberText, /@Ann/);
    assert.match(memberText, /· bot/);
    assert.match(await text('#log'), /searched members "bob" · 2 results/);
    await host.locator('[data-act="copyMemberId"][data-id="' + USER + '"]').click();
    await waitNotice('User ID copied.');
    await page.waitForFunction((want) => window.__copied === want, USER, { timeout: 5000 });
    await host.locator('[data-act="mentionMember"][data-id="' + USER + '"]').click();
    await waitNotice('Mention @Bobby added.');
    assert.match(await host.locator('#messages').inputValue(), new RegExp('<@' + USER + '>'));
    state.memberEmpty = true;
    await host.locator('[data-act="searchMembers"]').click();
    await waitUntil(() => state.memberReads.length === 2, 8000, 'empty member search');
    await waitNotice('No members found.');
    assert.match(await text('#membersNote'), /No members found\./);
    assert.equal(await host.locator('#memberList').isHidden(), true);
    state.memberEmpty = false;
    await setValue('#memberQuery', 'x'.repeat(101));
    assert.match(await text('#membersHint'), /name is over 100 characters/);
    await host.locator('[data-act="searchMembers"]').click();
    await waitNotice('Member name is over 100 characters.');
    assert.equal(state.memberReads.length, 2, 'bad name makes no request');
    await setValue('#memberQuery', 'bob');
    console.log('A) member search ok');

    // B) Thread edit.
    await openFold('threadToolBox');
    await setValue('#apiChannel', THREAD);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #Guide Talk.');
    await host.locator('[data-act="loadThreadInfo"]').click();
    await waitUntil(() => state.threadReads.length === 2, 8000, 'thread load');
    assert.equal(state.threadReads[1].url, 'https://discord.com/api/v9/channels/' + THREAD);
    assert.equal(state.threadReads[1].headers.authorization, TOKEN);
    await waitNotice('Thread loaded.');
    assert.match(await text('#threadEditNote'), /Editing #Guide Talk\./);
    assert.equal(await host.locator('#threadEditName').inputValue(), 'Guide Talk');
    assert.equal(await host.locator('#threadEditLocked').isChecked(), false);
    assert.equal(await host.locator('#threadEditArchive').inputValue(), '1440');
    assert.equal(await host.locator('#threadEditSlow').inputValue(), '0');
    assert.equal(await text('#threadEditHint'), 'no changes yet');
    await setValue('#threadEditName', 'New Talk');
    assert.equal(await text('#threadEditHint'), 'renames to "New Talk"');
    await setSwitch('threadEditLocked', true);
    assert.match(await text('#threadEditHint'), /renames to "New Talk" · locks the thread/);
    await setValue('#threadEditArchive', '4320');
    assert.match(await text('#threadEditHint'), /archive after 3 days/);
    await setValue('#threadEditSlow', '5');
    assert.match(await text('#threadEditHint'), /slowmode 5 s/);
    await host.locator('[data-act="saveThreadInfo"]').click();
    await waitUntil(() => state.threadPatches.length === 1, 8000, 'thread patch');
    const patch = state.threadPatches[0];
    assert.equal(patch.url, 'https://discord.com/api/v9/channels/' + THREAD);
    assert.equal(patch.headers.authorization, TOKEN);
    assert.deepEqual(patch.body, { name: 'New Talk', locked: true, auto_archive_duration: 4320, rate_limit_per_user: 5 });
    await waitNotice('Thread updated.');
    assert.match(await text('#threadEditNote'), /Saved #New Talk\./);
    assert.match(await text('#log'), /updated thread #New Talk \(/);
    assert.equal(await text('#threadEditHint'), 'no changes yet');
    await host.locator('[data-act="saveThreadInfo"]').click();
    await waitNotice('Nothing changed.');
    assert.equal(state.threadPatches.length, 1, 'no changes makes no request');
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await host.locator('[data-act="loadThreadInfo"]').click();
    await waitNotice('This channel is not a thread.');
    assert.match(await text('#threadEditNote'), /This channel is not a thread\./);
    console.log('B) thread edit ok');

    // C) Thread members.
    await setValue('#apiChannel', THREAD);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #New Talk.');
    await host.locator('[data-act="loadThreadMembers"]').click();
    await waitUntil(() => state.memberListReads.length === 1, 8000, 'member list');
    assert.equal(state.memberListReads[0].url, 'https://discord.com/api/v9/channels/' + THREAD + '/thread-members?with_member=true&limit=100');
    assert.equal(state.memberListReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 thread members.');
    assert.match(await text('#threadMembersNote'), /2 members loaded\./);
    assert.equal(await host.locator('#threadMemberList .thread-member-row').count(), 2);
    const threadMemberText = await text('#threadMemberList');
    assert.match(threadMemberText, /@Bobby/);
    assert.match(threadMemberText, /ID 300234059000000001 · @bob/);
    assert.match(threadMemberText, /joined 2026-12-20/);
    assert.match(threadMemberText, /@ann/);
    await setValue('#threadMemberUser', 'abc');
    assert.match(await text('#threadMembersHint'), /user ID must be 15 to 22 digits/);
    await host.locator('[data-act="addThreadMember"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    assert.equal(state.memberAdds.length, 0, 'bad user ID makes no request');
    await setValue('#threadMemberUser', USER3);
    assert.equal(await text('#threadMembersHint'), 'adds or loads user ' + USER3);
    await host.locator('[data-act="addThreadMember"]').click();
    await waitUntil(() => state.memberAdds.length === 1, 8000, 'member add');
    assert.equal(state.memberAdds[0].url, 'https://discord.com/api/v9/channels/' + THREAD + '/thread-members/' + USER3);
    assert.equal(state.memberAdds[0].headers.authorization, TOKEN);
    await waitNotice('Added user ' + USER3 + ' to the thread.');
    assert.match(await text('#log'), new RegExp('added thread member ' + USER3));
    assert.equal(await host.locator('#threadMemberList .thread-member-row').count(), 3);
    assert.match(await text('#threadMembersNote'), /3 members loaded\./);
    await host.locator('[data-act="removeThreadMember"][data-id="' + USER + '"]').click();
    await waitNotice('Press remove again to remove @Bobby from the thread.');
    assert.equal(await host.locator('[data-act="removeThreadMember"][data-id="' + USER + '"]').innerText(), 'sure?');
    assert.equal(state.memberRemoves.length, 0, 'first remove press makes no request');
    await host.locator('[data-act="removeThreadMember"][data-id="' + USER + '"]').click();
    await waitUntil(() => state.memberRemoves.length === 1, 8000, 'member remove');
    assert.equal(state.memberRemoves[0].url, 'https://discord.com/api/v9/channels/' + THREAD + '/thread-members/' + USER);
    assert.equal(state.memberRemoves[0].headers.authorization, TOKEN);
    await waitNotice('Removed @Bobby from the thread.');
    assert.match(await text('#log'), /removed thread member @Bobby \(/);
    assert.equal(await host.locator('#threadMemberList .thread-member-row').count(), 2);
    assert.match(await text('#threadMembersNote'), /2 members loaded\./);
    state.memberListEmpty = true;
    await host.locator('[data-act="loadThreadMembers"]').click();
    await waitUntil(() => state.memberListReads.length === 2, 8000, 'empty member list');
    await waitNotice('No thread members.');
    assert.match(await text('#threadMembersNote'), /No thread members\./);
    assert.equal(await host.locator('#threadMemberList').isHidden(), true);
    state.memberListEmpty = false;
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await host.locator('[data-act="loadThreadMembers"]').click();
    await waitNotice('Use a thread ID in the channel field first.');
    assert.match(await text('#threadMembersNote'), /Use a thread ID in the channel field first\./);
    assert.equal(state.memberListReads.length, 2, 'non-thread makes no member request');
    console.log('C) thread members ok');

    // D) Reload and clear saved.
    state.members = THREAD_MEMBERS();
    await setValue('#apiChannel', THREAD);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #New Talk.');
    await openFold('membersBox');
    await setValue('#memberQuery', 'bob');
    await host.locator('[data-act="searchMembers"]').click();
    await waitUntil(() => state.memberReads.length === 3, 8000, 'member search before reload');
    await waitNotice('Found 2 members.');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadThreadInfo"]').click();
    await waitUntil(() => state.threadReads.length === 5, 8000, 'thread load before reload');
    await waitNotice('Thread loaded.');
    await host.locator('[data-act="loadThreadMembers"]').click();
    await waitUntil(() => state.memberListReads.length === 3, 8000, 'member list before reload');
    await waitNotice('Loaded 2 thread members.');
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    assert.equal(await host.locator('#memberQuery').inputValue(), '');
    assert.match(await host.locator('#membersHint').textContent(), /optional · find or list server members/);
    assert.match(await host.locator('#membersNote').textContent(), /Search the server members with a saved token\./);
    assert.equal(await host.locator('#memberList .member-row').count(), 0);
    assert.equal(await host.locator('#threadEditName').inputValue(), '');
    assert.equal(await host.locator('#threadEditLocked').isChecked(), false);
    assert.equal(await host.locator('#threadEditArchive').inputValue(), '');
    assert.equal(await host.locator('#threadEditSlow').inputValue(), '0');
    assert.match(await host.locator('#threadEditHint').textContent(), /optional · rename, lock or set slowmode/);
    assert.match(await host.locator('#threadEditNote').textContent(), /Load the target thread to edit it\./);
    assert.equal(await host.locator('#threadMemberUser').inputValue(), '');
    assert.match(await host.locator('#threadMembersHint').textContent(), /optional · list, add, load or remove thread members/);
    assert.match(await host.locator('#threadMembersNote').textContent(), /Load the thread members with a saved token\./);
    assert.equal(await host.locator('#threadMemberList .thread-member-row').count(), 0);
    await ensureAdvanced();
    await host.locator('[data-tab="compose"]').click();
    await openFold('membersBox');
    await setValue('#memberQuery', 'bob');
    await openFold('threadToolBox');
    await setValue('#threadEditName', 'abc');
    await setValue('#threadMemberUser', 'abc');
    await host.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host.locator('#memberQuery').inputValue(), '');
    assert.equal(await host.locator('#threadEditName').inputValue(), '');
    assert.equal(await host.locator('#threadEditLocked').isChecked(), false);
    assert.equal(await host.locator('#threadEditArchive').inputValue(), '');
    assert.equal(await host.locator('#threadEditSlow').inputValue(), '0');
    assert.equal(await host.locator('#threadMemberUser').inputValue(), '');
    assert.match(await host.locator('#membersHint').textContent(), /optional · find or list server members/);
    assert.match(await host.locator('#threadEditHint').textContent(), /optional · rename, lock or set slowmode/);
    assert.match(await host.locator('#threadMembersHint').textContent(), /optional · list, add, load or remove thread members/);
    assert.match(await host.locator('#membersNote').textContent(), /Search the server members with a saved token\./);
    assert.match(await host.locator('#threadEditNote').textContent(), /Load the target thread to edit it\./);
    assert.match(await host.locator('#threadMembersNote').textContent(), /Load the thread members with a saved token\./);
    await openFold('membersBox');
    await host.locator('[data-act="searchMembers"]').click();
    await waitNotice('Add a token in token mode to search members.');
    await openFold('threadToolBox');
    await host.locator('[data-act="loadThreadInfo"]').click();
    await waitNotice('Add a token in token mode to load the thread.');
    await host.locator('[data-act="loadThreadMembers"]').click();
    await waitNotice('Add a token in token mode to load thread members.');
    console.log('D) reload and clear saved ok');

    // E) Renders.
    state.members = THREAD_MEMBERS();
    await tokenSetup(t);
    await openFold('membersBox');
    await setValue('#memberQuery', 'bob');
    await host.locator('[data-act="searchMembers"]').click();
    await waitUntil(() => state.memberReads.length === 4, 8000, 'member search for render');
    await waitNotice('Found 2 members.');
    await openFold('threadToolBox');
    await setValue('#apiChannel', THREAD);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #New Talk.');
    await host.locator('[data-act="loadThreadInfo"]').click();
    await waitUntil(() => state.threadReads.length === 7, 8000, 'thread load for render');
    await waitNotice('Thread loaded.');
    await host.locator('[data-act="loadThreadMembers"]').click();
    await waitUntil(() => state.memberListReads.length === 4, 8000, 'member list for render');
    await waitNotice('Loaded 2 thread members.');
    await setValue('#messages', '**gm chat** members and threads are ready\n> dry run keeps this safe');
    await setValue('#maxSends', '2');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    for (const size of [
      { width: 1920, height: 1080, file: 'panel-round129-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round129-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round129-390x844.png' },
    ]) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.evaluate(() => {
        const box = document.querySelector('#discord-spammer-host #membersBox');
        if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'center' });
        window.scrollTo(0, 0);
      });
      await page.waitForTimeout(240);
      const fit = await page.evaluate(() => {
        const shellNode = document.querySelector('#discord-spammer-host .shell');
        const s = shellNode.getBoundingClientRect();
        const boxes = ['membersBox', 'threadToolBox'].map((id) => {
          const node = document.querySelector('#discord-spammer-host #' + id);
          const b = node.getBoundingClientRect();
          return {
            id,
            inside: b.left >= s.left - 1 && b.right <= s.right + 1,
            noSideScroll: node.scrollWidth <= node.clientWidth + 1,
          };
        });
        return {
          boxes,
          noSideScroll: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
          shellNoSideScroll: shellNode.scrollWidth <= shellNode.clientWidth + 1,
        };
      });
      for (const box of fit.boxes) {
        assert.equal(box.inside, true, size.file + ': ' + box.id + ' fits inside the shell');
        assert.equal(box.noSideScroll, true, size.file + ': ' + box.id + ' has no sideways scroll');
      }
      assert.equal(fit.noSideScroll, true, size.file + ': no sideways scroll');
      assert.equal(fit.shellNoSideScroll, true, size.file + ': the shell has no sideways scroll');
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #membersBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round129-members-1440x900.png') });
    console.log('render: panel-round129-members-1440x900.png');
    await page.evaluate(() => {
      const box = document.querySelector('#discord-spammer-host #threadToolBox');
      if (box && typeof box.scrollIntoView === 'function') box.scrollIntoView({ block: 'start' });
    });
    await page.waitForTimeout(240);
    await page.screenshot({ path: path.join(outDir, 'panel-round129-thread-1440x900.png') });
    console.log('render: panel-round129-thread-1440x900.png');

    if (t.errors.length) throw new Error('page errors: ' + t.errors.join(' | '));
    console.log('round129 ok · server member search, thread edit and thread members');
    await t.context.close();
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error('round129:', error.message); process.exit(1); });
