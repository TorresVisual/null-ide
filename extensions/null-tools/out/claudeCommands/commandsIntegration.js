'use strict';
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
exports.registerClaudeCommandsFeature = registerClaudeCommandsFeature;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const path = __importStar(require("path"));
const crypto_1 = require("crypto");
const changes_1 = require("./changes");
const commandReader_1 = require("./commandReader");
const commandsHtml_1 = require("./commandsHtml");
// The Claude Commands panel. Read-only, like the context meter whose focus logic it shares.
const VIEW = 'null.claudeCommandsPanel';
const SCHEME = 'null-claude-output';
const DEBOUNCE_MS = 200;
const WATCH_SETTLE_MS = 1000;
const MAX_LISTED = 50; // per command; a build can write thousands
class CommandsPanel {
    extensionUri;
    tracker;
    view;
    follow;
    follows = new Map(); // so a tab switch does not reread
    changes;
    watchers = [];
    timer;
    html = '';
    filePaths = new Map(); // command id -> absolute paths, as listed
    documents = new Map();
    constructor(extensionUri, tracker) {
        this.extensionUri = extensionUri;
        this.tracker = tracker;
        this.watch();
    }
    // Watching starts with the extension, not with the panel: earlier commands stay "unknown".
    watch() {
        this.watchers.forEach(d => d.dispose());
        this.watchers = [];
        const folders = (vscode.workspace.workspaceFolders ?? []).filter(f => f.uri.scheme === 'file');
        const log = folders.length ? new changes_1.ChangeLog(Date.now() + WATCH_SETTLE_MS) : undefined;
        this.changes = log;
        for (const folder of folders) {
            const watcher = vscode.workspace.createFileSystemWatcher(new vscode.RelativePattern(folder, '**/*'));
            const add = (uri, deleted) => {
                if (/[\\/]\.git([\\/]|$)/.test(uri.fsPath))
                    return;
                log?.add(uri.fsPath, deleted, Date.now());
                this.schedule();
            };
            this.watchers.push(watcher, watcher.onDidCreate(u => add(u, false)), watcher.onDidChange(u => add(u, false)), watcher.onDidDelete(u => add(u, true)));
        }
    }
    resolveWebviewView(view) {
        this.view = view;
        const lib = vscode.Uri.joinPath(this.extensionUri, 'lib');
        view.webview.options = { enableScripts: true, localResourceRoots: [lib] };
        view.onDidDispose(() => { if (this.view === view)
            this.view = undefined; });
        view.onDidChangeVisibility(() => this.schedule());
        view.webview.onDidReceiveMessage((m) => {
            if (m?.action === 'ready') {
                this.html = '';
                this.render();
                return;
            }
            if (typeof m?.id !== 'string')
                return;
            if (m.action === 'output')
                void this.openOutput(m.id);
            else if (m.action === 'file' && typeof m.index === 'number')
                this.openFile(m.id, m.index);
        });
        const script = view.webview.asWebviewUri(vscode.Uri.joinPath(lib, 'claudeCommands.js'));
        view.webview.html = (0, commandsHtml_1.renderPage)((0, crypto_1.randomBytes)(16).toString('hex'), script.toString());
    }
    schedule() {
        if (this.timer || !this.view?.visible)
            return; // not reset: a busy session must still update
        this.timer = setTimeout(() => { this.timer = undefined; this.render(); }, DEBOUNCE_MS);
    }
    render() {
        if (!this.view?.visible)
            return;
        const html = (0, commandsHtml_1.renderCommands)(this.build());
        if (html === this.html)
            return;
        this.html = html;
        void this.view.webview.postMessage({ html });
    }
    build() {
        const session = this.tracker.session();
        this.filePaths.clear();
        if (!session)
            return { state: 'noSession' };
        this.follow = (0, commandReader_1.followCommands)(session.file, this.follows.get(session.file));
        this.follows.set(session.file, this.follow);
        const { log } = this.follow;
        if (!log.available)
            return { state: 'unavailable' };
        const now = Date.now();
        return { state: 'ready', title: session.title, commands: log.commands.map(c => this.toView(c, log, now)) };
    }
    toView(c, log, now) {
        let files = (0, changes_1.filesFor)(c, log.commands, this.changes, now, log.edits);
        if (files.known) {
            // The watcher also reports folders; only files are listed.
            const listed = [];
            let seen = 0;
            for (; seen < files.files.length && listed.length < MAX_LISTED; seen++) {
                const f = files.files[seen];
                if (files.source === 'claude' || f.deleted || !isDirectory(f.path))
                    listed.push(f);
            }
            const more = files.more + files.files.length - seen;
            this.filePaths.set(c.id, listed.map(f => f.path));
            files = { ...files, more, files: listed.map(f => ({ ...f, path: vscode.workspace.asRelativePath(vscode.Uri.file(f.path)) })) };
        }
        return {
            id: c.id, command: c.command, description: c.description, status: c.status,
            output: c.output, persisted: c.persistedPath !== undefined, files,
        };
    }
    provideTextDocumentContent(uri) {
        return this.documents.get(uri.toString()) ?? 'This output is no longer held. Open it again from the Claude Commands panel.';
    }
    forget(uri) {
        this.documents.delete(uri.toString());
    }
    async openOutput(id) {
        const follow = this.follow;
        const command = follow?.log.commands.find(c => c.id === id);
        if (!follow || !command)
            return;
        let text = command.output;
        if (command.persistedPath) {
            text = (0, commandReader_1.readSavedOutput)(command.persistedPath, path.dirname(follow.file))
                ?? `[The saved output file cannot be read or is over 20 MB; this is the part kept in the transcript.]\n${command.output}`;
        }
        const uri = vscode.Uri.from({ scheme: SCHEME, path: `/${id.replace(/[^\w-]/g, '_')}.txt` });
        this.documents.set(uri.toString(), (0, commandsHtml_1.stripAnsi)(text));
        await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(uri), { preview: true });
    }
    openFile(id, index) {
        const file = this.filePaths.get(id)?.[index];
        if (file)
            void vscode.commands.executeCommand('vscode.open', vscode.Uri.file(file));
    }
    dispose() {
        if (this.timer)
            clearTimeout(this.timer);
        this.watchers.forEach(d => d.dispose());
    }
}
function isDirectory(file) {
    try {
        return fs.statSync(file).isDirectory();
    }
    catch {
        return false;
    }
}
function registerClaudeCommandsFeature(context, tracker) {
    const panel = new CommandsPanel(context.extensionUri, tracker);
    context.subscriptions.push(panel, vscode.window.registerWebviewViewProvider(VIEW, panel), vscode.workspace.registerTextDocumentContentProvider(SCHEME, panel), vscode.workspace.onDidCloseTextDocument(d => { if (d.uri.scheme === SCHEME)
        panel.forget(d.uri); }), vscode.workspace.onDidChangeWorkspaceFolders(() => panel.watch()), tracker.onDidRefresh(() => panel.schedule()), vscode.commands.registerCommand('_null.claude.commands.snapshot', () => panel.build()));
}
//# sourceMappingURL=commandsIntegration.js.map