'use strict';

import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { MetadataStore } from './accountStore';

/** The one value still written to `globalState`: the folder, under `root`, that holds this profile's files. */
export const STORE_ID_KEY = 'null-accounts.storeId';

export interface FileStore extends MetadataStore {
  /** The files that exist but can't be read or parsed. `get` and `update` of their keys throw. */
  damagedFiles(): string[];
}

/**
 * The extension's metadata as one JSON file per key, instead of `globalState`: VS Code reverts `globalState`
 * to older copies after a write, even a write that has already resolved (#227). Every read goes to disk, so
 * another window's change shows up. `legacy` is `globalState`, where this data used to live: it answers for a
 * key that has no file yet. `root` (global storage) is shared by all VS Code profiles while `globalState` is
 * not, so each profile gets its own folder under it.
 */
export function fileStore(root: string, legacy: MetadataStore): FileStore {
  // Asked each time: two windows starting together may both pick an id, and both must settle on the one that stays.
  // Writing it once is safe, because there is no earlier write of it to be reverted to.
  const folder = (): string => {
    let id = legacy.get<string>(STORE_ID_KEY);
    if (!id) {
      id = randomUUID();
      void legacy.update(STORE_ID_KEY, id);
    }
    return path.join(root, id);
  };
  const fileOf = (key: string): string => path.join(folder(), `${key}.json`);
  return {
    get<T>(key: string): T | undefined {
      const stored = read<T>(fileOf(key));
      return stored ? stored.value : legacy.get<T>(key);
    },
    // Synchronous, so within one window a caller's read-then-write can't be split by another one. Two windows
    // writing the same key at the same moment still keep only the later write.
    async update(key: string, value: unknown): Promise<void> {
      const file = fileOf(key);
      read(file); // throws on a damaged file, which is the user's to repair: never written over
      fs.mkdirSync(path.dirname(file), { recursive: true });
      // Flushed to disk, then renamed over the target: a reader, or a start after a power cut, never sees half a file.
      const temp = `${file}.${process.pid}.tmp`;
      try {
        fs.writeFileSync(temp, JSON.stringify({ value }), { flush: true });
        replace(temp, file);
      } finally {
        fs.rmSync(temp, { force: true });
      }
    },
    damagedFiles(): string[] {
      const dir = folder();
      let names: string[];
      try {
        names = fs.readdirSync(dir);
      } catch (err) {
        if ((err as NodeJS.ErrnoException).code === 'ENOENT') { return []; }
        return [dir];
      }
      return names.filter(n => n.endsWith('.json')).map(n => path.join(dir, n)).filter(file => {
        try {
          read(file);
          return false;
        } catch {
          return true;
        }
      });
    },
  };
}

/** What a key's file holds; `undefined` if there is no file. Throws on one that can't be read or parsed. */
function read<T>(file: string): { value?: T } | undefined {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') { return undefined; }
    throw err;
  }
  // A cleared key is `{}`: the file has to stay, or the old value would answer again.
  return { value: (JSON.parse(text) as { value?: T }).value };
}

const LOCKED = new Set(['EPERM', 'EACCES', 'EBUSY']);

/** `renameSync`, waiting out the moment in which Windows refuses because the target is open elsewhere. */
function replace(from: string, to: string): void {
  for (let attempt = 1; ; attempt++) {
    try {
      fs.renameSync(from, to);
      return;
    } catch (err) {
      if (attempt === 10 || !LOCKED.has((err as NodeJS.ErrnoException).code ?? '')) { throw err; }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20);
    }
  }
}
