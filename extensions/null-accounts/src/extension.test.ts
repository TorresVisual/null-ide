'use strict';

import assert from 'node:assert';
import * as fs from 'node:fs';
import Module from 'node:module';
import * as os from 'node:os';
import * as path from 'node:path';
import { test } from 'node:test';
import { STORE_ID_KEY } from './fileStore';
import { FakeMeta } from './testFakes';

// Only what a paused start may touch: anything else in `activate` fails on a missing member.
const errors: string[] = [];
const commands = new Map<string, () => unknown>();
const vscodeStub = {
  window: { showErrorMessage: async (message: string) => { errors.push(message); return undefined; } },
  commands: {
    registerCommand: (id: string, run: () => unknown) => { commands.set(id, run); return { dispose: () => {} }; },
  },
};
const loader = Module as unknown as { _load(request: string, ...rest: unknown[]): unknown };
const load = loader._load;
loader._load = function (request: string, ...rest: unknown[]) {
  return request === 'vscode' ? vscodeStub : load.call(this, request, ...rest);
};

test('activate with a damaged data file names it, stays usable for dependents and leaves it alone', async t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'null-accounts-activate-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const globalState = new FakeMeta();
  globalState.data.set(STORE_ID_KEY, 'profile');
  const file = path.join(root, 'profile', 'null-accounts.accounts.json');
  fs.mkdirSync(path.dirname(file));
  fs.writeFileSync(file, '{"value": [');

  const { activate } = require('./extension') as typeof import('./extension');
  const api = activate({ globalStorageUri: { fsPath: root }, globalState, subscriptions: [] } as never);

  assert.strictEqual(errors.length, 1);
  assert.ok(errors[0].includes(file), errors[0]);
  assert.deepStrictEqual(api.getAccounts(), []);
  assert.strictEqual(api.getAccountForFolder({ fsPath: root } as never), undefined);
  assert.strictEqual(await api.ensureAccountForFolder({ fsPath: root } as never), undefined);
  assert.strictEqual(await api.getToken({ id: 'x' } as never), undefined);
  commands.get('null-accounts.open')!();
  assert.ok(errors.at(-1)!.includes(file), 'a command explains why nothing happens');
  assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"value": [');
});
