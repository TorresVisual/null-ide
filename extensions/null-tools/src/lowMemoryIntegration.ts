'use strict';

import * as vscode from 'vscode';
import { LOW_MEMORY_SETTINGS, LowMemoryRecord, Records, Settings, disableLowMemory, enableLowMemory } from './lowMemory';
import { toolsState } from './state';

const STATE_KEY = 'null.lowMemory';

const settings: Settings = {
  inspect: key => vscode.workspace.getConfiguration().inspect(key),
  update: (key, value) => vscode.workspace.getConfiguration().update(key, value, vscode.ConfigurationTarget.Global),
};

export function registerLowMemoryFeature(context: vscode.ExtensionContext): void {
  const records: Records = {
    get: () => toolsState(context).get<LowMemoryRecord>(STATE_KEY),
    save: record => toolsState(context).update(STATE_KEY, record),
  };

  const status = vscode.window.createStatusBarItem('null.lowMemory', vscode.StatusBarAlignment.Right, 1);
  status.name = 'Low-Memory Mode';
  status.text = '$(dashboard) Low memory';
  status.tooltip = 'Low-Memory Mode is on. Click to see what it reduces.';
  status.command = 'null.lowMemory';
  const refresh = (): void => { if (records.get()) { status.show(); } else { status.hide(); } };

  async function toggle(): Promise<void> {
    // A remote window reads and writes the remote machine's settings too, which the record can't tell apart.
    if (vscode.env.remoteName) {
      void vscode.window.showWarningMessage('Switch Low-Memory Mode from a local window.');
      return;
    }
    const on = records.get() !== undefined;
    const { failed, kept = [], unchanged = [] }: { failed: string[]; kept?: string[]; unchanged?: string[] } =
      on ? await disableLowMemory(settings, records) : await enableLowMemory(settings, records);
    refresh();

    const lines = [`Low-Memory Mode is ${records.get() ? 'on' : 'off'}.`];
    if (failed.length) { lines.push(`Could not write ${failed.join(', ')}. Save settings.json, then turn the mode off and on again.`); }
    if (kept.length) { lines.push(`Left as you changed them: ${kept.join(', ')}.`); }
    if (unchanged.length) { lines.push(`Already set this way before, so left: ${unchanged.join(', ')}.`); }
    if (vscode.workspace.getConfiguration('null-sync').get<boolean>('enabled', false)) {
      lines.push('Settings sync is on, so this change also reaches your other computers.');
    }
    const choice = await vscode.window.showInformationMessage(
      `${lines.join(' ')} Reload the window so running language servers pick it up.`, 'Reload Window',
    );
    if (choice === 'Reload Window') { await vscode.commands.executeCommand('workbench.action.reloadWindow'); }
  }

  /** What one listed setting is doing right now. */
  function state(key: string, value: unknown): string {
    const current = vscode.workspace.getConfiguration().inspect(key);
    if (current?.defaultValue === undefined) { return 'extension not installed'; }
    if (!records.get()) { return ''; }
    const effective = vscode.workspace.getConfiguration().get(key);
    return effective === value ? 'active' : 'not applied';
  }

  async function show(): Promise<void> {
    const on = records.get() !== undefined;
    const action: vscode.QuickPickItem = { label: on ? '$(circle-slash) Turn Off Low-Memory Mode' : '$(check) Turn On Low-Memory Mode' };
    const picked = await vscode.window.showQuickPick<vscode.QuickPickItem>([
      action,
      { label: on ? 'Reduced while on' : 'Turning it on reduces', kind: vscode.QuickPickItemKind.Separator },
      ...LOW_MEMORY_SETTINGS.map(s => ({ label: s.label, description: state(s.key, s.value), detail: s.cost })),
    ], { title: `Low-Memory Mode: ${on ? 'on' : 'off'}`, matchOnDetail: true });
    if (picked === action) { await toggle(); }
  }

  context.subscriptions.push(
    status,
    vscode.commands.registerCommand('null.lowMemory', show),
    // Another window may have turned the mode on or off; the settings change is how this one learns of it.
    vscode.workspace.onDidChangeConfiguration(refresh),
  );

  refresh();}
