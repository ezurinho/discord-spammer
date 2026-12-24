'use strict';

// Round 140, real check in headless Chromium (preview.html, mock Discord):
// A) Moderation: load one ban by user ID, copy, 404, 403 and bad input.
// B) Members: list members with limit and after, roles count, copy, mention, errors.
// C) Threads: load one thread member with member details, errors.
// D) Edit a message: load a webhook message in webhook mode, empty text, errors.
// E) Emojis: get one emoji by ID, fill edit fields, errors.
// F) User: guild tag on the user card and the profile card.
// G) Reload and clear saved.
// H) Renders at 1920, 1440 and 390 px plus the members, ban, thread member, webhook message and emoji folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const THREAD = '123456789012345679';
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const USER3 = '300234059000000003';
const ROLE = '323456789012345678';
const MESSAGE = '423456789012345678';
const EMOJI = '523456789012345678';
const WEBHOOK = '623456789012345678';
const TOKEN = 'test-token.payload.signature';
const WEBHOOK_URL = 'https://discord.com/api/webhooks/' + WEBHOOK + '/secret-token';

const BAN_OBJ = () => ({
  reason: 'spam links',
  user: { id: USER, username: 'ana', global_name: 'Ana', bot: false },
});
const MEMBERS = () => [
  { user: { id: USER2, username: 'bob', global_name: 'Bob', bot: false }, nick: 'Bobby', joined_at: '2026-12-01T10:00:00.000Z', roles: [ROLE] },
  { user: { id: USER3, username: 'cara', global_name: 'Cara', bot: true }, joined_at: '2026-12-02T10:00:00.000Z', roles: [] },
];
const THREAD_MEMBER_OBJ = () => ({
  id: THREAD,
  user_id: USER,
  join_timestamp: '2026-12-20T10:00:00.000Z',
  flags: 1,
  member: { user: { id: USER, username: 'ana', global_name: 'Ana', bot: false }, nick: 'Anita', roles: [ROLE] },
});
const WEBHOOK_MESSAGE_OBJ = () => ({
  id: MESSAGE,
  content: 'hello from the hook',
  author: { username: 'Announce', global_name: 'Announce' },
  timestamp: '2026-12-23T10:00:00.000Z',
  embeds: [{ title: 'one' }],
  attachments: [{ id: '1' }, { id: '2' }],
});
const EMOJI_OBJ = () => ({ id: EMOJI, name: 'party', animated: true, roles: [ROLE], available: true });
const USER_OBJ = () => ({
  id: USER,
  username: 'ana',
  global_name: 'Ana',
  bot: false,
  primary_guild: { identity_guild_id: GUILD, identity_enabled: true, tag: 'DISC', badge: 'abc' },
});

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
    const forbidden = () => route.fulfill({ status: 403, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Missing Permissions', code: 50013 }) });
    const missing = () => route.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Unknown', code: 10000 }) });
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });

    // Webhook routes: /api/webhooks/{id}/{token}/messages/{message}.
    if (parts[1] === 'api' && parts[2] === 'v9' && parts[3] === 'webhooks' && parts[4] === WEBHOOK) {
      if (req.method() === 'GET' && parts[6] === 'messages' && parts[7]) {
        state.webhookMessageReads.push({ url: req.url(), headers: req.headers() });
        if (state.webhookMessageInvalid) return route.fulfill({ status: 401, contentType: 'application/json', headers: cors, body: JSON.stringify({ message: 'Invalid Webhook Token', code: 50027 }) });
        if (state.webhookMessageMissing) return missing();
        if (state.webhookMessageEmpty) return json({ id: MESSAGE, content: '', author: { username: 'Announce' }, embeds: [], attachments: [] });
        return json(WEBHOOK_MESSAGE_OBJ());
      }
      return json({ id: WEBHOOK, name: 'Announce', channel_id: A });
    }

    if (parts[1] === 'api' && parts[2] === 'v9') {
      // Current user.
      if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me') {
        state.meReads.push({ url: req.url(), headers: req.headers() });
        return json({ id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false, primary_guild: { identity_guild_id: GUILD, identity_enabled: true, tag: 'DISC', badge: 'abc' } });
      }
      // One user.
      if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === USER) {
        state.userReads.push({ url: req.url(), headers: req.headers() });
        return json(USER_OBJ());
      }
      // One ban.
      if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'bans' && parts[6]) {
        state.banReads.push({ url: req.url(), headers: req.headers(), userId: parts[6] });
        if (state.banForbidden) return forbidden();
        if (state.banMissing || parts[6] !== USER) return missing();
        return json(BAN_OBJ());
      }
      // List members.
      if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts.length === 6) {
        state.memberListReads.push({ url: req.url(), headers: req.headers(), q: Object.fromEntries(url.searchParams.entries()) });
        if (state.memberListForbidden) return forbidden();
        if (state.memberListEmpty) return json([]);
        return json(MEMBERS());
      }
      // Emoji list and one emoji.
      if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'emojis') {
        if (parts[6]) {
          state.emojiReads.push({ url: req.url(), headers: req.headers(), emojiId: parts[6] });
          if (state.emojiForbidden) return forbidden();
          if (state.emojiMissing || parts[6] !== EMOJI) return missing();
          return json(EMOJI_OBJ());
        }
        return json([EMOJI_OBJ()]);
      }
      // Thread channel.
      if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === THREAD && parts.length === 5) {
        state.channelReads.push({ url: req.url(), headers: req.headers() });
        return json({ id: THREAD, name: 'New Talk', type: 11, guild_id: GUILD, parent_id: A, thread_metadata: { archived: false, locked: false, auto_archive_duration: 1440 } });
      }
      // One thread member.
      if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === THREAD && parts[5] === 'thread-members' && parts[6]) {
        state.threadMemberReads.push({ url: req.url(), headers: req.headers(), userId: parts[6] });
        if (state.threadMemberForbidden) return forbidden();
        if (state.threadMemberMissing || parts[6] !== USER) return missing();
        return json(THREAD_MEMBER_OBJ());
      }
      // Text channel.
      if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A) {
        state.channelReads.push({ url: req.url(), headers: req.headers() });
        return json({ id: A, name: 'general', type: 0, guild_id: GUILD });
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

async function webhookSetup(t) {
  const { host, setValue, setSwitch, ensureAdvanced } = t;
  await ensureAdvanced();
  await host.locator('[data-tab="compose"]').click();
  await host.locator('[data-api-mode="webhook"]').click();
  await setValue('#apiWebhook', WEBHOOK_URL);
  await setValue('#webhookName', '');
  await setValue('#webhookAvatar', '');
  await setValue('#webhookThreadName', '');
  await setValue('#webhookTags', '');
  await host.locator('[data-tab="timing"]').click();
  await host.locator('[data-pace="rage"]').click();
  await setSwitch('typing', false);
  await setSwitch('dryRun', false);
  await setSwitch('crosspost', false);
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
    banReads: [], memberListReads: [], threadMemberReads: [], webhookMessageReads: [], emojiReads: [], userReads: [], meReads: [], channelReads: [],
    banForbidden: false, banMissing: false,
    memberListForbidden: false, memberListEmpty: false,
    threadMemberForbidden: false, threadMemberMissing: false,
    webhookMessageInvalid: false, webhookMessageMissing: false, webhookMessageEmpty: false,
    emojiForbidden: false, emojiMissing: false,
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, openFold } = t;

    // A) Ban lookup.
    await tokenSetup(t);
    await openFold('modBox');
    await setValue('#modUserId', USER);
    await host.locator('[data-act="loadBan"]').click();
    await waitUntil(() => state.banReads.length === 1, 8000, 'load ban');
    assert.equal(state.banReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/bans/' + USER);
    assert.equal(state.banReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded ban for @Ana.');
    assert.match(await text('#modNote'), /Loaded ban for @Ana\./);
    const banText = await text('#banLookupList');
    assert.match(banText, /@Ana/);
    assert.match(banText, /ID 300234059000000001 · @ana/);
    assert.match(banText, /reason: spam links/);
    await host.locator('#banLookupList [data-act="copyBanId"]').click();
    await waitNotice('User ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), USER);
    await setValue('#modUserId', 'bad');
    await host.locator('[data-act="loadBan"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    assert.equal(state.banReads.length, 1, 'bad user ID makes no request');
    await setValue('#modUserId', USER2);
    state.banMissing = true;
    await host.locator('[data-act="loadBan"]').click();
    await waitNotice('This user is not banned.');
    assert.equal(await host.locator('#banLookupList').isHidden(), true, 'missing ban hides the card');
    state.banMissing = false;
    state.banForbidden = true;
    await host.locator('[data-act="loadBan"]').click();
    await waitNotice('No permission to read bans.');
    state.banForbidden = false;
    console.log('A) ban lookup ok');

    // B) List members.
    await openFold('membersBox');
    await setValue('#memberListLimit', '2');
    await setValue('#memberListAfter', USER);
    assert.equal(await text('#membersHint'), 'lists 2 members after ' + USER);
    await host.locator('[data-act="listMembers"]').click();
    await waitUntil(() => state.memberListReads.length === 1, 8000, 'list members');
    assert.equal(state.memberListReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/members?limit=2&after=' + USER);
    assert.equal(state.memberListReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded 2 members.');
    assert.match(await text('#membersNote'), /2 members loaded\./);
    assert.equal(await host.locator('#memberList .member-row').count(), 2);
    const memberText = await text('#memberList');
    assert.match(memberText, /@Bobby/);
    assert.match(memberText, /ID 300234059000000002 · @bob · 1 role/);
    assert.match(memberText, /joined 2026-12-01/);
    assert.match(memberText, /@Cara/);
    assert.match(memberText, /bot/);
    await host.locator('#memberList [data-act="copyMemberId"]').first().click();
    await waitNotice('User ID copied.');
    assert.equal(await page.evaluate(() => window.__copied), USER2);
    await host.locator('#memberList [data-act="mentionMember"]').first().click();
    await waitNotice('Mention @Bobby added.');
    await setValue('#memberListLimit', '0');
    assert.match(await text('#membersHint'), /limit must be 1 to 1000/);
    await host.locator('[data-act="listMembers"]').click();
    await waitNotice('Member limit must be 1 to 1000.');
    assert.equal(state.memberListReads.length, 1, 'bad limit makes no request');
    await setValue('#memberListLimit', '25');
    await setValue('#memberListAfter', 'bad');
    assert.match(await text('#membersHint'), /after user ID must be 15 to 22 digits/);
    await host.locator('[data-act="listMembers"]').click();
    await waitNotice('After user ID must be 15 to 22 digits.');
    await setValue('#memberListAfter', '');
    state.memberListEmpty = true;
    await host.locator('[data-act="listMembers"]').click();
    await waitNotice('No members found.');
    assert.equal(await host.locator('#memberList').isHidden(), true, 'empty list hides the rows');
    state.memberListEmpty = false;
    state.memberListForbidden = true;
    await host.locator('[data-act="listMembers"]').click();
    await waitNotice('No permission to list members. Bots need the GUILD_MEMBERS intent.');
    state.memberListForbidden = false;
    console.log('B) list members ok');

    // C) Thread member lookup.
    await setValue('#apiChannel', THREAD);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #New Talk.');
    await openFold('threadToolBox');
    await setValue('#threadMemberUser', USER);
    assert.equal(await text('#threadMembersHint'), 'adds or loads user ' + USER);
    await host.locator('[data-act="loadThreadMember"]').click();
    await waitUntil(() => state.threadMemberReads.length === 1, 8000, 'load thread member');
    assert.equal(state.threadMemberReads[0].url, 'https://discord.com/api/v9/channels/' + THREAD + '/thread-members/' + USER + '?with_member=true');
    assert.equal(state.threadMemberReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded thread member @Anita.');
    assert.match(await text('#threadMembersNote'), /Loaded thread member @Anita\./);
    assert.equal(await host.locator('#threadMemberList .thread-member-row').count(), 1);
    const threadMemberText = await text('#threadMemberList');
    assert.match(threadMemberText, /@Anita/);
    assert.match(threadMemberText, /ID 300234059000000001 · @ana/);
    assert.match(threadMemberText, /joined 2026-12-20 · flags 1 · 1 role/);
    await setValue('#threadMemberUser', 'bad');
    await host.locator('[data-act="loadThreadMember"]').click();
    await waitNotice('User ID must be 15 to 22 digits.');
    assert.equal(state.threadMemberReads.length, 1, 'bad user ID makes no request');
    await setValue('#threadMemberUser', USER2);
    state.threadMemberMissing = true;
    await host.locator('[data-act="loadThreadMember"]').click();
    await waitNotice('That user is not in this thread.');
    state.threadMemberMissing = false;
    state.threadMemberForbidden = true;
    await host.locator('[data-act="loadThreadMember"]').click();
    await waitNotice('No permission to read thread members.');
    state.threadMemberForbidden = false;
    await setValue('#apiChannel', A);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #general.');
    await host.locator('[data-act="loadThreadMember"]').click();
    await waitNotice('Use a thread ID in the channel field first.');
    console.log('C) thread member lookup ok');

    // D) Webhook message lookup.
    await webhookSetup(t);
    await openFold('editBox');
    assert.equal(await host.locator('[data-act="loadWebhookMessage"]').isVisible(), true, 'load webhook message shows in webhook mode');
    await setValue('#editMessageId', MESSAGE);
    await setValue('#editThreadId', THREAD);
    await host.locator('[data-act="loadWebhookMessage"]').click();
    await waitUntil(() => state.webhookMessageReads.length === 1, 8000, 'load webhook message');
    assert.equal(state.webhookMessageReads[0].url, 'https://discord.com/api/v9/webhooks/' + WEBHOOK + '/secret-token/messages/' + MESSAGE + '?thread_id=' + THREAD);
    assert.equal(state.webhookMessageReads[0].headers.authorization, undefined, 'webhook message read sends no auth header');
    await waitNotice('Loaded webhook message ' + MESSAGE + ' from @Announce · 1 embed · 2 files.');
    assert.equal(await host.locator('#editText').inputValue(), 'hello from the hook');
    assert.match(await text('#editLoadNote'), /Loaded webhook message/);
    assert.match(await text('#editHint'), /edits webhook message/);
    state.webhookMessageEmpty = true;
    await host.locator('[data-act="loadWebhookMessage"]').click();
    await waitNotice('Webhook message ' + MESSAGE + ' has no text.');
    state.webhookMessageEmpty = false;
    await setValue('#editMessageId', 'bad');
    await host.locator('[data-act="loadWebhookMessage"]').click();
    await waitNotice('Edit message ID must be 15 to 22 digits.');
    await setValue('#editMessageId', MESSAGE);
    await setValue('#editThreadId', 'bad');
    await host.locator('[data-act="loadWebhookMessage"]').click();
    await waitNotice('Thread ID must be 15 to 22 digits.');
    await setValue('#editThreadId', '');
    state.webhookMessageMissing = true;
    await host.locator('[data-act="loadWebhookMessage"]').click();
    await waitNotice('Webhook message not found.');
    state.webhookMessageMissing = false;
    state.webhookMessageInvalid = true;
    await host.locator('[data-act="loadWebhookMessage"]').click();
    await waitNotice('Webhook token is invalid.');
    state.webhookMessageInvalid = false;
    console.log('D) webhook message lookup ok');

    // E) Get emoji.
    await tokenSetup(t);
    await openFold('emojiManageBox');
    await setValue('#emId', EMOJI);
    await host.locator('[data-act="getEmoji"]').click();
    await waitUntil(() => state.emojiReads.length === 1, 8000, 'get emoji');
    assert.equal(state.emojiReads[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/emojis/' + EMOJI);
    assert.equal(state.emojiReads[0].headers.authorization, TOKEN);
    await waitNotice('Loaded emoji party.');
    assert.match(await text('#emEditNote'), /Loaded emoji party\./);
    assert.equal(await host.locator('#emEditName').inputValue(), 'party');
    assert.equal(await host.locator('#emEditRoles').inputValue(), ROLE);
    const emojiText = await text('#emList');
    assert.match(emojiText, /party/);
    assert.match(emojiText, /<a:party:/);
    await setValue('#emId', 'bad');
    await host.locator('[data-act="getEmoji"]').click();
    await waitNotice('Emoji ID must be 15 to 22 digits.');
    assert.equal(state.emojiReads.length, 1, 'bad emoji ID makes no request');
    await setValue('#emId', USER2);
    state.emojiMissing = true;
    await host.locator('[data-act="getEmoji"]').click();
    await waitNotice('Emoji not found.');
    state.emojiMissing = false;
    state.emojiForbidden = true;
    await host.locator('[data-act="getEmoji"]').click();
    await waitNotice('No permission to read that emoji.');
    state.emojiForbidden = false;
    console.log('E) get emoji ok');

    // F) Guild tag on the user card and the profile card.
    await openFold('userBox');
    await setValue('#userLookupId', USER);
    await host.locator('[data-act="getUser"]').click();
    await waitUntil(() => state.userReads.length === 1, 8000, 'get user');
    await waitNotice('Loaded user @ana.');
    assert.match(await text('#userLookupList'), /tag DISC/);
    await openFold('profileBox');
    await host.locator('[data-act="loadProfile"]').click();
    await waitUntil(() => state.meReads.length >= 1, 8000, 'load profile');
    await waitNotice('Loaded profile @ezur.');
    assert.match(await text('#profileList'), /tag DISC/);
    console.log('F) guild tag ok');

    // G) Reload and clear saved.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host2 = page.locator('#discord-spammer-host');
    assert.equal(await host2.locator('#memberListLimit').inputValue(), '25');
    assert.equal(await host2.locator('#memberListAfter').inputValue(), '');
    assert.equal(await host2.locator('#banLookupList').isHidden(), true);
    assert.equal(await host2.locator('#threadMemberList .thread-member-row').count(), 0);
    assert.equal(await host2.locator('#emEditName').inputValue(), '');
    assert.equal(await host2.locator('#editText').inputValue(), '');
    await host2.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    await openFold('membersBox');
    await host2.locator('[data-act="listMembers"]').click();
    await waitNotice('Add a token in token mode to list members.');
    await openFold('modBox');
    await host2.locator('[data-act="loadBan"]').click();
    await waitNotice('Add a token in token mode to load a ban.');
    await openFold('threadToolBox');
    await host2.locator('[data-act="loadThreadMember"]').click();
    await waitNotice('Add a token in token mode to load a thread member.');
    await openFold('emojiManageBox');
    await host2.locator('[data-act="getEmoji"]').click();
    await waitNotice('Add a token in token mode to get an emoji.');
    assert.equal(await host2.locator('#memberListLimit').inputValue(), '25');
    assert.equal(await host2.locator('#memberListAfter').inputValue(), '');
    assert.match(await host2.locator('#membersHint').textContent(), /optional · find or list server members/);
    assert.match(await host2.locator('#threadMembersHint').textContent(), /optional · list, add, load or remove thread members/);
    assert.match(await host2.locator('#emHint').textContent(), /optional · list, add, get, edit or delete server emojis/);
    console.log('G) reload and clear saved ok');

    // H) Renders.
    await tokenSetup(t);
    const clickLoad = async (act, counter, label) => {
      const before = counter.length;
      await host.locator('[data-act="' + act + '"]').click();
      await waitUntil(() => counter.length > before, 8000, label);
    };
    await openFold('membersBox');
    await clickLoad('listMembers', state.memberListReads, 'members for render');
    await openFold('modBox');
    await setValue('#modUserId', USER);
    await clickLoad('loadBan', state.banReads, 'ban for render');
    await setValue('#apiChannel', THREAD);
    await host.locator('[data-act="checkChannel"]').click();
    await waitNotice('Channel checked: #New Talk.');
    await openFold('threadToolBox');
    await setValue('#threadMemberUser', USER);
    await clickLoad('loadThreadMember', state.threadMemberReads, 'thread member for render');
    await openFold('emojiManageBox');
    await setValue('#emId', EMOJI);
    await clickLoad('getEmoji', state.emojiReads, 'emoji for render');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await openFold('membersBox');
    await host.locator('#memberList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round140-members-1440x900.png') });
    console.log('render: panel-round140-members-1440x900.png');
    await openFold('modBox');
    await host.locator('#banLookupList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round140-ban-1440x900.png') });
    console.log('render: panel-round140-ban-1440x900.png');
    await openFold('threadToolBox');
    await host.locator('#threadMemberList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round140-thread-member-1440x900.png') });
    console.log('render: panel-round140-thread-member-1440x900.png');
    await openFold('emojiManageBox');
    await host.locator('#emList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round140-emoji-1440x900.png') });
    console.log('render: panel-round140-emoji-1440x900.png');
    await webhookSetup(t);
    await openFold('editBox');
    await setValue('#editMessageId', MESSAGE);
    await setValue('#editThreadId', THREAD);
    await clickLoad('loadWebhookMessage', state.webhookMessageReads, 'webhook message for render');
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round140-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round140-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round140-390x844.png' },
    ];
    for (const size of sizes) {
      await page.setViewportSize({ width: size.width, height: size.height });
      await page.waitForTimeout(250);
      await page.screenshot({ path: path.join(outDir, size.file) });
      console.log('render:', size.file);
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await openFold('editBox');
    await host.locator('#editBox').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round140-webhook-message-1440x900.png') });
    console.log('render: panel-round140-webhook-message-1440x900.png');
    assert.deepEqual(t.errors, []);
    console.log('round140 ok · ban lookup, list members, thread member lookup, webhook message lookup, get emoji and guild tag');
    await browser.close();
  } catch (error) {
    console.error('round140 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
