import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { applyActions } from './apply-vscodium-actions.mjs';

// A VSCodium patches dir holding `actions` (name -> JSON value) and a source tree holding `files`.
function fixture(actions, files) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'null-actions-'));
  const patches = path.join(root, 'patches');
  const tree = path.join(root, 'tree');
  fs.mkdirSync(patches);
  for (const [name, value] of Object.entries(actions)) fs.writeFileSync(path.join(patches, name), JSON.stringify(value));
  for (const file of files) {
    const target = path.join(tree, file);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, 'x');
  }
  return { root, patches, tree, has: file => fs.existsSync(path.join(tree, file)) };
}

test('removes the files and directories every JSON file lists, and nothing else', () => {
  const f = fixture(
    {
      '52-a.json': [{ action: 'remove', paths: ['src/gone.ts', 'extensions/gone'] }],
      '80-b.json': [{ action: 'remove', paths: ['src/also-gone'] }],
      '00-c.patch': 'not an action file',
    },
    ['src/gone.ts', 'src/kept.ts', 'extensions/gone/deep/file.ts', 'src/also-gone/file.ts'],
  );

  applyActions(f.patches, f.tree);

  assert.equal(f.has('src/gone.ts'), false);
  assert.equal(f.has('extensions/gone'), false);
  assert.equal(f.has('src/also-gone'), false);
  assert.equal(f.has('src/kept.ts'), true);
});

test('fails on a listed path that does not exist (upstream drift)', () => {
  const f = fixture({ 'a.json': [{ action: 'remove', paths: ['src/missing.ts'] }] }, ['src/kept.ts']);
  assert.throws(() => applyActions(f.patches, f.tree), /missing\.ts/);
});

test('fails on an action it does not know instead of skipping it', () => {
  const f = fixture({ 'a.json': [{ action: 'rename', paths: ['src/kept.ts'] }] }, ['src/kept.ts']);
  assert.throws(() => applyActions(f.patches, f.tree), /a\.json.*rename/);
  assert.equal(f.has('src/kept.ts'), true);
});

test('refuses to delete the tree itself or anything outside it', () => {
  for (const entry of ['../outside.txt', 'src/../..', '.', '']) {
    const f = fixture({ 'a.json': [{ action: 'remove', paths: [entry] }] }, ['src/kept.ts']);
    const outside = path.join(f.root, 'outside.txt');
    fs.writeFileSync(outside, 'x');
    assert.throws(() => applyActions(f.patches, f.tree), /outside the source tree/, `path ${JSON.stringify(entry)}`);
    assert.equal(fs.existsSync(outside), true);
    assert.equal(f.has('src/kept.ts'), true);
  }
});
