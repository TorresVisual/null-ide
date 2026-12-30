'use strict';

import assert from 'node:assert';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';
import { test, type TestContext } from 'node:test';
import { openState } from '../fileStore';
import { Library } from '../library/library';
import { SessionStore } from '../playback/sessionStore';
import { pathToUri } from '../uri';

/** `globalState` as VS Code really behaves (#228): after `update` has resolved, an earlier write can come back. */
class RevertingMemento {
  private data = new Map<string, unknown>();
  private earlier: Map<string, unknown> | undefined;

  get<T>(key: string): T | undefined {
    return this.data.get(key) as T | undefined;
  }

  async update(key: string, value: unknown): Promise<void> {
    this.data.set(key, value);
    const older = this.earlier;
    this.earlier = new Map(this.data);
    if (older) { setImmediate(() => { this.data = older; }); }
  }
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

function setup(t: TestContext) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'null-music-state-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const music = path.join(dir, 'music');
  fs.mkdirSync(music);
  fs.writeFileSync(path.join(music, 'a.mp3'), 'x');
  const context = { globalStorageUri: { fsPath: path.join(dir, 'storage') }, globalState: new RevertingMemento() };
  const open = () => openState(context, 'null-music');
  const library = () => new Library({ state: open(), cacheFile: path.join(dir, 'cache.json'), artDir: path.join(dir, 'art'), extensions: () => ['.mp3'] });
  return { folder: pathToUri(music), open, library };
}

test('likes, folders and playlists survive the session writes made right after them', async (t) => {
  const { folder, open, library } = setup(t);
  const lib = library();
  const session = new SessionStore(open());
  const save = async (positionMs: number) => {
    session.save({ trackIds: ['a'], index: 0, positionMs, volume: 80, shuffle: false, repeat: 'off' });
    await settle();
  };

  // Each user action is followed by its echo, which is where `globalState` drops it.
  await save(1);
  await lib.addFolder(folder);
  await settle();
  await lib.toggleLike('a');
  await settle();
  await lib.importPlaylist(path.join(os.tmpdir(), 'mix.m3u'), '#EXTM3U\na.mp3\n');
  await settle();
  await save(2);

  const stored = open();
  assert.deepStrictEqual(stored.get('null-music.local.folders', []), [folder]);
  assert.deepStrictEqual(stored.get('null-music.local.liked', []), ['a']);
  assert.strictEqual(stored.get<unknown[]>('null-music.local.playlists', []).length, 1);
  assert.strictEqual(new SessionStore(open()).load()?.positionMs, 2);
  lib.dispose();
});

test('state saved by an earlier version is still there', async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'null-music-old-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const globalState = new RevertingMemento();
  await globalState.update('null-music.local.folders', ['file:///old']);
  const state = openState({ globalStorageUri: { fsPath: dir }, globalState }, 'null-music');
  assert.deepStrictEqual(state.get('null-music.local.folders', []), ['file:///old']);
});
