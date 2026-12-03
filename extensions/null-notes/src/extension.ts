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
        vscode.commands.registerCommand('null-notes.openSource', (uri?: vscode.Uri) => reopen(uri, 'default')),
        vscode.commands.registerCommand('null-notes.openNotes', (uri?: vscode.Uri) => reopen(uri, VIEW_TYPE)),
    );
}

/** Swaps the active tab to another editor for the same file, so one tab stays instead of two. */
async function reopen(uri: vscode.Uri | undefined, viewType: string): Promise<void> {
    const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
    const input = tab?.input;
    const target = uri ?? (input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputText ? input.uri : undefined);
    if (!target) { return; }
    const group = vscode.window.tabGroups.activeTabGroup;
    await vscode.commands.executeCommand('vscode.openWith', target, viewType, { viewColumn: group.viewColumn });
    if (tab && tab.input !== vscode.window.tabGroups.activeTabGroup.activeTab?.input) { await vscode.window.tabGroups.close(tab); }
}
