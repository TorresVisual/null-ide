"use strict";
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
exports.NotesEditorProvider = exports.VIEW_TYPE = void 0;
const crypto_1 = require("crypto");
const path = __importStar(require("path"));
const vscode = __importStar(require("vscode"));
const documentSync_1 = require("./documentSync");
const settings_1 = require("./settings");
exports.VIEW_TYPE = 'null-notes.editor';
const CONFIG = 'null-notes.editor';
// Above this many characters the file opens as source: the editor does not scale to it.
const MAX_EDITOR_CHARS = 1_000_000;
function readSettings(uri) {
    const config = vscode.workspace.getConfiguration(CONFIG, uri);
    return (0, settings_1.appSettings)(name => config.get(name));
}
class NotesEditorProvider {
    extensionUri;
    constructor(extensionUri) {
        this.extensionUri = extensionUri;
    }
    async resolveCustomTextEditor(document, panel) {
        if (document.getText().length > MAX_EDITOR_CHARS) {
            void vscode.window.showInformationMessage('This file is too large for the Null Notes editor; opened as source instead.');
            await vscode.commands.executeCommand('vscode.openWith', document.uri, 'default');
            panel.dispose();
            return;
        }
        const webview = panel.webview;
        const lib = vscode.Uri.joinPath(this.extensionUri, 'lib');
        const sendSetup = (message) => void webview.postMessage(message);
        const sync = new documentSync_1.DocumentSync({
            text: () => document.getText(),
            isActive: () => panel.active,
            replace: (start, end, insert) => {
                const edit = new vscode.WorkspaceEdit();
                edit.replace(document.uri, new vscode.Range(start.line, start.character, end.line, end.character), insert);
                return vscode.workspace.applyEdit(edit);
            },
            run: command => vscode.commands.executeCommand(command),
            save: () => document.save(),
            post: message => void webview.postMessage(message),
        });
        const subscriptions = [
            vscode.workspace.onDidChangeTextDocument(e => {
                if (e.document === document)
                    sync.documentChanged();
            }),
            vscode.workspace.onDidChangeConfiguration(e => {
                if (e.affectsConfiguration(CONFIG, document.uri)) {
                    sendSetup({ type: 'settings', settings: readSettings(document.uri) });
                }
            }),
            webview.onDidReceiveMessage((message) => {
                if ((message?.type === 'info' || message?.type === 'error') && typeof message.text === 'string') {
                    // Notifications render `[label](command:…)` links, and this text can quote the note.
                    const text = message.text.slice(0, 500).replace(/\]\(/g, '] (');
                    if (message.type === 'error')
                        void vscode.window.showErrorMessage(text);
                    else
                        void vscode.window.showInformationMessage(text);
                    return;
                }
                if (message?.type === 'ready') {
                    sendSetup({
                        type: 'setup',
                        notePath: document.uri.fsPath,
                        workspace: vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? path.dirname(document.uri.fsPath),
                        settings: readSettings(document.uri),
                    });
                }
                sync.receive(message).catch((error) => {
                    void vscode.window.showErrorMessage(`Null Notes: ${error instanceof Error ? error.message : String(error)}`);
                });
            }),
        ];
        panel.onDidDispose(() => subscriptions.forEach(s => s.dispose()));
        webview.options = { enableScripts: true, localResourceRoots: [lib] };
        webview.html = page(webview, lib);
    }
}
exports.NotesEditorProvider = NotesEditorProvider;
function page(webview, lib) {
    const asset = (file) => webview.asWebviewUri(vscode.Uri.joinPath(lib, file)).toString();
    const nonce = (0, crypto_1.randomBytes)(16).toString('base64');
    const csp = [
        `default-src 'none'`,
        `script-src ${webview.cspSource} 'nonce-${nonce}'`,
        `style-src ${webview.cspSource} 'unsafe-inline'`,
        `img-src ${webview.cspSource} data: blob:`,
        `font-src ${webview.cspSource} data:`,
        `worker-src blob:`,
        `connect-src ${webview.cspSource}`,
    ].join('; ');
    return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<link rel="stylesheet" href="${asset('webview.css')}">
<style>body { margin: 0; padding: 0; height: 100vh; overflow: hidden; } #editor { height: 100%; display: flex; flex-direction: column; }</style>
</head>
<body>
<div id="editor"></div>
<script type="module" nonce="${nonce}" src="${asset('webview.js')}"></script>
</body>
</html>`;
}
//# sourceMappingURL=editorProvider.js.map