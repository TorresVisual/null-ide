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
exports.registerQuickCaptureFeature = registerQuickCaptureFeature;
const path = __importStar(require("node:path"));
const vscode = __importStar(require("vscode"));
const transcriptReader_1 = require("./claudeContext/transcriptReader");
const githubApi_1 = require("./github/githubApi");
const githubAuth_1 = require("./github/githubAuth");
const githubRemote_1 = require("./github/githubRemote");
const githubSession_1 = require("./github/githubSession");
const quickCapture_1 = require("./quickCapture");
const scratchNotesStorage_1 = require("./scratchNotesStorage");
const isFile = (uri) => uri.scheme === 'file' || uri.scheme === 'vscode-remote';
// From the folder's GitHub repo, with its bound account if it has one (a public repo needs none).
function lookUpIssue(folder, issue) {
    return (0, quickCapture_1.issueTitle)(async () => {
        const repo = (0, githubRemote_1.getWorkspaceGithubRepo)(folder.fsPath);
        if (!repo)
            return undefined;
        const session = await (0, githubSession_1.resolveGithubSession)((0, githubAuth_1.getAccountsApi)(), folder, false);
        return (0, githubApi_1.requestJson)(`/repos/${repo.owner}/${repo.repo}/issues/${issue}`, session?.accessToken ?? null);
    });
}
function registerQuickCaptureFeature(context, claude) {
    let lastEditor = vscode.window.activeTextEditor;
    context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(editor => { if (editor)
        lastEditor = editor; }));
    // A Claude tab or a panel has no text editor: then the last one counts, while its tab is still open.
    const openFile = () => {
        const active = vscode.window.activeTextEditor?.document.uri;
        if (active && isFile(active))
            return active;
        const last = lastEditor?.document.uri;
        const stillOpen = last && isFile(last) && vscode.window.tabGroups.all.some(group => group.tabs.some(tab => tab.input instanceof vscode.TabInputText && tab.input.uri.toString() === last.toString()));
        return stillOpen ? last : undefined;
    };
    context.subscriptions.push(vscode.commands.registerCommand('null.quickCaptureIdea', async () => {
        // read before the input opens: this is the work the idea came up in
        const file = openFile();
        const session = claude.focusedSession();
        const folder = (file && vscode.workspace.getWorkspaceFolder(file)) ?? vscode.workspace.workspaceFolders?.[0];
        const issue = session.file ? (0, transcriptReader_1.issueOf)(session.file) : undefined;
        // asked while the line is typed, so saving does not wait for it
        const title = issue && folder?.uri.scheme === 'file' ? lookUpIssue(folder.uri, issue) : undefined;
        const line = await vscode.window.showInputBox({
            prompt: 'Idea (Enter saves it to the Hub, Escape cancels)',
            ignoreFocusOut: true, // a click elsewhere must not drop what was typed
        });
        if (!line?.trim())
            return;
        const local = folder?.uri.scheme === 'file' ? folder.uri.fsPath : undefined;
        const text = (0, quickCapture_1.ideaText)(line, file && vscode.workspace.asRelativePath(file, false), session.title, issue, await title);
        let result;
        try {
            result = await (0, quickCapture_1.captureIdea)({
                address: vscode.workspace.getConfiguration('null.quickCapture').get('hubUrl', ''),
                line,
                text,
                folder: folder && { path: local, name: path.posix.basename(folder.uri.path) },
                keepDir: local ? (0, scratchNotesStorage_1.getNotesDir)(local) : path.join(context.globalStorageUri.fsPath, 'ideas'),
                gitignoreRoot: local,
            });
        }
        catch (error) {
            await vscode.env.clipboard.writeText(text);
            void vscode.window.showErrorMessage(`Idea not saved, it is on the clipboard: ${error.message}`);
            return;
        }
        if (result.saved) {
            vscode.window.setStatusBarMessage('$(lightbulb) Idea saved to the Hub', 4000);
            return;
        }
        const kept = result.file;
        // not awaited: the command ends here, the message waits for the user
        void vscode.window.showWarningMessage(`Idea not sent: ${result.reason}. Kept in ${kept}`, 'Open').then(async (choice) => {
            if (choice)
                await vscode.window.showTextDocument(vscode.Uri.file(kept));
        });
    }));
}
//# sourceMappingURL=quickCaptureIntegration.js.map