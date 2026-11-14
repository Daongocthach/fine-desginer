import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const source = await readFile(new URL('./sandcore-add-product.js', import.meta.url), 'utf8');
const script = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

test('popup confirmation shares the selected code without accessing PAGE widgets', async () => {
  const variables = new Map();
  let closed = false;
  await script.confirmAddProduct1({
    widget(name) {
      assert.equal(name, 'addProductPopupInput');
      return { value: async () => 'NEW-123' };
    },
    api: async () => ({ data: [] }),
    getVar: async name => variables.get(name),
    setVar: async (name, value) => variables.set(name, value),
    closePopup: () => { closed = true; },
  });
  assert.equal(variables.get('sET1Selected'), 'NEW-123');
  assert.deepEqual(JSON.parse(variables.get('sET1Added')), ['NEW-123']);
  assert.equal(closed, true);
});

test('PAGE watcher refreshes the select from shared values', async () => {
  const patches = new Map();
  const variables = new Map([
    ['sET4Selected', 'NEW-456'], ['sET4Added', '["NEW-456"]'],
    ['sET4Applied', 'A2512110'],
  ]);
  let timer;
  await script.watchAddedProducts4({
    widget: name => ({ set: patch => patches.set(name, patch) }),
    api: async () => ({ data: [] }),
    getVar: async name => variables.get(name),
    every: (ms, fn) => { assert.equal(ms, 500); timer = fn; },
  });
  assert.equal(patches.get('sET4ProductCode').value, 'NEW-456');
  assert(patches.get('sET4ProductCode').options.some(item => item.value === 'NEW-456'));
  assert.equal(patches.get('button').textColor, '#22c55e');
  assert.equal(typeof timer, 'function');
});
