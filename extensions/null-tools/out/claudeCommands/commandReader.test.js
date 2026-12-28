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
const commandReader_1 = require("./commandReader");
function tmp() {
    return fs.mkdtempSync(path.join(os.tmpdir(), 'cmd-reader-'));
}
const line = (r) => JSON.stringify(r) + '\n';
const use = (id) => ({ type: 'assistant', timestamp: '2026-01-01T00:00:00Z', message: { content: [{ type: 'tool_use', id, name: 'Bash', input: { command: id } }] } });
const done = (id) => ({ type: 'user', timestamp: '2026-01-01T00:00:01Z', message: { content: [{ type: 'tool_result', tool_use_id: id, content: 'ok' }] } });
(0, node_test_1.test)('follows a growing transcript, waiting for a half-written line', () => {
    const file = path.join(tmp(), 's.jsonl');
    fs.writeFileSync(file, line(use('a')));
    let state = (0, commandReader_1.followCommands)(file);
    assert.deepEqual(state.log.commands.map(c => c.status), ['running']);
    const rest = line(done('a'));
    fs.appendFileSync(file, rest.slice(0, 20));
    state = (0, commandReader_1.followCommands)(file, state);
    assert.equal(state.log.commands[0].status, 'running');
    fs.appendFileSync(file, rest.slice(20));
    state = (0, commandReader_1.followCommands)(file, state);
    assert.equal(state.log.commands[0].status, 'ok');
});
(0, node_test_1.test)('reads further back than one window when the commands are early', () => {
    const file = path.join(tmp(), 's.jsonl');
    fs.writeFileSync(file, line(use('a')) + line(done('a')) + line({ type: 'attachment', text: 'x'.repeat(2_000_000) }));
    assert.deepEqual((0, commandReader_1.followCommands)(file).log.commands.map(c => c.id), ['a']);
});
(0, node_test_1.test)('lines that are not JSON make it unavailable, a missing file is just empty', () => {
    const file = path.join(tmp(), 's.jsonl');
    fs.writeFileSync(file, 'not json\nat all\n');
    assert.equal((0, commandReader_1.followCommands)(file).log.available, false);
    assert.deepEqual((0, commandReader_1.followCommands)(file + '.gone').log, { available: true, commands: [], edits: [] });
});
(0, node_test_1.test)('saved output is read only from inside the project transcripts', () => {
    const dir = tmp();
    const inside = path.join(dir, 's', 'tool-results', 'a.txt');
    fs.mkdirSync(path.dirname(inside), { recursive: true });
    fs.writeFileSync(inside, 'whole');
    const outside = path.join(tmp(), 'secret.txt');
    fs.writeFileSync(outside, 'secret');
    assert.equal((0, commandReader_1.readSavedOutput)(inside, dir), 'whole');
    assert.equal((0, commandReader_1.readSavedOutput)(outside, dir), undefined);
    assert.equal((0, commandReader_1.readSavedOutput)(path.join(dir, '..', path.basename(path.dirname(outside)), 'secret.txt'), dir), undefined);
    assert.equal((0, commandReader_1.readSavedOutput)(path.join(dir, 'missing.txt'), dir), undefined);
});
(0, node_test_1.test)('one bad line appended to a known transcript is skipped', () => {
    const file = path.join(tmp(), 's.jsonl');
    fs.writeFileSync(file, line(use('a')));
    const first = (0, commandReader_1.followCommands)(file);
    fs.appendFileSync(file, 'truncated{\n');
    assert.equal((0, commandReader_1.followCommands)(file, first).log.available, true);
});
//# sourceMappingURL=commandReader.test.js.map