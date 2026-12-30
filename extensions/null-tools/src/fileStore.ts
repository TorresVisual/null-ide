'use strict';

// Copied byte for byte into every extension that keeps state (scripts/state-store.test.mjs checks it): change all.

import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';

/** `vscode.Memento`, as far as the store uses it. */
export interface Backing {
  get<T>(key: string): T | undefined;
  update(key: string, value: unknown): PromiseLike<void>;
}

export interface StateStore extends Backing {
  get<T>(key: string): T | undefined;
  get<T>(key: string, fallback: T): T;
}

export interface FileStore extends StateStore {
  /** The files that exist but can't be read or parsed. `get` and `update` of their keys throw. */
  damagedFiles(): string[];
  /** Renames the key's file to `<name>.damaged`, replacing an earlier one. */
  setAside(key: string): void;
}

/**
 * The state of an extension that can carry on without what a damaged file held: such a key reads as having no
 * value, and the next write of it first renames the file to `<name>.damaged`.
 */
export function openState(context: { globalStorageUri: { fsPath: string }; globalState: Backing }, extension: string): StateStore {
  const files = fileStore(context.globalStorageUri.fsPath, context.globalState, `${extension}.storeId`);
  return {
    get<T>(key: string, fallback?: T): T | undefined {
      try {
        return files.get<T>(key, fallback as T);
      } catch (err) {
        if (!(err instanceof SyntaxError)) { throw err; }
        return fallback;
      }
    },
    async update(key: string, value: unknown): Promise<void> {
      try {
        await files.update(key, value);
      } catch (err) {
        if (!(err instanceof SyntaxError)) { throw err; }
        files.setAside(key);
        await files.update(key, value);
      }
    },
  };
}

/**
 * State as one JSON file per key, instead of `globalState`: VS Code reverts `globalState` to older copies after
 * a write, even a write that has already resolved (#227, #228). Every read goes to disk, so another window's
 * change shows up. `legacy` is `globalState`, where this data used to live: it answers for a key that has no
 * file yet. `root` (global storage) is shared by all VS Code profiles while `globalState` is not, so each
 * profile gets its own folder under it, named by the one value still written to `globalState`, `storeIdKey`.
 */
export function fileStore(root: string, legacy: Backing, storeIdKey: string): FileStore {
  // Asked each time: two windows starting together may both pick an id, and both must settle on the one that stays.
  // Writing it once is safe, because there is no earlier write of it to be reverted to.
  const folder = (): string => {
    let id = legacy.get<string>(storeIdKey);
    if (!id) {
      id = randomUUID();
      void legacy.update(storeIdKey, id);
    }
    return path.join(root, id);
  };
  const fileOf = (key: string): string => path.join(folder(), `${encodeURIComponent(key)}.json`);
  return {
    get<T>(key: string, fallback?: T): T {
      const stored = read<T>(fileOf(key));
      const value = stored ? stored.value : legacy.get<T>(key);
      return (value === undefined ? fallback : value) as T;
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
    setAside(key: string): void {
      replace(fileOf(key), `${fileOf(key)}.damaged`);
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
  const parsed = JSON.parse(text) as { value?: T } | null;
  if (typeof parsed !== 'object' || parsed === null) { throw new SyntaxError(`${file} holds no state`); }
  return { value: parsed.value };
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
