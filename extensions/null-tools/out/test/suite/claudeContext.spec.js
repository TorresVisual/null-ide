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
const assert = __importStar(require("assert"));
const vscode = __importStar(require("vscode"));
suite('null-tools Claude context meter', () => {
    suiteSetup(async function () {
        this.timeout(30_000);
        await vscode.extensions.getExtension('null.null-tools').activate();
    });
    test('registers its commands', async () => {
        const all = await vscode.commands.getCommands(false);
        for (const id of [
            'null.claude.context.reveal',
            'null.claude.context.show.ok',
            'null.claude.context.show.warn',
            'null.claude.context.show.high',
            '_null.claude.context.snapshot',
        ]) {
            assert.ok(all.includes(id), `${id} is not registered`);
        }
    });
    test('the snapshot seam answers with a boolean availability', async () => {
        const snap = await vscode.commands.executeCommand('_null.claude.context.snapshot');
        assert.strictEqual(typeof snap, 'object');
        assert.strictEqual(typeof snap.available, 'boolean');
    });
    test('settings have their documented defaults', () => {
        const cfg = vscode.workspace.getConfiguration('null.claude.context');
        const defaults = {
            tree: true, panel: true, editorAction: true, windowSize: 'auto', warnTokens: 150000, highTokens: 300000,
        };
        for (const [key, value] of Object.entries(defaults)) {
            assert.strictEqual(cfg.inspect(key)?.defaultValue, value, key);
        }
    });
});
//# sourceMappingURL=claudeContext.spec.js.map