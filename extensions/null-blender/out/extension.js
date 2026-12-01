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
const node_crypto_1 = require("node:crypto");
const node_path_1 = require("node:path");
const vscode = __importStar(require("vscode"));
const launch_1 = require("./launch");
const preview_1 = require("./preview");
const VIEW_TYPE = 'null-blender.preview';
const SETTING = 'null-blender.path';
async function openInBlender(uri) {
    const configured = vscode.workspace.getConfiguration().get(SETTING, '');
    const reason = await (0, launch_1.launchBlender)(uri.fsPath, configured, () => vscode.env.openExternal(uri));
    if (!reason)
        return;
    const choice = await vscode.window.showErrorMessage(`Could not open in Blender: ${reason}`, 'Open Settings');
    if (choice)
        await vscode.commands.executeCommand('workbench.action.openSettings', SETTING);
}
const sourceOf = (uri) => uri.scheme === 'file'
    ? { path: uri.fsPath }
    : {
        size: async () => (await vscode.workspace.fs.stat(uri)).size,
        read: async () => vscode.workspace.fs.readFile(uri),
    };
const provider = {
    openCustomDocument: (uri) => ({ uri, dispose: () => { } }),
    async resolveCustomEditor({ uri }, panel) {
        // Blender runs on this machine, so only a file on this machine can be handed to it.
        const canOpen = uri.scheme === 'file';
        panel.webview.options = { enableScripts: true, localResourceRoots: [] };
        panel.webview.onDidReceiveMessage((message) => {
            if (message === 'open' && canOpen)
                void openInBlender(uri);
        });
        panel.webview.html = (0, preview_1.buildHtml)(await (0, preview_1.loadView)(sourceOf(uri)), {
            name: node_path_1.posix.basename(uri.path),
            nonce: (0, node_crypto_1.randomBytes)(16).toString('hex'),
            canOpen,
        });
    },
};
function activate(context) {
    context.subscriptions.push(vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, { supportsMultipleEditorsPerDocument: true }), vscode.commands.registerCommand('null-blender.open', (uri) => uri?.scheme === 'file' ? openInBlender(uri) : undefined));
}
//# sourceMappingURL=extension.js.map