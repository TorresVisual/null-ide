// VS Code reverts `globalState` to older copies after a write (#227, #228), so built-in extensions keep their
// state through `fileStore.ts`. Run: node --test scripts/state-store.test.mjs
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const extensions = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'extensions');
const read = (...parts) => readFileSync(path.join(extensions, ...parts), 'utf8').replace(/\r\n/g, '\n');

const sources = (name) =>
  readdirSync(path.join(extensions, name, 'src'), { recursive: true })
    .map((file) => String(file).replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.ts') && !file.endsWith('.test.ts') && !file.startsWith('test/'));

const names = readdirSync(extensions).filter((name) => {
  try {
    return sources(name).length > 0;
  } catch {
    return false; // no `src/`
  }
});

// null-accounts hands `globalState` to its own `fileStore` call, as the fallback for old values.
const DIRECT = /(?<!fileStore\([^\n]*)\.globalState\b|globalState\.(get|update)\b/;

for (const name of names) {
  for (const file of sources(name).filter((f) => f !== 'fileStore.ts')) {
    if (!/globalState/.test(read(name, 'src', file))) continue;
    test(`${name}/src/${file} keeps its state out of globalState`, () => {
      const hits = read(name, 'src', file).split('\n').filter((line) => DIRECT.test(line));
      assert.deepEqual(hits, []);
    });
  }
}

test('every copy of fileStore.ts is the same', () => {
  const copies = names.filter((name) => sources(name).includes('fileStore.ts'));
  assert.deepEqual(copies.sort(), ['null-accounts', 'null-activity', 'null-music', 'null-sync', 'null-tools']);
  for (const name of copies) {
    assert.equal(read(name, 'src', 'fileStore.ts'), read('null-accounts', 'src', 'fileStore.ts'), name);
  }
});
