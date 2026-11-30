import test, { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { EditBuffer, KeyPress } from './editBuffer';
import type { ToHost } from './messages';

function setup(t: TestContext) {
    t.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const posted: ToHost[] = [];
    const buffer = new EditBuffer(message => { posted.push(message); });
    buffer.reset(4);
    return { posted, buffer, wait: (ms: number) => t.mock.timers.tick(ms) };
}

function press(buffer: EditBuffer, key: string, mods: Partial<KeyPress> = {}, inTextField = false) {
    const seen = { stopped: false, prevented: false };
    buffer.keydown({
        key, code: `Key${key.toUpperCase()}`, ctrlKey: true, metaKey: false, altKey: false, shiftKey: false,
        target: { closest: (selector: string) => (inTextField && selector.includes('textarea') ? {} : null) },
        stopPropagation: () => { seen.stopped = true; },
        preventDefault: () => { seen.prevented = true; },
        ...mods,
    });
    return seen;
}

const edit = (content: string) => ({ type: 'edit', content, seq: 4 });

test('typing is sent once, after a pause', t => {
    const { posted, buffer, wait } = setup(t);

    buffer.typed('a');
    wait(200);
    buffer.typed('ab');
    wait(299);
    assert.deepEqual(posted, []);
    wait(1);

    assert.deepEqual(posted, [edit('ab')]);
});

test('typing without a pause is still sent after a second', t => {
    const { posted, buffer, wait } = setup(t);

    for (let i = 1; i <= 5; i++) {
        buffer.typed('a'.repeat(i));
        wait(200);
    }

    assert.deepEqual(posted, [edit('aaaaa')]);
});

test('flush sends the pending text at once and only once', t => {
    const { posted, buffer, wait } = setup(t);
    buffer.typed('a');

    buffer.flush();
    buffer.flush();
    wait(2000);

    assert.deepEqual(posted, [edit('a')]);
});

test('a document from the host drops unsent text', t => {
    const { posted, buffer, wait } = setup(t);
    buffer.typed('mine');

    buffer.reset(5);
    wait(2000);
    buffer.typed('next');
    buffer.flush();

    assert.deepEqual(posted, [{ type: 'edit', content: 'next', seq: 5 }]);
});

test('Ctrl+Z sends the pending text, then asks the workbench to undo', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');

    const seen = press(buffer, 'z');

    assert.deepEqual(posted, [edit('a'), { type: 'history', command: 'undo' }]);
    assert.deepEqual(seen, { stopped: true, prevented: true });
});

test('Ctrl+Y, Ctrl+Shift+Z and Cmd+Shift+Z redo, Cmd+Z undoes', t => {
    const { posted, buffer } = setup(t);

    press(buffer, 'y');
    press(buffer, 'Z', { shiftKey: true });
    press(buffer, 'z', { ctrlKey: false, metaKey: true, shiftKey: true });
    press(buffer, 'z', { ctrlKey: false, metaKey: true });

    assert.deepEqual(posted.map(m => m.type === 'history' && m.command), ['redo', 'redo', 'redo', 'undo']);
});

test('Ctrl+Z in a text field stays in the field', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');

    const seen = press(buffer, 'z', {}, true);

    assert.deepEqual(posted, []);
    // Stopped so the workbench never sees it; not prevented so the field undoes itself.
    assert.deepEqual(seen, { stopped: true, prevented: false });
});

test('Ctrl+S sends the pending text, then asks for a save', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');

    const seen = press(buffer, 's');

    assert.deepEqual(posted, [edit('a'), { type: 'save' }]);
    assert.deepEqual(seen, { stopped: true, prevented: true });
});

test('any other shortcut sends the pending text first and is passed on', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');

    const seen = press(buffer, 'w');

    assert.deepEqual(posted, [edit('a')]);
    assert.deepEqual(seen, { stopped: false, prevented: false });
});

test('plain keys and AltGr characters leave the pause running', t => {
    const { posted, buffer } = setup(t);
    buffer.typed('a');

    press(buffer, 'z', { ctrlKey: false });
    press(buffer, '{', { altKey: true }); // AltGr is Ctrl+Alt on Windows

    assert.deepEqual(posted, []);
});

test('Ctrl+Shift+Y belongs to the workbench', t => {
    const { posted, buffer } = setup(t);

    const seen = press(buffer, 'Y', { shiftKey: true }, true);

    assert.deepEqual(posted, []);
    assert.deepEqual(seen, { stopped: false, prevented: false });
});

test('the second key of a Ctrl+K chord is passed on', t => {
    const { posted, buffer } = setup(t);

    press(buffer, 'k');
    press(buffer, 'Control'); // released and pressed again
    const second = press(buffer, 's');
    const after = press(buffer, 's');

    assert.deepEqual(second, { stopped: false, prevented: false });
    assert.deepEqual(after, { stopped: true, prevented: true });
    assert.deepEqual(posted, [{ type: 'save' }]);
});

test('Ctrl+Z is found by its position on a non-Latin layout', t => {
    const { posted, buffer } = setup(t);

    // U+044F is what the Z key types on a Russian layout.
    press(buffer, 'я', { code: 'KeyZ' });

    assert.deepEqual(posted, [{ type: 'history', command: 'undo' }]);
});

test('a Latin layout decides by the letter, not the position', t => {
    const { posted, buffer } = setup(t);

    press(buffer, 'z', { code: 'KeyY' }); // German layout

    assert.deepEqual(posted, [{ type: 'history', command: 'undo' }]);
});
