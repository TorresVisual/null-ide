'use strict';
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const path = __importStar(require("node:path"));
const fs = __importStar(require("node:fs"));
const databaseExplorer_1 = require("./databaseExplorer");
const webviewPanel_1 = require("./webviewPanel");
const DB_EXTENSIONS = ['.db', '.sqlite', '.sqlite3', '.db3', '.sdb'];
function isDbFile(uri) {
    return DB_EXTENSIONS.includes(path.extname(uri.fsPath).toLowerCase());
}
function activate(context) {
    // ── Connection registry & tree view ──────────────────────────────────────
    const registry = new databaseExplorer_1.ConnectionRegistry();
    const provider = new databaseExplorer_1.DatabaseExplorerProvider(registry);
    const treeView = vscode.window.createTreeView('null.databaseExplorer', {
        treeDataProvider: provider,
        showCollapseAll: true,
    });
    context.subscriptions.push(treeView);
    context.subscriptions.push({ dispose: () => provider.disposeAll() });
    // ── Commands ──────────────────────────────────────────────────────────────
    // Open database (from command palette, explorer context menu, or file)
    context.subscriptions.push(vscode.commands.registerCommand('null.database.open', async (uriOrNode) => {
        let filePath;
        if (uriOrNode instanceof vscode.Uri) {
            filePath = uriOrNode.fsPath;
        }
        else if (uriOrNode && 'filePath' in uriOrNode && uriOrNode.filePath) {
            filePath = uriOrNode.filePath;
        }
        else {
            // Show a file picker
            const uris = await vscode.window.showOpenDialog({
                canSelectMany: false,
                openLabel: 'Open Database',
                filters: { 'SQLite databases': ['db', 'sqlite', 'sqlite3', 'db3', 'sdb'], 'All files': ['*'] },
            });
            if (!uris || !uris.length) {
                return;
            }
            filePath = uris[0].fsPath;
        }
        if (!filePath || !fs.existsSync(filePath)) {
            vscode.window.showErrorMessage(`Database file not found: ${filePath}`);
            return;
        }
        webviewPanel_1.DatabasePanel.createOrFocus(filePath, context);
    }));
    // Refresh explorer
    context.subscriptions.push(vscode.commands.registerCommand('null.database.refresh', (node) => {
        if (node) {
            provider.refresh(node);
        }
        else {
            provider.refreshAll();
        }
    }));
    // Open table data in a panel (from tree view)
    context.subscriptions.push(vscode.commands.registerCommand('null.database.openTable', async (node) => {
        if (!node?.filePath || !node?.tableName) {
            vscode.window.showErrorMessage('No table selected.');
            return;
        }
        webviewPanel_1.DatabasePanel.createOrFocus(node.filePath, context, { openTable: node.tableName });
    }));
    // Open SQL query panel for a table
    context.subscriptions.push(vscode.commands.registerCommand('null.database.queryTable', async (node) => {
        if (!node?.filePath) {
            return;
        }
        const tableName = node.tableName;
        const panel = webviewPanel_1.DatabasePanel.createOrFocus(node.filePath, context, { openQuery: true });
        if (tableName) {
            panel.openTable(tableName);
        }
    }));
    // New blank query
    context.subscriptions.push(vscode.commands.registerCommand('null.database.newQuery', (node) => {
        const fp = node?.filePath ?? registry.getAll()[0];
        if (!fp) {
            vscode.window.showErrorMessage('Open a database first.');
            return;
        }
        webviewPanel_1.DatabasePanel.createOrFocus(fp, context, { openQuery: true });
    }));
    // Copy table name
    context.subscriptions.push(vscode.commands.registerCommand('null.database.copyTableName', (node) => {
        if (node?.tableName) {
            vscode.env.clipboard.writeText(node.tableName);
            vscode.window.setStatusBarMessage(`Copied: ${node.tableName}`, 2000);
        }
    }));
    // Export table (opens panel which handles the export dialog)
    context.subscriptions.push(vscode.commands.registerCommand('null.database.exportTable', async (node) => {
        if (!node?.filePath || !node?.tableName) {
            return;
        }
        webviewPanel_1.DatabasePanel.createOrFocus(node.filePath, context, { openTable: node.tableName })
            .exportTable(node.tableName, 'csv');
    }));
    // ── Custom editor provider for double-clicking .db files ──────────────────
    context.subscriptions.push(vscode.window.registerCustomEditorProvider('null.database.viewer', {
        async openCustomDocument(uri) {
            return { uri, dispose: () => { } };
        },
        async resolveCustomEditor(document, panel) {
            webviewPanel_1.DatabasePanel.createOrFocus(document.uri.fsPath, context, undefined, panel);
        },
    }, {
        webviewOptions: { retainContextWhenHidden: false },
        supportsMultipleEditorsPerDocument: false,
    }));
    // ── Detect databases in the workspace ─────────────────────────────────────
    const glob = `**/*{${DB_EXTENSIONS.join(',')}}`;
    const scan = async () => {
        const uris = await vscode.workspace.findFiles(glob, '**/{node_modules,.git}/**', 200);
        registry.replaceAll(uris.map(u => u.fsPath));
        provider.refreshAll();
    };
    void scan();
    const dbWatcher = vscode.workspace.createFileSystemWatcher(glob);
    dbWatcher.onDidCreate(uri => { if (registry.add(uri.fsPath)) {
        provider.refreshAll();
    } });
    dbWatcher.onDidDelete(uri => { if (registry.remove(uri.fsPath)) {
        provider.refreshAll();
    } });
    context.subscriptions.push(dbWatcher, vscode.workspace.onDidChangeWorkspaceFolders(() => void scan()));
}
function deactivate() {
    webviewPanel_1.DatabasePanel.closeAll();
}
//# sourceMappingURL=extension.js.map