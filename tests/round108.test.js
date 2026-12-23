'use strict';

// Round 108: every finding from the independent review, plus the round extras.
// - Edited lines win over an active template, on every edit path.
// - Next up reads the real queue slot, the real rotation turn and the channel.
// - Pause during the channel check holds; Start freezes the run inputs.
// - The receipt reads the frozen run facts, not the live form.
// - Rage with a repeat count sends the whole repeat.
// - Scheduled runs are guarded everywhere.
// - The API follows the page host (discord.com, ptb, canary).
// - The token lives in GM storage when available, never in ds.api.v1.
// - A different token seen in a header waits as pending for Detect again.
// - Timeouts cover the body read and the channel check.
// - The template name is an inline field, not window.prompt.
// - Install opens a background tab with GM_openInTab, with a window.open fallback.
// - holdHidden and shouldHold are gone.
// - No link previews (SUPPRESS_EMBEDS), per-channel rate buckets and
//   Retry-After HTTP-date parsing.
// - Simple mode hides the advanced timing groups.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../src/core.js');
const api = require('../src/api.js');
const token = require('../src/token.js');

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
const OTHER_CHANNEL = '223456789012345678';
const TOKEN = 'test-token.payload.signature';
const OTHER_TOKEN = 'other-token.payload.signature';

function storage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
    dump: () => Object.fromEntries(data),
  };
}

function fakeWindow() {
  return { localStorage: storage() };
}

function withGm(fn) {
  const data = new Map();
  const previous = {
    get: globalThis.GM_getValue,
    set: globalThis.GM_setValue,
    del: globalThis.GM_deleteValue,
  };
  globalThis.GM_getValue = (key, fallback) => (data.has(key) ? data.get(key) : fallback);
  globalThis.GM_setValue = (key, value) => { data.set(key, value); };
  globalThis.GM_deleteValue = (key) => { data.delete(key); };
  try {
    return fn(data);
  } finally {
    if (previous.get === undefined) delete globalThis.GM_getValue;
    else globalThis.GM_getValue = previous.get;
    if (previous.set === undefined) delete globalThis.GM_setValue;
    else globalThis.GM_setValue = previous.set;
    if (previous.del === undefined) delete globalThis.GM_deleteValue;
    else globalThis.GM_deleteValue = previous.del;
  }
}

// --- 1.1 / 1.2 Templates and edited lines -------------------------------

test('edited lines win over an active template in normalizeConfig', () => {
  const templates = [{ name: 'greet', lines: ['Hi', 'Hello'] }];
  const edited = core.normalizeConfig({ templates, template: 'greet', messages: ['my line'] });
  assert.deepEqual(edited.messages, ['my line']);
  assert.equal(edited.template, '', 'edited lines leave the template');

  const empty = core.normalizeConfig({ templates, template: 'greet', messages: [] });
  assert.deepEqual(empty.messages, ['Hi', 'Hello']);
  assert.equal(empty.template, 'greet');

  const missing = core.normalizeConfig({ templates, template: 'greet' });
  assert.deepEqual(missing.messages, ['Hi', 'Hello']);
  assert.equal(missing.template, 'greet');

  const same = core.normalizeConfig({ templates, template: 'greet', messages: ['Hi', 'Hello'] });
  assert.equal(same.template, 'greet');
  assert.deepEqual(same.messages, ['Hi', 'Hello']);
});

test('buildQueue and snapshotConfig keep the edited lines, not the template', () => {
  const templates = [{ name: 'greet', lines: ['old one', 'old two'] }];
  const cfg = { templates, template: 'greet', messages: ['edited'], repeat: 1, maxSends: 10 };
  const queue = core.buildQueue(cfg);
  assert.deepEqual(queue.map((item) => item.text), ['edited']);
  const frozen = core.snapshotConfig(cfg);
  assert.deepEqual(frozen.messages, ['edited']);
  assert.equal(frozen.template, '');
  assert.deepEqual(core.buildQueue(frozen).map((item) => item.text), ['edited']);
});

test('commitForm clears the template when the lines differ, for every edit path', () => {
  const start = ui.indexOf('function commitForm() {');
  const end = ui.indexOf('function summary()', start);
  const body = ui.slice(start, end);
  assert.ok(body.includes('if (!templateMatches(next)) next.template = \'\';'));
  assert.ok(body.includes('if ((config.template || \'\') !== hadTemplate) paintTemplates();'));
  assert.ok(ui.includes('function templateMatches(next) {'));
  assert.equal(ui.includes('leaveTemplateIfEdited'), false, 'the old input-only helper is gone');
  for (const fn of ['insertToken', 'insertPreset', 'sendRandomPresets', 'loadDraft']) {
    const at = ui.indexOf('function ' + fn + '(');
    assert.ok(at > 0, fn + ' exists');
    const next = ui.indexOf('\n  function ', at + 10);
    const block = ui.slice(at, next > 0 ? next : at + 2000);
    assert.ok(block.includes('commitForm();'), fn + ' commits the form');
  }
  assert.ok(ui.includes('function writeQueueText(text) {'));
  assert.ok(ui.includes("area.dispatchEvent(new Event('input', { bubbles: true }));"));
});

test('the template name is an inline field, not window.prompt', () => {
  assert.equal(ui.includes('window.prompt'), false);
  assert.ok(shell.includes('id="templateName"'));
  assert.ok(shell.includes('maxlength="32"'));
  assert.ok(shell.includes('data-act="saveTemplate"'));
  const start = ui.indexOf('function saveTemplateFromQueue() {');
  const end = ui.indexOf('function deleteTemplateFromQueue()', start);
  const body = ui.slice(start, end);
  assert.ok(body.includes("const input = field('templateName');"));
  assert.ok(body.includes("setNotice('Template not saved: type a name first.', 'bad');"));
  assert.ok(body.includes('if (input) input.value = \'\';'));
  assert.ok(ui.includes("if (templateName) templateName.addEventListener('keydown'"));
});

// --- 1.3 Next up ---------------------------------------------------------

test('nextUp reads the real queue slot for shuffle, random and failed lines', () => {
  const messages = ['alpha', 'bravo', 'charlie'];
  const queue = [
    { text: 'charlie', line: 2, cycle: 0, slot: 0 },
    { text: 'alpha', line: 0, cycle: 0, slot: 1 },
    { text: 'bravo', line: 1, cycle: 0, slot: 2 },
  ];
  const first = core.nextUp({ messages, queue, index: 0, sent: 0, repeat: 2, limit: 30 });
  assert.equal(first.text, 'charlie');
  assert.equal(first.index, 3);
  assert.equal(first.count, 3);
  assert.equal(first.passLabel, '1/2');

  // After one failed line, index moves to 1 while sent stays 0.
  const afterFail = core.nextUp({ messages, queue, index: 1, sent: 0, repeat: 2, limit: 30 });
  assert.equal(afterFail.text, 'alpha');
  assert.equal(afterFail.index, 1);
  assert.equal(afterFail.passLabel, '1/2');

  const done = core.nextUp({ messages, queue, index: 3, sent: 3, repeat: 2, limit: 30 });
  assert.equal(done.hasNext, false);
  assert.equal(done.label, 'queue done');

  const limited = core.nextUp({ messages, queue, index: 1, sent: 30, repeat: 2, limit: 30 });
  assert.equal(limited.hasNext, false);
  assert.equal(limited.label, 'run limit reached');
});

test('nextUp still works without a queue for the simple preview', () => {
  const plan = core.nextUp({ messages: ['alpha', 'bravo'], sent: 2, repeat: 0, limit: 0 });
  assert.equal(plan.text, 'alpha');
  assert.equal(plan.index, 1);
  assert.equal(plan.passLabel, '2');
});

test('paintNextUp uses the live queue, index, turn and rotation', () => {
  assert.ok(ui.includes('function nextUpInput() {'));
  assert.ok(ui.includes('queue,'));
  assert.ok(ui.includes('index,'));
  assert.ok(ui.includes('turn: runTurn,'));
  assert.ok(ui.includes('rotation: runMeta && runMeta.targets && runMeta.targets.length ? runMeta.targets : runTargets,'));
  assert.ok(ui.includes('const input = nextUpInput();'));
  assert.ok(ui.includes('const plan = C.nextUp(input);'));
  assert.ok(ui.includes('const nextChannelId = C.targetAt ? C.targetAt(rotation, input.turn || 0) : (rotation[0] || \'\');'));
  assert.ok(ui.includes('nextUp: C.nextUp(nextUpInput()),'));
  assert.ok(ui.includes('runTurn = turn;'));
});

// --- 1.4 Readiness -------------------------------------------------------

test('paintReadiness needs a valid queue, not only a count', () => {
  assert.ok(ui.includes('const queueOk = board.count > 0 && !board.error;'));
  assert.ok(ui.includes("shell.dataset.ready = tokenOk && channelOk && queueOk ? 'all' : 'partial';"));
  assert.ok(ui.includes("board.error ? 'invalid' : 'empty'"));
});

// --- 1.5 Local time ------------------------------------------------------

test('historyLine and the receipt use local time, not UTC', () => {
  const at = new Date(2026, 11, 14, 14, 2).getTime();
  const line = core.historyLine(core.historyEntry({ endedAt: at, sent: 3, failed: 0, dryRun: true }));
  assert.equal(line, '3 sent · 0 failed · dry run · 14:02');
  const receipt = core.runReceipt({ sent: 1, failed: 0, startedAt: at, endedAt: at, dryRun: true, channel: '#x' });
  assert.match(receipt.text, /Finished: 2026-12-14 14:02:00/);
  assert.equal(/Finished: .*T.*Z/.test(receipt.text), false, 'no ISO stamp in the receipt');
});

// --- 2.1 / 2.2 / 2.3 Start, pause and receipt ----------------------------

test('a pause during the channel check holds until Resume', () => {
  assert.ok(ui.includes('async function waitIfPaused(id) {'));
  assert.ok(ui.includes('while (id === token && state === \'paused\') await sleep(150);'));
  assert.ok(ui.includes('if (!(await waitIfPaused(checkToken))) return;'));
  assert.ok(ui.includes('if (!(await waitIfPaused(token))) return;'));
  const start = ui.indexOf('async function startRun() {');
  const end = ui.indexOf('function wait(ms, id)', start);
  const body = ui.slice(start, end);
  assert.ok(body.indexOf('await API.verifyChannel') < body.indexOf('waitIfPaused(checkToken)'), 'the check waits for Resume');
  assert.ok(body.indexOf('waitIfPaused(token)') < body.indexOf('run(token, frozen)'), 'the start waits for Resume before run');
});

test('startRun freezes the config, token, channel and targets before any await', () => {
  const start = ui.indexOf('async function startRun() {');
  const end = ui.indexOf('function wait(ms, id)', start);
  const body = ui.slice(start, end);
  assert.ok(body.includes('const frozen = C.snapshotConfig(candidate);'));
  assert.ok(body.includes('const runToken = apiState.token;'));
  assert.ok(body.includes('const runChannelId = apiState.channelId;'));
  assert.ok(body.includes('built = C.buildQueue(frozen);'));
  assert.ok(body.includes('run(token, frozen);'));
  assert.ok(body.includes('run(token, frozen, target);'));
  assert.ok(body.includes('token: runToken,'));
  assert.ok(body.includes('if (apiState.channelId === runChannelId) {'));
  assert.equal(body.includes('C.buildQueue(config)'), false, 'no live config after the await');
  assert.equal(body.includes('C.snapshotConfig(config)'), false, 'no live snapshot after the await');
});

test('the run loop and the receipt read the frozen run facts', () => {
  assert.ok(ui.includes('let runMeta = null;'));
  assert.ok(ui.includes('const sendToken = runMeta ? runMeta.token : apiState.token;'));
  assert.ok(ui.includes('token: sendToken,'));
  assert.ok(ui.includes('const names = runMeta ? { ...runMeta.names } : { ...targetInfo };'));
  const start = ui.indexOf('function showReceipt(outcome, reason) {');
  const end = ui.indexOf('function hideReceipt()', start);
  const body = ui.slice(start, end);
  assert.ok(body.includes('const meta = runMeta || {};'));
  assert.ok(body.includes('dryRun: meta.dryRun !== undefined ? meta.dryRun : config.dryRun,'));
  assert.ok(body.includes('paceMode: meta.paceMode || config.paceMode,'));
  assert.ok(body.includes('channel: channelText,'));
  assert.ok(ui.includes('channel: (primary && primary.name ? \'#\' + primary.name : startLabel)'));
});

// --- 2.4 Rage repeat -----------------------------------------------------

test('rage with a repeat count builds the whole repeat, legit keeps the cap', () => {
  const lines = Array.from({ length: 50 }, (_, i) => 'line ' + i);
  const rage = core.buildQueue({ messages: lines, paceMode: 'rage', repeat: 50, maxSends: 30 });
  assert.equal(rage.length, 2500);
  const legit = core.buildQueue({ messages: lines, paceMode: 'legit', repeat: 50, maxSends: 30 });
  assert.equal(legit.length, 30);
  const endless = core.buildQueue({ messages: ['a', 'b'], paceMode: 'rage', repeat: 0, maxSends: 5 });
  assert.equal(endless.length, 5, 'endless rage starts from the run limit size');
});

// --- 2.5 Scheduled guards ------------------------------------------------

test('scheduled runs are guarded in clearApi, setRunMode, start and random presets', () => {
  const clear = ui.slice(ui.indexOf('function clearApi() {'), ui.indexOf('function loadPos()'));
  assert.ok(clear.includes("state === 'scheduled'"));
  assert.ok(clear.includes("stop('Saved token cleared. Run stopped.');"));
  const mode = ui.slice(ui.indexOf('function setRunMode(value) {'), ui.indexOf('function fillForm()'));
  assert.ok(mode.includes("state === 'scheduled'"));
  const start = ui.slice(ui.indexOf('async function start() {'), ui.indexOf('async function startRun() {'));
  assert.ok(start.includes("state === 'scheduled'"));
  const random = ui.slice(ui.indexOf('function sendRandomPresets() {'), ui.indexOf('function readUpdateCache()'));
  assert.ok(random.includes("state === 'scheduled'"));
});

// --- 2.6 Dry run never saved ---------------------------------------------

test('live mode is never saved and the panel says so', () => {
  assert.ok(ui.includes('cfg.dryRun = true;'));
  assert.ok(shell.includes('Live mode is never saved: every reload starts in dry run.'));
  assert.ok(readme.includes('Live mode is never saved: every reload starts in dry run.'));
});

// --- 3.1 API origin ------------------------------------------------------

test('the API base follows the page host and rejects other origins', () => {
  assert.equal(api.baseFor('https://discord.com'), 'https://discord.com/api/v9');
  assert.equal(api.baseFor('https://discord.com/'), 'https://discord.com/api/v9');
  assert.equal(api.baseFor('https://ptb.discord.com'), 'https://ptb.discord.com/api/v9');
  assert.equal(api.baseFor('https://canary.discord.com'), 'https://canary.discord.com/api/v9');
  assert.equal(api.baseFor('https://evil.example'), api.BASE);
  assert.equal(api.baseFor('https://discord.com.evil.example'), api.BASE);
  assert.equal(api.baseFor('http://discord.com'), api.BASE);
  assert.equal(api.baseFor(''), api.BASE);
  assert.equal(api.baseFor(null), api.BASE);
  assert.equal(api.messageUrl(CHANNEL, 'https://ptb.discord.com'), 'https://ptb.discord.com/api/v9/channels/' + CHANNEL + '/messages');
  assert.equal(api.channelUrl(CHANNEL, 'https://canary.discord.com'), 'https://canary.discord.com/api/v9/channels/' + CHANNEL);
  const request = api.buildRequest(CHANNEL, TOKEN, 'hi', { origin: 'https://ptb.discord.com' });
  assert.equal(request.url, 'https://ptb.discord.com/api/v9/channels/' + CHANNEL + '/messages');
});

test('send and channelInfo use the page origin', async () => {
  let sendUrl = '';
  const sent = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hi',
    origin: 'https://canary.discord.com',
    fetchImpl: async (url) => {
      sendUrl = url;
      return { status: 200, json: async () => ({ id: 'm1' }) };
    },
  });
  assert.equal(sent.ok, true);
  assert.equal(sendUrl, 'https://canary.discord.com/api/v9/channels/' + CHANNEL + '/messages');

  let infoUrl = '';
  const info = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    origin: 'https://ptb.discord.com',
    fetchImpl: async (url) => {
      infoUrl = url;
      return { status: 200, json: async () => ({ id: CHANNEL, name: 'general', type: 0 }) };
    },
  });
  assert.equal(info.ok, true);
  assert.equal(infoUrl, 'https://ptb.discord.com/api/v9/channels/' + CHANNEL);
});

test('the panel and boot pass the page origin to the API', () => {
  assert.ok(ui.includes('function apiOrigin() {'));
  assert.ok(ui.includes('return C.isDiscordHost(location.host) ? location.origin : \'\';'));
  assert.ok(ui.includes('origin: apiOrigin()'));
  assert.ok(boot.includes('origin: location.origin,'));
});

// --- 3.2 Token storage ---------------------------------------------------

test('the token uses GM storage when available and stays out of page storage', () => {
  withGm((gm) => {
    const win = fakeWindow();
    const saved = token.save(win, TOKEN);
    assert.equal(saved.token, TOKEN);
    assert.equal(gm.get('ds.token.v1').includes(TOKEN), true);
    assert.equal(win.localStorage.getItem('ds.token.v1'), null, 'no page copy');
    assert.equal(token.read(win).token, TOKEN);
    token.clear(win);
    assert.equal(gm.has('ds.token.v1'), false);
    assert.equal(token.read(win), null);
  });
});

test('an old token in page storage moves to GM storage on read', () => {
  withGm((gm) => {
    const win = fakeWindow();
    win.localStorage.setItem('ds.token.v1', JSON.stringify({ token: TOKEN, at: '2026-01-01T00:00:00.000Z' }));
    const found = token.read(win);
    assert.equal(found.token, TOKEN);
    assert.equal(gm.get('ds.token.v1').includes(TOKEN), true);
    assert.equal(win.localStorage.getItem('ds.token.v1'), null, 'the old page copy is removed');
  });
});

test('a different header token waits as pending and Detect again adopts it', () => {
  withGm(() => {
    const win = fakeWindow();
    token.install(win);
    token.saveFromHeader(win, TOKEN);
    assert.equal(token.read(win).token, TOKEN);
    token.saveFromHeader(win, OTHER_TOKEN);
    assert.equal(token.read(win).token, TOKEN, 'the current token stays');
    assert.equal(token.pending(win).token, OTHER_TOKEN);
    const adopted = token.adoptPending(win);
    assert.equal(adopted.token, OTHER_TOKEN);
    assert.equal(token.read(win).token, OTHER_TOKEN);
    assert.equal(token.pending(win), null);
    token.clear(win);
    assert.equal(token.read(win), null);
    assert.equal(token.pending(win), null);
  });
});

test('the panel never saves the token in ds.api.v1 and migrates old records', () => {
  const save = ui.slice(ui.indexOf('function saveApi() {'), ui.indexOf('// Recent channels:'));
  assert.equal(save.includes('token:'), false, 'saveApi stores no token');
  assert.ok(save.includes('channelId: apiState.channelId,'));
  assert.ok(save.includes('extraChannels: apiState.extraChannels || \'\','));
  const load = ui.slice(ui.indexOf('function loadApi() {'), ui.indexOf('function saveApi() {'));
  assert.ok(load.includes('if (saved && saved.token) {'));
  assert.ok(load.includes('TOKEN.save(window, saved.token, { force: true })'));
  assert.ok(load.includes('saveJson(STORE_API, {'));
  assert.ok(ui.includes('if (TOKEN) TOKEN.clear(window);'));
  assert.ok(meta.includes('// @grant        GM_getValue'));
  assert.ok(meta.includes('// @grant        GM_setValue'));
  assert.ok(meta.includes('// @grant        GM_deleteValue'));
  assert.ok(readme.includes('GM_setValue'));
});

test('the panel shows the pending token notice and Detect again adopts it', () => {
  assert.ok(ui.includes("refs.tokenState.textContent = 'Another token was seen. Press Detect again to use it.';"));
  assert.ok(ui.includes('let found = typeof TOKEN.adoptPending === \'function\' ? TOKEN.adoptPending(window) : null;'));
  assert.ok(ui.includes('if (force && typeof TOKEN.adoptPending === \'function\') found = TOKEN.adoptPending(window);'));
});

// --- 3.3 Timeouts --------------------------------------------------------

test('send keeps the timeout on while the body is read', async () => {
  let aborted = false;
  const result = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    timeoutMs: 60,
    fetchImpl: async (url, options) => ({
      status: 200,
      headers: { get: () => null },
      json: () => new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          aborted = true;
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      }),
    }),
  });
  assert.equal(aborted, true, 'the body read was aborted');
  assert.equal(result.ok, false);
  assert.equal(result.kind, 'network');
  assert.equal(result.retryable, true);
  assert.match(result.error, /Network timeout/);
});

test('channelInfo has a timeout and passes an AbortSignal', async () => {
  let seenSignal = null;
  const result = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    timeoutMs: 60,
    fetchImpl: (url, options) => {
      seenSignal = options.signal;
      return new Promise((resolve, reject) => {
        options.signal.addEventListener('abort', () => {
          const error = new Error('aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    },
  });
  assert.ok(seenSignal, 'channelInfo passes an AbortSignal');
  assert.equal(result.ok, false);
  assert.equal(result.kind, 'network');
  assert.match(result.error, /Network timeout/);
});

// --- 4.2 Install tab -----------------------------------------------------

test('install opens a background tab with GM_openInTab and keeps the fallback', () => {
  const install = ui.slice(ui.indexOf('async function installUpdate()'), ui.indexOf('function startUpdateWatch()'));
  assert.ok(install.includes('if (typeof GM_openInTab === \'function\') {'));
  assert.ok(install.includes('GM_openInTab(target, { active: false, insert: true, setParent: true });'));
  assert.ok(install.includes("window.open(target, '_blank')"));
  assert.ok(install.includes('win.opener = null'));
  assert.ok(meta.includes('// @grant        GM_openInTab'));
  assert.ok(readme.includes('background tab'));
});

// --- 4.3 Dead hold code --------------------------------------------------

test('holdHidden and shouldHold are gone', () => {
  assert.equal('holdHidden' in core.DEFAULTS, false);
  assert.equal('holdHidden' in core.normalizeConfig({}), false);
  assert.equal(core.shouldHold, undefined);
  assert.equal(ui.includes('visibilityHeld'), false);
  assert.equal(ui.includes('holdHidden'), false);
  assert.equal(shell.includes('holdHidden'), false);
});

// --- Round extras: no embeds, buckets, Retry-After date, Simple mode -----

test('no link previews adds SUPPRESS_EMBEDS and combines with silent send', () => {
  assert.equal(core.DEFAULTS.noEmbeds, false);
  assert.equal(core.normalizeConfig({}).noEmbeds, false);
  assert.equal(core.normalizeConfig({ noEmbeds: true }).noEmbeds, true);
  const plain = api.buildRequest(CHANNEL, TOKEN, 'hi', { noEmbeds: true });
  assert.equal(JSON.parse(plain.options.body).flags, 4);
  const both = api.buildRequest(CHANNEL, TOKEN, 'hi', { silent: true, noEmbeds: true });
  assert.equal(JSON.parse(both.options.body).flags, 4100);
  const off = api.buildRequest(CHANNEL, TOKEN, 'hi', { silent: false, noEmbeds: false });
  assert.equal('flags' in JSON.parse(off.options.body), false);
  assert.ok(boot.includes('noEmbeds: config.noEmbeds === true,'));
  assert.ok(shell.includes('id="noEmbeds"'));
  assert.ok(ui.includes("noEmbeds: field('noEmbeds').checked,"));
  assert.ok(ui.includes("field('noEmbeds').checked = config.noEmbeds === true;"));
});

test('rate buckets are tracked per channel for the rotation', () => {
  assert.ok(ui.includes('let rateBuckets = {};'));
  assert.ok(ui.includes('function bucketForNext() {'));
  assert.ok(ui.includes('if (nextChannel && rateBuckets[nextChannel]) return rateBuckets[nextChannel];'));
  assert.ok(ui.includes('rateBuckets[sendChannel] = rateBucket;'));
  assert.ok(ui.includes('rateBuckets = {};'));
  assert.ok(ui.includes('const bucket = bucketForNext();'));
});

test('Retry-After reads seconds or an HTTP-date', () => {
  assert.equal(api.headerSeconds({ get: () => '4' }, 'retry-after'), 4);
  const future = new Date(Date.now() + 5000).toUTCString();
  const seconds = api.headerSeconds({ get: () => future }, 'retry-after');
  assert.ok(seconds > 3 && seconds <= 5, 'future date reads as seconds left: ' + seconds);
  const past = new Date(Date.now() - 5000).toUTCString();
  assert.equal(api.headerSeconds({ get: () => past }, 'retry-after'), 0);
  assert.equal(api.headerSeconds({ get: () => 'nope' }, 'retry-after'), 0);
  const limited = api.classify(429, {}, { 'Retry-After': future });
  assert.ok(limited.retryAfter > 3 && limited.retryAfter <= 5);
});

test('Simple mode hides the advanced timing groups and Advanced shows them', () => {
  assert.ok(shell.includes('.shell[data-ui-mode="simple"] .field-group[data-advanced] { display: none; }'));
  assert.ok(shell.includes('.shell[data-ui-mode="advanced"] .mode-note { display: none; }'));
  assert.ok(shell.includes('id="modeNote"'));
  assert.equal((shell.match(/data-advanced="1"/g) || []).length, 4, 'typing, limits, schedule and reply & tts are advanced');
  assert.ok(shell.includes('<div class="field-group" data-advanced="1">\n                <div class="group-head"><span>typing &amp; breaks</span></div>'));
  assert.ok(shell.includes('<div class="field-group" data-advanced="1">\n                <div class="group-head"><span>limits</span></div>'));
  assert.ok(shell.includes('<div class="field-group" data-advanced="1">\n                <div class="group-head"><span>schedule</span></div>'));
  assert.ok(shell.includes('<div class="field-group" data-advanced="1">\n                <div class="group-head"><span>reply, tts &amp; react</span></div>'));
});

// --- Docs, package and built bundle --------------------------------------

test('docs, package and built bundle agree on 1.80.0', () => {
  assert.equal(pkg.version, '1.80.0');
  assert.match(built, /\/\/ @version\s+1.80.0\b/);
  assert.ok(ui.includes("const VERSION = '1.80.0';"));
  assert.match(meta, /\/\/ @version\s+1.80.0\b/);
  assert.match(changelog, /^## 1\.80\.0 /m);
  assert.match(readme, /1\.80\.0/);
  assert.ok(verify.includes('## 62. Review fixes, no link previews and Simple mode (1.50.0)'));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'ROUND108.md')));
  assert.ok(fs.existsSync(path.join(root, 'docs', 'research', 'round-1.50.0.md')));
  assert.equal(pkg.scripts['test:round108'], 'node tools/round108-check.js');
});

test('the built bundle carries the review fixes', () => {
  for (const pin of [
    'function waitIfPaused(id)',
    'const frozen = C.snapshotConfig(candidate);',
    'built = C.buildQueue(frozen);',
    'const sendToken = runMeta ? runMeta.token : apiState.token;',
    'function baseFor(origin)',
    'function adoptPending(win)',
    'function bucketForNext()',
    'GM_openInTab(target, { active: false, insert: true, setParent: true });',
    'id="templateName"',
    'id="noEmbeds"',
    'data-advanced="1"',
  ]) {
    assert.ok(built.includes(pin), pin + ' is in the built bundle');
  }
  assert.equal(built.includes('window.prompt'), false);
  assert.equal(built.includes('shouldHold'), false);
});
