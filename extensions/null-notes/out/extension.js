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
exports.activate = activate;
const vscode = __importStar(require("vscode"));
const editorProvider_1 = require("./editorProvider");
function activate(context) {
    const provider = new editorProvider_1.NotesEditorProvider(context.extensionUri);
    context.subscriptions.push(
    // Retained: switching tabs or to Source sends no blur, and a page destroyed during the
    // typing pause would take the unsent text with it.
    vscode.window.registerCustomEditorProvider(editorProvider_1.VIEW_TYPE, provider, {
        webviewOptions: { retainContextWhenHidden: true },
    }), vscode.commands.registerCommand('null-notes.exportPdf', () => provider.exportPdf()), vscode.commands.registerCommand('null-notes.openSource', (uri) => reopen(uri, 'default')), vscode.commands.registerCommand('null-notes.openNotes', (uri) => reopen(uri, editorProvider_1.VIEW_TYPE)));
}
/** Swaps the active tab to another editor for the same file, so one tab stays instead of two. */
async function reopen(uri, viewType) {
    const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
    const input = tab?.input;
    const target = uri ?? (input instanceof vscode.TabInputCustom || input instanceof vscode.TabInputText ? input.uri : undefined);
    if (!target) {
        return;
    }
    const group = vscode.window.tabGroups.activeTabGroup;
    await vscode.commands.executeCommand('vscode.openWith', target, viewType, { viewColumn: group.viewColumn });
    if (tab && tab.input !== vscode.window.tabGroups.activeTabGroup.activeTab?.input) {
        await vscode.window.tabGroups.close(tab);
    }
}
//# sourceMappingURL=extension.js.map