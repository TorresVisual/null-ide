"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const documentSync_1 = require("./documentSync");
// A TextDocument reduced to what the sync touches: text, an undo stack, a change event.
function fakeDocument(initial) {
    let text = initial;
    const undo = [];
    const redo = [];
    const offset = (p) => text.split('\n').slice(0, p.line).reduce((n, l) => n + l.length + 1, 0) + p.character;
    const state = {
        posted: [],
        replaced: [],
        saved: [],
        active: true,
        accept: true,
        saveError: undefined,
        whileApplying: undefined,
        get text() { return text; },
        // An edit made somewhere else (the text editor, git, a formatter).
        external(next) { undo.push(text); redo.length = 0; text = next; sync.documentChanged(); },
    };
    const port = {
        text: () => text,
        isActive: () => state.active,
        async replace(start, end, insert) {
            await new Promise(resolve => setImmediate(resolve)); // slower than the next message
            state.whileApplying?.();
            if (!state.accept)
                return false;
            const eol = text.includes('\r\n') ? '\r\n' : '\n';
            const next = text.slice(0, offset(start)) + insert.replace(/\n/g, eol) + text.slice(offset(end));
            undo.push(text);
            redo.length = 0;
            text = next;
            state.replaced.push(insert);
            sync.documentChanged();
            return true;
        },
        async run(command) {
            const [from, to] = command === 'undo' ? [undo, redo] : [redo, undo];
            const next = from.pop();
            if (next === undefined)
                return;
            to.push(text);
            text = next;
            sync.documentChanged();
        },
        async save() {
            if (state.saveError)
                throw state.saveError;
            state.saved.push(text);
        },
        post: message => { state.posted.push(message); },
    };
    const sync = new documentSync_1.DocumentSync(port);
    return { state, sync };
}
async function opened(initial) {
    const doc = fakeDocument(initial);
    await doc.sync.receive({ type: 'ready' });
    return doc;
}
(0, node_test_1.default)('ready sends the whole document with LF line endings', async () => {
    const { state } = await opened('# Title\r\n\r\nBody\r\n');
    strict_1.default.deepEqual(state.posted, [{ type: 'doc', content: '# Title\n\nBody\n', seq: 0 }]);
});
(0, node_test_1.default)('an edit replaces only the changed range and is not echoed back', async () => {
    const { state, sync } = await opened('one two three\n');
    await sync.receive({ type: 'edit', content: 'one 2 three\n', seq: 0 });
    strict_1.default.equal(state.text, 'one 2 three\n');
    strict_1.default.deepEqual(state.replaced, ['2']);
    strict_1.default.equal(state.posted.length, 1);
});
(0, node_test_1.default)('an edit keeps CRLF line endings', async () => {
    const { state, sync } = await opened('a\r\nb\r\n');
    await sync.receive({ type: 'edit', content: 'a\nb\nc\n', seq: 0 });
    strict_1.default.equal(state.text, 'a\r\nb\r\nc\r\n');
});
(0, node_test_1.default)('an edit never splits a surrogate pair', async () => {
    // U+1F600 and U+1F601 share their first UTF-16 unit.
    const { state, sync } = await opened('x \u{1F600} y');
    await sync.receive({ type: 'edit', content: 'x \u{1F601} y', seq: 0 });
    strict_1.default.deepEqual(state.replaced, ['\u{1F601}']);
});
(0, node_test_1.default)('an event that leaves the text alone, arriving while an edit is on its way, is ignored', async () => {
    const { state, sync } = await opened('a\n');
    // VS Code also reports a change of the dirty state, as an auto save causes.
    state.whileApplying = () => sync.documentChanged();
    await sync.receive({ type: 'edit', content: 'ab\n', seq: 0 });
    strict_1.default.equal(state.text, 'ab\n');
    strict_1.default.equal(state.posted.length, 1);
});
(0, node_test_1.default)('a change made elsewhere is sent to the webview', async () => {
    const { state } = await opened('a\n');
    state.external('b\n');
    strict_1.default.deepEqual(state.posted.at(-1), { type: 'doc', content: 'b\n', seq: 1 });
});
(0, node_test_1.default)('an edit made before the webview saw an outside change is dropped', async () => {
    const { state, sync } = await opened('a\n');
    state.external('outside\n');
    await sync.receive({ type: 'edit', content: 'a typed\n', seq: 0 });
    strict_1.default.equal(state.text, 'outside\n');
});
(0, node_test_1.default)('consecutive edits apply without waiting for an answer', async () => {
    const { state, sync } = await opened('a\n');
    await Promise.all([
        sync.receive({ type: 'edit', content: 'ab\n', seq: 0 }),
        sync.receive({ type: 'edit', content: 'abc\n', seq: 0 }),
    ]);
    strict_1.default.equal(state.text, 'abc\n');
});
(0, node_test_1.default)('undo waits for the edit before it, then redo brings the text back', async () => {
    const { state, sync } = await opened('a\n');
    await Promise.all([
        sync.receive({ type: 'edit', content: 'ab\n', seq: 0 }),
        sync.receive({ type: 'history', command: 'undo' }),
    ]);
    strict_1.default.equal(state.text, 'a\n');
    strict_1.default.deepEqual(state.posted.at(-1), { type: 'doc', content: 'a\n', seq: 1 });
    await sync.receive({ type: 'history', command: 'redo' });
    strict_1.default.equal(state.text, 'ab\n');
    strict_1.default.deepEqual(state.posted.at(-1), { type: 'doc', content: 'ab\n', seq: 2 });
});
(0, node_test_1.default)('undo does nothing when the editor is not the active one', async () => {
    const { state, sync } = await opened('a\n');
    state.external('b\n');
    state.active = false;
    await sync.receive({ type: 'history', command: 'undo' });
    strict_1.default.equal(state.text, 'b\n');
});
(0, node_test_1.default)('save writes the edit sent just before it', async () => {
    const { state, sync } = await opened('a\n');
    await Promise.all([
        sync.receive({ type: 'edit', content: 'ab\n', seq: 0 }),
        sync.receive({ type: 'save' }),
    ]);
    strict_1.default.deepEqual(state.saved, ['ab\n']);
});
(0, node_test_1.default)('a refused edit sends the document again', async () => {
    const { state, sync } = await opened('a\n');
    state.accept = false;
    await sync.receive({ type: 'edit', content: 'ab\n', seq: 0 });
    strict_1.default.deepEqual(state.posted.at(-1), { type: 'doc', content: 'a\n', seq: 1 });
});
(0, node_test_1.default)('a failing step reports itself and does not block the ones after it', async () => {
    const { state, sync } = await opened('a');
    state.saveError = new Error('disk full');
    await strict_1.default.rejects(sync.receive({ type: 'save' }), /disk full/);
    state.saveError = undefined;
    await sync.receive({ type: 'save' });
    strict_1.default.deepEqual(state.saved, ['a']);
});
const NOTE = '---\r\ntags: [a]\r\n---\r\n\r\n# Title\r\n\r\nBody\r\n';
(0, node_test_1.default)('opening a note writes nothing, even when the editor reports its text back', async () => {
    const { state, sync } = await opened(NOTE);
    await sync.receive({ type: 'edit', content: NOTE.replace(/\r\n/g, '\n'), seq: 0 });
    strict_1.default.deepEqual(state.replaced, []);
    strict_1.default.equal(state.text, NOTE);
});
(0, node_test_1.default)('an edit keeps the frontmatter, CRLF and the final newline', async () => {
    const { state, sync } = await opened(NOTE);
    await sync.receive({ type: 'edit', content: '---\ntags: [a]\n---\n\n# Title\n\nBody text\n', seq: 0 });
    strict_1.default.equal(state.text, '---\r\ntags: [a]\r\n---\r\n\r\n# Title\r\n\r\nBody text\r\n');
    strict_1.default.deepEqual(state.replaced, [' text']);
});
(0, node_test_1.default)('an edit keeps a missing final newline missing', async () => {
    const { state, sync } = await opened('# Title\n\nBody');
    await sync.receive({ type: 'edit', content: '# Title\n\nBody!', seq: 0 });
    strict_1.default.equal(state.text, '# Title\n\nBody!');
});
(0, node_test_1.default)('an outside change shows up, and the next edit builds on it', async () => {
    const { state, sync } = await opened('a\n\nb\n');
    await sync.receive({ type: 'edit', content: 'a1\n\nb\n', seq: 0 });
    state.external('a1\n\nb outside\n');
    strict_1.default.deepEqual(state.posted.at(-1), { type: 'doc', content: 'a1\n\nb outside\n', seq: 1 });
    await sync.receive({ type: 'edit', content: 'a12\n\nb outside\n', seq: 1 });
    strict_1.default.equal(state.text, 'a12\n\nb outside\n');
});
//# sourceMappingURL=documentSync.test.js.map