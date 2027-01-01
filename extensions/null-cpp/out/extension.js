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
exports.deactivate = deactivate;
const vscode = __importStar(require("vscode"));
const symbolSwitch_1 = require("./symbolSwitch");
const pairedSplit_1 = require("./pairedSplit");
const scaffold_1 = require("./scaffold");
const cmakeScaffold_1 = require("./cmakeScaffold");
const makeScaffold_1 = require("./makeScaffold");
const projectDetection_1 = require("./projectDetection");
const cmakeToolbar_1 = require("./cmakeToolbar");
const makeToolbar_1 = require("./makeToolbar");
const singleFileCompile_1 = require("./singleFileCompile");
const assemblyView_1 = require("./assemblyView");
const envApi_1 = require("./envApi");
const toolchainRegistry_1 = require("./toolchainRegistry");
async function syncCppProjectContext() {
    const enabled = await (0, projectDetection_1.refreshProjectDetection)();
    await vscode.commands.executeCommand('setContext', 'null-cpp.isCppProject', enabled);
    return enabled;
}
async function activate(context) {
    (0, toolchainRegistry_1.setExecutableFinder)(name => (0, envApi_1.getEnvApi)().findExecutable(name));
    await (0, projectDetection_1.initializeProjectDetection)();
    await syncCppProjectContext();
    context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(() => {
        void syncCppProjectContext();
    }), vscode.workspace.onDidChangeWorkspaceFolders(() => {
        void syncCppProjectContext();
    }), vscode.workspace.onDidChangeConfiguration((event) => {
        if (event.affectsConfiguration('null-cpp.projectDetection.override')) {
            void syncCppProjectContext();
        }
    }), vscode.commands.registerCommand('null-cpp.openSettings', () => vscode.commands.executeCommand('workbench.action.openSettings', '@ext:null null-cpp')), vscode.commands.registerCommand('null-cpp.enableForWorkspace', async () => {
        await vscode.workspace
            .getConfiguration('null-cpp')
            .update('projectDetection.override', 'always', vscode.ConfigurationTarget.Workspace);
        const enabled = await syncCppProjectContext();
        if (enabled) {
            void vscode.window.showInformationMessage('Null C++ is now enabled for this workspace.');
        }
    }));
    (0, symbolSwitch_1.registerSwitchSourceHeader)(context);
    (0, pairedSplit_1.registerPairedSplit)(context);
    (0, scaffold_1.registerNewClass)(context);
    (0, cmakeScaffold_1.registerInitCMakeProject)(context);
    (0, makeScaffold_1.registerInitMakeProject)(context);
    (0, cmakeToolbar_1.registerCmakeToolbar)(context);
    (0, makeToolbar_1.registerMakeToolbar)(context);
    (0, singleFileCompile_1.registerSingleFileCompile)(context);
    (0, assemblyView_1.registerAssemblyView)(context);
}
function deactivate() { }
//# sourceMappingURL=extension.js.map