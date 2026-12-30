'use strict';

import * as path from 'node:path';
import * as vscode from 'vscode';
import type { ContextTracker } from './claudeContext/claudeContextIntegration';
import { issueOf } from './claudeContext/transcriptReader';
import { requestJson } from './github/githubApi';
import { getAccountsApi } from './github/githubAuth';
import { getWorkspaceGithubRepo } from './github/githubRemote';
import { resolveGithubSession } from './github/githubSession';
import { captureIdea, ideaText, issueTitle, type CaptureResult } from './quickCapture';
import { getNotesDir } from './scratchNotesStorage';

const isFile = (uri: vscode.Uri): boolean => uri.scheme === 'file' || uri.scheme === 'vscode-remote';

// From the folder's GitHub repo, with its bound account if it has one (a public repo needs none).
function lookUpIssue(folder: vscode.Uri, issue: number): Promise<string | undefined> {
  return issueTitle(async () => {
    const repo = getWorkspaceGithubRepo(folder.fsPath);
    if (!repo) return undefined;
    const session = await resolveGithubSession(getAccountsApi(), folder, false);
    return requestJson(`/repos/${repo.owner}/${repo.repo}/issues/${issue}`, session?.accessToken ?? null);
  });
}

export function registerQuickCaptureFeature(context: vscode.ExtensionContext, claude: ContextTracker): void {
  let lastEditor = vscode.window.activeTextEditor;
  context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(editor => { if (editor) lastEditor = editor; }));

  // A Claude tab or a panel has no text editor: then the last one counts, while its tab is still open.
  const openFile = (): vscode.Uri | undefined => {
    const active = vscode.window.activeTextEditor?.document.uri;
    if (active && isFile(active)) return active;
    const last = lastEditor?.document.uri;
    const stillOpen = last && isFile(last) && vscode.window.tabGroups.all.some(group =>
      group.tabs.some(tab => tab.input instanceof vscode.TabInputText && tab.input.uri.toString() === last.toString()));
    return stillOpen ? last : undefined;
  };

  context.subscriptions.push(vscode.commands.registerCommand('null.quickCaptureIdea', async () => {
    // read before the input opens: this is the work the idea came up in
    const file = openFile();
    const session = claude.focusedSession();
    const folder = (file && vscode.workspace.getWorkspaceFolder(file)) ?? vscode.workspace.workspaceFolders?.[0];
    const issue = session.file ? issueOf(session.file) : undefined;
    // asked while the line is typed, so saving does not wait for it
    const title = issue && folder?.uri.scheme === 'file' ? lookUpIssue(folder.uri, issue) : undefined;

    const line = await vscode.window.showInputBox({
      prompt: 'Idea (Enter saves it to the Hub, Escape cancels)',
      ignoreFocusOut: true, // a click elsewhere must not drop what was typed
    });
    if (!line?.trim()) return;

    const local = folder?.uri.scheme === 'file' ? folder.uri.fsPath : undefined;
    const text = ideaText(
      line,
      file && vscode.workspace.asRelativePath(file, false),
      session.title,
      issue,
      await title,
    );
    let result: CaptureResult;
    try {
      result = await captureIdea({
        address: vscode.workspace.getConfiguration('null.quickCapture').get<string>('hubUrl', ''),
        line,
        text,
        folder: folder && { path: local, name: path.posix.basename(folder.uri.path) },
        keepDir: local ? getNotesDir(local) : path.join(context.globalStorageUri.fsPath, 'ideas'),
        gitignoreRoot: local,
      });
    } catch (error) {
      await vscode.env.clipboard.writeText(text);
      void vscode.window.showErrorMessage(`Idea not saved, it is on the clipboard: ${(error as Error).message}`);
      return;
    }
    if (result.saved) {
      vscode.window.setStatusBarMessage('$(lightbulb) Idea saved to the Hub', 4000);
      return;
    }
    const kept = result.file;
    // not awaited: the command ends here, the message waits for the user
    void vscode.window.showWarningMessage(`Idea not sent: ${result.reason}. Kept in ${kept}`, 'Open').then(async choice => {
      if (choice) await vscode.window.showTextDocument(vscode.Uri.file(kept));
    });
  }));
}
