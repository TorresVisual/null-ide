import { randomBytes } from 'crypto';
import * as path from 'path';
import * as vscode from 'vscode';
import { DocumentSync } from './documentSync';
import { parseMessage } from './messages';
import { pageHtml, webviewOptions } from './page';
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
            webview.onDidReceiveMessage((raw: unknown) => {
                const message = parseMessage(raw);
                if (!message) return;
                if (message.type === 'info' || message.type === 'error') {
                    if (message.type === 'error') void vscode.window.showErrorMessage(message.text);
                    else void vscode.window.showInformationMessage(message.text);
                    return;
                }
                if (message.type === 'ready') {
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

        webview.options = webviewOptions(lib);
        webview.html = pageHtml(
            webview.cspSource,
            file => webview.asWebviewUri(vscode.Uri.joinPath(lib, file)).toString(),
            randomBytes(16).toString('base64'),
        );
    }
}
