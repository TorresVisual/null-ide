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
const fs = __importStar(require("fs"));
const os = __importStar(require("os"));
const path = __importStar(require("path"));
const claudeContext_1 = require("./claudeContext");
const transcriptReader_1 = require("./transcriptReader");
function tmp() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'ctx-reader-'));
}
function jsonl(records) {
    return records.map(r => JSON.stringify(r)).join('\n') + '\n';
}
function write(dir, id, records, mtimeMs = 1_700_000_000_000) {
    const file = path.join(dir, id + '.jsonl');
    fs.writeFileSync(file, jsonl(records));
    fs.utimesSync(file, mtimeMs / 1000, mtimeMs / 1000);
    return file;
}
function reply(tokens, extra = {}) {
    return { type: 'assistant', sessionId: 's', message: { id: 'm' + tokens, model: 'claude-sonnet-5-5', usage: { input_tokens: tokens, output_tokens: 0 } }, ...extra };
}
(0, node_test_1.test)('listSessions returns title (custom over ai) and mtime, skips non-jsonl and unreadable files', () => {
    const dir = tmp();
    write(dir, 'a', [{ type: 'ai-title', aiTitle: 'Generated' }, { type: 'custom-title', customTitle: 'Renamed' }], 5000);
    write(dir, 'b', [{ type: 'user' }], 9000);
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'x');
    fs.mkdirSync(path.join(dir, 'dir.jsonl'));
    const sessions = (0, transcriptReader_1.listSessions)(dir, new Map());
    assert.deepEqual(sessions.map(s => [s.sessionId, s.title, s.mtimeMs]).sort(), [['a', 'Renamed', 5000], ['b', undefined, 9000]]);
});
(0, node_test_1.test)('listSessions finds a title that is older than the last 64 KB', () => {
    const dir = tmp();
    write(dir, 'a', [{ type: 'ai-title', aiTitle: 'Early' }, { type: 'user', text: 'x'.repeat(200_000) }]);
    assert.equal((0, transcriptReader_1.listSessions)(dir, new Map())[0].title, 'Early');
});
(0, node_test_1.test)('listSessions reuses cache entries whose mtime and size are unchanged', () => {
    const dir = tmp();
    const file = write(dir, 'a', [{ type: 'ai-title', aiTitle: 'AAAA' }]);
    const cache = new Map();
    assert.equal((0, transcriptReader_1.listSessions)(dir, cache)[0].title, 'AAAA');
    write(dir, 'a', [{ type: 'ai-title', aiTitle: 'BBBB' }]); // same size, same mtime
    assert.equal(fs.statSync(file).size, cache.get(file).size);
    assert.equal((0, transcriptReader_1.listSessions)(dir, cache)[0].title, 'AAAA');
});
(0, node_test_1.test)('listSessions returns [] for a missing directory', () => {
    assert.deepEqual((0, transcriptReader_1.listSessions)(path.join(os.tmpdir(), 'ctx-does-not-exist-xyz'), new Map()), []);
});
(0, node_test_1.test)('advance reads the tail of a large file and finds the last usage', () => {
    const dir = tmp();
    const file = write(dir, 'a', [reply(1234), { type: 'user', text: 'x'.repeat(600_000) }]);
    assert.equal((0, transcriptReader_1.advance)(file, undefined).usage?.tokens, 1234);
});
(0, node_test_1.test)('advance reports no usage for a transcript without an assistant reply', () => {
    const dir = tmp();
    const file = write(dir, 'a', [{ type: 'user', text: 'hi' }]);
    const st = (0, transcriptReader_1.advance)(file, undefined);
    assert.equal(st.usage, undefined);
    assert.equal(st.offset, fs.statSync(file).size);
});
(0, node_test_1.test)('advance reads only appended lines', () => {
    const dir = tmp();
    const file = write(dir, 'a', [reply(10)]);
    const first = (0, transcriptReader_1.advance)(file, undefined);
    fs.appendFileSync(file, jsonl([reply(20), { type: 'ai-title', aiTitle: 'T' }]));
    const next = (0, transcriptReader_1.advance)(file, first);
    assert.equal(next.usage?.tokens, 20);
    assert.equal(next.title, 'T');
    assert.equal(next.offset, fs.statSync(file).size);
});
(0, node_test_1.test)('advance leaves a partial last line unconsumed', () => {
    const dir = tmp();
    const file = write(dir, 'a', [reply(10)]);
    const first = (0, transcriptReader_1.advance)(file, undefined);
    const line = JSON.stringify(reply(20));
    fs.appendFileSync(file, line.slice(0, 15));
    const partial = (0, transcriptReader_1.advance)(file, first);
    assert.equal(partial.offset, first.offset);
    assert.equal(partial.usage?.tokens, 10);
    fs.appendFileSync(file, line.slice(15) + '\n');
    assert.equal((0, transcriptReader_1.advance)(file, partial).usage?.tokens, 20);
});
(0, node_test_1.test)('advance restarts when the file shrank', () => {
    const dir = tmp();
    const file = write(dir, 'a', [reply(10), reply(11), reply(12)]);
    const first = (0, transcriptReader_1.advance)(file, undefined);
    write(dir, 'a', [reply(99)]);
    assert.equal((0, transcriptReader_1.advance)(file, first).usage?.tokens, 99);
});
(0, node_test_1.test)('advance does not throw for a missing file', () => {
    const st = (0, transcriptReader_1.advance)(path.join(os.tmpdir(), 'ctx-nope-xyz.jsonl'), undefined);
    assert.equal(st.usage, undefined);
    assert.equal(st.offset, 0);
});
(0, node_test_1.test)('an untitled session is found by the latest prompt its tab is named after', () => {
    const dir = tmp();
    write(dir, 'untitled', [{ type: 'last-prompt', lastPrompt: '#205' }, { type: 'last-prompt', lastPrompt: 'it does not tell me which chat it was' }], 1000);
    write(dir, 'newer', [{ type: 'ai-title', aiTitle: 'Something else' }, { type: 'last-prompt', lastPrompt: 'go on' }], 9000);
    const sessions = (0, transcriptReader_1.listSessions)(dir, new Map());
    assert.equal((0, claudeContext_1.matchSession)('it does not tell me whic…', sessions)?.sessionId, 'untitled');
    assert.equal((0, claudeContext_1.matchSession)('go on', sessions), undefined); // a titled tab never carries its prompt
});
(0, node_test_1.test)('issueOf takes the issue from the latest prompt of the owner that names one', () => {
    const user = (content, extra = {}) => ({ type: 'user', message: { role: 'user', content }, ...extra });
    const dir = tmp();
    const file = write(dir, 'a', [
        user([{ type: 'text', text: '#206' }], { origin: { kind: 'human' } }),
        user('skill text about #1', { isMeta: true }),
        user([{ type: 'tool_result', content: 'closed #999' }]),
        user('task finished for #7', { origin: { kind: 'task-notification' } }),
        user('subagent on #8', { isSidechain: true }),
        user('it still fails, see the colour #fff and a&#39;s'),
    ]);
    assert.equal((0, transcriptReader_1.issueOf)(file), 206);
    assert.equal((0, transcriptReader_1.issueOf)(write(dir, 'b', [user('work on #12'), user('now do #15 please')])), 15);
    assert.equal((0, transcriptReader_1.issueOf)(write(dir, 'c', [user('no number here')])), undefined);
    assert.equal((0, transcriptReader_1.issueOf)(path.join(dir, 'missing.jsonl')), undefined);
});
//# sourceMappingURL=transcriptReader.test.js.map