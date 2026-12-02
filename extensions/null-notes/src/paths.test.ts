import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, promises, realpathSync, rmSync, symlinkSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import * as path from 'path';
import { readablePath, writablePath } from './paths';

// <base>/ws is the workspace, <base>/outside and <base>/ws-other are not part of it.
function fixture(t: { after(fn: () => void): void }) {
    const base = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'null-notes-paths-')));
    t.after(() => rmSync(base, { recursive: true, force: true }));
    const at = (...parts: string[]) => path.join(base, ...parts);
    for (const dir of ['ws/docs/Note.assets', 'ws/img', 'ws/.git/hooks', 'ws-other', 'outside']) {
        mkdirSync(at(dir), { recursive: true });
    }
    for (const file of ['ws/docs/Note.md', 'ws/docs/Note.assets/a.png', 'ws/img/logo.png', 'ws-other/x.md', 'outside/secret.txt']) {
        writeFileSync(at(file), 'x');
    }
    // A junction needs no special rights on Windows; elsewhere the type is ignored.
    const link = (target: string, from: string) => symlinkSync(at(target), at(from), 'junction');
    return { at, link, root: at('ws'), note: at('ws', 'docs', 'Note.md') };
}

test('a file in the workspace is readable, relative to the note or absolute', async t => {
    const { at, root, note } = fixture(t);

    assert.equal(await readablePath('Note.assets/a.png', note, root), at('ws/docs/Note.assets/a.png'));
    assert.equal(await readablePath('../img/logo.png', note, root), at('ws/img/logo.png'));
    assert.equal(await readablePath(at('ws/img/logo.png'), note, root), at('ws/img/logo.png'));
});

test('a file outside the workspace is not readable', async t => {
    const { at, root, note } = fixture(t);

    // Elsewhere than Windows, a backslash is an ordinary character in a file name.
    const windows = process.platform === 'win32'
        ? ['..\\..\\outside\\secret.txt', '\\\\server\\share\\secret.txt']
        : [];

    for (const candidate of [
        ...windows,
        '../../outside/secret.txt',
        'Note.assets/../../../outside/secret.txt',
        at('outside/secret.txt'),
        // A sibling whose name starts like the workspace's.
        at('ws-other/x.md'),
        '../../ws-other/x.md',
        at('ws') + '/../outside/secret.txt',
        '//server/share/secret.txt',
        '',
        'a\0b',
    ]) assert.equal(await readablePath(candidate, note, root), undefined, JSON.stringify(candidate));
});

test('a link leading out of the workspace is not followed', async t => {
    const { root, note, link } = fixture(t);
    link('outside', 'ws/docs/escape');
    link('outside/not-there', 'ws/docs/dangling');

    assert.equal(await readablePath('escape/secret.txt', note, root), undefined);
    assert.equal(await readablePath('escape/new.txt', note, root), undefined);
    assert.equal(await readablePath('dangling/new.txt', note, root), undefined);
    assert.equal(await readablePath('dangling', note, root), undefined);
});

test('a link staying inside the workspace is followed', async t => {
    const { at, root, note, link } = fixture(t);
    link('ws/img', 'ws/docs/pictures');

    assert.equal(await readablePath('pictures/logo.png', note, root), at('ws/img/logo.png'));
});

test('the note and files in its sidecar folders are writable', async t => {
    const { at, note } = fixture(t);

    assert.equal(await writablePath(note, note), at('ws/docs/Note.md'));
    assert.equal(await writablePath('Note.assets/a.png', note), at('ws/docs/Note.assets/a.png'));
    // Neither the folder nor the file has to exist yet.
    for (const folder of ['Note.ink', 'Note.pdf', 'Note.diagrams']) {
        assert.equal(await writablePath(`${folder}/new/file.svg`, note), at('ws/docs', folder, 'new/file.svg'));
        assert.equal(await writablePath(at('ws/docs', folder, 'x'), note), at('ws/docs', folder, 'x'));
    }
});

test('nothing else is writable', async t => {
    const { at, note } = fixture(t);

    for (const candidate of [
        'Other.md',
        'Note.md.bak',
        'Note.assets',
        'Note.pdf',
        'Other.assets/a.png',
        'Note.assets-old/a.png',
        'Note.other/a.png',
        'sub/Note.assets/a.png',
        'Note.assets/../Other.md',
        'Note.assets/../../.git/hooks/pre-commit',
        '../img/logo.png',
        at('ws/.git/hooks/pre-commit'),
        at('outside/secret.txt'),
        '//server/share/Note.assets/a.png',
        '',
        'Note.assets/a\0b',
    ]) assert.equal(await writablePath(candidate, note), undefined, JSON.stringify(candidate));
});

// A repository can commit links, so a sidecar folder may point anywhere.
test('a sidecar folder that is a link is not writable, even to inside the workspace', async t => {
    const { note, link } = fixture(t);
    link('ws/.git/hooks', 'ws/docs/Note.diagrams');
    link('outside/not-there', 'ws/docs/Note.ink');

    assert.equal(await writablePath('Note.diagrams/pre-commit', note), undefined);
    assert.equal(await writablePath('Note.ink/stroke.svg', note), undefined);
});

test('a link inside a sidecar folder does not lead writes out of it', async t => {
    const { note, link } = fixture(t);
    link('ws/.git/hooks', 'ws/docs/Note.assets/hooks');

    assert.equal(await writablePath('Note.assets/hooks/pre-commit', note), undefined);
});

test('a note reached through a linked folder keeps its sidecar folders', async t => {
    const { at, link } = fixture(t);
    link('ws/docs', 'ws/linked');
    const note = at('ws/linked/Note.md');

    assert.equal(await writablePath('Note.assets/a.png', note), at('ws/docs/Note.assets/a.png'));
});

// JavaScript lower-cases the Kelvin sign to "k"; NTFS keeps such names apart.
test('a name that differs from the note or workspace only to JavaScript is another one', async t => {
    const { at, link } = fixture(t);
    for (const dir of ['Work', 'Wor\u212A', 'Work/Task.assets', 'Work/Tas\u212A.assets']) mkdirSync(at(dir), { recursive: true });
    for (const file of ['Work/Task.md', 'Wor\u212A/x.md']) writeFileSync(at(file), 'x');
    const note = at('Work', 'Task.md');

    assert.equal(await readablePath(at('Wor\u212A', 'x.md'), note, at('Work')), undefined);
    assert.equal(await writablePath('Tas\u212A.md', note), undefined);
    assert.equal(await writablePath('Tas\u212A.assets/a', note), undefined);
    link('outside', 'Work/Tas\u212A.md');
    assert.equal(await writablePath('Tas\u212A.md', note), undefined);
});

const onWindows = { skip: process.platform !== 'win32' };

test('Windows paths in another letter case lead to the file on disk', onWindows, async t => {
    const { at, root, note } = fixture(t);
    const drive = (p: string) => p[0].toLowerCase() + p.slice(1);

    assert.equal(await readablePath('NOTE.ASSETS/A.PNG', note, root), at('ws/docs/Note.assets/a.png'));
    assert.equal(await readablePath('Note.assets/a.png', drive(note), drive(root)), at('ws/docs/Note.assets/a.png'));
    assert.equal(await writablePath('note.assets/a.png', note), at('ws/docs/Note.assets/a.png'));
    assert.equal(await writablePath('NOTE.md', drive(note)), at('ws/docs/Note.md'));
});

// Resolving such a link would contact the server it names, which receives the user's credentials.
test('a link to a network share is refused without being resolved', onWindows, async t => {
    const { at, root, note } = fixture(t);
    mkdirSync(at('ws/docs/Note.assets/in'), { recursive: true });
    try {
        symlinkSync('\\\\null-notes.invalid\\share', at('ws/docs/to-share'), 'dir');
        symlinkSync(at('ws/docs/to-share'), at('ws/docs/Note.assets/in/via'), 'dir');
    } catch {
        return t.skip('creating symbolic links needs Developer Mode');
    }
    const realpath = t.mock.method(promises, 'realpath');

    assert.equal(await readablePath('to-share/a.png', note, root), undefined);
    assert.equal(await readablePath('Note.assets/in/via/a.png', note, root), undefined);
    assert.equal(await writablePath('Note.assets/in/via/a.png', note), undefined);
    assert.deepEqual(realpath.mock.calls.map(call => String(call.arguments[0])).filter(p => /to-share|via/.test(p)), []);
});

test('a note on a drive that is gone reaches nothing', { ...onWindows, timeout: 5000 }, async () => {
    const letter = [...'QRSTUVWXYZ'].find(l => !existsSync(`${l}:\\`));
    const note = `${letter}:\\gone\\Note.md`;

    assert.equal(await writablePath('Note.assets/a.png', note), undefined);
    assert.equal(await readablePath('a.png', note, `${letter}:\\gone`), undefined);
});

// #183: hostile names a note could hand to the bridge, none of which may reach a file.
test('traversal tricks reach neither a read nor a write outside what is allowed', async t => {
    const { at, root, note } = fixture(t);
    const outside = at('outside/secret.txt');
    for (const candidate of [
        '../../outside/secret.txt', '..\\..\\outside\\secret.txt', 'Note.assets/../../../outside/secret.txt',
        'Note.assets/..\\..\\..\\outside\\secret.txt', '%2e%2e/%2e%2e/outside/secret.txt', `file:///${outside.replace(/\\/g, '/')}`,
        outside, 'Note.assets/a.png\0../../../outside/secret.txt', '\\\\localhost\\c$\\Windows\\win.ini', '//localhost/c$/x', '',
    ]) {
        const read = await readablePath(candidate, note, root);
        assert.ok(read === undefined || read.startsWith(root), `read ${JSON.stringify(candidate)} -> ${read}`);
        assert.notEqual(read, outside);
        assert.equal(await writablePath(candidate, note), undefined, `write ${JSON.stringify(candidate)}`);
    }
});
