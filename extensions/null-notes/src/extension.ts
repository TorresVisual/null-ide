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
        // In-place swap between the text and notes editors (no second tab, no flash).
        vscode.commands.registerCommand('null-notes.openSource', toggle),
        vscode.commands.registerCommand('null-notes.openNotes', toggle),
    );
    // Hides the built-in "Open Preview to the Side" buttons; the notes editor replaces them.
    void vscode.commands.executeCommand('setContext', 'hasCustomMarkdownPreview', true);
}

const toggle = () => vscode.commands.executeCommand('workbench.action.toggleEditorType');

