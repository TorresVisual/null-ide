import { randomBytes } from 'crypto';
import * as path from 'path';
import * as vscode from 'vscode';
import { DocumentSync } from './documentSync';
import { appSettings, SetupMessage } from './settings';

export const VIEW_TYPE = 'null-notes.editor';
const CONFIG = 'null-notes.editor';

// Above this many characters the file opens as source: the editor does not scale to it.
const MAX_EDITOR_CHARS = 1_000_000;

function readSettings(uri: vscode.Uri) {
    const config = vscode.workspace.getConfiguration(CONFIG, uri);
    return appSettings(name => config.get(name));
}

export class NotesEditorProvider implements vscode.CustomTextEditorProvider {
    constructor(private readonly extensionUri: vscode.Uri) {}

    async resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): Promise<void> {
        if (document.getText().length > MAX_EDITOR_CHARS) {
            void vscode.window.showInformationMessage('This file is too large for the Null Notes editor; opened as source instead.');
            await vscode.commands.executeCommand('vscode.openWith', document.uri, 'default');
            panel.dispose();
            return;
        }

        const webview = panel.webview;
        const lib = vscode.Uri.joinPath(this.extensionUri, 'lib');
        const sendSetup = (message: SetupMessage) => void webview.postMessage(message);
        const sync = new DocumentSync({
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
                if (e.document === document) sync.documentChanged();
            }),
            vscode.workspace.onDidChangeConfiguration(e => {
                if (e.affectsConfiguration(CONFIG, document.uri)) {
                    sendSetup({ type: 'settings', settings: readSettings(document.uri) });
                }
            }),
            webview.onDidReceiveMessage((message: { type?: unknown; text?: unknown } | null) => {
                if ((message?.type === 'info' || message?.type === 'error') && typeof message.text === 'string') {
                    // Notifications render `[label](command:…)` links, and this text can quote the note.
                    const text = message.text.slice(0, 500).replace(/\]\(/g, '] (');
                    if (message.type === 'error') void vscode.window.showErrorMessage(text);
                    else void vscode.window.showInformationMessage(text);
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
                sync.receive(message).catch((error: unknown) => {
                    void vscode.window.showErrorMessage(`Null Notes: ${error instanceof Error ? error.message : String(error)}`);
                });
            }),
        ];
        panel.onDidDispose(() => subscriptions.forEach(s => s.dispose()));

        webview.options = { enableScripts: true, localResourceRoots: [lib] };
        webview.html = page(webview, lib);
    }
}

function page(webview: vscode.Webview, lib: vscode.Uri): string {
    const asset = (file: string) => webview.asWebviewUri(vscode.Uri.joinPath(lib, file)).toString();
    const nonce = randomBytes(16).toString('base64');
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
