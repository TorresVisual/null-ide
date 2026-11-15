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
exports.registerContextTree = registerContextTree;
const vscode = __importStar(require("vscode"));
const claudeContext_1 = require("./claudeContext");
const BUCKET_COLOR = { ok: 'charts.green', warn: 'charts.yellow', high: 'charts.red' };
class ContextRows {
    tracker;
    changed = new vscode.EventEmitter();
    onDidChangeTreeData = this.changed.event;
    constructor(tracker) {
        this.tracker = tracker;
    }
    refresh() { this.changed.fire(); }
    getTreeItem(item) { return item; }
    getChildren(parent) {
        if (parent)
            return [];
        const { available, title } = this.tracker.snapshot();
        if (!available)
            return []; // the welcome content explains
        const m = this.tracker.current();
        const head = new vscode.TreeItem(title ?? 'Claude Code');
        head.iconPath = new vscode.ThemeIcon('comment-discussion');
        const bar = new vscode.TreeItem(m ? (0, claudeContext_1.barGlyphs)(m.pct) : '—');
        if (m)
            bar.iconPath = new vscode.ThemeIcon('circle-filled', new vscode.ThemeColor(BUCKET_COLOR[m.bucket]));
        const numbers = new vscode.TreeItem((0, claudeContext_1.formatContext)(m));
        numbers.iconPath = new vscode.ThemeIcon('symbol-number');
        numbers.tooltip = m?.model;
        return [head, bar, numbers];
    }
}
function registerContextTree(context, tracker) {
    const rows = new ContextRows(tracker);
    const view = vscode.window.createTreeView('null.claudeContextView', { treeDataProvider: rows });
    const update = () => {
        const m = tracker.current();
        view.description = m ? `${m.pct}%` : undefined;
        view.badge = m ? { value: m.pct, tooltip: (0, claudeContext_1.formatContext)(m) } : undefined;
        rows.refresh();
    };
    context.subscriptions.push(view, tracker.onDidChange(update));
    update();
}
//# sourceMappingURL=contextTreeView.js.map