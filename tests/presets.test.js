'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const presets = require('../src/presets.js');

test('the preset tab has 30 to 40 short pieces', () => {
  assert.ok(presets.PRESETS.length >= 30);
  assert.ok(presets.PRESETS.length <= 40);
  const categories = new Set(presets.PRESETS.map((item) => item.category));
  for (const name of ['Dividers', 'Frames', 'Stars', 'Arrows', 'Spacers', 'Text']) {
    assert.equal(categories.has(name), true, name);
  }
});

test('no preset line is wider than 40 columns', () => {
  for (const item of presets.PRESETS) {
    for (const line of item.text.split('\n')) {
      assert.ok([...line].length <= 40, item.id + ': ' + line);
    }
  }
});

test('multi-line presets ship in a code block', () => {
  for (const item of presets.PRESETS) {
    assert.equal(Boolean(item.block), item.text.includes('\n'), item.id);
    if (item.block) {
      assert.match(item.payload, /^```\n/);
      assert.match(item.payload, /\n```$/);
    } else {
      assert.equal(item.payload, item.text);
    }
  }
});

test('the EZUR block and short names are present', () => {
  const ezur = presets.byId('text-ezur');
  assert.ok(ezur);
  assert.equal(ezur.block, true);
  assert.match(ezur.text, /████/);
  assert.ok(ezur.name.length <= 16);
  assert.ok(presets.PRESETS.every((item) => item.name.length <= 16));
});

test('search finds pieces by name, category and art', () => {
  assert.equal(presets.search('').length, presets.PRESETS.length);
  const stars = presets.search('star');
  assert.ok(stars.length >= 5);
  assert.ok(stars.every((item) => /star/i.test(item.name)
    || item.category === 'Stars'
    || /[☆★✧✩⋆]/.test(item.text)));
  const frames = presets.search('frame');
  assert.ok(frames.some((item) => item.category === 'Frames'));
  assert.equal(frames.some((item) => item.id === 'text-ezur'), false);
  assert.equal(presets.search('no such piece').length, 0);
  assert.equal(presets.search('  STAR  ').length, stars.length);
});

test('every preset reports its width and line count', () => {
  for (const item of presets.PRESETS) {
    assert.equal(item.width, Math.max(...item.text.split('\n').map((line) => [...line].length)), item.id);
    assert.equal(item.lines, item.text.split('\n').length, item.id);
    assert.ok(item.width <= 40, item.id);
  }
  assert.equal(presets.byId('text-ezur').lines, 5);
});
