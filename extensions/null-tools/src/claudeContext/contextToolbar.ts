'use strict';

import * as vscode from 'vscode';
import { ContextTracker } from './claudeContextIntegration';
import { formatContext } from './claudeContext';

// Menu titles are static, so the exact number lives behind a click. Independent of the other surfaces.
export function registerContextToolbar(context: vscode.ExtensionContext, tracker: ContextTracker): void {
  const show = (): void => {
    const title = tracker.snapshot().title ?? 'Claude Code';
    void vscode.window.showInformationMessage(`${title}: ${formatContext(tracker.current())}`);
  };
  for (const bucket of ['ok', 'warn', 'high']) {
    context.subscriptions.push(vscode.commands.registerCommand(`null.claude.context.show.${bucket}`, show));
  }
}
