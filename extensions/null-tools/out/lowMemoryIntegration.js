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
exports.registerLowMemoryFeature = registerLowMemoryFeature;
const vscode = __importStar(require("vscode"));
const lowMemory_1 = require("./lowMemory");
const state_1 = require("./state");
const STATE_KEY = 'null.lowMemory';
const settings = {
    inspect: key => vscode.workspace.getConfiguration().inspect(key),
    update: (key, value) => vscode.workspace.getConfiguration().update(key, value, vscode.ConfigurationTarget.Global),
};
function registerLowMemoryFeature(context) {
    const records = {
        get: () => (0, state_1.toolsState)(context).get(STATE_KEY),
        save: record => (0, state_1.toolsState)(context).update(STATE_KEY, record),
    };
    const status = vscode.window.createStatusBarItem('null.lowMemory', vscode.StatusBarAlignment.Right, 1);
    status.name = 'Low-Memory Mode';
    status.text = '$(dashboard) Low memory';
    status.tooltip = 'Low-Memory Mode is on. Click to see what it reduces.';
    status.command = 'null.lowMemory';
    const refresh = () => { if (records.get()) {
        status.show();
    }
    else {
        status.hide();
    } };
    async function toggle() {
        // A remote window reads and writes the remote machine's settings too, which the record can't tell apart.
        if (vscode.env.remoteName) {
            void vscode.window.showWarningMessage('Switch Low-Memory Mode from a local window.');
            return;
        }
        const on = records.get() !== undefined;
        const { failed, kept = [], unchanged = [] } = on ? await (0, lowMemory_1.disableLowMemory)(settings, records) : await (0, lowMemory_1.enableLowMemory)(settings, records);
        refresh();
        const lines = [`Low-Memory Mode is ${records.get() ? 'on' : 'off'}.`];
        if (failed.length) {
            lines.push(`Could not write ${failed.join(', ')}. Save settings.json, then turn the mode off and on again.`);
        }
        if (kept.length) {
            lines.push(`Left as you changed them: ${kept.join(', ')}.`);
        }
        if (unchanged.length) {
            lines.push(`Already set this way before, so left: ${unchanged.join(', ')}.`);
        }
        if (vscode.workspace.getConfiguration('null-sync').get('enabled', false)) {
            lines.push('Settings sync is on, so this change also reaches your other computers.');
        }
        const choice = await vscode.window.showInformationMessage(`${lines.join(' ')} Reload the window so running language servers pick it up.`, 'Reload Window');
        if (choice === 'Reload Window') {
            await vscode.commands.executeCommand('workbench.action.reloadWindow');
        }
    }
    /** What one listed setting is doing right now. */
    function state(key, value) {
        const current = vscode.workspace.getConfiguration().inspect(key);
        if (current?.defaultValue === undefined) {
            return 'extension not installed';
        }
        if (!records.get()) {
            return '';
        }
        const effective = vscode.workspace.getConfiguration().get(key);
        return effective === value ? 'active' : 'not applied';
    }
    async function show() {
        const on = records.get() !== undefined;
        const action = { label: on ? '$(circle-slash) Turn Off Low-Memory Mode' : '$(check) Turn On Low-Memory Mode' };
        const picked = await vscode.window.showQuickPick([
            action,
            { label: on ? 'Reduced while on' : 'Turning it on reduces', kind: vscode.QuickPickItemKind.Separator },
            ...lowMemory_1.LOW_MEMORY_SETTINGS.map(s => ({ label: s.label, description: state(s.key, s.value), detail: s.cost })),
        ], { title: `Low-Memory Mode: ${on ? 'on' : 'off'}`, matchOnDetail: true });
        if (picked === action) {
            await toggle();
        }
    }
    context.subscriptions.push(status, vscode.commands.registerCommand('null.lowMemory', show), 
    // Another window may have turned the mode on or off; the settings change is how this one learns of it.
    vscode.workspace.onDidChangeConfiguration(refresh));
    refresh();
}
//# sourceMappingURL=lowMemoryIntegration.js.map