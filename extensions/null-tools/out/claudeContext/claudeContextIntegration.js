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
exports.ContextTracker = void 0;
exports.registerClaudeContextFeature = registerClaudeContextFeature;
const vscode = __importStar(require("vscode"));
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const followAlong_1 = require("../followAlong");
const claudeContext_1 = require("./claudeContext");
const contextPanelView_1 = require("./contextPanelView");
const contextToolbar_1 = require("./contextToolbar");
const contextTreeView_1 = require("./contextTreeView");
const transcriptReader_1 = require("./transcriptReader");
const CLAUDE_PANEL = 'claudeVSCodePanel';
const DEBOUNCE_MS = 250;
class ContextTracker {
    emitter = new vscode.EventEmitter();
    onDidChange = this.emitter.event;
    // Fires on every refresh: the focused session's transcript may have grown.
    refreshed = new vscode.EventEmitter();
    onDidRefresh = this.refreshed.event;
    focused;
    cache = new Map();
    watchers = new Map();
    disposables = [];
    timer;
    lastLabel; // label of the last focused Claude tab in this window
    follow;
    model;
    available = false;
    lastKey = '';
    title;
    constructor() {
        const schedule = () => this.schedule();
        this.disposables.push(this.emitter, this.refreshed, vscode.window.tabGroups.onDidChangeTabs(schedule), vscode.window.tabGroups.onDidChangeTabGroups(schedule), vscode.workspace.onDidChangeWorkspaceFolders(schedule), vscode.workspace.onDidChangeConfiguration(e => {
            if (e.affectsConfiguration('null.claude.context'))
                this.refresh();
        }));
        this.refresh();
    }
    settings = () => {
        const cfg = vscode.workspace.getConfiguration('null.claude.context');
        return {
            windowSize: cfg.get('windowSize', 'auto'),
            warnTokens: cfg.get('warnTokens', 150_000),
            highTokens: cfg.get('highTokens', 300_000),
        };
    };
    current() {
        return this.model;
    }
    // The session of the focused Claude tab, else the newest one.
    session() {
        return this.focused && { file: this.focused.file, title: this.title ?? 'Claude Code' };
    }
    // The focused Claude tab only: a tab that matches no transcript keeps its own label and gets no
    // other session's data. With no Claude tab focused yet, the session the meter shows.
    focusedSession() {
        const label = this.focusedLabel();
        const own = label === undefined || (this.focused !== undefined && (0, claudeContext_1.matchSession)(label, [this.focused]) !== undefined);
        const title = own ? this.title : label;
        return { title: title === 'Claude Code' ? undefined : title, file: own ? this.focused?.file : undefined };
    }
    snapshot() {
        return { available: this.available, title: this.title, model: this.model };
    }
    dispose() {
        if (this.timer)
            clearTimeout(this.timer);
        for (const w of this.watchers.values())
            w.close();
        this.watchers.clear();
        this.disposables.forEach(d => d.dispose());
    }
    schedule() {
        if (this.timer)
            return; // not reset: constant writes by other sessions must not hold it back
        this.timer = setTimeout(() => { this.timer = undefined; this.refresh(); }, DEBOUNCE_MS);
    }
    projectDirs() {
        const root = path.join(os.homedir(), '.claude', 'projects');
        const dirs = [];
        for (const f of vscode.workspace.workspaceFolders ?? []) {
            if (f.uri.scheme !== 'file')
                continue; // remote transcripts live on the remote host
            const dir = (0, followAlong_1.findProjectDir)(root, f.uri.fsPath);
            if (dir && !dirs.includes(dir))
                dirs.push(dir);
        }
        return dirs;
    }
    watch(dirs) {
        for (const dir of dirs) {
            if (this.watchers.has(dir))
                continue;
            try {
                const w = fs.watch(dir, (_event, name) => {
                    if (!name || String(name).endsWith('.jsonl'))
                        this.schedule();
                });
                w.on('error', () => { w.close(); this.watchers.delete(dir); });
                this.watchers.set(dir, w);
            }
            catch { /* directory vanished; retried on the next refresh */ }
        }
    }
    focusedLabel() {
        const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
        if (tab && tab.input instanceof vscode.TabInputWebview && tab.input.viewType.endsWith(CLAUDE_PANEL)) {
            this.lastLabel = tab.label;
        }
        return this.lastLabel;
    }
    refresh() {
        const dirs = this.projectDirs();
        this.watch(dirs);
        // ponytail: lists every transcript on each change (cached by mtime+size); fine for hundreds, index if it ever lags.
        const sessions = dirs.flatMap(d => (0, transcriptReader_1.listSessions)(d, this.cache));
        const label = this.focusedLabel();
        const picked = (label !== undefined ? (0, claudeContext_1.matchSession)(label, sessions) : undefined) ?? sessions.reduce((a, b) => (!a || b.mtimeMs > a.mtimeMs ? b : a), undefined);
        let model;
        if (picked) {
            if (this.follow?.file !== picked.file)
                this.follow = undefined;
            this.follow = (0, transcriptReader_1.advance)(picked.file, this.follow);
            this.title = picked.title ?? this.follow.title ?? picked.prompt ?? 'Claude Code';
            model = (0, claudeContext_1.buildModel)(this.follow.usage, this.title, this.settings());
        }
        else {
            this.follow = undefined;
            this.title = undefined;
        }
        this.available = picked !== undefined;
        void vscode.commands.executeCommand('setContext', 'null.claude.context.available', this.available);
        void vscode.commands.executeCommand('setContext', 'null.claude.context.bucket', model?.bucket ?? 'unknown');
        void vscode.commands.executeCommand('setContext', 'null.claude.context.icon', (0, claudeContext_1.iconKey)(model));
        const key = JSON.stringify([this.available, this.title, model]);
        if (key !== this.lastKey) {
            this.lastKey = key;
            this.model = model;
            this.emitter.fire(model);
        }
        this.focused = picked;
        this.refreshed.fire();
    }
}
exports.ContextTracker = ContextTracker;
function registerClaudeContextFeature(context) {
    const tracker = new ContextTracker();
    context.subscriptions.push(tracker, vscode.commands.registerCommand('_null.claude.context.snapshot', () => tracker.snapshot()), vscode.commands.registerCommand('null.claude.context.reveal', async () => {
        await vscode.commands.executeCommand('workbench.view.extension.null-workspace');
        await vscode.commands.executeCommand('null.claudeContextView.focus');
    }));
    (0, contextTreeView_1.registerContextTree)(context, tracker);
    (0, contextPanelView_1.registerContextPanel)(context, tracker);
    (0, contextToolbar_1.registerContextToolbar)(context, tracker);
    return tracker;
}
//# sourceMappingURL=claudeContextIntegration.js.map