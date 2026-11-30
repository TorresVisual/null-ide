import test from 'node:test';
import assert from 'node:assert/strict';
import { parseMessage } from './messages';

test('every message the editor sends is accepted', () => {
    for (const message of [
        { type: 'ready' },
        { type: 'edit', content: '', seq: 0 },
        { type: 'edit', content: '# Title\n', seq: 7 },
        { type: 'history', command: 'undo' },
        { type: 'history', command: 'redo' },
        { type: 'save' },
        { type: 'info', text: 'Saved.' },
        { type: 'error', text: 'Not available.' },
    ]) assert.deepEqual(parseMessage(message), message);
});

test('a malformed or unknown message is rejected', () => {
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
    ]) assert.equal(parseMessage(message), undefined, JSON.stringify(message));
});

test('fields the editor does not send are dropped', () => {
    assert.deepEqual(parseMessage({ type: 'save', path: '/etc/passwd' }), { type: 'save' });
    assert.deepEqual(
        parseMessage({ type: 'history', command: 'undo', args: ['x'] }),
        { type: 'history', command: 'undo' },
    );
});

// Notifications render `[label](command:…)` links, and this text can quote the note.
test('a notice cannot carry a command link and is cut to 500 characters', () => {
    assert.deepEqual(
        parseMessage({ type: 'error', text: '[a](command:x) [b](command:y)' }),
        { type: 'error', text: '[a] (command:x) [b] (command:y)' },
    );
    assert.deepEqual(parseMessage({ type: 'info', text: 'x'.repeat(600) }), { type: 'info', text: 'x'.repeat(500) });
});
