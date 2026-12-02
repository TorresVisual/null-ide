import test from 'node:test';
import assert from 'node:assert/strict';
import { sidecarBackend, type Ask } from './sidecarBackend';

const sent: unknown[] = [];
const ask: Ask = async message => {
    sent.push(message);
    return 'reply';
};
const backend = sidecarBackend(ask);

test('ink and PDF page reads go to the host as reads', async () => {
    assert.equal(await backend.read_ink({ path: '/w/n.ink/a.svg' }), 'reply');
    assert.equal(await backend.read_pdf_page({ path: '/w/n.pdf/p1.png' }), 'reply');
    assert.deepEqual(sent, [
        { type: 'diagram-read', path: '/w/n.ink/a.svg' },
        { type: 'asset-read', src: '/w/n.pdf/p1.png' },
    ]);
});

test('the ink folder name is worked out without creating it', async () => {
    assert.equal(await backend.ensure_ink_dir({ notePath: 'C:\\w\\Lecture 7.md' }), 'C:\\w\\Lecture 7.ink');
    assert.equal(await backend.ensure_ink_dir({ notePath: '/w/Lecture 7.md' }), '/w/Lecture 7.ink');
});

test('nothing here can write or create a sidecar', () => {
    assert.deepEqual(Object.keys(backend).sort(), ['ensure_ink_dir', 'read_ink', 'read_pdf_page']);
});
