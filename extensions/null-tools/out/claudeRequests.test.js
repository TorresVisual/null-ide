'use strict';
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_assert_1 = __importDefault(require("node:assert"));
const node_fs_1 = __importDefault(require("node:fs"));
const node_os_1 = __importDefault(require("node:os"));
const node_path_1 = __importDefault(require("node:path"));
const node_test_1 = require("node:test");
const claudeRequests_1 = require("./claudeRequests");
const NOW = 1_800_000_000_000;
const PROJECT = node_path_1.default.join(node_os_1.default.tmpdir(), 'project-a');
function requestDir(t) {
    const dir = node_fs_1.default.mkdtempSync(node_path_1.default.join(node_os_1.default.tmpdir(), 'claude-requests-'));
    t.after(() => node_fs_1.default.rmSync(dir, { recursive: true, force: true }));
    return dir;
}
function write(dir, content, name = 'r.json') {
    const file = node_path_1.default.join(dir, name);
    node_fs_1.default.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
    return file;
}
function request(overrides = {}) {
    return { folder: PROJECT, prompt: '#12', created: NOW, ...overrides };
}
function window(folder = PROJECT) {
    const opened = [];
    const errors = [];
    const host = {
        folder,
        now: () => NOW,
        open: async (prompt) => { opened.push(prompt); },
        showError: message => { errors.push(message); },
    };
    return { host, opened, errors };
}
(0, node_test_1.test)('a request for this window folder opens its prompt once and is deleted', async (t) => {
    const dir = requestDir(t);
    write(dir, request());
    const win = window();
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.deepStrictEqual(win.opened, ['#12']);
    node_assert_1.default.deepStrictEqual(node_fs_1.default.readdirSync(dir), []);
});
(0, node_test_1.test)('a request for another folder stays for that window', async (t) => {
    const dir = requestDir(t);
    write(dir, request());
    const other = window(node_path_1.default.join(node_os_1.default.tmpdir(), 'project-b'));
    const none = window();
    none.host.folder = undefined;
    await (0, claudeRequests_1.processClaudeRequests)(dir, other.host);
    await (0, claudeRequests_1.processClaudeRequests)(dir, none.host);
    node_assert_1.default.deepStrictEqual([...other.opened, ...none.opened], []);
    node_assert_1.default.deepStrictEqual(node_fs_1.default.readdirSync(dir), ['r.json']);
});
(0, node_test_1.test)('the folder matches despite a trailing separator', async (t) => {
    const dir = requestDir(t);
    write(dir, request({ folder: PROJECT + node_path_1.default.sep }));
    const win = window();
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.deepStrictEqual(win.opened, ['#12']);
});
(0, node_test_1.test)('on Windows the folder matches regardless of letter case', { skip: process.platform !== 'win32' }, async (t) => {
    const dir = requestDir(t);
    write(dir, request({ folder: PROJECT.toUpperCase() }));
    const win = window(PROJECT.toLowerCase());
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.deepStrictEqual(win.opened, ['#12']);
});
(0, node_test_1.test)('two windows with the same folder open exactly one tab per request', async (t) => {
    const dir = requestDir(t);
    for (let i = 0; i < 50; i++)
        write(dir, request({ prompt: `#${i}` }), `${i}.json`);
    const first = window();
    const second = window();
    await Promise.all([(0, claudeRequests_1.processClaudeRequests)(dir, first.host), (0, claudeRequests_1.processClaudeRequests)(dir, second.host)]);
    const opened = [...first.opened, ...second.opened];
    node_assert_1.default.strictEqual(opened.length, 50);
    node_assert_1.default.strictEqual(new Set(opened).size, 50);
    node_assert_1.default.deepStrictEqual(node_fs_1.default.readdirSync(dir), []);
});
(0, node_test_1.test)('a request older than 60 seconds is deleted unused, by any window', async (t) => {
    const dir = requestDir(t);
    write(dir, request({ created: NOW - 60_001 }));
    const other = window(node_path_1.default.join(node_os_1.default.tmpdir(), 'project-b'));
    await (0, claudeRequests_1.processClaudeRequests)(dir, other.host);
    node_assert_1.default.deepStrictEqual(other.opened, []);
    node_assert_1.default.deepStrictEqual(node_fs_1.default.readdirSync(dir), []);
});
(0, node_test_1.test)('a request dated far in the future is deleted unused', async (t) => {
    const dir = requestDir(t);
    write(dir, request({ created: NOW + 60_001 }));
    const win = window();
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.deepStrictEqual(win.opened, []);
    node_assert_1.default.deepStrictEqual(node_fs_1.default.readdirSync(dir), []);
});
(0, node_test_1.test)('a prompt with line breaks, control or invisible characters, or over 200 characters is deleted unused', async (t) => {
    const dir = requestDir(t);
    const bad = ['a\nb', 'a\rb', 'a\u2028b', 'a\u001bb', 'a\u202eb', 'a\u200bb', 'x'.repeat(201)];
    bad.forEach((prompt, i) => write(dir, request({ prompt }), `${i}.json`));
    const win = window();
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.deepStrictEqual(win.opened, []);
    node_assert_1.default.deepStrictEqual(node_fs_1.default.readdirSync(dir), []);
});
(0, node_test_1.test)('a prompt of exactly 200 characters is accepted', async (t) => {
    const dir = requestDir(t);
    write(dir, request({ prompt: 'x'.repeat(200) }));
    const win = window();
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.deepStrictEqual(win.opened, ['x'.repeat(200)]);
});
(0, node_test_1.test)('a malformed request opens nothing and is deleted only once it is old', async (t) => {
    const dir = requestDir(t);
    const bad = ['{ "folder":', 'null', '[]', request({ folder: 'relative' }), request({ prompt: 5 }), request({ created: 'now' })];
    const files = bad.map((content, i) => write(dir, content, `${i}.json`));
    const age = (ms) => files.forEach(file => {
        if (node_fs_1.default.existsSync(file))
            node_fs_1.default.utimesSync(file, new Date(NOW - ms), new Date(NOW - ms));
    });
    const win = window();
    age(1_000);
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.strictEqual(node_fs_1.default.readdirSync(dir).length, bad.length, 'may still be being written');
    age(61_000);
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.deepStrictEqual(win.opened, []);
    node_assert_1.default.deepStrictEqual(node_fs_1.default.readdirSync(dir), []);
});
(0, node_test_1.test)('files that are not requests are left alone, and a missing directory is fine', async (t) => {
    const dir = requestDir(t);
    write(dir, request(), 'r.json.tmp');
    const win = window();
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    await (0, claudeRequests_1.processClaudeRequests)(node_path_1.default.join(dir, 'missing'), win.host);
    node_assert_1.default.deepStrictEqual(win.opened, []);
    node_assert_1.default.deepStrictEqual(node_fs_1.default.readdirSync(dir), ['r.json.tmp']);
});
(0, node_test_1.test)('a claim left behind by a crashed window is cleared once it is old', async (t) => {
    const dir = requestDir(t);
    const claim = write(dir, '', 'r.json.claim');
    node_fs_1.default.utimesSync(claim, new Date(NOW - 61_000), new Date(NOW - 61_000));
    const win = window();
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.deepStrictEqual(node_fs_1.default.readdirSync(dir), []);
});
(0, node_test_1.test)('a failing Claude command is reported', async (t) => {
    const dir = requestDir(t);
    write(dir, request());
    const win = window();
    win.host.open = async () => { throw new Error("command 'claude-vscode.editor.open' not found"); };
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.strictEqual(win.errors.length, 1);
    node_assert_1.default.match(win.errors[0], /claude-vscode\.editor\.open' not found/);
});
(0, node_test_1.test)('only a window with exactly one local folder and no workspace file takes requests', () => {
    const folder = (scheme, fsPath) => ({ uri: { scheme, fsPath } });
    const local = folder('file', PROJECT);
    node_assert_1.default.strictEqual((0, claudeRequests_1.windowFolder)(undefined, [local]), PROJECT);
    node_assert_1.default.strictEqual((0, claudeRequests_1.windowFolder)({}, [local]), undefined);
    node_assert_1.default.strictEqual((0, claudeRequests_1.windowFolder)(undefined, [local, local]), undefined);
    node_assert_1.default.strictEqual((0, claudeRequests_1.windowFolder)(undefined, [folder('vscode-remote', PROJECT)]), undefined);
    node_assert_1.default.strictEqual((0, claudeRequests_1.windowFolder)(undefined, undefined), undefined);
});
(0, node_test_1.test)('a file that cannot be removed does not stop the other requests', async (t) => {
    const dir = requestDir(t);
    const stuck = node_path_1.default.join(dir, '0.json.claim');
    node_fs_1.default.mkdirSync(stuck);
    node_fs_1.default.utimesSync(stuck, new Date(NOW - 61_000), new Date(NOW - 61_000));
    write(dir, request(), '1.json');
    const win = window();
    await (0, claudeRequests_1.processClaudeRequests)(dir, win.host);
    node_assert_1.default.deepStrictEqual(win.opened, ['#12']);
});
//# sourceMappingURL=claudeRequests.test.js.map