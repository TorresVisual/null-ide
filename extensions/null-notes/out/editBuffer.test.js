"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const editBuffer_1 = require("./editBuffer");
function setup(t) {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const posted = [];
    const buffer = new editBuffer_1.EditBuffer(message => { posted.push(message); });
    buffer.reset(4);
    return { posted, buffer, wait: (ms) => t.mock.timers.tick(ms) };
}
function press(buffer, key, mods = {}, inTextField = false) {
    const seen = { stopped: false, prevented: false };
    buffer.keydown({
        key, code: `Key${key.toUpperCase()}`, ctrlKey: true, metaKey: false, altKey: false, shiftKey: false,
        target: { closest: (selector) => (inTextField && selector.includes('textarea') ? {} : null) },
        stopPropagation: () => { seen.stopped = true; },
        preventDefault: () => { seen.prevented = true; },
        ...mods,
    });
    return seen;
}
const edit = (content) => ({ type: 'edit', content, seq: 4 });
(0, node_test_1.default)('typing is sent once, after a pause', t => {
    const { posted, buffer, wait } = setup(t);
    buffer.typed('a');
    wait(200);
    buffer.typed('ab');
    wait(299);
    strict_1.default.deepEqual(posted, []);
    wait(1);
    strict_1.default.deepEqual(posted, [edit('ab')]);
});
(0, node_test_1.default)('typing without a pause is still sent after a second', t => {
    const { posted, buffer, wait } = setup(t);
    for (let i = 1; i <= 5; i++) {
        buffer.typed('a'.repeat(i));
        wait(200);
    }
    strict_1.default.deepEqual(posted, [edit('aaaaa')]);
});
(0, node_test_1.default)('flush sends the pending text at once and only once', t => {
    const { posted, buffer, wait } = setup(t);
    buffer.typed('a');
    buffer.flush();
    buffer.flush();
    wait(2000);
    strict_1.default.deepEqual(posted, [edit('a')]);
});
(0, node_test_1.default)('a document from the host drops unsent text', t => {
    const { posted, buffer, wait } = setup(t);
    buffer.typed('mine');
    buffer.reset(5);
    wait(2000);
    buffer.typed('next');
    buffer.flush();
    strict_1.default.deepEqual(posted, [{ type: 'edit', content: 'next', seq: 5 }]);
});
(0, node_test_1.default)('Ctrl+Z sends the pending text, then asks the workbench to undo', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');
    const seen = press(buffer, 'z');
    strict_1.default.deepEqual(posted, [edit('a'), { type: 'history', command: 'undo' }]);
    strict_1.default.deepEqual(seen, { stopped: true, prevented: true });
});
(0, node_test_1.default)('Ctrl+Y, Ctrl+Shift+Z and Cmd+Shift+Z redo, Cmd+Z undoes', t => {
    const { posted, buffer } = setup(t);
    press(buffer, 'y');
    press(buffer, 'Z', { shiftKey: true });
    press(buffer, 'z', { ctrlKey: false, metaKey: true, shiftKey: true });
    press(buffer, 'z', { ctrlKey: false, metaKey: true });
    strict_1.default.deepEqual(posted.map(m => m.type === 'history' && m.command), ['redo', 'redo', 'redo', 'undo']);
});
(0, node_test_1.default)('Ctrl+Z in a text field stays in the field', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');
    const seen = press(buffer, 'z', {}, true);
    strict_1.default.deepEqual(posted, []);
    // Stopped so the workbench never sees it; not prevented so the field undoes itself.
    strict_1.default.deepEqual(seen, { stopped: true, prevented: false });
});
(0, node_test_1.default)('Ctrl+S sends the pending text, then asks for a save', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');
    const seen = press(buffer, 's');
    strict_1.default.deepEqual(posted, [edit('a'), { type: 'save' }]);
    strict_1.default.deepEqual(seen, { stopped: true, prevented: true });
});
(0, node_test_1.default)('any other shortcut sends the pending text first and is passed on', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');
    const seen = press(buffer, 'w');
    strict_1.default.deepEqual(posted, [edit('a')]);
    strict_1.default.deepEqual(seen, { stopped: false, prevented: false });
});
(0, node_test_1.default)('plain keys and AltGr characters leave the pause running', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');
    press(buffer, 'z', { ctrlKey: false });
    press(buffer, '{', { altKey: true }); // AltGr is Ctrl+Alt on Windows
    strict_1.default.deepEqual(posted, []);
});
(0, node_test_1.default)('Ctrl+Shift+Y belongs to the workbench', t => {
    const { posted, buffer } = setup(t);
    const seen = press(buffer, 'Y', { shiftKey: true }, true);
    strict_1.default.deepEqual(posted, []);
    strict_1.default.deepEqual(seen, { stopped: false, prevented: false });
});
(0, node_test_1.default)('the second key of a Ctrl+K chord is passed on', t => {
    const { posted, buffer } = setup(t);
    press(buffer, 'k');
    press(buffer, 'Control'); // released and pressed again
    const second = press(buffer, 's');
    const after = press(buffer, 's');
    strict_1.default.deepEqual(second, { stopped: false, prevented: false });
    strict_1.default.deepEqual(after, { stopped: true, prevented: true });
    strict_1.default.deepEqual(posted, [{ type: 'save' }]);
});
(0, node_test_1.default)('Ctrl+Z is found by its position on a non-Latin layout', t => {
    const { posted, buffer } = setup(t);
    // U+044F is what the Z key types on a Russian layout.
    press(buffer, 'я', { code: 'KeyZ' });
    strict_1.default.deepEqual(posted, [{ type: 'history', command: 'undo' }]);
});
(0, node_test_1.default)('a Latin layout decides by the letter, not the position', t => {
    const { posted, buffer } = setup(t);
    press(buffer, 'z', { code: 'KeyY' }); // German layout
    strict_1.default.deepEqual(posted, [{ type: 'history', command: 'undo' }]);
});
//# sourceMappingURL=editBuffer.test.js.map