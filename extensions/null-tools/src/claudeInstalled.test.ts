'use strict';

import assert from 'node:assert';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { CLAUDE_INSTALLED_KEY, trackClaudeInstalled } from './claudeInstalled';

test('the context key follows the Claude extension being installed and removed', () => {
  let installed = false;
  let changed = (): void => {};
  const seen: [string, boolean][] = [];

  trackClaudeInstalled({
    isInstalled: () => installed,
    isRemote: () => false,
    setContext: (key, value) => seen.push([key, value]),
    onDidChange: listener => { changed = listener; return { dispose() {} }; },
  });
  installed = true;
  changed();
  installed = false;
  changed();

  assert.deepStrictEqual(seen.map(([, value]) => value), [false, true, false]);
  assert.ok(seen.every(([key]) => key === CLAUDE_INSTALLED_KEY));
});

test('a remote window counts as installed: the local side cannot see remote extensions', () => {
  const seen: boolean[] = [];
  trackClaudeInstalled({
    isInstalled: () => false,
    isRemote: () => true,
    setContext: (_key, value) => seen.push(value),
    onDidChange: () => ({ dispose() {} }),
  });
  assert.deepStrictEqual(seen, [true]);
});

test('patch 005 shows the title bar button on the key null-tools sets', () => {
  const patch = fs.readFileSync(
    path.join(__dirname, '../../../patches/005-claude-code-command-center-button.patch'), 'utf8');
  const gate = /nullClaudeEnabled = ContextKeyExpr\.has\('([^']+)'\)/.exec(patch);
  assert.strictEqual(gate?.[1], CLAUDE_INSTALLED_KEY);
});
