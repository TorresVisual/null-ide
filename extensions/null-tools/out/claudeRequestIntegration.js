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
exports.registerClaudeRequestFeature = registerClaudeRequestFeature;
const fs = __importStar(require("node:fs"));
const os = __importStar(require("node:os"));
const path = __importStar(require("node:path"));
const vscode = __importStar(require("vscode"));
const claudeRequests_1 = require("./claudeRequests");
function registerClaudeRequestFeature(context) {
    const dir = path.join(os.homedir(), '.null-ide', 'claude-requests');
    const check = () => {
        const host = {
            folder: (0, claudeRequests_1.windowFolder)(vscode.workspace.workspaceFile, vscode.workspace.workspaceFolders),
            now: Date.now,
            // Internal command of the Claude extension; it fills the prompt in and does not send it. The fifth
            // argument (full editor) keeps it from switching the user's preferred Claude location to "panel".
            open: async (prompt) => {
                await vscode.commands.executeCommand('claude-vscode.editor.open', undefined, prompt, undefined, undefined, true);
            },
            showError: message => void vscode.window.showErrorMessage(message),
        };
        (0, claudeRequests_1.processClaudeRequests)(dir, host).catch(error => console.error('claude requests:', error));
    };
    try {
        fs.mkdirSync(dir, { recursive: true });
        const watcher = fs.watch(dir, check);
        watcher.on('error', error => console.error('claude requests:', error));
        context.subscriptions.push({ dispose: () => watcher.close() });
    }
    catch (error) {
        console.error('claude requests:', error);
    }
    context.subscriptions.push(vscode.window.onDidChangeWindowState(state => { if (state.focused)
        check(); }));
    check();
}
//# sourceMappingURL=claudeRequestIntegration.js.map