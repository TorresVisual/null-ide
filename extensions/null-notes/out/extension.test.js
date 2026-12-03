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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const fs_1 = require("fs");
const path = __importStar(require("path"));
const settings_1 = require("./settings");
// out/ -> extension root
const root = path.join(__dirname, '..');
const manifest = JSON.parse((0, fs_1.readFileSync)(path.join(root, 'package.json'), 'utf8'));
(0, node_test_1.default)('the manifest entry point is built', () => {
    strict_1.default.ok((0, fs_1.existsSync)(path.join(root, manifest.main)));
});
(0, node_test_1.default)('the editor is the default for Markdown', () => {
    strict_1.default.deepEqual(manifest.contributes.customEditors, [{
            viewType: 'null-notes.editor',
            displayName: 'Null Notes',
            selector: [{ filenamePattern: '*.md' }],
            priority: 'default',
        }]);
});
(0, node_test_1.default)('the editor title bar has the Source button', () => {
    const find = (command) => manifest.contributes.menus['editor/title'].find((m) => m.command === command);
    strict_1.default.deepEqual(find('null-notes.openSource'), {
        command: 'null-notes.openSource',
        when: 'activeCustomEditorId == null-notes.editor',
        group: 'navigation@1',
    });
});
(0, node_test_1.default)('a Markdown file open as text has an Open in Null Notes button', () => {
    const item = manifest.contributes.menus['editor/title'].find((m) => m.command === 'null-notes.openNotes');
    strict_1.default.equal(item.when, 'resourceExtname == .md && activeCustomEditorId != null-notes.editor');
});
(0, node_test_1.default)('every editor setting is declared in VS Code', () => {
    strict_1.default.deepEqual(Object.keys(manifest.contributes.configuration.properties).filter(name => !name.startsWith('null-notes.pdf.')).sort(), Object.keys(settings_1.SETTINGS).map(name => `null-notes.editor.${name}`).sort());
});
(0, node_test_1.default)('VS Code settings reach the editor under the app\'s names', () => {
    const values = { fontSize: 18, codeIndentChar: 'tab' };
    strict_1.default.deepEqual((0, settings_1.appSettings)(name => values[name]), { proseFontSizePx: 18, codeIndentChar: 'tab' });
});
(0, node_test_1.default)('PDF export is a command, a title button and the old shortcut, never on a remote', () => {
    const when = 'activeCustomEditorId == null-notes.editor && !remoteName';
    strict_1.default.ok(manifest.contributes.commands.some((c) => c.command === 'null-notes.exportPdf'));
    strict_1.default.deepEqual(manifest.contributes.keybindings, [{ command: 'null-notes.exportPdf', key: 'ctrl+shift+alt+p', when }]);
    for (const menu of ['editor/title', 'commandPalette']) {
        strict_1.default.equal(manifest.contributes.menus[menu].find((m) => m.command === 'null-notes.exportPdf').when, when);
    }
});
(0, node_test_1.default)('the PDF header options are off by default, as in the app', () => {
    for (const name of ['pageNumber', 'title', 'date']) {
        strict_1.default.equal(manifest.contributes.configuration.properties[`null-notes.pdf.${name}`].default, false);
    }
});
(0, node_test_1.default)('the PDF header options are off by default, as in the app', () => {
    for (const name of ['pageNumber', 'title', 'date']) {
        strict_1.default.equal(manifest.contributes.configuration.properties[`null-notes.pdf.${name}`].default, false);
    }
});
//# sourceMappingURL=extension.test.js.map