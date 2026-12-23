'use strict';

// Round 113: polls, reactions after send and attachment UX.
// - Polls: build a poll in COMPOSE, send it in JSON and multipart, preflight
//   and receipt lines, validation, no poll in forum starters.
// - Reactions: add one emoji reaction after each live send, warning on failure.
// - Attachment UX: drag and drop, paste an image, thumbnails and kind badges.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const api = require('../src/api.js');

const root = path.join(__dirname, '..');
const ui = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const shell = fs.readFileSync(path.join(root, 'src', 'ui-shell.js'), 'utf8');
const boot = fs.readFileSync(path.join(root, 'src', 'boot.js'), 'utf8');
const built = fs.readFileSync(path.join(root, 'discord-spammer.user.js'), 'utf8');
const meta = fs.readFileSync(path.join(root, 'discord-spammer.meta.js'), 'utf8');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
const changelog = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const readme = fs.readFileSync(path.join(root, 'README.md'), 'utf8');
const verify = fs.readFileSync(path.join(root, 'docs', 'VERIFY.md'), 'utf8');

const CHANNEL = '123456789012345678';
const MESSAGE = '987654321098765432';
const TOKEN = 'test-token.payload.signature';

function poll(over) {
  return {
    question: { text: 'Best color?' },
    answers: [{ poll_media: { text: 'green' } }, { poll_media: { text: 'blue' } }],
    duration: 24,
    allow_multiselect: false,
    layout_type: 1,
    ...(over || {}),
  };
}

// --- Poll API ------------------------------------------------------------

test('cleanPoll accepts a valid poll and fills the defaults', () => {
  assert.equal(api.cleanPoll(null), null);
  assert.equal(api.cleanPoll({}), null);
  assert.equal(api.cleanPoll({ question: { text: '' }, answers: [] }), null);
  assert.deepEqual(api.cleanPoll(poll()), {
    question: { text: 'Best color?' },
    answers: [{ poll_media: { text: 'green' } }, { poll_media: { text: 'blue' } }],
    duration: 24,
    allow_multiselect: false,
    layout_type: 1,
  });
  const defaults = api.cleanPoll({
    question: { text: 'Pick one' },
    answers: [{ poll_media: { text: 'a' } }, { poll_media: { text: 'b' } }],
  });
  assert.equal(defaults.duration, 24);
  assert.equal(defaults.allow_multiselect, false);
  assert.equal(defaults.layout_type, 1);
  const multi = api.cleanPoll({
    question: { text: 'Pick many' },
    answers: [{ poll_media: { text: 'a' } }, { poll_media: { text: 'b' } }],
    duration: 768,
    allow_multiselect: true,
  });
  assert.equal(multi.duration, 768);
  assert.equal(multi.allow_multiselect, true);
});

test('cleanPoll rejects a bad poll with a short reason', () => {
  assert.throws(() => api.cleanPoll({ question: { text: '' }, answers: [{ poll_media: { text: 'a' } }] }), /Add a poll question/);
  assert.throws(() => api.cleanPoll({ question: { text: 'x'.repeat(301) }, answers: [{ poll_media: { text: 'a' } }, { poll_media: { text: 'b' } }] }), /over 300 characters/);
  assert.throws(() => api.cleanPoll({ question: { text: 'Q' }, answers: [{ poll_media: { text: 'a' } }] }), /at least 2 answers/);
  assert.throws(() => api.cleanPoll({ question: { text: 'Q' }, answers: Array.from({ length: 11 }, (_, i) => ({ poll_media: { text: 'a' + i } })) }), /up to 10 answers/);
  assert.throws(() => api.cleanPoll({ question: { text: 'Q' }, answers: [{ poll_media: { text: 'a' } }, { poll_media: { text: 'x'.repeat(56) } }] }), /over 55 characters/);
  assert.throws(() => api.cleanPoll({ question: { text: 'Q' }, answers: [{ poll_media: { text: 'a' } }, { poll_media: { text: '' } }] }), /answer is empty/);
  assert.throws(() => api.cleanPoll(poll({ duration: 0 })), /1 to 768 hours/);
  assert.throws(() => api.cleanPoll(poll({ duration: 769 })), /1 to 768 hours/);
});

test('buildBody and buildRequest carry a poll in the JSON body', () => {
  const body = api.buildBody('hi', { poll: poll() }, CHANNEL);
  assert.equal(body.content, 'hi');
  assert.deepEqual(body.poll, poll());
  const request = api.buildRequest(CHANNEL, TOKEN, 'hi', { poll: poll() });
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  const sent = JSON.parse(request.options.body);
  assert.equal(sent.poll.question.text, 'Best color?');
  assert.equal(sent.poll.answers.length, 2);
  assert.equal(sent.poll.duration, 24);
  assert.equal(sent.poll.layout_type, 1);
});

test('buildUploadRequest carries a poll in payload_json', () => {
  const file = new File(['hello'], 'note.txt', { type: 'text/plain' });
  const request = api.buildUploadRequest(CHANNEL, TOKEN, 'hi', { poll: poll() }, [file]);
  const payload = JSON.parse(request.options.body.get('payload_json'));
  assert.equal(payload.poll.question.text, 'Best color?');
  assert.equal(payload.poll.answers[1].poll_media.text, 'blue');
  assert.equal(request.options.body.get('files[0]').name, 'note.txt');
});

test('send passes the poll and rejects a bad poll before any request', async () => {
  let seen = null;
  const result = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    poll: poll(),
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(JSON.parse(seen.options.body).poll.question.text, 'Best color?');
  let called = false;
  const bad = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    poll: poll({ duration: 0 }),
    fetchImpl: async () => { called = true; return { status: 200, headers: {}, json: async () => ({ id: MESSAGE }) }; },
  });
  assert.equal(bad.ok, false);
  assert.match(bad.error, /1 to 768 hours/);
  assert.equal(called, false, 'a bad poll makes no request');
});

// --- Reaction API --------------------------------------------------------

test('reactionUrl encodes unicode and custom emoji and checks the IDs', () => {
  assert.equal(
    api.reactionUrl(CHANNEL, MESSAGE, '🔥'),
    'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE + '/reactions/%F0%9F%94%A5/@me'
  );
  assert.equal(
    api.reactionUrl(CHANNEL, MESSAGE, 'party:123456789012345678'),
    'https://discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE + '/reactions/party%3A123456789012345678/@me'
  );
  assert.equal(api.reactionUrl(CHANNEL, MESSAGE, '🔥', 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/channels/' + CHANNEL + '/messages/' + MESSAGE + '/reactions/%F0%9F%94%A5/@me');
  assert.throws(() => api.reactionUrl('bad', MESSAGE, '🔥'), /Channel ID is not valid/);
  assert.throws(() => api.reactionUrl(CHANNEL, 'bad', '🔥'), /Message ID is not valid/);
  assert.throws(() => api.reactionUrl(CHANNEL, MESSAGE, ''), /Add an emoji/);
});

test('addReaction sends PUT with the token in the header and returns ok on 204', async () => {
  let seen = null;
  const result = await api.addReaction({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    emoji: '🔥',
    fetchImpl: async (url, options) => {
      seen = { url, options };
      return { status: 204, headers: {}, json: async () => null };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(seen.options.method, 'PUT');
  assert.equal(seen.options.headers.Authorization, TOKEN);
  assert.equal(seen.url.includes(TOKEN), false, 'the token stays out of the URL');
  assert.equal(seen.url.endsWith('/reactions/%F0%9F%94%A5/@me'), true);
});

test('addReaction names a bad emoji, a permission error and a rate limit', async () => {
  const bad = await api.addReaction({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    emoji: 'nope',
    fetchImpl: async () => ({ status: 400, headers: {}, json: async () => ({ code: 10014, message: 'Unknown Emoji' }) }),
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.error, 'Unknown emoji. Check the emoji name.');
  const denied = await api.addReaction({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    emoji: '🔥',
    fetchImpl: async () => ({ status: 403, headers: {}, json: async () => ({ code: 50013, message: 'Missing Permissions' }) }),
  });
  assert.equal(denied.ok, false);
  assert.equal(denied.error, 'Missing permission in that channel.');
  const limited = await api.addReaction({
    channelId: CHANNEL,
    messageId: MESSAGE,
    token: TOKEN,
    emoji: '🔥',
    fetchImpl: async () => ({ status: 429, headers: {}, json: async () => ({ retry_after: 2 }) }),
  });
  assert.equal(limited.ok, false);
  assert.equal(limited.rateLimited, true);
  assert.equal(limited.retryAfter, 2);
  const missing = await api.addReaction({ channelId: CHANNEL, messageId: MESSAGE, token: '', emoji: '🔥' });
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'Add a token.');
});

// --- Core helpers --------------------------------------------------------

test('pollFromConfig is off when empty and valid with a question and 2 answers', () => {
  const off = core.pollFromConfig({});
  assert.equal(off.active, false);
  assert.equal(off.valid, true);
  assert.equal(off.poll, null);
  const ok = core.pollFromConfig({
    pollQuestion: 'Best color?',
    pollAnswers: ['green', 'blue'],
    pollDuration: 48,
    pollMulti: true,
  });
  assert.equal(ok.active, true);
  assert.equal(ok.valid, true);
  assert.equal(ok.answers, 2);
  assert.deepEqual(ok.poll, {
    question: { text: 'Best color?' },
    answers: [{ poll_media: { text: 'green' } }, { poll_media: { text: 'blue' } }],
    duration: 48,
    allow_multiselect: true,
    layout_type: 1,
  });
});

test('pollFromConfig names each bad poll', () => {
  assert.equal(core.pollFromConfig({ pollQuestion: '', pollAnswers: ['a', 'b'] }).error, 'Add a poll question.');
  assert.equal(core.pollFromConfig({ pollQuestion: 'Q', pollAnswers: ['a'] }).error, 'Add at least 2 answers.');
  assert.equal(core.pollFromConfig({ pollQuestion: 'Q', pollAnswers: Array.from({ length: 11 }, (_, i) => 'a' + i) }).error, 'Use up to 10 answers.');
  assert.equal(core.pollFromConfig({ pollQuestion: 'Q', pollAnswers: ['a', 'x'.repeat(56)] }).error, 'An answer is over 55 characters.');
  assert.equal(core.pollFromConfig({ pollQuestion: 'x'.repeat(301), pollAnswers: ['a', 'b'] }).error, 'The poll question is over 300 characters.');
});

test('normalizeConfig saves poll and reaction fields with safe limits', () => {
  const cfg = core.normalizeConfig({
    pollQuestion: '  Best   color?  ',
    pollAnswers: [' green ', '', 'blue', 'red'],
    pollDuration: 999,
    pollMulti: true,
    reactWith: '  🔥  ',
  });
  assert.equal(cfg.pollQuestion, 'Best color?');
  assert.deepEqual(cfg.pollAnswers, ['green', 'blue', 'red']);
  assert.equal(cfg.pollDuration, 768);
  assert.equal(cfg.pollMulti, true);
  assert.equal(cfg.reactWith, '🔥');
  const off = core.normalizeConfig({});
  assert.equal(off.pollQuestion, '');
  assert.deepEqual(off.pollAnswers, []);
  assert.equal(off.pollDuration, 24);
  assert.equal(off.pollMulti, false);
  assert.equal(off.reactWith, '');
  assert.equal(core.normalizeConfig({ reactWith: 'x'.repeat(100) }).reactWith.length, 64);
});

test('preflight names a poll, a bad poll and a reaction', () => {
  const good = core.preflight({ messages: ['hi'] }, { poll: poll(), pollError: '' });
  assert.equal(good.poll, true);
  assert.equal(good.pollAnswers, 2);
  assert.ok(good.notes.includes('sends a poll with 2 answers'));
  const bad = core.preflight({ messages: ['hi'] }, { poll: null, pollError: 'Add at least 2 answers.' });
  assert.equal(bad.poll, false);
  assert.ok(bad.notes.includes('poll: Add at least 2 answers.'));
  const react = core.preflight({ messages: ['hi'], reactWith: '🔥' });
  assert.equal(react.reactWith, '🔥');
  assert.ok(react.notes.includes('adds reaction 🔥'));
  const none = core.preflight({ messages: ['hi'] });
  assert.equal(none.poll, false);
  assert.equal(none.reactWith, '');
  assert.equal(none.notes.some((note) => note.includes('poll') || note.includes('reaction')), false);
});

test('runReceipt adds a Poll line only when poll answers are set', () => {
  const two = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, dryRun: false, channel: '#x', pollAnswers: 2 });
  assert.equal(two.pollAnswers, 2);
  assert.match(two.text, /Poll: 2 answers/);
  const one = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, dryRun: false, channel: '#x', pollAnswers: 1 });
  assert.match(one.text, /Poll: 1 answer/);
  const none = core.runReceipt({ sent: 1, failed: 0, startedAt: 1000, endedAt: 2000, dryRun: false, channel: '#x' });
  assert.equal(none.pollAnswers, 0);
  assert.equal(/Poll:/.test(none.text), false);
});

// --- Panel wiring --------------------------------------------------------

test('the panel ships the poll box, react field and attachment UX', () => {
  assert.ok(shell.includes('id="pollBox"'), 'poll box');
  assert.ok(shell.includes('id="pollQuestion"'), 'poll question');
  assert.ok(shell.includes('id="pollAnswers"'), 'poll answers');
  assert.ok(shell.includes('id="pollDuration"'), 'poll duration');
  assert.ok(shell.includes('id="pollMulti"'), 'poll multi');
  assert.ok(shell.includes('id="pollHint"'), 'poll hint');
  assert.ok(shell.includes('id="reactWith"'), 'react field');
  assert.ok(ui.includes('function paintPoll()'), 'poll painter');
  assert.ok(ui.includes('C.pollFromConfig'), 'poll check call');
  assert.ok(ui.includes('poll: pollCheck.poll,'), 'frozen poll');
  assert.ok(ui.includes('poll: runPoll,'), 'run loop poll');
  assert.ok(ui.includes('pollAnswers: meta.pollAnswers || 0,'), 'receipt poll');
  assert.ok(ui.includes('Polls are not supported in forum starters.'), 'forum poll block');
  assert.ok(ui.includes('API.addReaction'), 'reaction call');
  assert.ok(ui.includes('reaction failed: '), 'reaction warning');
  assert.ok(boot.includes('poll: api.poll || null,'), 'boot passes poll');
  assert.ok(ui.includes('function revokeAttachUrls()'), 'object URL cleanup');
  assert.ok(ui.includes('function fileKind(name)'), 'file kind badge');
  assert.ok(ui.includes("shell.addEventListener('dragover'"), 'drag over handler');
  assert.ok(ui.includes("shell.addEventListener('drop'"), 'drop handler');
  assert.ok(ui.includes('addAttachments(files);'), 'paste image handler');
  assert.ok(ui.includes('attach-thumb'), 'image thumbnail');
  assert.ok(shell.includes('.attach-box.dragging'), 'drag highlight CSS');
  assert.ok(shell.includes('.poll-box'), 'poll CSS');
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.63.0', () => {
  assert.equal(pkg.version, '1.63.0');
  assert.match(built, /\/\/ @version\s+1\.63\.0\b/);
  assert.ok(ui.includes("const VERSION = '1.63.0';"));
  assert.match(meta, /\/\/ @version\s+1\.63\.0\b/);
  assert.match(changelog, /^## 1\.63\.0 /m);
  assert.match(readme, /1\.63\.0/);
  assert.ok(verify.includes('## 67. Polls, reactions and attachment UX (1.55.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND113.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.55.0.md')));
  assert.equal(pkg.scripts['test:round113'], 'node tools/round113-check.js');
});

test('the built bundle carries the round 113 code', () => {
  for (const pin of [
    'function cleanPoll(value)',
    'function reactionUrl(id, messageIdValue, emojiValue, origin)',
    'function addReaction(options)',
    'function pollFromConfig(raw)',
    'function paintPoll()',
    'function revokeAttachUrls()',
    'id="pollBox"',
    'id="reactWith"',
    'poll: api.poll || null',
    'API.addReaction',
  ]) {
    assert.ok(built.includes(pin), 'built bundle has ' + pin);
  }
});
