'use strict';

import * as vscode from 'vscode';
import { ContextTracker } from './claudeContextIntegration';
import { barGlyphs, formatContext } from './claudeContext';

// One command per icon (bucket x ring fill): menu icons are static, so the level is in the icon
// and the exact numbers are behind the click. Independent of the other surfaces.
export function registerContextToolbar(context: vscode.ExtensionContext, tracker: ContextTracker): void {
  const show = async (): Promise<void> => {
    const m = tracker.current();
    const items: (vscode.QuickPickItem & { command?: string })[] = [
      { label: m ? `${barGlyphs(m.pct)}  ${formatContext(m)}` : 'No usage recorded yet', description: m?.model, detail: tracker.snapshot().title },
      { label: '', kind: vscode.QuickPickItemKind.Separator },
      { label: '$(list-tree) Show in Null Workspace', command: 'null.claude.context.reveal' },
      { label: '$(window) Show in bottom panel', command: 'workbench.view.extension.null-context' },
      { label: '$(settings-gear) Thresholds and window size', command: 'workbench.action.openSettings' },
    ];
    const pick = await vscode.window.showQuickPick(items, { title: 'Claude context', placeHolder: 'Context window in use' });
    if (!pick?.command) return;
    if (pick.command === 'workbench.action.openSettings') await vscode.commands.executeCommand(pick.command, 'null.claude.context');
    else await vscode.commands.executeCommand(pick.command);
  };
  for (const bucket of ['ok', 'warn', 'high']) {
    for (let step = 0; step <= 4; step++) {
      context.subscriptions.push(vscode.commands.registerCommand(`null.claude.context.show.${bucket}.${step}`, show));
    }
  }
}
