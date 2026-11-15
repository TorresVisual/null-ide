'use strict';

import * as vscode from 'vscode';
import { ContextTracker } from './claudeContextIntegration';
import { barGlyphs, formatContext } from './claudeContext';

const BUCKET_COLOR = { ok: 'charts.green', warn: 'charts.yellow', high: 'charts.red' } as const;

class ContextRows implements vscode.TreeDataProvider<vscode.TreeItem> {
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChangeTreeData = this.changed.event;

  constructor(private readonly tracker: ContextTracker) {}

  refresh(): void { this.changed.fire(); }

  getTreeItem(item: vscode.TreeItem): vscode.TreeItem { return item; }

  getChildren(parent?: vscode.TreeItem): vscode.TreeItem[] {
    if (parent) return [];
    const { available, title } = this.tracker.snapshot();
    if (!available) return []; // the welcome content explains
    const m = this.tracker.current();
    const head = new vscode.TreeItem(title ?? 'Claude Code');
    head.iconPath = new vscode.ThemeIcon('comment-discussion');
    const bar = new vscode.TreeItem(m ? barGlyphs(m.pct) : '—');
    if (m) bar.iconPath = new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor(BUCKET_COLOR[m.bucket]));
    const numbers = new vscode.TreeItem(formatContext(m));
    numbers.iconPath = new vscode.ThemeIcon('symbol-number');
    numbers.tooltip = m?.model;
    return [head, bar, numbers];
  }
}

export function registerContextTree(context: vscode.ExtensionContext, tracker: ContextTracker): void {
  const rows = new ContextRows(tracker);
  const view = vscode.window.createTreeView('null.claudeContextView', { treeDataProvider: rows });
  const update = (): void => {
    const m = tracker.current();
    view.description = m ? `${m.pct}%` : undefined;
    view.badge = m ? { value: m.pct, tooltip: formatContext(m) } : undefined;
    rows.refresh();
  };
  context.subscriptions.push(view, tracker.onDidChange(update));
  update();
}
