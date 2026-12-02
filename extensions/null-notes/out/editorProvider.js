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
const assets_1 = require("./assets");
const documentSync_1 = require("./documentSync");
const messages_1 = require("./messages");
const page_1 = require("./page");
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
        const workspaceRoot = () => vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? path.dirname(document.uri.fsPath);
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
            webview.onDidReceiveMessage((raw) => {
                const message = (0, messages_1.parseMessage)(raw);
                if (!message)
                    return;
                if (message.type === 'info' || message.type === 'error') {
                    if (message.type === 'error')
                        void vscode.window.showErrorMessage(message.text);
                    else
                        void vscode.window.showInformationMessage(message.text);
                    return;
                }
                if (message.type === 'asset-read' || message.type === 'asset-write') {
                    const id = message.id;
                    // Only files on disk, and the note's own path, never one the webview sent.
                    const run = document.uri.scheme !== 'file'
                        ? Promise.reject(new Error('Images need a file on disk.'))
                        : message.type === 'asset-read'
                            ? (0, assets_1.readAsset)(document.uri.fsPath, workspaceRoot(), message.src)
                            : (0, assets_1.writeAsset)(document.uri.fsPath, message.mime, message.data);
                    run.then(value => void webview.postMessage({ type: 'asset', id, ok: true, value }), (error) => void webview.postMessage({ type: 'asset', id, ok: false, error: error instanceof Error ? error.message : String(error) }));
                    return;
                }
                if (message.type === 'ready') {
                    sendSetup({
                        type: 'setup',
                        notePath: document.uri.fsPath,
                        workspace: workspaceRoot(),
                        settings: readSettings(document.uri),
                    });
                }
                sync.receive(message).catch((error) => {
                    void vscode.window.showErrorMessage(`Null Notes: ${error instanceof Error ? error.message : String(error)}`);
                });
            }),
        ];
        panel.onDidDispose(() => subscriptions.forEach(s => s.dispose()));
        webview.options = (0, page_1.webviewOptions)(lib);
        webview.html = (0, page_1.pageHtml)(webview.cspSource, file => webview.asWebviewUri(vscode.Uri.joinPath(lib, file)).toString(), (0, crypto_1.randomBytes)(16).toString('base64'));
    }
}
exports.NotesEditorProvider = NotesEditorProvider;
//# sourceMappingURL=editorProvider.js.map