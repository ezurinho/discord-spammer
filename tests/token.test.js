'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const token = require('../src/token.js');

const SECRET = 'header.payload.signature';
const OTHER = 'next.payload.signature';

function storage() {
  const data = new Map();
  return {
    getItem: (key) => (data.has(key) ? data.get(key) : null),
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

function fakeWindow() {
  return {
    localStorage: storage(),
    fetch: async () => ({ ok: true }),
    XMLHttpRequest: class {
      setRequestHeader() {}
    },
  };
}

test('the fetch hook saves the Authorization header and keeps it out of view', async () => {
  const win = fakeWindow();
  token.install(win);
  await win.fetch('https://discord.com/api/v9/channels/1', {
    headers: { Authorization: SECRET },
  });
  const saved = token.read(win);
  assert.deepEqual(saved.token, SECRET);
  assert.ok(saved.at);
  const logged = token.redact('log line with ' + SECRET, SECRET);
  assert.equal(logged, 'log line with [token hidden]');
  assert.ok(!logged.includes(SECRET));
});

test('the XHR hook saves the same header', () => {
  const win = fakeWindow();
  token.install(win);
  const request = new win.XMLHttpRequest();
  request.setRequestHeader('authorization', SECRET);
  assert.equal(token.read(win).token, SECRET);
});

test('the iframe backup removes quotes from a token', () => {
  const win = fakeWindow();
  const frame = {
    contentWindow: { localStorage: { getItem: (key) => (key === 'token' ? '"' + SECRET + '"' : '') } },
    parentNode: null,
  };
  let removed = false;
  const doc = {
    documentElement: { appendChild: (node) => { node.parentNode = { removeChild: () => { removed = true; } }; } },
    createElement: () => frame,
  };
  const found = token.detect(doc, win);
  assert.equal(found.token, SECRET);
  assert.equal(token.read(win).token, SECRET);
  assert.equal(removed, true);
});

test('the iframe backup reads a JSON map with one token', () => {
  const win = fakeWindow();
  const map = JSON.stringify({ '123456789012345678': SECRET });
  const frame = {
    contentWindow: { localStorage: { getItem: (key) => (key === 'tokens' ? map : '') } },
    parentNode: null,
  };
  const doc = {
    documentElement: { appendChild: (node) => { node.parentNode = { removeChild() {} }; } },
    createElement: () => frame,
  };
  assert.equal(token.detect(doc, win).token, SECRET);
});

test('an invalid token is rejected and never stored', () => {
  assert.equal(token.parseToken('not-a-token'), '');
  assert.equal(token.parseToken('"one.two"'), '');
  assert.equal(token.save(fakeWindow(), 'bad.token'), null);
  assert.equal(token.read(fakeWindow()), null);
});

test('the first header wins until the token is cleared', () => {
  const win = fakeWindow();
  token.install(win);
  win.fetch('https://discord.com/api/v9/channels/1', { headers: { Authorization: SECRET } });
  win.fetch('https://discord.com/api/v9/channels/1', { headers: { Authorization: OTHER } });
  assert.equal(token.read(win).token, SECRET);
  token.clear(win);
  assert.equal(token.read(win), null);
});

test('a Headers object works too', () => {
  assert.equal(token.headerValue({ get: () => SECRET }), SECRET);
  assert.equal(token.fromFetch({ headers: { get: () => SECRET } }, null), SECRET);
});
