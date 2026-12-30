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
const node_test_1 = require("node:test");
const node_assert_1 = __importDefault(require("node:assert"));
const fs = __importStar(require("node:fs"));
const http = __importStar(require("node:http"));
const os = __importStar(require("node:os"));
const path = __importStar(require("node:path"));
const quickCapture_1 = require("./quickCapture");
(0, node_test_1.test)('the note is the typed line, then the open file and the Claude session', () => {
    node_assert_1.default.equal((0, quickCapture_1.ideaText)('cache the logos', 'src/foo.ts', 'Fix the updater'), 'cache the logos\n\nFile: src/foo.ts\nClaude session: Fix the updater');
    node_assert_1.default.equal((0, quickCapture_1.ideaText)('  cache the logos  ', undefined, 'Fix'), 'cache the logos\n\nClaude session: Fix');
    node_assert_1.default.equal((0, quickCapture_1.ideaText)('cache the logos'), 'cache the logos');
    node_assert_1.default.equal((0, quickCapture_1.ideaText)('x', 'a.ts', 'Fix', 206), 'x\n\nFile: a.ts\nClaude session: Fix\nIssue: #206');
});
(0, node_test_1.test)('only loopback http addresses are accepted as the Hub', () => {
    node_assert_1.default.equal((0, quickCapture_1.loopbackHub)('http://127.0.0.1:4747'), 'http://127.0.0.1:4747');
    node_assert_1.default.equal((0, quickCapture_1.loopbackHub)('http://localhost:5000/'), 'http://localhost:5000');
    node_assert_1.default.equal((0, quickCapture_1.loopbackHub)('http://[::1]:4747'), 'http://[::1]:4747');
    for (const bad of [
        'http://192.168.1.5:4747', 'http://example.com', 'http://127.0.0.1.evil.example', 'http://localhost.evil.example',
        'http://127.0.0.1@evil.example', 'http://user:pw@127.0.0.1', 'https://127.0.0.1', 'file:///c:/x', '127.0.0.1:4747', '',
    ]) {
        node_assert_1.default.equal((0, quickCapture_1.loopbackHub)(bad), undefined, bad);
    }
});
(0, node_test_1.test)('the issue line carries the title when GitHub gave one', () => {
    node_assert_1.default.equal((0, quickCapture_1.ideaText)('x', undefined, undefined, 206, 'Quick capture'), 'x\n\nIssue: #206 Quick capture');
});
(0, node_test_1.test)('an issue title is one line, and a failed or slow lookup gives none', async () => {
    node_assert_1.default.equal(await (0, quickCapture_1.issueTitle)(async () => ({ title: ' Quick\r\ncapture ' })), 'Quick capture');
    node_assert_1.default.equal(await (0, quickCapture_1.issueTitle)(async () => ({ message: 'Not Found' })), undefined);
    node_assert_1.default.equal(await (0, quickCapture_1.issueTitle)(async () => { throw new Error('offline'); }), undefined);
    node_assert_1.default.equal(await (0, quickCapture_1.issueTitle)(() => new Promise(() => { }), 10), undefined);
});
const EMPTY_VERSION = 'da39a3ee5e6b4b0d3255bfef95601890afd80709'; // sha1 of ''
// Answers like the Hub's /api/state and /api/ideas routes and records what arrived.
async function fakeHub(t, answers = {}) {
    const calls = [];
    const server = http.createServer((req, res) => {
        let raw = '';
        req.on('data', c => { raw += c; });
        req.on('end', () => {
            calls.push([`${req.method} ${req.url}`, raw ? JSON.parse(raw) : undefined]);
            const send = (code, body) => { res.writeHead(code); res.end(JSON.stringify(body)); };
            if (req.url === '/api/state')
                return send(answers.state ?? 200, [{ name: 'Registered Name', path: path.resolve('/work/app') }]);
            if (req.url === '/api/ideas')
                return send(200, { id: 'abc-1' });
            if (req.url === '/api/ideas/abc-1')
                return send(answers.fill ?? 200, {});
            send(200, {});
        });
    });
    await new Promise(ok => server.listen(0, '127.0.0.1', ok));
    t.after(() => { server.close(); });
    return { calls, address: `http://127.0.0.1:${server.address().port}` };
}
function tempDir(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'quick-capture-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
    return dir;
}
(0, node_test_1.test)('the idea is saved under the registered project of the open folder', async (t) => {
    const hub = await fakeHub(t);
    const keepDir = path.join(tempDir(t), 'notes');
    const result = await (0, quickCapture_1.captureIdea)({
        address: hub.address, line: 'cache the logos', text: 'cache the logos\n\nFile: a.ts',
        folder: { path: path.resolve('/work/app') + path.sep, name: 'app' }, keepDir,
    });
    node_assert_1.default.deepEqual(result, { saved: true, project: 'Registered Name' });
    node_assert_1.default.deepEqual(hub.calls, [
        ['GET /api/state', undefined],
        ['POST /api/ideas', { project: 'Registered Name' }],
        ['POST /api/ideas/abc-1', { text: 'cache the logos\n\nFile: a.ts', version: EMPTY_VERSION }],
    ]);
    node_assert_1.default.equal(fs.existsSync(keepDir), false);
});
(0, node_test_1.test)('an unregistered folder is sent by its name, no folder as General', async (t) => {
    const hub = await fakeHub(t);
    const keepDir = tempDir(t);
    const base = { address: hub.address, line: 'x', text: 'x', keepDir };
    await (0, quickCapture_1.captureIdea)({ ...base, folder: { path: path.resolve('/work/other'), name: 'other' } });
    await (0, quickCapture_1.captureIdea)(base);
    node_assert_1.default.deepEqual(hub.calls.filter(c => c[0] === 'POST /api/ideas').map(c => c[1]), [{ project: 'other' }, { project: '' }]);
});
(0, node_test_1.test)('a refused note is written to a file and the empty idea is removed', async (t) => {
    const hub = await fakeHub(t, { fill: 413 });
    const root = tempDir(t);
    const keepDir = path.join(root, '.null', 'notes');
    const result = await (0, quickCapture_1.captureIdea)({ address: hub.address, line: 'Cache the logos!', text: 'Cache the logos!\n\nFile: a.ts', keepDir, gitignoreRoot: root });
    node_assert_1.default.ok(!result.saved);
    node_assert_1.default.equal(result.reason, 'the Hub answered 413');
    node_assert_1.default.equal(result.file, path.join(keepDir, 'idea-cache-the-logos.md'));
    node_assert_1.default.equal(fs.readFileSync(result.file, 'utf8'), 'Cache the logos!\n\nFile: a.ts\n');
    node_assert_1.default.equal(fs.readFileSync(path.join(root, '.gitignore'), 'utf8'), '.null/\n');
    node_assert_1.default.deepEqual(hub.calls.at(-1), ['POST /api/ideas/abc-1/delete', { version: EMPTY_VERSION }]);
});
(0, node_test_1.test)('an unreachable Hub keeps the text, and a second note does not replace the first', async (t) => {
    const closed = http.createServer();
    await new Promise(ok => closed.listen(0, '127.0.0.1', ok));
    const address = `http://127.0.0.1:${closed.address().port}`;
    await new Promise(ok => closed.close(ok));
    const keepDir = tempDir(t);
    const first = await (0, quickCapture_1.captureIdea)({ address, line: 'same', text: 'same', keepDir });
    const second = await (0, quickCapture_1.captureIdea)({ address, line: 'same', text: 'same', keepDir });
    node_assert_1.default.ok(!first.saved && !second.saved);
    node_assert_1.default.equal(first.reason, 'the Hub could not be reached');
    node_assert_1.default.notEqual(first.file, second.file);
    node_assert_1.default.equal(fs.readFileSync(second.file, 'utf8'), 'same\n');
});
(0, node_test_1.test)('a non-loopback address is never contacted and the text is kept', async (t) => {
    const result = await (0, quickCapture_1.captureIdea)({ address: 'http://example.com', line: 'x', text: 'x', keepDir: tempDir(t) });
    node_assert_1.default.ok(!result.saved);
    node_assert_1.default.equal(result.reason, 'null.quickCapture.hubUrl is not a loopback http address');
});
//# sourceMappingURL=quickCapture.test.js.map