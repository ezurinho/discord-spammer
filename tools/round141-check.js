'use strict';

// Round 141, real check in headless Chromium (preview.html, mock Discord):
// A) Events: create an event with a weekly repeat and check the body and row.
// B) Events: create with monthly, yearly, biweekly, weekday and no repeat.
// C) Events: load an event, fill the repeat fields, save, clear and change the start.
// D) Recent messages: rows show reply, forward, sticker, pin and file extras.
// E) Edit a message: load message and load webhook message show the extras.
// F) Members: search, list and lookup show boosting since and pending.
// G) Reload and clear saved.
// H) Renders at 1920, 1440 and 390 px plus the events, recurrence, recent, members and webhook message folds.
const path = require('node:path');
const fs = require('node:fs');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require(process.env.PLAYWRIGHT_PATH || 'playwright');

const A = '123456789012345678';
const GUILD = '111111111111111111';
const USER = '300234059000000001';
const USER2 = '300234059000000002';
const USER3 = '300234059000000003';
const ROLE = '323456789012345678';
const EVENT = '523456789012345678';
const MESSAGE = '623456789012345678';
const MESSAGE2 = '723456789012345678';
const WEBHOOK = '823456789012345678';
const TOKEN = 'test-token.payload.signature';
const WEBHOOK_URL = 'https://discord.com/api/webhooks/' + WEBHOOK + '/secret-token';

const EVENT_OBJ = () => ({
  id: EVENT,
  guild_id: GUILD,
  channel_id: A,
  name: 'Game night',
  description: 'Bring snacks',
  scheduled_start_time: '2026-12-31T18:00:00.000Z',
  scheduled_end_time: '2026-12-31T20:00:00.000Z',
  status: 1,
  entity_type: 2,
  entity_metadata: null,
  user_count: 3,
  creator_id: USER,
  creator: { id: USER, username: 'ezur', global_name: 'Ezur' },
  image: null,
  recurrence_rule: { start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 1, by_weekday: [2] },
});
const RECENT = () => [
  {
    id: MESSAGE,
    content: 'hello there',
    author: { username: 'bob', global_name: 'Bob' },
    timestamp: '2026-12-23T10:00:00.000Z',
    message_reference: { type: 0 },
    referenced_message: { author: { username: 'ana', global_name: 'Ana' }, content: 'hi' },
    attachments: [{ id: '1' }],
  },
  {
    id: MESSAGE2,
    content: 'forwarded text',
    author: { username: 'ann' },
    timestamp: '2026-12-23T09:00:00.000Z',
    message_reference: { type: 1 },
    message_snapshots: [{ message: { content: 'old news' } }],
    sticker_items: [{ name: 'wave' }],
    pinned: true,
  },
];
const MEMBERS = () => [
  { user: { id: USER2, username: 'bob', global_name: 'Bob', bot: false }, nick: 'Bobby', joined_at: '2026-12-01T10:00:00.000Z', roles: [ROLE], premium_since: '2026-12-05T10:00:00.000Z', pending: false },
  { user: { id: USER3, username: 'cara', global_name: 'Cara', bot: true }, joined_at: '2026-12-02T10:00:00.000Z', roles: [], pending: true },
];
const MEMBER_OBJ = () => ({
  user: { id: USER, username: 'ana', global_name: 'Ana', bot: false },
  nick: 'Anita',
  joined_at: '2026-12-20T10:00:00.000Z',
  roles: [ROLE],
  premium_since: '2026-12-21T10:00:00.000Z',
  pending: true,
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
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) });

    // Webhook message.
    if (parts[1] === 'api' && parts[2] === 'v9' && parts[3] === 'webhooks' && parts[4] === WEBHOOK) {
      if (req.method() === 'GET' && parts[6] === 'messages' && parts[7]) {
        state.webhookMessageReads.push({ url: req.url(), headers: req.headers() });
        return json({
          id: MESSAGE,
          content: 'hello from the hook',
          author: { username: 'Announce', global_name: 'Announce' },
          timestamp: '2026-12-23T10:00:00.000Z',
          embeds: [{ title: 'one' }],
          attachments: [{ id: '1' }, { id: '2' }],
          sticker_items: [{ name: 'party' }],
        });
      }
      return json({ id: WEBHOOK, name: 'Announce', channel_id: A });
    }

    if (parts[1] === 'api' && parts[2] === 'v9') {
      // Current user.
      if (req.method() === 'GET' && parts[3] === 'users' && parts[4] === '@me') {
        state.meReads.push({ url: req.url(), headers: req.headers() });
        return json({ id: USER, username: 'ezur', global_name: 'Ezur', discriminator: '0', bot: false });
      }
      // Scheduled events.
      if (parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'scheduled-events') {
        if (req.method() === 'GET' && parts.length === 6) {
          state.eventReads.push({ url: req.url(), headers: req.headers() });
          return json([state.eventObj]);
        }
        if (req.method() === 'POST' && parts.length === 6) {
          const body = req.postDataJSON();
          state.eventCreates.push({ url: req.url(), headers: req.headers(), body });
          const created = Object.assign({}, EVENT_OBJ(), { id: '923456789012345678', name: body.name, scheduled_start_time: body.scheduled_start_time, scheduled_end_time: body.scheduled_end_time || null, entity_type: body.entity_type, channel_id: body.channel_id || null, entity_metadata: body.entity_metadata || null, recurrence_rule: body.recurrence_rule || null });
          return json(created);
        }
        if (req.method() === 'GET' && parts.length === 7) {
          state.eventGets.push({ url: req.url(), headers: req.headers() });
          return json(state.eventObj);
        }
        if (req.method() === 'PATCH' && parts.length === 7) {
          const body = req.postDataJSON();
          state.eventPatches.push({ url: req.url(), headers: req.headers(), body });
          if (body.name !== undefined) state.eventObj.name = body.name;
          if (body.description !== undefined) state.eventObj.description = body.description;
          if (body.scheduled_start_time !== undefined) state.eventObj.scheduled_start_time = body.scheduled_start_time;
          if (body.scheduled_end_time !== undefined) state.eventObj.scheduled_end_time = body.scheduled_end_time;
          if (body.entity_type !== undefined) state.eventObj.entity_type = body.entity_type;
          if (body.channel_id !== undefined) state.eventObj.channel_id = body.channel_id;
          if (body.entity_metadata !== undefined) state.eventObj.entity_metadata = body.entity_metadata;
          if (body.recurrence_rule !== undefined) state.eventObj.recurrence_rule = body.recurrence_rule;
          return json(state.eventObj);
        }
      }
      // Member search.
      if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6] === 'search') {
        state.memberSearchReads.push({ url: req.url(), headers: req.headers() });
        return json(MEMBERS());
      }
      // Member list.
      if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts.length === 6) {
        state.memberListReads.push({ url: req.url(), headers: req.headers() });
        return json(MEMBERS());
      }
      // One member.
      if (req.method() === 'GET' && parts[3] === 'guilds' && parts[4] === GUILD && parts[5] === 'members' && parts[6]) {
        state.memberReads.push({ url: req.url(), headers: req.headers() });
        return json(MEMBER_OBJ());
      }
      // One message.
      if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages' && parts[6]) {
        state.messageReads.push({ url: req.url(), headers: req.headers() });
        return json(RECENT()[0]);
      }
      // Recent messages.
      if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts[5] === 'messages') {
        state.recentReads.push({ url: req.url(), headers: req.headers() });
        return json(RECENT());
      }
      // Text channel.
      if (req.method() === 'GET' && parts[3] === 'channels' && parts[4] === A && parts.length === 5) {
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
    eventReads: [], eventCreates: [], eventGets: [], eventPatches: [],
    recentReads: [], messageReads: [], webhookMessageReads: [],
    memberSearchReads: [], memberListReads: [], memberReads: [],
    meReads: [], channelReads: [],
    eventObj: EVENT_OBJ(),
  };
  try {
    const t = await openPage(browser, state);
    const { page, host, text, waitNotice, setValue, openFold } = t;

    // A) Create an event with a weekly repeat.
    await tokenSetup(t);
    await openFold('eventsBox');
    await setValue('#eventName', 'Game night');
    await setValue('#eventStart', '2026-12-31T18:00:00Z');
    await setValue('#eventChannel', A);
    await setValue('#eventRecurrence', 'weekly');
    await setValue('#eventWeekday', '2');
    await host.locator('[data-act="createEvent"]').click();
    await waitUntil(() => state.eventCreates.length === 1, 8000, 'create weekly event');
    assert.equal(state.eventCreates[0].url, 'https://discord.com/api/v9/guilds/' + GUILD + '/scheduled-events');
    assert.equal(state.eventCreates[0].headers.authorization, TOKEN);
    assert.deepEqual(state.eventCreates[0].body.recurrence_rule, { start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 1, by_weekday: [2] });
    await waitNotice('Created event "Game night" · every week on Wednesday.');
    assert.match(await text('#eventList'), /every week on Wednesday/);
    assert.equal(await host.locator('#eventRecurrence').inputValue(), 'none');
    assert.equal(await host.locator('#eventWeekday').inputValue(), '0');
    console.log('A) create weekly repeat ok');

    // B) Create with monthly, yearly, biweekly, weekday and no repeat.
    const create = async (name, fields) => {
      const before = state.eventCreates.length;
      await setValue('#eventName', name);
      await setValue('#eventStart', '2026-12-31T18:00:00Z');
      await setValue('#eventChannel', A);
      for (const [id, value] of Object.entries(fields)) await setValue('#' + id, value);
      await host.locator('[data-act="createEvent"]').click();
      await waitUntil(() => state.eventCreates.length > before, 8000, 'create ' + name);
      return state.eventCreates[state.eventCreates.length - 1].body;
    };
    const monthly = await create('Monthly meet', { eventRecurrence: 'monthly', eventNth: '1', eventWeekday: '4' });
    assert.deepEqual(monthly.recurrence_rule, { start: '2026-12-31T18:00:00.000Z', frequency: 1, interval: 1, by_n_weekday: [{ n: 1, day: 4 }] });
    await waitNotice('Created event "Monthly meet" · every month on the first Friday.');
    const yearly = await create('Year meet', { eventRecurrence: 'yearly', eventMonth: '12', eventMonthDay: '31' });
    assert.deepEqual(yearly.recurrence_rule, { start: '2026-12-31T18:00:00.000Z', frequency: 0, interval: 1, by_month: [12], by_month_day: [31] });
    await waitNotice('Created event "Year meet" · every year on Dec 31.');
    const biweekly = await create('Two week meet', { eventRecurrence: 'biweekly', eventWeekday: '0' });
    assert.deepEqual(biweekly.recurrence_rule, { start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 2, by_weekday: [0] });
    await waitNotice('Created event "Two week meet" · every 2 weeks on Monday.');
    const weekdays = await create('Work meet', { eventRecurrence: 'weekdays' });
    assert.deepEqual(weekdays.recurrence_rule, { start: '2026-12-31T18:00:00.000Z', frequency: 3, interval: 1, by_weekday: [0, 1, 2, 3, 4] });
    await waitNotice('Created event "Work meet" · every weekday.');
    const plain = await create('Plain meet', { eventRecurrence: 'none' });
    assert.equal('recurrence_rule' in plain, false, 'no repeat sends no recurrence_rule');
    await waitNotice('Created event "Plain meet".');
    console.log('B) create repeat variants ok');

    // C) Load, edit, clear and change the start of an event repeat.
    await setValue('#eventEditId', EVENT);
    await host.locator('[data-act="loadEvent"]').click();
    await waitUntil(() => state.eventGets.length === 1, 8000, 'load event');
    await waitNotice('Loaded event "Game night". Change fields and save.');
    assert.equal(await host.locator('#eventEditRecurrence').inputValue(), 'weekly');
    assert.equal(await host.locator('#eventEditWeekday').inputValue(), '2');
    assert.equal(await host.locator('#eventEditNth').inputValue(), '1');
    assert.equal(await host.locator('#eventEditMonth').inputValue(), '1');
    assert.equal(await host.locator('#eventEditMonthDay').inputValue(), '1');
    await setValue('#eventEditRecurrence', 'biweekly');
    await setValue('#eventEditWeekday', '0');
    await host.locator('[data-act="saveEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 1, 8000, 'save biweekly');
    assert.deepEqual(state.eventPatches[0].body, { recurrence_rule: { start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 2, by_weekday: [0] } });
    await waitNotice('Saved event "Game night".');
    await setValue('#eventEditRecurrence', 'none');
    await host.locator('[data-act="saveEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 2, 8000, 'clear repeat');
    assert.deepEqual(state.eventPatches[1].body, { recurrence_rule: null });
    await waitNotice('Saved event "Game night".');
    await setValue('#eventEditRecurrence', 'weekly');
    await setValue('#eventEditWeekday', '2');
    await setValue('#eventEditStart', '2027-01-07T18:00:00Z');
    await setValue('#eventEditEnd', '2027-01-07T20:00:00Z');
    await host.locator('[data-act="saveEvent"]').click();
    await waitUntil(() => state.eventPatches.length === 3, 8000, 'save start and repeat');
    assert.equal(state.eventPatches[2].body.scheduled_start_time, '2027-01-07T18:00:00.000Z');
    assert.equal(state.eventPatches[2].body.scheduled_end_time, '2027-01-07T20:00:00.000Z');
    assert.deepEqual(state.eventPatches[2].body.recurrence_rule, { start: '2027-01-07T18:00:00.000Z', frequency: 2, interval: 1, by_weekday: [2] });
    await waitNotice('Saved event "Game night".');
    await host.locator('[data-act="saveEvent"]').click();
    await waitNotice('Nothing changed.');
    console.log('C) edit event repeat ok');

    // D) Recent message extras.
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length === 1, 8000, 'load recent');
    await waitNotice('Loaded 2 messages.');
    const recentText = await text('#recentList');
    assert.match(recentText, /reply to @Ana · 1 file/);
    assert.match(recentText, /forwarded · sticker wave · pinned/);
    console.log('D) recent message extras ok');

    // E) Load message and load webhook message extras.
    await openFold('editBox');
    await setValue('#editMessageId', MESSAGE);
    await host.locator('[data-act="loadEditMessage"]').click();
    await waitUntil(() => state.messageReads.length === 1, 8000, 'load message');
    await waitNotice('Loaded message ' + MESSAGE + ' from @Bob.');
    assert.match(await text('#editLoadNote'), /Loaded message 623456789012345678 from @Bob · reply to @Ana · 1 file\./);
    await webhookSetup(t);
    await openFold('editBox');
    await setValue('#editMessageId', MESSAGE);
    await host.locator('[data-act="loadWebhookMessage"]').click();
    await waitUntil(() => state.webhookMessageReads.length === 1, 8000, 'load webhook message');
    await waitNotice('Loaded webhook message ' + MESSAGE + ' from @Announce · sticker party · 1 embed · 2 files.');
    assert.match(await text('#editLoadNote'), /sticker party · 1 embed · 2 files/);
    console.log('E) load message extras ok');

    // F) Member extras.
    await tokenSetup(t);
    await openFold('membersBox');
    await setValue('#memberQuery', 'bob');
    await host.locator('[data-act="searchMembers"]').click();
    await waitUntil(() => state.memberSearchReads.length === 1, 8000, 'search members');
    await waitNotice('Found 2 members.');
    const searchText = await text('#memberList');
    assert.match(searchText, /boosting since 2026-12-05/);
    assert.match(searchText, /pending/);
    await setValue('#memberListLimit', '2');
    await host.locator('[data-act="listMembers"]').click();
    await waitUntil(() => state.memberListReads.length === 1, 8000, 'list members');
    await waitNotice('Loaded 2 members.');
    const listText = await text('#memberList');
    assert.match(listText, /boosting since 2026-12-05/);
    assert.match(listText, /pending/);
    await setValue('#memberLookupId', USER);
    await host.locator('[data-act="findMember"]').click();
    await waitUntil(() => state.memberReads.length === 1, 8000, 'find member');
    await waitNotice('Found @Anita.');
    const lookupText = await text('#memberList');
    assert.match(lookupText, /boosting since 2026-12-21/);
    assert.match(lookupText, /pending/);
    console.log('F) member extras ok');

    // G) Reload and clear saved.
    await page.reload({ waitUntil: 'load' });
    await page.waitForSelector('#discord-spammer-host .shell');
    const host2 = page.locator('#discord-spammer-host');
    assert.equal(await host2.locator('#eventRecurrence').inputValue(), 'none');
    assert.equal(await host2.locator('#eventEditRecurrence').inputValue(), 'none');
    assert.equal(await host2.locator('#eventEditMonth').inputValue(), '1');
    await host2.locator('[data-act="clearApi"]').click();
    await waitNotice('Saved token, channel and webhook cleared.');
    assert.equal(await host2.locator('#eventRecurrence').inputValue(), 'none');
    assert.equal(await host2.locator('#eventWeekday').inputValue(), '0');
    assert.equal(await host2.locator('#eventNth').inputValue(), '1');
    assert.equal(await host2.locator('#eventMonth').inputValue(), '1');
    assert.equal(await host2.locator('#eventMonthDay').inputValue(), '1');
    assert.equal(await host2.locator('#eventEditRecurrence').inputValue(), 'none');
    console.log('G) reload and clear saved ok');

    // H) Renders.
    await tokenSetup(t);
    await openFold('eventsBox');
    await setValue('#eventName', 'Game night');
    await setValue('#eventStart', '2026-12-31T18:00:00Z');
    await setValue('#eventChannel', A);
    await setValue('#eventRecurrence', 'weekly');
    await setValue('#eventWeekday', '2');
    await host.locator('[data-act="createEvent"]').click();
    await waitNotice('Created event "Game night" · every week on Wednesday.');
    await setValue('#eventEditId', EVENT);
    await host.locator('[data-act="loadEvent"]').click();
    await waitNotice('Loaded event "Game night". Change fields and save.');
    const outDir = path.resolve(__dirname, '..', 'docs', 'renders');
    fs.mkdirSync(outDir, { recursive: true });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    await openFold('eventsBox');
    await host.locator('#eventList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round141-events-1440x900.png') });
    console.log('render: panel-round141-events-1440x900.png');
    await host.locator('#eventEditRecurrence').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round141-recurrence-1440x900.png') });
    console.log('render: panel-round141-recurrence-1440x900.png');
    await openFold('recentBox');
    await host.locator('[data-act="loadRecent"]').click();
    await waitUntil(() => state.recentReads.length >= 2, 8000, 'recent for render');
    await waitNotice('Loaded 2 messages.');
    await host.locator('#recentList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round141-recent-1440x900.png') });
    console.log('render: panel-round141-recent-1440x900.png');
    await openFold('membersBox');
    await setValue('#memberQuery', 'bob');
    await host.locator('[data-act="searchMembers"]').click();
    await waitUntil(() => state.memberSearchReads.length >= 2, 8000, 'members for render');
    await waitNotice('Found 2 members.');
    await host.locator('#memberList').scrollIntoViewIfNeeded();
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(outDir, 'panel-round141-members-1440x900.png') });
    console.log('render: panel-round141-members-1440x900.png');
    await webhookSetup(t);
    await openFold('editBox');
    await setValue('#editMessageId', MESSAGE);
    await host.locator('[data-act="loadWebhookMessage"]').click();
    await waitUntil(() => state.webhookMessageReads.length >= 2, 8000, 'webhook message for render');
    await waitNotice('Loaded webhook message ' + MESSAGE + ' from @Announce · sticker party · 1 embed · 2 files.');
    const sizes = [
      { width: 1920, height: 1080, file: 'panel-round141-1920x1080.png' },
      { width: 1440, height: 900, file: 'panel-round141-1440x900.png' },
      { width: 390, height: 844, file: 'panel-round141-390x844.png' },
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
    await page.screenshot({ path: path.join(outDir, 'panel-round141-webhook-message-1440x900.png') });
    console.log('render: panel-round141-webhook-message-1440x900.png');
    assert.deepEqual(t.errors, []);
    console.log('round141 ok · event recurrence, message extras and member extras');
    await browser.close();
  } catch (error) {
    console.error('round141 failed:', error && error.stack ? error.stack : error);
    await browser.close();
    process.exit(1);
  }
})();
