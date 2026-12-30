'use strict';

import assert from 'node:assert';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { test, type TestContext } from 'node:test';
import { fileStore, openState } from './fileStore';
import { FakeMeta } from './testFakes';

const ID_KEY = 'null-accounts.storeId';

function tempDir(t: TestContext): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'null-accounts-store-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return path.join(dir, 'not-created-yet');
}

/** Where a profile's files are. */
const folderOf = (root: string, meta: FakeMeta): string => path.join(root, meta.data.get(ID_KEY) as string);

/** `globalState` as VS Code really behaves: some time after `update` has resolved, an earlier write can come back. */
class RevertingMemento extends FakeMeta {
  private earlier: Map<string, unknown> | undefined;

  override async update(key: string, value: unknown): Promise<void> {
    await super.update(key, value);
    const older = this.earlier;
    this.earlier = new Map(this.data);
    if (older) { setImmediate(() => { this.data = older; }); }
  }
}

test('fileStore keeps every one of many quick writes', async t => {
  const store = fileStore(tempDir(t), new RevertingMemento(), ID_KEY);
  for (let i = 0; i < 20; i++) {
    await store.update(`k${i}`, i);
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.deepStrictEqual(Array.from({ length: 20 }, (_, i) => store.get(`k${i}`)), Array.from({ length: 20 }, (_, i) => i));
});

test('fileStore shows what another window wrote', async t => {
  const dir = tempDir(t);
  const profile = new FakeMeta(); // two windows of one profile see the same globalState
  const here = fileStore(dir, profile, ID_KEY);
  const there = fileStore(dir, profile, ID_KEY);
  await here.update('a', { n: 1 });
  assert.deepStrictEqual(there.get('a'), { n: 1 });
  await there.update('a', { n: 2 });
  assert.deepStrictEqual(here.get('a'), { n: 2 });
});

test('fileStore reads what globalState held until the key is first written, and never writes there', async t => {
  const old = new FakeMeta();
  old.data.set('accounts', ['from before']);
  old.data.set('default', 'id-1');
  const store = fileStore(tempDir(t), old, ID_KEY);
  assert.deepStrictEqual(store.get('accounts'), ['from before']);
  await store.update('accounts', []);
  await store.update('default', undefined);
  assert.deepStrictEqual(store.get('accounts'), []);
  assert.strictEqual(store.get('default'), undefined, 'a cleared key must not come back from globalState');
  assert.deepStrictEqual(old.data.get('accounts'), ['from before']);
  assert.strictEqual(old.data.get('default'), 'id-1');
});

test('fileStore: an unreadable file is an error, not an empty value that the next write would save', async t => {
  const dir = tempDir(t);
  const meta = new FakeMeta();
  const store = fileStore(dir, meta, ID_KEY);
  await store.update('accounts', ['kept']);
  fs.writeFileSync(path.join(folderOf(dir, meta), 'accounts.json'), '{"value": [');
  assert.throws(() => store.get('accounts'), SyntaxError);
});

test('fileStore: a failed write rejects and leaves no partial file behind', async t => {
  const dir = tempDir(t);
  const meta = new FakeMeta();
  const store = fileStore(dir, meta, ID_KEY);
  store.get('accounts'); // picks the profile's folder
  const folder = folderOf(dir, meta);
  fs.mkdirSync(folder, { recursive: true });
  const nodeFs = require('node:fs') as typeof fs;
  t.mock.method(nodeFs, 'renameSync', () => { throw Object.assign(new Error('full'), { code: 'ENOSPC' }); });
  await assert.rejects(Promise.resolve(store.update('accounts', [])));
  assert.deepStrictEqual(fs.readdirSync(folder), []);
});

test('fileStore keeps profiles apart: they share the storage folder but not globalState', async t => {
  const root = tempDir(t);
  const work = new FakeMeta();
  const home = new FakeMeta();
  home.data.set('accounts', ['home, from before']);
  await fileStore(root, work, ID_KEY).update('accounts', ['work']);
  assert.deepStrictEqual(fileStore(root, home, ID_KEY).get('accounts'), ['home, from before']);
  assert.deepStrictEqual(fileStore(root, work, ID_KEY).get('accounts'), ['work'], 'the same profile finds its files again');
});

test('fileStore retries a rename that Windows refuses while another process has the file open', async t => {
  const store = fileStore(tempDir(t), new FakeMeta(), ID_KEY);
  const nodeFs = require('node:fs') as typeof fs;
  const rename = nodeFs.renameSync;
  let refusals = 3;
  t.mock.method(nodeFs, 'renameSync', (from: fs.PathLike, to: fs.PathLike) => {
    if (refusals-- > 0) { throw Object.assign(new Error('locked'), { code: 'EPERM' }); }
    rename(from, to);
  });
  await store.update('accounts', ['saved']);
  assert.deepStrictEqual(store.get('accounts'), ['saved']);
});

test('fileStore names a damaged file and refuses to write over it', async t => {
  const dir = tempDir(t);
  const meta = new FakeMeta();
  const store = fileStore(dir, meta, ID_KEY);
  await store.update('accounts', ['kept']);
  await store.update('bindings', { a: 'b' });
  const file = path.join(folderOf(dir, meta), 'accounts.json');
  fs.writeFileSync(file, '{"value": [');
  assert.deepStrictEqual(store.damagedFiles(), [file]);
  await assert.rejects(Promise.resolve(store.update('accounts', [])), SyntaxError);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"value": [');
});

test('fileStore has no damaged files before anything was written', t => {
  assert.deepStrictEqual(fileStore(tempDir(t), new FakeMeta(), ID_KEY).damagedFiles(), []);
});

test('fileStore keeps a key that is not a legal file name', async t => {
  const dir = tempDir(t);
  const meta = new FakeMeta();
  const store = fileStore(dir, meta, ID_KEY);
  await store.update('cache:owner/repo', 1);
  assert.strictEqual(store.get('cache:owner/repo'), 1);
  assert.deepStrictEqual(fs.readdirSync(folderOf(dir, meta)), ['cache%3Aowner%2Frepo.json']);
});

test('fileStore answers with the default for a key that has no value', async t => {
  const store = fileStore(tempDir(t), new FakeMeta(), ID_KEY);
  assert.strictEqual(store.get('n', 7), 7);
  await store.update('n', 0);
  assert.strictEqual(store.get('n', 7), 0);
});

test('openState reads a damaged file as no value, and keeps a copy when the key is written again', async t => {
  const meta = new FakeMeta();
  const dir = tempDir(t);
  const state = openState({ globalStorageUri: { fsPath: dir }, globalState: meta }, 'null-accounts');
  await state.update('liked', ['a']);
  const file = path.join(folderOf(dir, meta), 'liked.json');
  for (const damage of ['{"value": [', 'null']) {
    fs.writeFileSync(file, damage);
    assert.deepStrictEqual(state.get('liked', []), []);
    assert.strictEqual(fs.readFileSync(file, 'utf8'), damage, 'reading changes nothing');
    await state.update('liked', ['b']);
    assert.deepStrictEqual(state.get('liked', []), ['b']);
    assert.strictEqual(fs.readFileSync(`${file}.damaged`, 'utf8'), damage);
  }
});
