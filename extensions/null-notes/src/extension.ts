import * as vscode from 'vscode';
import { NotesEditorProvider, VIEW_TYPE } from './editorProvider';

export function activate(context: vscode.ExtensionContext): void {
    context.subscriptions.push(
        // Retained: switching tabs or to Source sends no blur, and a page destroyed during the
        // typing pause would take the unsent text with it.
        vscode.window.registerCustomEditorProvider(VIEW_TYPE, new NotesEditorProvider(context.extensionUri), {
            webviewOptions: { retainContextWhenHidden: true },
        }),
        vscode.commands.registerCommand('null-notes.openSource', (uri?: vscode.Uri) => {
            const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
            const target = uri ?? (input instanceof vscode.TabInputCustom ? input.uri : undefined);
            return target && vscode.commands.executeCommand('vscode.openWith', target, 'default');
        }),
    );
}
