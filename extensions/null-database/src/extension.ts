'use strict';

import * as vscode from 'vscode';
import * as path from 'node:path';
import * as fs from 'node:fs';
import { ConnectionRegistry, DatabaseExplorerProvider, DbNode } from './databaseExplorer';
import { DatabasePanel } from './webviewPanel';

const DB_EXTENSIONS = ['.db', '.sqlite', '.sqlite3', '.db3', '.sdb'];

function isDbFile(uri: vscode.Uri): boolean {
  return DB_EXTENSIONS.includes(path.extname(uri.fsPath).toLowerCase());
}

export function activate(context: vscode.ExtensionContext): void {
  // ── Connection registry & tree view ──────────────────────────────────────
  const registry = new ConnectionRegistry();
  const provider = new DatabaseExplorerProvider(registry);

  const treeView = vscode.window.createTreeView('null.databaseExplorer', {
    treeDataProvider: provider,
    showCollapseAll: true,
  });

  context.subscriptions.push(treeView);
  context.subscriptions.push({ dispose: () => provider.disposeAll() });

  // ── Commands ──────────────────────────────────────────────────────────────

  // Open database (from command palette, explorer context menu, or file)
  context.subscriptions.push(
    vscode.commands.registerCommand('null.database.open', async (uriOrNode?: vscode.Uri | DbNode) => {
      let filePath: string | undefined;

      if (uriOrNode instanceof vscode.Uri) {
        filePath = uriOrNode.fsPath;
      } else if (uriOrNode && 'filePath' in uriOrNode && uriOrNode.filePath) {
        filePath = uriOrNode.filePath;
      } else {
        // Show a file picker
        const uris = await vscode.window.showOpenDialog({
          canSelectMany: false,
          openLabel: 'Open Database',
          filters: { 'SQLite databases': ['db', 'sqlite', 'sqlite3', 'db3', 'sdb'], 'All files': ['*'] },
        });
        if (!uris || !uris.length) { return; }
        filePath = uris[0].fsPath;
      }

      if (!filePath || !fs.existsSync(filePath)) {
        vscode.window.showErrorMessage(`Database file not found: ${filePath}`);
        return;
      }

      DatabasePanel.createOrFocus(filePath, context);
    })
  );

  // Refresh explorer
  context.subscriptions.push(
    vscode.commands.registerCommand('null.database.refresh', (node?: DbNode) => {
      if (node) {
        provider.refresh(node);
      } else {
        provider.refreshAll();
      }
    })
  );

  // Open table data in a panel (from tree view)
  context.subscriptions.push(
    vscode.commands.registerCommand('null.database.openTable', async (node?: DbNode) => {
      if (!node?.filePath || !node?.tableName) {
        vscode.window.showErrorMessage('No table selected.');
        return;
      }
      DatabasePanel.createOrFocus(node.filePath, context, { openTable: node.tableName });
    })
  );

  // Open SQL query panel for a table
  context.subscriptions.push(
    vscode.commands.registerCommand('null.database.queryTable', async (node?: DbNode) => {
      if (!node?.filePath) { return; }
      const tableName = node.tableName;
      const panel = DatabasePanel.createOrFocus(node.filePath, context, { openQuery: true });
      if (tableName) {
        panel.openTable(tableName);
      }
    })
  );

  // New blank query
  context.subscriptions.push(
    vscode.commands.registerCommand('null.database.newQuery', (node?: DbNode) => {
      const fp = node?.filePath ?? registry.getAll()[0];
      if (!fp) {
        vscode.window.showErrorMessage('Open a database first.');
        return;
      }
      DatabasePanel.createOrFocus(fp, context, { openQuery: true });
    })
  );

  // Copy table name
  context.subscriptions.push(
    vscode.commands.registerCommand('null.database.copyTableName', (node?: DbNode) => {
      if (node?.tableName) {
        vscode.env.clipboard.writeText(node.tableName);
        vscode.window.setStatusBarMessage(`Copied: ${node.tableName}`, 2000);
      }
    })
  );

  // Export table (opens panel which handles the export dialog)
  context.subscriptions.push(
    vscode.commands.registerCommand('null.database.exportTable', async (node?: DbNode) => {
      if (!node?.filePath || !node?.tableName) { return; }
      DatabasePanel.createOrFocus(node.filePath, context, { openTable: node.tableName })
        .exportTable(node.tableName, 'csv');
    })
  );

  // ── Custom editor provider for double-clicking .db files ──────────────────
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(
      'null.database.viewer',
      {
        async openCustomDocument(uri: vscode.Uri): Promise<vscode.CustomDocument> {
          return { uri, dispose: () => {} };
        },
        async resolveCustomEditor(document: vscode.CustomDocument, panel: vscode.WebviewPanel): Promise<void> {
          DatabasePanel.createOrFocus(document.uri.fsPath, context, undefined, panel);
        },
      },
      {
        webviewOptions: { retainContextWhenHidden: false },
        supportsMultipleEditorsPerDocument: false,
      }
    )
  );

  // ── Detect databases in the workspace ─────────────────────────────────────
  const glob = `**/*{${DB_EXTENSIONS.join(',')}}`;
  const scan = async () => {
    const uris = await vscode.workspace.findFiles(glob, '**/{node_modules,.git}/**', 200);
    registry.replaceAll(uris.map(u => u.fsPath));
    provider.refreshAll();
  };
  void scan();

  const dbWatcher = vscode.workspace.createFileSystemWatcher(glob);
  dbWatcher.onDidCreate(uri => { if (registry.add(uri.fsPath)) { provider.refreshAll(); } });
  dbWatcher.onDidDelete(uri => { if (registry.remove(uri.fsPath)) { provider.refreshAll(); } });
  context.subscriptions.push(
    dbWatcher,
    vscode.workspace.onDidChangeWorkspaceFolders(() => void scan()),
  );
}

export function deactivate(): void {
  DatabasePanel.closeAll();
}
