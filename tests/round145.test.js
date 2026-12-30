'use strict';

// Round 145: card collapsibles, overflow menus, thumbnails, group DM
// recipients and shuffle queue.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const api = require('../src/api.js');
const core = require('../src/core.js');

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
const USER = '300234059000000001';
const TOKEN = 'test-token.payload.signature';

const COLLAPSIBLE = [
  { label: 'More', description: 'extra', expanded: true, text: 'hidden **text**' },
  { label: 'Fixes', description: '', expanded: false, text: '- one\n- two' },
];

const OVERFLOW = [
  { label: 'Docs', url: 'https://example.com/docs', description: 'Read the docs', group: 'Links' },
  { label: 'Help', url: 'https://example.com/help', description: '', group: 'Links' },
  { label: 'Top', url: 'https://example.com/', description: '', group: '' },
];

// --- API: cleanCard, collapsible, overflow and thumb checks ----------------

test('cleanCard reads collapsible items, overflow links and the thumbnail', () => {
  assert.deepEqual(api.cleanCard({}), { accent: null, spoiler: false, image: '' });
  const card = api.cleanCard({
    collapsible: COLLAPSIBLE,
    overflow: OVERFLOW,
    thumb: { url: 'https://example.com/t.png', size: 3, spoiler: true },
  });
  assert.deepEqual(card, {
    accent: null,
    spoiler: false,
    image: '',
    collapsible: COLLAPSIBLE,
    overflow: OVERFLOW,
    thumb: { url: 'https://example.com/t.png', size: 3, spoiler: true },
  });
  assert.deepEqual(api.cleanCardThumb('https://example.com/t.png'), { url: 'https://example.com/t.png', size: 0, spoiler: false });
  assert.deepEqual(api.cleanCardThumb('attachment://pic.png'), { url: 'attachment://pic.png', size: 0, spoiler: false });
  assert.equal(api.cleanCardThumb(''), null);
  assert.equal(api.cleanCardThumb(null), null);
  assert.deepEqual(api.CARD_THUMB_SIZE_NAMES, ['large responsive', 'large', 'medium responsive', 'medium', 'small']);
  assert.equal(api.CARD_COMPONENTS_MAX, 40);
});

test('cleanCard rejects bad collapsible items, overflow links and thumbnails', () => {
  const bad = [
    [{ collapsible: [{ label: '', text: 'x' }] }, 'Collapsible item 1 needs a label.'],
    [{ collapsible: [{ label: 'x'.repeat(101), text: 'x' }] }, 'Collapsible item 1 label is over 100 characters.'],
    [{ collapsible: [{ label: 'x', description: 'y'.repeat(101), text: 'x' }] }, 'Collapsible item 1 description is over 100 characters.'],
    [{ collapsible: [{ label: 'x', text: '' }] }, 'Collapsible item 1 needs text.'],
    [{ collapsible: [{ label: 'x', text: 'y'.repeat(4001) }] }, 'Collapsible item 1 text is over 4000 characters.'],
    [{ collapsible: Array.from({ length: 11 }, (_, i) => ({ label: 'Item ' + (i + 1), text: 'text' })) }, 'Use up to 10 collapsible items.'],
    [{ collapsible: 'bad' }, 'Card collapsible items are not valid.'],
    [{ overflow: [{ label: '', url: 'https://example.com' }] }, 'Overflow item 1 needs a label.'],
    [{ overflow: [{ label: 'x'.repeat(81), url: 'https://example.com' }] }, 'Overflow item 1 label is over 80 characters.'],
    [{ overflow: [{ label: 'Docs', url: '' }] }, 'Overflow item 1 needs a URL.'],
    [{ overflow: [{ label: 'Docs', url: 'https://example.com/' + 'a'.repeat(512) }] }, 'Overflow item 1 URL is over 512 characters.'],
    [{ overflow: [{ label: 'Docs', url: 'ftp://example.com' }] }, 'Overflow item 1 URL must start with http:// or https://.'],
    [{ overflow: [{ label: 'Docs', url: 'https://example.com', description: 'y'.repeat(101) }] }, 'Overflow item 1 description is over 100 characters.'],
    [{ overflow: [{ label: 'Docs', url: 'https://example.com', group: 'g'.repeat(81) }] }, 'Overflow group label is over 80 characters.'],
    [{ overflow: Array.from({ length: 9 }, (_, i) => ({ label: 'Link ' + (i + 1), url: 'https://example.com/' + (i + 1) })) }, 'Use up to 8 overflow items.'],
    [{ overflow: 'bad' }, 'Card overflow items are not valid.'],
    [{ thumb: { url: 'ftp://example.com/t.png' } }, 'Card thumbnail must start with http://, https:// or attachment://.'],
    [{ thumb: { url: 'https://example.com/' + 'a'.repeat(2048) } }, 'Card thumbnail URL is over 2048 characters.'],
    [{ thumb: { url: 'attachment://' } }, 'Card thumbnail needs a file name after attachment://.'],
    [{ thumb: { url: 'https://example.com/t.png', size: 5 } }, 'Card thumbnail size must be 0 to 4.'],
    [{ thumb: { url: 'https://example.com/t.png', size: 1.5 } }, 'Card thumbnail size must be 0 to 4.'],
  ];
  for (const [value, message] of bad) {
    assert.throws(() => api.cleanCard(value), { message }, JSON.stringify(value).slice(0, 80));
  }
});

// --- API: cardComponents builder -------------------------------------------

test('cardComponents builds the section thumbnail, the collapsible and the overflow menu', () => {
  const card = {
    accent: 6543003,
    spoiler: false,
    image: '',
    collapsible: COLLAPSIBLE,
    overflow: OVERFLOW,
    thumb: { url: 'https://example.com/t.png', size: 3, spoiler: true },
  };
  const out = api.cardComponents('hello card', card, [{ name: 'pic.png' }], [{ label: 'Open', url: 'https://example.com' }]);
  assert.deepEqual(out, [{
    type: 17,
    accent_color: 6543003,
    components: [
      {
        type: 9,
        components: [{ type: 10, content: 'hello card' }],
        accessory: { type: 11, media: { url: 'https://example.com/t.png' }, size: 3, spoiler: true },
      },
      { type: 13, file: { url: 'attachment://pic.png' } },
      {
        type: 24,
        items: [
          { label: 'More', components: [{ type: 10, content: 'hidden **text**' }], description: 'extra', expanded: true },
          { label: 'Fixes', components: [{ type: 10, content: '- one\n- two' }] },
        ],
      },
      { type: 1, components: [{ type: 2, style: 5, label: 'Open', url: 'https://example.com' }] },
      {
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
      },
    ],
  }]);
  const plain = api.cardComponents('plain', {}, [], []);
  assert.deepEqual(plain, [{ type: 17, components: [{ type: 10, content: 'plain' }] }]);
  const thumbOnly = api.cardComponents('hi', { thumb: { url: 'https://example.com/t.png', size: 0, spoiler: false } }, [], []);
  assert.deepEqual(thumbOnly[0].components[0], {
    type: 9,
    components: [{ type: 10, content: 'hi' }],
    accessory: { type: 11, media: { url: 'https://example.com/t.png' }, size: 0 },
  });
  const single = api.cardComponents('hi', { collapsible: [{ label: 'One', description: '', expanded: false, text: 'body' }], overflow: [{ label: 'A', url: 'https://example.com/a', description: '', group: 'G' }] }, [], []);
  assert.deepEqual(single[0].components[1], {
    type: 24,
    items: [{ label: 'One', components: [{ type: 10, content: 'body' }] }],
  });
  assert.deepEqual(single[0].components[2], {
    type: 1,
    components: [{ type: 25, groups: [{ label: 'G', components: [{ type: 26, label: 'A', style: 3, url: 'https://example.com/a' }] }] }],
  });
});

test('cardComponents stops over 40 components and keeps the old errors', () => {
  const manyCollapse = Array.from({ length: 10 }, (_, i) => ({ label: 'Item ' + (i + 1), text: 'text ' + (i + 1) }));
  const manyOverflow = Array.from({ length: 8 }, (_, i) => ({ label: 'Link ' + (i + 1), url: 'https://example.com/' + (i + 1) }));
  const files = Array.from({ length: 10 }, (_, i) => ({ name: 'f' + (i + 1) + '.txt' }));
  const buttons = Array.from({ length: 5 }, (_, i) => ({ label: 'B' + (i + 1), url: 'https://example.com/b' + (i + 1) }));
  assert.throws(() => api.cardComponents('hi', { image: 'https://example.com/a.png', collapsible: manyCollapse, overflow: manyOverflow }, files, buttons), { message: 'Cards allow up to 40 components.' });
  const fits = api.cardComponents('hi', { collapsible: manyCollapse, overflow: manyOverflow }, [], []);
  assert.equal(fits[0].type, 17);
  assert.throws(() => api.cardComponents('  ', {}, [], []), { message: 'Add a message for the card.' });
  assert.throws(() => api.cardComponents('x'.repeat(4001), {}, [], []), { message: 'Card text is over 4000 characters.' });
});

// --- Core: cardFromConfig, normalizeConfig and preflight -------------------

test('cardFromConfig reads the card extras and checks the form side', () => {
  const off = core.cardFromConfig({});
  assert.equal(off.active, false);
  assert.equal(off.card, null);
  const on = core.cardFromConfig({
    card: true,
    cardAccent: '#63d69b',
    cardCollapsible: COLLAPSIBLE,
    cardOverflow: OVERFLOW,
    cardThumb: 'https://example.com/t.png',
    cardThumbSize: '2',
    cardThumbSpoiler: true,
  }, { files: [] });
  assert.equal(on.active, true);
  assert.equal(on.valid, true);
  assert.deepEqual(on.card, {
    accent: 6543003,
    spoiler: false,
    image: '',
    collapsible: COLLAPSIBLE,
    overflow: OVERFLOW,
    thumb: { url: 'https://example.com/t.png', size: 2, spoiler: true },
  });
  const onlyCollapse = core.cardFromConfig({ cardCollapsible: [{ label: 'More', text: 'body' }] });
  assert.equal(onlyCollapse.active, true);
  assert.equal(onlyCollapse.valid, true);
  assert.deepEqual(onlyCollapse.card.collapsible, [{ label: 'More', description: '', expanded: false, text: 'body' }]);
  const onlyThumb = core.cardFromConfig({ cardThumb: 'https://example.com/t.png' });
  assert.equal(onlyThumb.active, true);
  assert.deepEqual(onlyThumb.card.thumb, { url: 'https://example.com/t.png', size: 0, spoiler: false });
  assert.equal(core.cardFromConfig({ card: true, cardThumb: 'ftp://x' }).error, 'Card thumbnail must start with http://, https:// or attachment://.');
  assert.equal(core.cardFromConfig({ card: true, cardThumb: 'attachment://missing.png' }, { files: ['pic.png'] }).error, 'Card thumbnail needs an attached file named missing.png.');
  assert.equal(core.cardFromConfig({ card: true, cardThumb: 'attachment://pic.png' }, { files: ['pic.png'] }).valid, true);
  assert.equal(core.cardFromConfig({ card: true, cardThumb: 'https://example.com/t.png', cardThumbSize: '5' }).error, 'Card thumbnail size must be 0 to 4.');
  assert.equal(core.cardFromConfig({ card: true, cardCollapsible: [{ label: '', text: 'x' }] }).error, 'Collapsible item 1 needs a label.');
  assert.equal(core.cardFromConfig({ card: true, cardCollapsible: [{ label: 'x'.repeat(101), text: 'x' }] }).error, 'Collapsible item 1 label is over 100 characters.');
  assert.equal(core.cardFromConfig({ card: true, cardCollapsible: [{ label: 'x', description: 'y'.repeat(101), text: 'x' }] }).error, 'Collapsible item 1 description is over 100 characters.');
  assert.equal(core.cardFromConfig({ card: true, cardCollapsible: [{ label: 'x', text: '' }] }).error, 'Collapsible item 1 needs text.');
  assert.equal(core.cardFromConfig({ card: true, cardCollapsible: [{ label: 'x', text: 'y'.repeat(4001) }] }).error, 'Collapsible item 1 text is over 4000 characters.');
  assert.equal(core.cardFromConfig({ card: true, cardCollapsible: Array.from({ length: 11 }, (_, i) => ({ label: 'Item ' + (i + 1), text: 'text' })) }).error, 'Use up to 10 collapsible items.');
  assert.equal(core.cardFromConfig({ card: true, cardOverflow: [{ label: '', url: 'https://example.com' }] }).error, 'Overflow item 1 needs a label.');
  assert.equal(core.cardFromConfig({ card: true, cardOverflow: [{ label: 'x'.repeat(81), url: 'https://example.com' }] }).error, 'Overflow item 1 label is over 80 characters.');
  assert.equal(core.cardFromConfig({ card: true, cardOverflow: [{ label: 'Docs', url: '' }] }).error, 'Overflow item 1 needs a URL.');
  assert.equal(core.cardFromConfig({ card: true, cardOverflow: [{ label: 'Docs', url: 'https://example.com/' + 'a'.repeat(512) }] }).error, 'Overflow item 1 URL is over 512 characters.');
  assert.equal(core.cardFromConfig({ card: true, cardOverflow: [{ label: 'Docs', url: 'ftp://example.com' }] }).error, 'Overflow item 1 URL must start with http:// or https://.');
  assert.equal(core.cardFromConfig({ card: true, cardOverflow: [{ label: 'Docs', url: 'https://example.com', description: 'y'.repeat(101) }] }).error, 'Overflow item 1 description is over 100 characters.');
  assert.equal(core.cardFromConfig({ card: true, cardOverflow: [{ label: 'Docs', url: 'https://example.com', group: 'g'.repeat(81) }] }).error, 'Overflow group label is over 80 characters.');
  assert.equal(core.cardFromConfig({ card: true, cardOverflow: Array.from({ length: 9 }, (_, i) => ({ label: 'Link ' + (i + 1), url: 'https://example.com/' + (i + 1) })) }).error, 'Use up to 8 overflow items.');
  assert.equal(core.cardFromConfig({ card: true, cardCollapsible: [{ label: 'More', text: 'x' }], embedTitle: 'x' }).error, 'Cards cannot use an embed.');
  const plain = core.cardFromConfig({ card: true, cardAccent: '#63d69b', cardSpoiler: true, cardImage: 'https://example.com/a.png' });
  assert.deepEqual(plain.card, { accent: 6543003, spoiler: true, image: 'https://example.com/a.png' });
});

test('normalizeConfig keeps the new card fields', () => {
  const cfg = core.normalizeConfig({
    cardCollapsible: [{ label: ' More ', description: ' extra ', expanded: true, text: ' a\nb ' }, { label: '', text: '' }, null],
    cardOverflow: [{ label: ' Docs ', url: ' https://example.com/docs ', description: '', group: ' Links ' }, { label: '', url: '' }],
    cardThumb: ' https://example.com/t.png ',
    cardThumbSize: '2',
    cardThumbSpoiler: true,
  });
  assert.deepEqual(cfg.cardCollapsible, [{ label: 'More', description: 'extra', expanded: true, text: 'a\nb' }]);
  assert.deepEqual(cfg.cardOverflow, [{ label: 'Docs', url: 'https://example.com/docs', description: '', group: 'Links' }]);
  assert.equal(cfg.cardThumb, 'https://example.com/t.png');
  assert.equal(cfg.cardThumbSize, '2');
  assert.equal(cfg.cardThumbSpoiler, true);
  const empty = core.normalizeConfig({});
  assert.deepEqual(empty.cardCollapsible, []);
  assert.deepEqual(empty.cardOverflow, []);
  assert.equal(empty.cardThumb, '');
  assert.equal(empty.cardThumbSize, '0');
  assert.equal(empty.cardThumbSpoiler, false);
  const long = core.normalizeConfig({
    cardCollapsible: [{ label: 'x'.repeat(101), description: 'y'.repeat(101), text: 'z'.repeat(4001) }],
    cardOverflow: [{ label: 'a'.repeat(81), url: 'https://example.com/' + 'b'.repeat(512), description: 'c'.repeat(101), group: 'd'.repeat(81) }],
  });
  assert.equal(long.cardCollapsible[0].label.length, 101);
  assert.equal(long.cardCollapsible[0].description.length, 101);
  assert.equal(long.cardCollapsible[0].text.length, 4001);
  assert.equal(long.cardOverflow[0].label.length, 81);
  assert.equal(long.cardOverflow[0].url.length, 513);
  assert.equal(long.cardOverflow[0].description.length, 101);
  assert.equal(long.cardOverflow[0].group.length, 81);
});

test('preflight adds the new card notes', () => {
  const card = {
    accent: 6543003,
    spoiler: false,
    image: '',
    collapsible: [{ label: 'More', description: '', expanded: false, text: 'body' }, { label: 'Fixes', description: '', expanded: false, text: 'fix' }],
    overflow: [{ label: 'Docs', url: 'https://example.com/docs', description: '', group: '' }],
    thumb: { url: 'https://example.com/t.png', size: 3, spoiler: false },
  };
  const report = core.preflight({ messages: ['hello'], card: true }, { card });
  assert.ok(report.notes.includes('sends a card'));
  assert.ok(report.notes.includes('2 collapsible items'));
  assert.ok(report.notes.includes('1 overflow link'));
  assert.ok(report.notes.includes('card thumbnail medium'));
  const plain = core.preflight({ messages: ['hello'], card: true }, { card: { accent: null, spoiler: false, image: '' } });
  assert.ok(plain.notes.includes('sends a card'));
  assert.equal(plain.notes.includes('collapsible item'), false);
  assert.equal(plain.notes.includes('overflow link'), false);
  assert.equal(plain.notes.includes('card thumbnail'), false);
});

// --- Core: shuffle queue ----------------------------------------------------

test('shuffleMessages shuffles whole rows and keeps fenced blocks', () => {
  assert.deepEqual(core.shuffleMessages('a\nb\nc', () => 0), { text: 'b\nc\na', count: 3, shuffled: true });
  assert.deepEqual(core.shuffleMessages('a\nb\nc', () => 0.999999), { text: 'a\nb\nc', count: 3, shuffled: false });
  const fenced = 'a\n```\nx\ny\n```\nb';
  assert.deepEqual(core.shuffleMessages(fenced, () => 0), { text: '```\nx\ny\n```\nb\na', count: 3, shuffled: true });
  assert.deepEqual(core.shuffleMessages('a', () => 0), { text: 'a', count: 1, shuffled: false });
  assert.deepEqual(core.shuffleMessages('a\na', () => 0), { text: 'a\na', count: 2, shuffled: false });
  const real = core.shuffleMessages('one\ntwo\nthree\nfour\nfive');
  assert.equal(real.count, 5);
  assert.equal(real.shuffled, true);
  assert.deepEqual(real.text.split('\n').sort(), ['five', 'four', 'one', 'three', 'two']);
});

// --- API: group DM recipients ----------------------------------------------

test('groupDmRecipientUrl builds the route and checks the IDs', () => {
  assert.equal(api.groupDmRecipientUrl(CHANNEL, USER), 'https://discord.com/api/v9/channels/' + CHANNEL + '/recipients/' + USER);
  assert.equal(api.groupDmRecipientUrl(CHANNEL, USER, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/channels/' + CHANNEL + '/recipients/' + USER);
  assert.throws(() => api.groupDmRecipientUrl('bad', USER), { message: 'Channel ID is not valid.' });
  assert.throws(() => api.groupDmRecipientUrl(CHANNEL, 'bad'), { message: 'User ID is not valid.' });
});

test('addGroupDmRecipient sends a PUT with the access token and nick', async () => {
  const calls = [];
  const mock = (status, body) => async (url, opts) => {
    calls.push({ url, opts });
    return { status, headers: {}, json: async () => body };
  };
  const result = await api.addGroupDmRecipient({
    channelId: CHANNEL,
    userId: USER,
    accessToken: 'secret-access',
    nick: 'pal',
    token: TOKEN,
    fetchImpl: mock(200, { id: CHANNEL, recipients: [{}, {}, {}] }),
  });
  assert.deepEqual(result, { ok: true, channelId: CHANNEL, recipientCount: 3 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].opts.method, 'PUT');
  assert.equal(calls[0].url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/recipients/' + USER);
  assert.equal(calls[0].opts.headers.Authorization, TOKEN);
  assert.equal(calls[0].opts.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(calls[0].opts.body), { access_token: 'secret-access', nick: 'pal' });
  await api.addGroupDmRecipient({ channelId: CHANNEL, userId: USER, accessToken: 'secret-access', token: TOKEN, fetchImpl: mock(200, {}) });
  assert.deepEqual(JSON.parse(calls[1].opts.body), { access_token: 'secret-access' });
  const noFetch = async () => { throw new Error('no request expected'); };
  assert.deepEqual(await api.addGroupDmRecipient({ channelId: CHANNEL, userId: USER, token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Add the user access token first.' });
  assert.deepEqual(await api.addGroupDmRecipient({ channelId: CHANNEL, userId: USER, accessToken: 'a', nick: 'n'.repeat(101), token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Nick is over 100 characters.' });
  assert.deepEqual(await api.addGroupDmRecipient({ channelId: 'bad', userId: USER, accessToken: 'a', token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Channel ID is not valid.' });
  assert.deepEqual(await api.addGroupDmRecipient({ channelId: CHANNEL, userId: 'bad', accessToken: 'a', token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'User ID is not valid.' });
  assert.deepEqual(await api.addGroupDmRecipient({ channelId: CHANNEL, userId: USER, accessToken: 'a', token: TOKEN, fetchImpl: mock(403, {}) }), { ok: false, status: 403, error: 'No permission to add that user to the group DM.' });
  assert.deepEqual(await api.addGroupDmRecipient({ channelId: CHANNEL, userId: USER, accessToken: 'a', token: TOKEN, fetchImpl: mock(404, {}) }), { ok: false, status: 404, error: 'Group DM or user not found.' });
  assert.deepEqual(await api.addGroupDmRecipient({ channelId: CHANNEL, userId: USER, accessToken: 'a', token: TOKEN, fetchImpl: mock(401, {}) }), { ok: false, status: 401, error: 'Token expired or invalid.' });
});

test('removeGroupDmRecipient sends a DELETE with no body', async () => {
  const calls = [];
  const mock = (status, body) => async (url, opts) => {
    calls.push({ url, opts });
    return { status, headers: {}, json: async () => body };
  };
  const result = await api.removeGroupDmRecipient({ channelId: CHANNEL, userId: USER, token: TOKEN, fetchImpl: mock(204, null) });
  assert.deepEqual(result, { ok: true, channelId: CHANNEL, userId: USER });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].opts.method, 'DELETE');
  assert.equal(calls[0].url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/recipients/' + USER);
  assert.equal(calls[0].opts.headers.Authorization, TOKEN);
  assert.equal(calls[0].opts.body, undefined);
  assert.equal(calls[0].opts.headers['Content-Type'], undefined);
  const noFetch = async () => { throw new Error('no request expected'); };
  assert.deepEqual(await api.removeGroupDmRecipient({ channelId: 'bad', userId: USER, token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'Channel ID is not valid.' });
  assert.deepEqual(await api.removeGroupDmRecipient({ channelId: CHANNEL, userId: 'bad', token: TOKEN, fetchImpl: noFetch }), { ok: false, error: 'User ID is not valid.' });
  assert.deepEqual(await api.removeGroupDmRecipient({ channelId: CHANNEL, userId: USER, token: TOKEN, fetchImpl: mock(403, {}) }), { ok: false, status: 403, error: 'No permission to remove that user from the group DM.' });
  assert.deepEqual(await api.removeGroupDmRecipient({ channelId: CHANNEL, userId: USER, token: TOKEN, fetchImpl: mock(404, {}) }), { ok: false, status: 404, error: 'Group DM or user not found.' });
});

// --- Panel wiring and built bundle -----------------------------------------

test('the shell ships the card extras, the group DM block and the shuffle button', () => {
  for (const pin of [
    'id="cardThumb"',
    'id="cardThumbSize"',
    'id="cardThumbSpoiler"',
    'id="cardCollapsibleList"',
    'id="cardCollapsibleHint"',
    'id="cardOverflowList"',
    'id="cardOverflowHint"',
    'id="cardPreviewThumb"',
    'id="cardPreviewItems"',
    'data-act="addCollapsible"',
    'data-act="addOverflow"',
    'data-act="shuffleQueue"',
    'id="groupDmChannel"',
    'id="groupDmUser"',
    'id="groupDmToken"',
    'id="groupDmNick"',
    'id="groupDmNote"',
    'data-act="addGroupDm"',
    'data-act="removeGroupDm"',
    'add collapsible',
    'add overflow link',
    'spoiler thumbnail',
    'shuffle queue',
    'add recipient',
    'remove recipient',
    'large responsive',
    'medium responsive',
    '.card-preview-thumb',
    '.card-preview-items',
    '.card-collapse-row',
    '.card-overflow-row',
  ]) {
    assert.ok(shell.includes(pin), pin + ' is in the shell');
  }
});

test('the panel wires the card extras, the group DM tools and shuffle queue', () => {
  for (const fn of [
    'paintCardCollapsible',
    'readCardCollapsible',
    'addCardCollapsible',
    'removeCardCollapsible',
    'paintCardOverflow',
    'readCardOverflow',
    'addCardOverflow',
    'removeCardOverflow',
    'shuffleQueue',
    'groupDmTarget',
    'addGroupDm',
    'removeGroupDm',
  ]) {
    assert.ok(ui.includes('function ' + fn + '('), fn + ' is in ui.js');
  }
  for (const pin of [
    "cardCollapsible: readCardCollapsible(),",
    "cardOverflow: readCardOverflow(),",
    "cardThumb: field('cardThumb') ? field('cardThumb').value : config.cardThumb,",
    "cardThumbSize: field('cardThumbSize') ? field('cardThumbSize').value : config.cardThumbSize,",
    "cardThumbSpoiler: field('cardThumbSpoiler') ? field('cardThumbSpoiler').checked : config.cardThumbSpoiler === true,",
    "if (field('cardThumb')) field('cardThumb').value = config.cardThumb || '';",
    "if (field('cardThumbSize')) field('cardThumbSize').value = String(config.cardThumbSize == null ? 0 : config.cardThumbSize);",
    "if (field('cardThumbSpoiler')) field('cardThumbSpoiler').checked = config.cardThumbSpoiler === true;",
    "paintCardCollapsible(config.cardCollapsible || []);",
    "paintCardOverflow(config.cardOverflow || []);",
    "paintCardCollapsible([]);",
    "paintCardOverflow([]);",
    "if (field('cardThumbSize')) field('cardThumbSize').addEventListener('change', commitForm);",
    "if (addCollapsibleButton) addCollapsibleButton.addEventListener('click', addCardCollapsible);",
    "if (addOverflowButton) addOverflowButton.addEventListener('click', addCardOverflow);",
    "if (addGroupDmButton) addGroupDmButton.addEventListener('click', addGroupDm);",
    "if (removeGroupDmButton) removeGroupDmButton.addEventListener('click', removeGroupDm);",
    "if (shuffleQueueButton) shuffleQueueButton.addEventListener('click', shuffleQueue);",
    "const result = C.shuffleMessages(area.value);",
    "setNotice(result.count < 2 ? 'Need at least two lines to shuffle.' : 'Need at least two different lines to shuffle.');",
    "setNotice('Shuffled ' + result.count + ' lines.');",
    "const text = 'Added user ' + target.userId + ' to the group DM.';",
    "const text = 'Removed user ' + target.userId + ' from the group DM.';",
    "const result = await API.addGroupDmRecipient({ channelId: target.channelId, userId: target.userId, accessToken, nick, token: apiState.token, origin: apiOrigin() });",
    "const result = await API.removeGroupDmRecipient({ channelId: target.channelId, userId: target.userId, token: apiState.token, origin: apiOrigin() });",
    "if (field('groupDmToken')) field('groupDmToken').value = '';",
    "groupDmNote: $('#groupDmNote'),",
    "cardPreviewThumb: $('#cardPreviewThumb'),",
    "cardPreviewItems: $('#cardPreviewItems'),",
    "cardCollapsibleList: $('#cardCollapsibleList'),",
    "cardOverflowList: $('#cardOverflowList'),",
    "if (refs.cardPreviewItems) {",
    "refs.cardPreviewItems.appendChild(span);",
    "bits.push(card.thumb.url.startsWith('attachment://') ? 'file thumbnail' : 'thumbnail ' + (sizeNames[card.thumb.size] || card.thumb.size));",
    "if (card && card.collapsible && card.collapsible.length) bits.push(card.collapsible.length + (card.collapsible.length === 1 ? ' collapsible' : ' collapsibles'));",
    "if (card && card.overflow && card.overflow.length) bits.push(card.overflow.length + (card.overflow.length === 1 ? ' overflow link' : ' overflow links'));",
  ]) {
    assert.ok(ui.includes(pin), pin + ' is in ui.js');
  }
});

test('the built bundle carries the card extras, group DM tools and shuffle queue', () => {
  for (const pin of [
    'cleanCardCollapsible',
    'cleanCardOverflow',
    'cleanCardThumb',
    'function shuffleMessages(',
    'function groupDmRecipientUrl(',
    'function addGroupDmRecipient(',
    'function removeGroupDmRecipient(',
    'Cards allow up to 40 components.',
    'id="cardThumb"',
    'id="cardThumbSize"',
    'id="cardCollapsibleList"',
    'id="cardOverflowList"',
    'id="cardPreviewThumb"',
    'data-act="addCollapsible"',
    'data-act="addOverflow"',
    'data-act="shuffleQueue"',
    'data-act="addGroupDm"',
    'data-act="removeGroupDm"',
    'function paintCardCollapsible(',
    'function shuffleQueue(',
    'Added user ',
    'Removed user ',
    'Card thumbnail must start with http://, https:// or attachment://.',
    'Use up to 8 overflow items.',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
});

// --- Docs, version and release flow ----------------------------------------

test('the docs describe the round in simple English', () => {
  assert.equal(pkg.version, '1.95.0');
  assert.match(built, /\/\/ @version\s+1\.95\.0\b/);
  assert.match(meta, /\/\/ @version\s+1\.95\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.95.0';"));
  assert.match(changelog, /^## 1\.95\.0 /m);
  assert.ok(changelog.includes('collapsible'));
  assert.ok(changelog.includes('group DM'));
  assert.ok(readme.includes('1.95.0'));
  assert.ok(readme.includes('collapsible'));
  assert.ok(readme.includes('docs/research/round-1.85.0.md'));
  assert.ok(verify.includes('## 99. Card collapsibles, overflow menus, thumbnails, group DM recipients and shuffle queue (1.87.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND145.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.95.0.md')));
  assert.equal(pkg.scripts['test:round145'], 'node tools/round145-check.js');
});
