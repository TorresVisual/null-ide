'use strict';
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = __importDefault(require("node:assert"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_path_1 = __importDefault(require("node:path"));
const node_test_1 = require("node:test");
const claudeInstalled_1 = require("./claudeInstalled");
(0, node_test_1.test)('the context key follows the Claude extension being installed and removed', () => {
    let installed = false;
    let changed = () => { };
    const seen = [];
    (0, claudeInstalled_1.trackClaudeInstalled)({
        isInstalled: () => installed,
        isRemote: () => false,
        setContext: (key, value) => seen.push([key, value]),
        onDidChange: listener => { changed = listener; return { dispose() { } }; },
    });
    installed = true;
    changed();
    installed = false;
    changed();
    node_assert_1.default.deepStrictEqual(seen.map(([, value]) => value), [false, true, false]);
    node_assert_1.default.ok(seen.every(([key]) => key === claudeInstalled_1.CLAUDE_INSTALLED_KEY));
});
(0, node_test_1.test)('a remote window counts as installed: the local side cannot see remote extensions', () => {
    const seen = [];
    (0, claudeInstalled_1.trackClaudeInstalled)({
        isInstalled: () => false,
        isRemote: () => true,
        setContext: (_key, value) => seen.push(value),
        onDidChange: () => ({ dispose() { } }),
    });
    node_assert_1.default.deepStrictEqual(seen, [true]);
});
(0, node_test_1.test)('patch 005 shows the title bar button on the key null-tools sets', () => {
    const patch = node_fs_1.default.readFileSync(node_path_1.default.join(__dirname, '../../../patches/005-claude-code-command-center-button.patch'), 'utf8');
    const gate = /nullClaudeEnabled = ContextKeyExpr\.has\('([^']+)'\)/.exec(patch);
    node_assert_1.default.strictEqual(gate?.[1], claudeInstalled_1.CLAUDE_INSTALLED_KEY);
});
//# sourceMappingURL=claudeInstalled.test.js.map