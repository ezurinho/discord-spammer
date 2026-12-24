'use strict';

// Round 141: event recurrence, message extras and member extras.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../src/api.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const CHANNEL = '123456789012345678';
const GUILD = '223456789012345678';
const USER = '323456789012345678';
const USER2 = '423456789012345678';
const EVENT = '523456789012345678';
const MESSAGE = '623456789012345678';
const MESSAGE2 = '723456789012345678';
const WEBHOOK = '823456789012345678';
const TOKEN = 'test-token.payload.signature';
const BASE = 'https://discord.com/api/v9';
const WEBHOOK_URL = 'https://discord.com/api/webhooks/' + WEBHOOK + '/secret-token';

function mockFetch(status, body, seen) {
  return async (url, options) => {
    if (seen) {
      seen.url = url;
      seen.options = options;
      seen.body = options && options.body && typeof options.body === 'string' ? JSON.parse(options.body) : options && options.body;
    }
    return {
      status,
      headers: {},
      json: async () => body,
      text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
    };
  };
}

// --- API: event recurrence -------------------------------------------------

test('recurrenceRuleFromJson reads frequency, interval, weekdays and months', () => {
  const weekly = api.recurrenceRuleFromJson({ start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 2, by_weekday: [2], count: 4 });
  assert.deepEqual(weekly, {
    start: '2026-12-31T18:00:00.000Z',
    end: '',
    frequency: 2,
    frequencyName: 'weekly',
    interval: 2,
    byWeekday: [2],
    byNWeekday: [],
    byMonth: [],
    byMonthDay: [],
    count: 4,
  });
  const monthly = api.recurrenceRuleFromJson({ frequency: 1, interval: 1, by_n_weekday: [{ n: 3, day: 4 }] });
  assert.deepEqual(monthly.byNWeekday, [{ n: 3, day: 4 }]);
  const yearly = api.recurrenceRuleFromJson({ frequency: 0, interval: 1, by_month: [12], by_month_day: [31] });
  assert.deepEqual(yearly.byMonth, [12]);
  assert.deepEqual(yearly.byMonthDay, [31]);
  assert.equal(api.recurrenceRuleFromJson(null), null);
  assert.equal(api.recurrenceRuleFromJson({ frequency: 9 }), null);
  assert.equal(api.recurrenceRuleFromJson({ frequency: 2, by_weekday: [9, 'x'] }).byWeekday.length, 0);
});

test('recurrenceText names every repeat', () => {
  const text = (raw) => api.recurrenceText(api.recurrenceRuleFromJson(raw));
  assert.equal(text({ frequency: 3, interval: 1 }), 'every day');
  assert.equal(text({ frequency: 3, interval: 1, by_weekday: [0, 1, 2, 3, 4] }), 'every weekday');
  assert.equal(text({ frequency: 3, interval: 1, by_weekday: [5, 6] }), 'Saturday and Sunday');
  assert.equal(text({ frequency: 2, interval: 1, by_weekday: [2] }), 'every week on Wednesday');
  assert.equal(text({ frequency: 2, interval: 2, by_weekday: [0] }), 'every 2 weeks on Monday');
  assert.equal(text({ frequency: 1, interval: 1, by_n_weekday: [{ n: 1, day: 4 }] }), 'every month on the first Friday');
  assert.equal(text({ frequency: 0, interval: 1, by_month: [12], by_month_day: [31] }), 'every year on Dec 31');
  assert.equal(api.recurrenceText(null), '');
});

test('recurrenceRuleBody builds daily, weekdays, weekly, biweekly, monthly and yearly rules', () => {
  const start = '2026-12-31T18:00:00Z';
  assert.deepEqual(api.recurrenceRuleBody({ frequency: 'none' }, start), { ok: true, rule: null });
  assert.deepEqual(api.recurrenceRuleBody({ frequency: 'daily' }, start).rule, { start: '2026-12-31T18:00:00.000Z', frequency: 3, interval: 1 });
  assert.deepEqual(api.recurrenceRuleBody({ frequency: 'weekdays' }, start).rule, { start: '2026-12-31T18:00:00.000Z', frequency: 3, interval: 1, by_weekday: [0, 1, 2, 3, 4] });
  assert.deepEqual(api.recurrenceRuleBody({ frequency: 'weekly', weekday: 2 }, start).rule, { start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 1, by_weekday: [2] });
  assert.deepEqual(api.recurrenceRuleBody({ frequency: 'biweekly', weekday: 0 }, start).rule, { start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 2, by_weekday: [0] });
  assert.deepEqual(api.recurrenceRuleBody({ frequency: 'monthly', nth: 3, weekday: 4 }, start).rule, { start: '2026-12-31T18:00:00.000Z', frequency: 1, interval: 1, by_n_weekday: [{ n: 3, day: 4 }] });
  assert.deepEqual(api.recurrenceRuleBody({ frequency: 'yearly', month: 12, monthDay: 31 }, start).rule, { start: '2026-12-31T18:00:00.000Z', frequency: 0, interval: 1, by_month: [12], by_month_day: [31] });
});

test('recurrenceRuleBody checks the inputs', () => {
  const start = '2026-12-31T18:00:00Z';
  assert.equal(api.recurrenceRuleBody({ frequency: 'weekly' }, '').error, 'Add a start time.');
  assert.equal(api.recurrenceRuleBody({ frequency: 'weekly' }, 'nope').error, 'Start time is not valid.');
  assert.equal(api.recurrenceRuleBody({ frequency: 'bogus' }, start).error, 'Repeat must be none, daily, weekdays, weekly, biweekly, monthly or yearly.');
  assert.equal(api.recurrenceRuleBody({ frequency: 'weekly', weekday: 9 }, start).error, 'Weekday must be Monday to Sunday.');
  assert.equal(api.recurrenceRuleBody({ frequency: 'monthly', nth: 6, weekday: 0 }, start).error, 'Week of month must be 1 to 5.');
  assert.equal(api.recurrenceRuleBody({ frequency: 'yearly', month: 13, monthDay: 1 }, start).error, 'Month must be 1 to 12.');
  assert.equal(api.recurrenceRuleBody({ frequency: 'yearly', month: 1, monthDay: 32 }, start).error, 'Day of month must be 1 to 31.');
});

test('createGuildScheduledEvent sends recurrence_rule', async () => {
  const seen = {};
  const result = await api.createGuildScheduledEvent({
    guildId: GUILD,
    token: TOKEN,
    name: 'Game night',
    start: '2026-12-31T18:00:00Z',
    entityType: 'voice',
    channelId: CHANNEL,
    recurrence: { frequency: 'weekly', weekday: 2 },
    fetchImpl: mockFetch(200, { id: EVENT, name: 'Game night', entity_type: 2, channel_id: CHANNEL, recurrence_rule: { start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 1, by_weekday: [2] } }, seen),
  });
  assert.equal(result.ok, true);
  assert.deepEqual(seen.body.recurrence_rule, { start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 1, by_weekday: [2] });
  assert.equal(result.event.recurrenceText, 'every week on Wednesday');
  const bad = await api.createGuildScheduledEvent({ guildId: GUILD, token: TOKEN, name: 'Game night', start: '2026-12-31T18:00:00Z', entityType: 'voice', channelId: CHANNEL, recurrence: { frequency: 'yearly', month: 13, monthDay: 1 }, fetchImpl: mockFetch(200, {}) });
  assert.equal(bad.error, 'Month must be 1 to 12.');
});

test('modifyGuildScheduledEvent sends and clears recurrence_rule', async () => {
  const seen = {};
  const set = await api.modifyGuildScheduledEvent({
    guildId: GUILD,
    eventId: EVENT,
    token: TOKEN,
    recurrence: { frequency: 'monthly', nth: 1, weekday: 4, start: '2026-12-31T18:00:00Z' },
    fetchImpl: mockFetch(200, { id: EVENT, recurrence_rule: { frequency: 1, interval: 1, by_n_weekday: [{ n: 1, day: 4 }] } }, seen),
  });
  assert.equal(set.ok, true);
  assert.deepEqual(seen.body, { recurrence_rule: { start: '2026-12-31T18:00:00.000Z', frequency: 1, interval: 1, by_n_weekday: [{ n: 1, day: 4 }] } });
  assert.equal(set.event.recurrenceText, 'every month on the first Friday');
  const clear = {};
  const cleared = await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, token: TOKEN, recurrence: null, fetchImpl: mockFetch(200, { id: EVENT }, clear) });
  assert.equal(cleared.ok, true);
  assert.deepEqual(clear.body, { recurrence_rule: null });
  const noStart = await api.modifyGuildScheduledEvent({ guildId: GUILD, eventId: EVENT, token: TOKEN, recurrence: { frequency: 'weekly', weekday: 1 }, fetchImpl: mockFetch(200, {}) });
  assert.equal(noStart.error, 'Add a start time.');
});

test('scheduledEventFromJson reads recurrence_rule', () => {
  const event = api.scheduledEventFromJson({ id: EVENT, name: 'Game night', entity_type: 2, channel_id: CHANNEL, recurrence_rule: { start: '2026-12-31T18:00:00.000Z', frequency: 2, interval: 2, by_weekday: [0] } });
  assert.equal(event.recurrence.frequencyName, 'weekly');
  assert.equal(event.recurrence.interval, 2);
  assert.deepEqual(event.recurrence.byWeekday, [0]);
  assert.equal(event.recurrenceText, 'every 2 weeks on Monday');
  assert.equal(api.scheduledEventFromJson({ id: EVENT }).recurrence, null);
  assert.equal(api.scheduledEventFromJson({ id: EVENT }).recurrenceText, '');
});

// --- API: message extras ---------------------------------------------------

test('messageExtras reads reply, forward, stickers, embeds, files, poll, thread, pin, edit, webhook and command', () => {
  const reply = api.messageExtras({
    message_reference: { type: 0, message_id: MESSAGE2 },
    referenced_message: { author: { username: 'ana', global_name: 'Ana' }, content: 'hi there' },
    sticker_items: [{ name: 'party' }],
    embeds: [{}, {}],
    attachments: [{}],
    poll: { question: { text: 'q' } },
    thread: { id: CHANNEL, name: 'Talk' },
    pinned: true,
    edited_timestamp: '2026-12-23T10:00:00.000Z',
    webhook_id: '1',
    interaction_metadata: { type: 2, name: 'ping' },
  });
  assert.equal(reply.reply, true);
  assert.equal(reply.replyAuthor, 'Ana');
  assert.equal(reply.replyText, 'hi there');
  assert.equal(reply.forwarded, false);
  assert.deepEqual(reply.stickers, ['party']);
  assert.equal(reply.embeds, 2);
  assert.equal(reply.attachments, 1);
  assert.equal(reply.poll, true);
  assert.deepEqual(reply.thread, { id: CHANNEL, name: 'Talk' });
  assert.equal(reply.pinned, true);
  assert.equal(reply.edited, true);
  assert.equal(reply.webhook, true);
  assert.deepEqual(reply.interaction, { type: 2, name: 'ping' });
  const forward = api.messageExtras({ message_reference: { type: 1 }, message_snapshots: [{ message: { content: 'old news' } }] });
  assert.equal(forward.forwarded, true);
  assert.equal(forward.reply, false);
  assert.equal(forward.snapshotText, 'old news');
});

test('messageExtrasText joins the parts', () => {
  const text = api.messageExtrasText(api.messageExtras({ message_reference: { type: 0 }, referenced_message: { author: { username: 'ana' } }, sticker_items: [{ name: 'party' }], embeds: [{}], attachments: [{}, {}], pinned: true, edited_timestamp: 'x' }));
  assert.equal(text, 'reply to @ana · sticker party · 1 embed · 2 files · pinned · edited');
  assert.equal(api.messageExtrasText(api.messageExtras({ message_snapshots: [{ message: { content: 'x' } }], poll: {}, thread: { id: CHANNEL, name: 'Talk' }, interaction_metadata: { name: 'ping' } })), 'forwarded · poll · thread Talk · command /ping');
  assert.equal(api.messageExtrasText(null), '');
});

test('listMessages adds extras to rows', async () => {
  const result = await api.listMessages({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: mockFetch(200, [
      { id: MESSAGE, content: 'hello', author: { username: 'bob' }, timestamp: '2026-12-23T07:00:00.000Z', message_reference: { type: 0 }, referenced_message: { author: { username: 'ana' }, content: 'hi' }, attachments: [{}] },
      { id: MESSAGE2, content: 'plain', author: { username: 'ann' } },
    ]),
  });
  assert.equal(result.ok, true);
  assert.equal(result.messages[0].extrasText, 'reply to @ana · 1 file');
  assert.equal(result.messages[0].extras.reply, true);
  assert.equal(result.messages[1].extrasText, '');
  assert.equal(result.messages[1].extras.reply, false);
});

test('getMessage adds extras to the result', async () => {
  const result = await api.getMessage({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    fetchImpl: mockFetch(200, { id: MESSAGE, content: 'fwd', author: { username: 'bob' }, message_reference: { type: 1 }, message_snapshots: [{ message: { content: 'old' } }], sticker_items: [{ name: 'wave' }] }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.extras.forwarded, true);
  assert.equal(result.extrasText, 'forwarded · sticker wave');
});

test('getWebhookMessage adds extras to the message', async () => {
  const result = await api.getWebhookMessage({
    webhookUrl: WEBHOOK_URL,
    messageId: MESSAGE,
    fetchImpl: mockFetch(200, { id: MESSAGE, content: 'hello', author: { username: 'Announce' }, embeds: [{}], attachments: [{}, {}], sticker_items: [{ name: 'party' }] }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.message.extrasText, 'sticker party · 1 embed · 2 files');
  assert.deepEqual(result.message.extras.stickers, ['party']);
});

// --- API: member extras ----------------------------------------------------

test('guildMember reads premium_since and pending', async () => {
  const result = await api.guildMember({
    guildId: GUILD,
    userId: USER,
    token: TOKEN,
    fetchImpl: mockFetch(200, { user: { id: USER, username: 'ana' }, nick: 'Anita', joined_at: '2026-12-20T10:00:00.000Z', premium_since: '2026-12-21T10:00:00.000Z', pending: true }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.member.premiumSince, '2026-12-21T10:00:00.000Z');
  assert.equal(result.member.pending, true);
  const plain = await api.guildMember({ guildId: GUILD, userId: USER, token: TOKEN, fetchImpl: mockFetch(200, { user: { id: USER, username: 'ana' } }) });
  assert.equal(plain.member.premiumSince, '');
  assert.equal(plain.member.pending, false);
});

test('searchGuildMembers and listGuildMembers read premium_since and pending', async () => {
  const row = { user: { id: USER, username: 'ana' }, joined_at: '2026-12-20T10:00:00.000Z', premium_since: '2026-12-21T10:00:00.000Z', pending: true, roles: [] };
  const search = await api.searchGuildMembers({ guildId: GUILD, token: TOKEN, query: 'ana', fetchImpl: mockFetch(200, [row]) });
  assert.equal(search.members[0].premiumSince, '2026-12-21T10:00:00.000Z');
  assert.equal(search.members[0].pending, true);
  const list = await api.listGuildMembers({ guildId: GUILD, token: TOKEN, fetchImpl: mockFetch(200, [row]) });
  assert.equal(list.members[0].premiumSince, '2026-12-21T10:00:00.000Z');
  assert.equal(list.members[0].pending, true);
});

// --- Shell and panel -------------------------------------------------------

test('the shell ships the event recurrence fields', () => {
  for (const pin of [
    'id="eventRecurrence"',
    'id="eventWeekday"',
    'id="eventNth"',
    'id="eventMonth"',
    'id="eventMonthDay"',
    'id="eventEditRecurrence"',
    'id="eventEditWeekday"',
    'id="eventEditNth"',
    'id="eventEditMonth"',
    'id="eventEditMonthDay"',
    '<option value="weekdays">every weekday</option>',
    '<option value="biweekly">every 2 weeks</option>',
    '<option value="monthly">every month</option>',
    '<option value="yearly">every year</option>',
    '<span>recurrence</span>',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires event recurrence, message extras and member extras', () => {
  for (const fn of ['eventRecurrenceInput', 'eventRecurrenceKey', 'eventRecurrenceFromRule', 'fillEventRecurrence']) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const pin of [
    "const recurrence = eventRecurrenceInput('event');",
    "recurrence: recurrence.frequency === 'none' ? undefined : recurrence,",
    "fillEventRecurrence('event', null);",
    "const createdText = 'Created event \"' + result.event.name + '\"' + (result.event.recurrenceText ? ' · ' + result.event.recurrenceText : '') + '.';",
    "const recurrence = eventRecurrenceInput('eventEdit');",
    "const loadedRecurrence = eventRecurrenceFromRule(loaded.recurrence);",
    "options.recurrence = recurrence.frequency === 'none' ? null : Object.assign({}, recurrence, { start: options.start || loaded.start || '' });",
    "if (row.recurrenceText) bits.push(row.recurrenceText);",
    "fillEventRecurrence('eventEdit', event.recurrence);",
    "if (row.premiumSince && row.premiumSince.length >= 10) meta.textContent += ' · boosting since ' + row.premiumSince.slice(0, 10);",
    "if (row.pending) meta.textContent += ' · pending';",
    "meta.textContent = 'ID ' + row.id + when + (row.extrasText ? ' · ' + row.extrasText : '');",
    "if (refs.editLoadNote) refs.editLoadNote.textContent = 'Loaded message ' + idRaw + ' from ' + who + extrasText + '.';",
    "if (message.extrasText) extra.push(message.extrasText);",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

test('clear saved resets the event recurrence fields', () => {
  assert.ok(ui.includes("fillEventRecurrence('event', null);"));
  assert.ok(ui.includes("fillEventRecurrence('eventEdit', null);"));
});

// --- Version, docs and built bundle ----------------------------------------

test('the version, changelog, readme and verify docs match 1.84.0', () => {
  assert.equal(pkg.version, '1.84.0');
  assert.match(built, /@version\s+1\.84\.0/);
  assert.ok(ui.includes("const VERSION = '1.84.0';"));
  assert.match(meta, /@version\s+1\.84\.0/);
  assert.ok(changelog.includes('## 1.84.0'));
  assert.ok(readme.includes('1.84.0'));
  assert.ok(verify.includes('## 95.'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND141.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.83.0.md')));
  assert.equal(pkg.scripts['test:round141'], 'node tools/round141-check.js');
});

test('the built bundle carries event recurrence, message extras and member extras', () => {
  for (const pin of [
    'recurrenceRuleFromJson',
    'recurrenceRuleBody',
    'recurrenceText',
    'messageExtras',
    'messageExtrasText',
    'id="eventRecurrence"',
    'id="eventEditRecurrence"',
    'data-act="createEvent"',
    'data-act="saveEvent"',
    'function eventRecurrenceInput(',
    'function fillEventRecurrence(',
    'every weekday',
    'every 2 weeks',
    'boosting since',
    'reply to @',
    'forwarded',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});
