import * as vscode from 'vscode';
import { NotesEditorProvider, VIEW_TYPE } from './editorProvider';

export function activate(context: vscode.ExtensionContext): void {
    const provider = new NotesEditorProvider(context.extensionUri);
    context.subscriptions.push(
        // Retained: switching tabs or to Source sends no blur, and a page destroyed during the
        // typing pause would take the unsent text with it.
        vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, {
            webviewOptions: { retainContextWhenHidden: true },
        }),
        vscode.commands.registerCommand('null-notes.exportPdf', () => provider.exportPdf()),
        vscode.commands.registerCommand('null-notes.openSource', (uri?: vscode.Uri) => {
            const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
            const target = uri ?? (input instanceof vscode.TabInputCustom ? input.uri : undefined);
            return target && vscode.commands.executeCommand('vscode.openWith', target, 'default');
        }),
        vscode.commands.registerCommand('null-notes.openNotes', (uri?: vscode.Uri) => {
            const target = uri ?? vscode.window.activeTextEditor?.document.uri;
            return target && vscode.commands.executeCommand('vscode.openWith', target, VIEW_TYPE);
        }),
    );
}
