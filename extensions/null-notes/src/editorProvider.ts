import { randomBytes } from 'crypto';
import { promises as fs } from 'fs';
import * as os from 'os';
import { existsSync } from 'fs';
import * as path from 'path';
import * as vscode from 'vscode';
import { readAsset, writeAsset } from './assets';
import { diagramsDir, readDiagram, writeDiagram } from './diagrams';
import { DocumentSync } from './documentSync';
import { parseMessage } from './messages';
import { findBrowser, printDocument, printToPdf, titleFromContent } from './pdf';
import { pageHtml, webviewOptions } from './page';
import { appSettings, SetupMessage } from './settings';
import { codeStatuses, listWorkspace, openablePath, readNote } from './workspaceNotes';

export const VIEW_TYPE = 'null-notes.editor';
const CONFIG = 'null-notes.editor';

// Above this many characters the file opens as source: the editor does not scale to it.
const MAX_EDITOR_CHARS = 1_000_000;

function readSettings(uri: vscode.Uri) {
    const config = vscode.workspace.getConfiguration(CONFIG, uri);
    return appSettings(name => config.get(name));
}

// Which of page number, title and date a PDF carries (the app's three print options).
function pdfHeaders(uri: vscode.Uri) {
    const config = vscode.workspace.getConfiguration('null-notes.pdf', uri);
    return { pageNumber: config.get<boolean>('pageNumber') === true, title: config.get<boolean>('title') === true, date: config.get<boolean>('date') === true };
}

export class NotesEditorProvider implements vscode.CustomTextEditorProvider {
    private readonly exporters = new Set<{ panel: vscode.WebviewPanel; start: () => void }>();

    constructor(private readonly extensionUri: vscode.Uri) {}

    /** Exports the note in the focused editor to PDF (#181). */
    exportPdf(): void {
        const open = [...this.exporters].find(e => e.panel.active);
        if (open) open.start();
        else void vscode.window.showInformationMessage('Open a note in Null Notes to export it.');
    }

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

        const workspaceRoot = () => vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? path.dirname(document.uri.fsPath);

        const onDisk = document.uri.scheme === 'file';
        const reply = (id: number, run: Promise<string>) =>
            run.then(
                value => void webview.postMessage({ type: 'asset', id, ok: true, value }),
                (error: unknown) => void webview.postMessage({ type: 'asset', id, ok: false, error: error instanceof Error ? error.message : String(error) }),
            );
        const sendNotes = () => {
            if (onDisk) void listWorkspace(workspaceRoot()).then(list => webview.postMessage({ type: 'notes', ...list }), () => undefined);
        };
        // Notes appearing or going update the link list; an edit elsewhere refreshes embeds.
        let listTimer: NodeJS.Timeout | undefined;
        const watcher = onDisk
            ? vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(workspaceRoot(), '**/*.{md,base,canvas}'))
            : undefined;
        const later = () => {
            clearTimeout(listTimer);
            listTimer = setTimeout(sendNotes, 300);
        };

        // PDF export: ask the page for its paginated copy, then print it with an installed browser.
        let exportAsked = false;
        const exporter = { panel, start: () => {
            if (!onDisk || vscode.env.remoteName) return void vscode.window.showInformationMessage('PDF export works only for notes on this computer.');
            exportAsked = true;
            void webview.postMessage({ type: 'export-pdf', title: titleFromContent(document.getText()), locale: vscode.env.language, show: pdfHeaders(document.uri) });
        } };
        this.exporters.add(exporter);
        const finishExport = async (css: string, body: string) => {
            const title = titleFromContent(document.getText());
            const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'null-notes-pdf-'));
            const html = path.join(dir, 'note.html');
            await fs.writeFile(html, printDocument(css, body, title));
            const browser = findBrowser(process.platform, process.env, file => existsSync(file));
            let reason = 'No supported browser (Edge, Chrome or Chromium) was found.';
            if (browser) {
                const target = await vscode.window.showSaveDialog({
                    defaultUri: vscode.Uri.file(path.join(path.dirname(document.uri.fsPath), `${path.parse(document.uri.fsPath).name}.pdf`)),
                    filters: { PDF: ['pdf'] },
                });
                if (!target) return void fs.rm(dir, { recursive: true, force: true });
                try {
                    const pdf = path.join(dir, 'note.pdf');
                    await printToPdf(browser, html, pdf, path.join(dir, 'profile'));
                    await fs.copyFile(pdf, target.fsPath);
                    void fs.rm(dir, { recursive: true, force: true });
                    void vscode.window.showInformationMessage(`Exported ${path.basename(target.fsPath)}.`);
                    return;
                } catch (error) {
                    reason = `Printing failed (${error instanceof Error ? error.message : String(error)}).`;
                }
            }
            // The page stays in the temp folder: the browser reads it after this returns.
            void vscode.window.showInformationMessage(`${reason} Opened the page in your browser: print it to PDF there.`);
            await vscode.env.openExternal(vscode.Uri.file(html));
        };

        const subscriptions = [
            { dispose: () => this.exporters.delete(exporter) },
            ...(watcher ? [
                watcher,
                watcher.onDidCreate(later),
                watcher.onDidDelete(later),
                watcher.onDidChange(uri => void webview.postMessage({ type: 'files', paths: [uri.fsPath] })),
            ] : []),
            { dispose: () => clearTimeout(listTimer) },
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
                if (message.type === 'asset-read' || message.type === 'asset-write') {
                    const id = message.id;
                    // Only files on disk, and the note's own path, never one the webview sent.
                    const run = document.uri.scheme !== 'file'
                        ? Promise.reject(new Error('Images need a file on disk.'))
                        : message.type === 'asset-read'
                            ? readAsset(document.uri.fsPath, workspaceRoot(), message.src)
                            : writeAsset(document.uri.fsPath, message.mime, message.data);
                    run.then(
                        value => void webview.postMessage({ type: 'asset', id, ok: true, value }),
                        (error: unknown) => void webview.postMessage({ type: 'asset', id, ok: false, error: error instanceof Error ? error.message : String(error) }),
                    );
                    return;
                }
                if (message.type === 'diagram-dir' || message.type === 'diagram-read' || message.type === 'diagram-write') {
                    // The note's own path, never one the webview sent.
                    const file = document.uri.fsPath;
                    void reply(message.id, !onDisk ? Promise.reject(new Error('Diagrams need a file on disk.'))
                        : message.type === 'diagram-dir' ? diagramsDir(file)
                        : message.type === 'diagram-read' ? readDiagram(file, workspaceRoot(), message.path)
                        : writeDiagram(file, message.path, message.content).then(() => ''));
                    return;
                }
                if (message.type === 'note-read') {
                    void reply(message.id, onDisk ? readNote(document.uri.fsPath, workspaceRoot(), message.path) : Promise.reject(new Error('Needs a file on disk.')));
                    return;
                }
                if (message.type === 'code-check') {
                    void reply(message.id, onDisk
                        ? codeStatuses(workspaceRoot(), document.uri.fsPath, message.targets).then(JSON.stringify)
                        : Promise.reject(new Error('Needs a file on disk.')));
                    return;
                }
                if (message.type === 'open') {
                    const { kind, line } = message;
                    if (!onDisk) return;
                    void openablePath(kind, message.target, document.uri.fsPath, workspaceRoot()).then(real => {
                        if (!real) return void vscode.window.showInformationMessage(`Not available: ${message.target}`);
                        const at = new vscode.Position(Math.max((line ?? 1) - 1, 0), 0);
                        return vscode.window.showTextDocument(vscode.Uri.file(real), kind === 'code' ? { selection: new vscode.Range(at, at) } : {});
                    }).then(undefined, (error: unknown) => void vscode.window.showErrorMessage(`Null Notes: ${error instanceof Error ? error.message : String(error)}`));
                    return;
                }
                if (message.type === 'open-url') {
                    // Web and mail links only: a note must not start a file or a command.
                    if (/^(https?|mailto):/i.test(message.url)) void vscode.env.openExternal(vscode.Uri.parse(message.url));
                    return;
                }
                if (message.type === 'export-page') {
                    // Only what we asked for, once.
                    if (!exportAsked) return;
                    exportAsked = false;
                    finishExport(message.css, message.body).catch((error: unknown) => void vscode.window.showErrorMessage(`Null Notes: ${error instanceof Error ? error.message : String(error)}`));
                    return;
                }
                if (message.type === 'ready') {
                    sendNotes();
                    sendSetup({
                        type: 'setup',
                        notePath: document.uri.fsPath,
                        workspace: workspaceRoot(),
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
