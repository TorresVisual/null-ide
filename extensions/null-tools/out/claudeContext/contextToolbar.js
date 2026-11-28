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
exports.registerContextToolbar = registerContextToolbar;
const vscode = __importStar(require("vscode"));
const claudeContext_1 = require("./claudeContext");
// One command per icon (bucket x ring fill): menu icons are static, so the level is in the icon
// and the exact numbers are behind the click. Independent of the other surfaces.
function registerContextToolbar(context, tracker) {
    const show = async () => {
        const m = tracker.current();
        const items = [
            { label: m ? `${(0, claudeContext_1.barGlyphs)(m.pct)}  ${(0, claudeContext_1.formatContext)(m)}` : 'No usage recorded yet', description: m?.model, detail: tracker.snapshot().title },
            { label: '', kind: vscode.QuickPickItemKind.Separator },
            { label: '$(list-tree) Show in Null Workspace', command: 'null.claude.context.reveal' },
            { label: '$(window) Show in bottom panel', command: 'workbench.view.extension.null-context' },
            { label: '$(settings-gear) Thresholds and window size', command: 'workbench.action.openSettings' },
        ];
        const pick = await vscode.window.showQuickPick(items, { title: 'Claude context', placeHolder: 'Context window in use' });
        if (!pick?.command)
            return;
        if (pick.command === 'workbench.action.openSettings')
            await vscode.commands.executeCommand(pick.command, 'null.claude.context');
        else
            await vscode.commands.executeCommand(pick.command);
    };
    for (const bucket of ['ok', 'warn', 'high']) {
        for (let step = 0; step <= 4; step++) {
            context.subscriptions.push(vscode.commands.registerCommand(`null.claude.context.show.${bucket}.${step}`, show));
        }
    }
}
//# sourceMappingURL=contextToolbar.js.map