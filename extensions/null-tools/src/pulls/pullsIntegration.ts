'use strict';

import * as vscode from 'vscode';
import { getAccountsApi } from '../github/githubAuth';
import { makeRunGit } from '../graph/gitRun';
import { fetchLabelNames, fetchMilestoneTitles } from './pullApi';
import { checkoutPull } from './pullCheckout';
import { PullContentProvider } from './pullContentProvider';
import { PULL_SCHEME } from './pullDocs';
import { openPullFileDiff } from './pullDiff';
import { DEFAULT_FILTER } from './pullFilter';
import { editFilter } from './pullFilterMenu';
import { finishReview } from './pullActions';
import { PullDetailPanel } from './pullDetailPanel';
import { PullReview } from './pullReview';
import { PullNode, PullsTreeProvider } from './pullsTreeView';
import { toolsState } from '../state';

const FOCUS_REFRESH_MIN_MS = 60_000;

export function registerPullsFeature(context: vscode.ExtensionContext): void {
  const review = new PullReview(toolsState(context));
  const tree = new PullsTreeProvider(review, context.workspaceState);
  const view = vscode.window.createTreeView<PullNode>('null.pullsView', { treeDataProvider: tree });
  tree.onMessage = message => { view.message = message; };
  let lastRefresh = 0;
  const refresh = async (): Promise<void> => { lastRefresh = Date.now(); await tree.refresh(); };

  async function checkout(node: PullNode): Promise<void> {
    const cwd = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
    if (node.kind !== 'pull' || !cwd) return;
    const { pull } = node;
    const result = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Notification, title: `Checking out pull request #${pull.number}…` },
      () => checkoutPull(makeRunGit(cwd, 60_000), pull),
    );
    if (result.ok) void vscode.window.showInformationMessage(`On branch ${result.branch}.`);
    else void vscode.window.showErrorMessage(`Could not check out #${pull.number}: ${result.message}`);
    if (result.ok) await refresh(); // moves the ● marker
  }

  context.subscriptions.push(
    review,
    view,
    vscode.workspace.registerTextDocumentContentProvider(PULL_SCHEME, new PullContentProvider()),
    vscode.commands.registerCommand('null.pulls.refresh', refresh),
    vscode.commands.registerCommand('null.pulls.open', () => vscode.commands.executeCommand('null.pullsView.focus')),
    // Test seam for the integration spec (like _null.graph.snapshot): the view's state and row count.
    vscode.commands.registerCommand('_null.pulls.snapshot', async () => {
      if (!tree.loaded) await refresh();
      return { state: tree.state, pulls: (await tree.getChildren()).length };
    }),
    // Only while the view has been shown, and at most once a minute: coming back to the window picks up new PRs and branch changes.
    vscode.window.onDidChangeWindowState(e => {
      if (e.focused && tree.loaded && view.visible && Date.now() - lastRefresh > FOCUS_REFRESH_MIN_MS) void refresh();
    }),
    vscode.commands.registerCommand('null.pulls.checkout', checkout),
    vscode.commands.registerCommand('null.pulls.openOnGitHub', (node: PullNode) => {
      if (node.kind === 'pull') void vscode.env.openExternal(vscode.Uri.parse(node.pull.url));
    }),
    vscode.commands.registerCommand('null.pulls.openFileDiff', (node: PullNode) => {
      if (node.kind === 'file') return openPullFileDiff(node.detail, node.file);
    }),
    vscode.commands.registerCommand('null.pulls.filter', async () => {
      const ctx = tree.context();
      if (!ctx) {
        void vscode.window.showInformationMessage('Open the Pull Requests view of a folder with a GitHub remote first.');
        return;
      }
      const { owner, repo } = ctx.repo;
      const next = await editFilter(tree.filter, {
        labels: () => fetchLabelNames(owner, repo, ctx.token),
        milestones: () => fetchMilestoneTitles(owner, repo, ctx.token),
      });
      if (next) {
        lastRefresh = Date.now();
        await tree.setFilter(next);
      }
    }),
    vscode.commands.registerCommand('null.pulls.resetFilter', async () => {
      lastRefresh = Date.now();
      await tree.setFilter(DEFAULT_FILTER);
    }),
    vscode.commands.registerCommand('null.pulls.openDetail', (node: PullNode) => {
      const ctx = tree.context();
      if (node.kind === 'pull' && ctx) PullDetailPanel.show(context.extensionUri, ctx.repo, node.pull);
    }),
    vscode.commands.registerCommand('null.pulls.finishReview', async (node: PullNode) => {
      const ctx = tree.context();
      if (node.kind !== 'pull' || !ctx) return;
      if (await finishReview({ ...ctx.repo, number: node.pull.number }) !== 'cancelled') await refresh();
    }),
    vscode.commands.registerCommand('null.pulls.comment', (reply: vscode.CommentReply) => review.submit(reply)),
    vscode.commands.registerCommand('null.pulls.addToReview', (reply: vscode.CommentReply) => review.addToReview(reply)),
    vscode.commands.registerCommand('null.pulls.resolveThread', (thread: vscode.CommentThread) => review.setResolved(thread, true)),
    vscode.commands.registerCommand('null.pulls.unresolveThread', (thread: vscode.CommentThread) => review.setResolved(thread, false)),
    // Nothing is fetched until the view is first shown, and nothing polls while it is hidden.
    view.onDidChangeVisibility(e => { if (e.visible && !tree.loaded) void refresh(); }),
  );
  if (view.visible) void refresh();

  // Binding or importing an account must show up without a manual refresh, but never wakes a view nobody opened.
  const accountsChanged = getAccountsApi()?.onDidChange(() => { if (tree.loaded) void refresh(); });
  if (accountsChanged) context.subscriptions.push(accountsChanged);
}
