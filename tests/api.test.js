'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const api = require('../src/api.js');

const CHANNEL = '123456789012345678';
const TOKEN = 'test-token-not-real';

test('the request puts the token in the Authorization header, not the URL', () => {
  const request = api.buildRequest(CHANNEL, TOKEN, 'hello chat');
  assert.equal(request.url, 'https://discord.com/api/v9/channels/' + CHANNEL + '/messages');
  assert.ok(!request.url.includes(TOKEN));
  assert.equal(request.options.method, 'POST');
  assert.equal(request.options.headers.Authorization, TOKEN);
  assert.equal(request.options.headers['Content-Type'], 'application/json');
  assert.deepEqual(JSON.parse(request.options.body), { content: 'hello chat' });
});

test('a 429 reads retry_after and waits that long before the next try', async () => {
  let calls = 0;
  const result = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    fetchImpl: async () => {
      calls += 1;
      return { status: 429, json: async () => ({ retry_after: 7.5, global: false }) };
    },
  });
  assert.equal(calls, 1);
  assert.equal(result.ok, false);
  assert.equal(result.rateLimited, true);
  assert.equal(result.kind, '429');
  assert.equal(result.retryAfter, 7.5);
  assert.equal(api.retryDelayMs(result), 8250);
  assert.equal(api.retryDelayMs({ retryAfter: 1 }), 1250);
});

test('dry run makes no API call', async () => {
  let calls = 0;
  const result = await api.send({
    channelId: CHANNEL,
    token: TOKEN,
    content: 'hello',
    dryRun: true,
    fetchImpl: async () => {
      calls += 1;
      return { status: 200, json: async () => ({}) };
    },
  });
  assert.equal(calls, 0);
  assert.equal(result.ok, true);
  assert.equal(result.dry, true);
  assert.equal(result.kind, 'dry');
});

test('start is blocked without a token or a channel ID', () => {
  const noToken = api.startCheck({ channelId: CHANNEL, token: '' });
  assert.equal(noToken.ok, false);
  assert.match(noToken.message, /token/i);

  const noChannel = api.startCheck({ channelId: '', token: TOKEN });
  assert.equal(noChannel.ok, false);
  assert.match(noChannel.message, /channel id/i);

  const direct = api.startCheck({ channelId: CHANNEL, token: TOKEN, channel: { direct: true } });
  assert.equal(direct.ok, false);
  assert.match(direct.message, /Direct messages/);

  assert.equal(api.startCheck({ channelId: CHANNEL, token: TOKEN }).ok, true);
  assert.equal(api.startCheck({ channelId: CHANNEL, token: TOKEN, channel: { direct: true } }).ok, false);
});

test('401 and 403 name the cause and never echo the token', () => {
  const expired = api.classify(401, {});
  const denied = api.classify(403, {});
  assert.equal(expired.kind, '401');
  assert.equal(expired.error, 'Token expired or invalid.');
  assert.equal(denied.kind, '403');
  assert.equal(denied.error, 'No permission in that channel.');
  assert.ok(!JSON.stringify(expired).includes(TOKEN));
  assert.ok(!JSON.stringify(denied).includes(TOKEN));
});

test('channel info reads the name and flags a direct message', async () => {
  let seen = null;
  const info = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async (url, options) => {
      seen = { url, auth: options.headers.Authorization };
      return { status: 200, json: async () => ({ id: CHANNEL, name: 'general', type: 0 }) };
    },
  });
  assert.equal(info.ok, true);
  assert.equal(info.name, 'general');
  assert.equal(info.direct, false);
  assert.equal(seen.url, 'https://discord.com/api/v9/channels/' + CHANNEL);
  assert.equal(seen.auth, TOKEN);
  assert.ok(!seen.url.includes(TOKEN));

  const dm = await api.channelInfo({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => ({ status: 200, json: async () => ({ name: 'friend', type: 1 }) }),
  });
  assert.equal(dm.ok, true);
  assert.equal(dm.direct, true);
});

test('a live run checks an unchecked channel and reuses a checked one', async () => {
  let calls = 0;
  const cached = await api.verifyChannel({
    channel: { ok: true, name: 'general', direct: false },
    fetchImpl: async () => {
      calls += 1;
      throw new Error('should not fetch a checked channel');
    },
  });
  assert.equal(cached.name, 'general');
  assert.equal(calls, 0);

  const dm = await api.verifyChannel({
    channelId: CHANNEL,
    token: TOKEN,
    fetchImpl: async () => {
      calls += 1;
      return { status: 200, json: async () => ({ name: 'friend', type: 1 }) };
    },
  });
  assert.equal(dm.direct, true);
  assert.equal(calls, 1);
});

test('a bad channel ID is rejected before any call', async () => {
  assert.equal(api.channelId('not-a-number'), '');
  const result = await api.send({
    channelId: 'abc',
    token: TOKEN,
    content: 'hello',
    fetchImpl: async () => {
      throw new Error('should not run');
    },
  });
  assert.equal(result.ok, false);
  assert.match(result.error, /Channel ID/);
});
