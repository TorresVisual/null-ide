'use strict';

import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { processClaudeRequests, windowFolder, type ClaudeRequestHost } from './claudeRequests';

export function registerClaudeRequestFeature(context: vscode.ExtensionContext): void {
  const dir = path.join(os.homedir(), '.null-ide', 'claude-requests');
  const check = (): void => {
    const host: ClaudeRequestHost = {
      folder: windowFolder(vscode.workspace.workspaceFile, vscode.workspace.workspaceFolders),
      now: Date.now,
      // Internal command of the Claude extension; it fills the prompt in and does not send it. The fifth
      // argument (full editor) keeps it from switching the user's preferred Claude location to "panel".
      open: async prompt => {
        await vscode.commands.executeCommand('claude-vscode.editor.open', undefined, prompt, undefined, undefined, true);
      },
      showError: message => void vscode.window.showErrorMessage(message),
    };
    processClaudeRequests(dir, host).catch(error => console.error('claude requests:', error));
  };

  try {
    fs.mkdirSync(dir, { recursive: true });
    const watcher = fs.watch(dir, check);
    watcher.on('error', error => console.error('claude requests:', error));
    context.subscriptions.push({ dispose: () => watcher.close() });
  } catch (error) {
    console.error('claude requests:', error);
  }
  context.subscriptions.push(vscode.window.onDidChangeWindowState(state => { if (state.focused) check(); }));
  check();
}
