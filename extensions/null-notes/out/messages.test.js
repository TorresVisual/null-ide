"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const messages_1 = require("./messages");
(0, node_test_1.default)('every message the editor sends is accepted', () => {
    for (const message of [
        { type: 'ready' },
        { type: 'edit', content: '', seq: 0 },
        { type: 'edit', content: '# Title\n', seq: 7 },
        { type: 'history', command: 'undo' },
        { type: 'history', command: 'redo' },
        { type: 'save' },
        { type: 'asset-read', id: 0, src: 'A b.assets/x.png' },
        { type: 'asset-write', id: 3, mime: 'image/png', data: 'AAAA' },
        { type: 'note-read', id: 1, path: '/ws/B.md' },
        { type: 'diagram-dir', id: 4 },
        { type: 'diagram-read', id: 5, path: '/ws/N.diagrams/d.svg' },
        { type: 'diagram-write', id: 6, path: '/ws/N.diagrams/d.svg', content: '<svg/>' },
        { type: 'code-check', id: 2, targets: [{ target: 'src/a.cpp', line: 5 }, { target: 'b.h', line: null }] },
        { type: 'open', kind: 'code', target: 'src/a.cpp', line: 58 },
        { type: 'open', kind: 'note', target: '/ws/B.md', line: null },
        { type: 'open-url', url: 'https://example.com' },
        { type: 'info', text: 'Saved.' },
        { type: 'error', text: 'Not available.' },
    ])
        strict_1.default.deepEqual((0, messages_1.parseMessage)(message), message);
});
(0, node_test_1.default)('a malformed or unknown message is rejected', () => {
    for (const message of [
        undefined,
        null,
        0,
        'ready',
        [],
        ['ready'],
        {},
        { type: 5 },
        { type: ['ready'] },
        { type: 'nope' },
        { type: 'toString' },
        { type: '__proto__' },
        { type: 'exec', command: 'calc.exe' },
        { type: 'note-read', id: 1 },
        { type: 'code-check', id: 1, targets: [{ target: 5 }] },
        { type: 'code-check', id: 1, targets: 'x' },
        { type: 'open', kind: 'exe', target: 'a', line: null },
        { type: 'open', kind: 'code', target: 'a', line: 0 },
        { type: 'open-url' },
        { type: 'edit' },
        { type: 'edit', content: 'b' },
        { type: 'edit', seq: 0 },
        { type: 'edit', content: 5, seq: 0 },
        { type: 'edit', content: ['b'], seq: 0 },
        { type: 'edit', content: 'b', seq: '0' },
        { type: 'edit', content: 'b', seq: -1 },
        { type: 'edit', content: 'b', seq: 0.5 },
        { type: 'edit', content: 'b', seq: NaN },
        { type: 'history' },
        { type: 'history', command: 'workbench.action.terminal.new' },
        { type: 'history', command: ['undo'] },
        { type: 'info' },
        { type: 'info', text: 5 },
        { type: 'error', text: { toString: () => 'x' } },
    ])
        strict_1.default.equal((0, messages_1.parseMessage)(message), undefined, JSON.stringify(message));
});
(0, node_test_1.default)('fields the editor does not send are dropped', () => {
    strict_1.default.deepEqual((0, messages_1.parseMessage)({ type: 'save', path: '/etc/passwd' }), { type: 'save' });
    strict_1.default.deepEqual((0, messages_1.parseMessage)({ type: 'history', command: 'undo', args: ['x'] }), { type: 'history', command: 'undo' });
});
// Notifications render `[label](command:…)` links, and this text can quote the note.
(0, node_test_1.default)('a notice cannot carry a command link and is cut to 500 characters', () => {
    strict_1.default.deepEqual((0, messages_1.parseMessage)({ type: 'error', text: '[a](command:x) [b](command:y)' }), { type: 'error', text: '[a] (command:x) [b] (command:y)' });
    strict_1.default.deepEqual((0, messages_1.parseMessage)({ type: 'info', text: 'x'.repeat(600) }), { type: 'info', text: 'x'.repeat(500) });
});
(0, node_test_1.default)('a malformed asset message is rejected', () => {
    for (const message of [
        { type: 'asset-read', id: -1, src: 'x' },
        { type: 'asset-read', id: 1 },
        { type: 'asset-write', id: 1, mime: 'image/png', data: [1, 2] },
        { type: 'asset-write', id: 1, mime: 5, data: '' },
    ])
        strict_1.default.equal((0, messages_1.parseMessage)(message), undefined);
});
(0, node_test_1.default)('an exported page needs styles and markup and nothing else comes through', () => {
    strict_1.default.deepEqual((0, messages_1.parseMessage)({ type: 'export-page', css: 'a{}', body: '<p>', extra: 1 }), { type: 'export-page', css: 'a{}', body: '<p>' });
    strict_1.default.equal((0, messages_1.parseMessage)({ type: 'export-page', css: 'a{}' }), undefined);
});
// #183: a note must not start a file, a script or a command through a link.
(0, node_test_1.default)('only web and mail links come through, whatever the case or padding', () => {
    for (const url of ['https://example.com/a?b=1', 'HTTP://example.com', 'mailto:a@b.c']) {
        strict_1.default.deepEqual((0, messages_1.parseMessage)({ type: 'open-url', url }), { type: 'open-url', url });
    }
    for (const url of [
        'javascript:alert(1)', 'file:///C:/Windows/System32/calc.exe', 'command:workbench.action.terminal.new',
        'vscode://file/C:/x', 'data:text/html,<script>', '\\\\server\\share\\a.exe', 'C:\\Windows\\calc.exe',
        ' https://example.com', '\nhttps://example.com', '\u0001javascript:x', '/etc/passwd', 'ftp://x',
    ])
        strict_1.default.equal((0, messages_1.parseMessage)({ type: 'open-url', url }), undefined, JSON.stringify(url));
});
//# sourceMappingURL=messages.test.js.map