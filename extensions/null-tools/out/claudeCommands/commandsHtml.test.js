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
const node_test_1 = require("node:test");
const assert = __importStar(require("node:assert/strict"));
const commandsHtml_1 = require("./commandsHtml");
function view(extra = {}) {
    return { id: 'a', command: 'ls', status: 'ok', output: 'out', persisted: false, files: { known: true, source: 'watcher', files: [], more: 0, shared: false }, ...extra };
}
const ready = (commands) => (0, commandsHtml_1.renderCommands)({ state: 'ready', title: 'T', commands });
(0, node_test_1.test)('markup in any field is shown as text', () => {
    const evil = '<img src=x onerror=alert(1)>"\'';
    const html = (0, commandsHtml_1.renderCommands)({
        state: 'ready', title: evil,
        commands: [view({ command: evil, description: evil, output: evil, id: evil, files: { known: true, source: 'claude', more: 0, shared: false, files: [{ path: evil, deleted: false }] } })],
    });
    assert.ok(!html.includes('<img'), html);
    assert.ok(!html.includes('onerror=alert(1)>"'), html);
    assert.ok(html.includes('&lt;img'));
});
(0, node_test_1.test)('newest comes first, with status, description and output', () => {
    const html = ready([view({ id: 'old', command: 'first' }), view({ id: 'new', command: 'second', status: 'failed', description: 'Do it' })]);
    assert.ok(html.indexOf('second') < html.indexOf('first'));
    assert.match(html, /Failed/);
    assert.match(html, /Do it/);
});
(0, node_test_1.test)('a running command is shown in full', () => {
    const long = Array.from({ length: 500 }, (_, i) => 'line' + i).join('\n');
    const html = ready([view({ status: 'running', command: long, output: '' })]);
    assert.ok(html.includes('line250'));
    assert.match(html, /Running/);
});
(0, node_test_1.test)('very long output is shortened, keeps its end and offers the whole text', () => {
    const output = Array.from({ length: 500 }, (_, i) => 'row' + i).join('\n');
    const short = (0, commandsHtml_1.shorten)(output);
    assert.equal(short.cut, true);
    assert.ok(short.text.includes('row0\n') && short.text.endsWith('row499') && !short.text.includes('row250'));
    assert.ok((0, commandsHtml_1.shorten)('y'.repeat(100_000)).text.length < 5000);
    assert.deepEqual((0, commandsHtml_1.shorten)('a\nb'), { text: 'a\nb', cut: false });
    assert.match(ready([view({ output })]), /data-action="output" data-id="a"/);
    assert.match(ready([view({ persisted: true })]), /data-action="output"/);
    assert.doesNotMatch(ready([view()]), /data-action="output"/);
});
(0, node_test_1.test)('terminal colour codes are dropped from output', () => {
    assert.equal((0, commandsHtml_1.shorten)('\u001b[31mred\u001b[0m').text, 'red');
});
(0, node_test_1.test)('changed files are listed to click, deleted ones are not clickable', () => {
    const html = ready([view({ files: { known: true, source: 'claude', more: 4, shared: false, files: [{ path: 'src/a.ts', deleted: false }, { path: 'b.ts', deleted: true }] } })]);
    assert.match(html, /data-action="file" data-id="a" data-index="0">src\/a\.ts</);
    assert.doesNotMatch(html, /data-index="1"/);
    assert.match(html, /b\.ts \(deleted\)/);
    assert.match(html, /4 more/);
});
(0, node_test_1.test)('says when changed files cannot be told', () => {
    assert.match(ready([view({ files: { known: false, reason: 'it runs in the background' } })]), /Changed files unknown: it runs in the background/);
});
(0, node_test_1.test)('unavailable and empty states', () => {
    assert.match((0, commandsHtml_1.renderCommands)({ state: 'unavailable' }), /unavailable/);
    assert.match((0, commandsHtml_1.renderCommands)({ state: 'noSession' }), /No Claude Code session/);
    assert.match(ready([]), /No commands/);
});
(0, node_test_1.test)('the page allows only its own nonce script and style', () => {
    const page = (0, commandsHtml_1.renderPage)('abc', 'vscode-resource:/claudeCommands.js');
    assert.match(page, /default-src 'none'; style-src 'nonce-abc'; script-src 'nonce-abc'/);
    assert.match(page, /<script nonce="abc" src="vscode-resource:\/claudeCommands\.js">/);
});
(0, node_test_1.test)('says why output is missing or incomplete', () => {
    assert.match(ready([view({ status: 'background', output: '' })]), /later output is not followed/);
    assert.match(ready([view({ status: 'failed', output: 'a\n... [1234 characters truncated] ...\nb' })]), /Claude Code cut this output/);
    assert.match(ready(Array.from({ length: 50 }, (_, i) => view({ id: 'c' + i }))), /Only the last 50 commands/);
});
(0, node_test_1.test)('the caveat about a background command is shown with the files', () => {
    assert.match(ready([view({ files: { known: true, source: 'watcher', more: 0, shared: true, files: [{ path: 'a', deleted: false }] } })]), /background command was also running/);
});
//# sourceMappingURL=commandsHtml.test.js.map