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
const fs_1 = require("fs");
const os = __importStar(require("os"));
const fs_2 = require("fs");
const path = __importStar(require("path"));
const vscode = __importStar(require("vscode"));
const assets_1 = require("./assets");
const diagrams_1 = require("./diagrams");
const documentSync_1 = require("./documentSync");
const messages_1 = require("./messages");
const pdf_1 = require("./pdf");
const page_1 = require("./page");
const settings_1 = require("./settings");
const workspaceNotes_1 = require("./workspaceNotes");
exports.VIEW_TYPE = 'null-notes.editor';
const CONFIG = 'null-notes.editor';
// Above this many characters the file opens as source: the editor does not scale to it.
const MAX_EDITOR_CHARS = 1_000_000;
function readSettings(uri) {
    const config = vscode.workspace.getConfiguration(CONFIG, uri);
    return (0, settings_1.appSettings)(name => config.get(name));
}
// Which of page number, title and date a PDF carries (the app's three print options).
function pdfHeaders(uri) {
    const config = vscode.workspace.getConfiguration('null-notes.pdf', uri);
    return { pageNumber: config.get('pageNumber') === true, title: config.get('title') === true, date: config.get('date') === true };
}
class NotesEditorProvider {
    extensionUri;
    exporters = new Set();
    constructor(extensionUri) {
        this.extensionUri = extensionUri;
    }
    /** Exports the note in the focused editor to PDF (#181). */
    exportPdf() {
        const open = [...this.exporters].find(e => e.panel.active);
        if (open)
            open.start();
        else
            void vscode.window.showInformationMessage('Open a note in Null Notes to export it.');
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
        const onDisk = document.uri.scheme === 'file';
        const reply = (id, run) => run.then(value => void webview.postMessage({ type: 'asset', id, ok: true, value }), (error) => void webview.postMessage({ type: 'asset', id, ok: false, error: error instanceof Error ? error.message : String(error) }));
        const sendNotes = () => {
            if (onDisk)
                void (0, workspaceNotes_1.listWorkspace)(workspaceRoot()).then(list => webview.postMessage({ type: 'notes', ...list }), () => undefined);
        };
        // Notes appearing or going update the link list; an edit elsewhere refreshes embeds.
        let listTimer;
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
                if (!onDisk || vscode.env.remoteName)
                    return void vscode.window.showInformationMessage('PDF export works only for notes on this computer.');
                exportAsked = true;
                void webview.postMessage({ type: 'export-pdf', title: (0, pdf_1.titleFromContent)(document.getText()), locale: vscode.env.language, show: pdfHeaders(document.uri) });
            } };
        this.exporters.add(exporter);
        const finishExport = async (css, body) => {
            const title = (0, pdf_1.titleFromContent)(document.getText());
            const dir = await fs_1.promises.mkdtemp(path.join(os.tmpdir(), 'null-notes-pdf-'));
            const html = path.join(dir, 'note.html');
            await fs_1.promises.writeFile(html, (0, pdf_1.printDocument)(css, body, title));
            const browser = (0, pdf_1.findBrowser)(process.platform, process.env, file => (0, fs_2.existsSync)(file));
            let reason = 'No supported browser (Edge, Chrome or Chromium) was found.';
            if (browser) {
                const target = await vscode.window.showSaveDialog({
                    defaultUri: vscode.Uri.file(path.join(path.dirname(document.uri.fsPath), `${path.parse(document.uri.fsPath).name}.pdf`)),
                    filters: { PDF: ['pdf'] },
                });
                if (!target)
                    return void fs_1.promises.rm(dir, { recursive: true, force: true });
                try {
                    const pdf = path.join(dir, 'note.pdf');
                    await (0, pdf_1.printToPdf)(browser, html, pdf, path.join(dir, 'profile'));
                    await fs_1.promises.copyFile(pdf, target.fsPath);
                    void fs_1.promises.rm(dir, { recursive: true, force: true });
                    void vscode.window.showInformationMessage(`Exported ${path.basename(target.fsPath)}.`);
                    return;
                }
                catch (error) {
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
                if (message.type === 'diagram-dir' || message.type === 'diagram-read' || message.type === 'diagram-write') {
                    // The note's own path, never one the webview sent.
                    const file = document.uri.fsPath;
                    void reply(message.id, !onDisk ? Promise.reject(new Error('Diagrams need a file on disk.'))
                        : message.type === 'diagram-dir' ? (0, diagrams_1.diagramsDir)(file)
                            : message.type === 'diagram-read' ? (0, diagrams_1.readDiagram)(file, workspaceRoot(), message.path)
                                : (0, diagrams_1.writeDiagram)(file, message.path, message.content).then(() => ''));
                    return;
                }
                if (message.type === 'note-read') {
                    void reply(message.id, onDisk ? (0, workspaceNotes_1.readNote)(document.uri.fsPath, workspaceRoot(), message.path) : Promise.reject(new Error('Needs a file on disk.')));
                    return;
                }
                if (message.type === 'code-check') {
                    void reply(message.id, onDisk
                        ? (0, workspaceNotes_1.codeStatuses)(workspaceRoot(), document.uri.fsPath, message.targets).then(JSON.stringify)
                        : Promise.reject(new Error('Needs a file on disk.')));
                    return;
                }
                if (message.type === 'open') {
                    const { kind, line } = message;
                    if (!onDisk)
                        return;
                    void (0, workspaceNotes_1.openablePath)(kind, message.target, document.uri.fsPath, workspaceRoot()).then(real => {
                        if (!real)
                            return void vscode.window.showInformationMessage(`Not available: ${message.target}`);
                        const at = new vscode.Position(Math.max((line ?? 1) - 1, 0), 0);
                        return vscode.window.showTextDocument(vscode.Uri.file(real), kind === 'code' ? { selection: new vscode.Range(at, at) } : {});
                    }).then(undefined, (error) => void vscode.window.showErrorMessage(`Null Notes: ${error instanceof Error ? error.message : String(error)}`));
                    return;
                }
                if (message.type === 'open-url') {
                    // Web and mail links only: a note must not start a file or a command.
                    if (/^(https?|mailto):/i.test(message.url))
                        void vscode.env.openExternal(vscode.Uri.parse(message.url));
                    return;
                }
                if (message.type === 'export-page') {
                    // Only what we asked for, once.
                    if (!exportAsked)
                        return;
                    exportAsked = false;
                    finishExport(message.css, message.body).catch((error) => void vscode.window.showErrorMessage(`Null Notes: ${error instanceof Error ? error.message : String(error)}`));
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