'use strict';

import * as assert from 'assert';
import * as vscode from 'vscode';

interface Snapshot { available: boolean; title?: string; model?: unknown }

suite('null-tools Claude context meter', () => {
  suiteSetup(async function () {
    this.timeout(30_000);
    await vscode.extensions.getExtension('null.null-tools')!.activate();
  });

  test('registers its commands', async () => {
    const all = await vscode.commands.getCommands(false);
    for (const id of [
      'null.claude.context.reveal',
      'null.claude.context.show.ok',
      'null.claude.context.show.warn',
      'null.claude.context.show.high',
      '_null.claude.context.snapshot',
    ]) {
      assert.ok(all.includes(id), `${id} is not registered`);
    }
  });

  test('the snapshot seam answers with a boolean availability', async () => {
    const snap = await vscode.commands.executeCommand<Snapshot>('_null.claude.context.snapshot');
    assert.strictEqual(typeof snap, 'object');
    assert.strictEqual(typeof snap.available, 'boolean');
  });

  test('settings have their documented defaults', () => {
    const cfg = vscode.workspace.getConfiguration('null.claude.context');
    const defaults: Record<string, unknown> = {
      tree: true, panel: true, editorAction: true, windowSize: 'auto', warnTokens: 150000, highTokens: 300000,
    };
    for (const [key, value] of Object.entries(defaults)) {
      assert.strictEqual(cfg.inspect(key)?.defaultValue, value, key);
    }
  });
});
