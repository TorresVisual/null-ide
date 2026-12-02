import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { codeStatuses, listWorkspace, openablePath, readNote } from './workspaceNotes';

async function workspace() {
    const dir = await fs.realpath(await fs.mkdtemp(path.join(os.tmpdir(), 'wsn-')));
    await fs.mkdir(path.join(dir, 'sub'));
    await fs.mkdir(path.join(dir, 'node_modules'));
    await fs.mkdir(path.join(dir, '.git'));
    await fs.writeFile(path.join(dir, 'A.md'), 'a');
    await fs.writeFile(path.join(dir, 'sub', 'B.md'), 'b');
    await fs.writeFile(path.join(dir, 'Board.base'), '');
    await fs.writeFile(path.join(dir, 'Map.canvas'), '');
    await fs.writeFile(path.join(dir, 'main.cpp'), 'int main() {}');
    await fs.writeFile(path.join(dir, 'node_modules', 'X.md'), 'x');
    await fs.writeFile(path.join(dir, '.git', 'Y.md'), 'y');
    return dir;
}

test('the list holds notes and bases, and skips dependency and hidden folders', async () => {
    const dir = await workspace();
    const { notes, canvases } = await listWorkspace(dir);
    assert.deepEqual(notes.map(n => [n.title, n.path]).sort(), [
        ['A', path.join(dir, 'A.md')],
        ['B', path.join(dir, 'sub', 'B.md')],
    ]);
    assert.equal(notes[0].workspace, dir);
    assert.deepEqual(canvases.sort(), [path.join(dir, 'Board.base'), path.join(dir, 'Map.canvas')]);
});

test('an embedded note is read, but not a file outside the workspace or a non-note', async () => {
    const dir = await workspace();
    const note = path.join(dir, 'A.md');
    assert.equal(await readNote(note, dir, path.join(dir, 'sub', 'B.md')), 'b');
    await assert.rejects(readNote(note, dir, path.join(dir, 'main.cpp')));
    await assert.rejects(readNote(note, dir, path.join(os.tmpdir(), 'elsewhere.md')));
});

test('a code link is ok when the file exists in the workspace, missing otherwise', async () => {
    const dir = await workspace();
    const out = await codeStatuses(dir, path.join(dir, 'A.md'), [
        { target: 'main.cpp', line: 1 },
        { target: 'nope.cpp', line: null },
        { target: '../outside.cpp', line: null },
        { target: 'sub', line: null },
    ]);
    assert.deepEqual(out, ['ok', 'missing', 'missing', 'missing']);
});

test('only a file inside the workspace opens; a note kind also needs a note extension', async () => {
    const dir = await workspace();
    const note = path.join(dir, 'A.md');
    assert.equal(await openablePath('code', 'main.cpp', note, dir), path.join(dir, 'main.cpp'));
    assert.equal(await openablePath('note', path.join(dir, 'sub', 'B.md'), note, dir), path.join(dir, 'sub', 'B.md'));
    assert.equal(await openablePath('note', path.join(dir, 'main.cpp'), note, dir), undefined);
    assert.equal(await openablePath('code', '../x.cpp', note, dir), undefined);
});
