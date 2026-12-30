import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { diagramsDir, readDiagram, writeDiagram } from './diagrams';

async function note(name = 'Lecture 7.md') {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'diagrams-'));
    return { dir, notePath: path.join(dir, name) };
}

test('a new diagram folder is made beside the note and a diagram saves and reads back', async () => {
    const { dir, notePath } = await note();
    const folder = await diagramsDir(notePath);
    assert.equal(folder, path.join(dir, 'Lecture 7.diagrams'));
    const json = path.join(folder, 'diagram-1.excalidraw');
    await writeDiagram(notePath, json, '{"elements":[]}');
    await writeDiagram(notePath, path.join(folder, 'diagram-1.svg'), '<svg/>');
    assert.equal(await readDiagram(notePath, dir, json), '{"elements":[]}');
});

test('a diagram written again replaces the old one', async () => {
    const { dir, notePath } = await note();
    const json = path.join(await diagramsDir(notePath), 'a.excalidraw');
    await writeDiagram(notePath, json, 'one');
    await writeDiagram(notePath, json, 'two');
    assert.equal(await readDiagram(notePath, dir, json), 'two');
});

test('only diagram files inside the note\'s own diagrams folder can be written', async () => {
    const { dir, notePath } = await note('n.md');
    await diagramsDir(notePath);
    for (const target of [
        path.join(dir, 'n.diagrams', 'run.js'),
        path.join(dir, 'n.assets', 'a.svg'),
        path.join(dir, 'other.diagrams', 'a.svg'),
        path.join(dir, 'a.svg'),
        path.join(dir, 'n.diagrams', '..', 'a.svg'),
    ]) await assert.rejects(writeDiagram(notePath, target, 'x'), /Cannot write/, target);
});

test('a diagram outside the workspace cannot be read', async () => {
    const { dir, notePath } = await note('n.md');
    const outside = await note('x.md');
    await fs.writeFile(path.join(outside.dir, 'a.svg'), '<svg/>');
    await assert.rejects(readDiagram(notePath, dir, path.join(outside.dir, 'a.svg')), /Not available/);
});

test('a diagram that is too large is refused', async () => {
    const { notePath } = await note('n.md');
    const json = path.join(await diagramsDir(notePath), 'a.excalidraw');
    await assert.rejects(writeDiagram(notePath, json, 'x'.repeat(21 * 1024 * 1024)), /too large/i);
});

test('only diagram and ink files are read', async () => {
    const { dir, notePath } = await note('n.md');
    await fs.mkdir(path.join(dir, '.git'));
    await fs.mkdir(path.join(dir, 'n.ink'));
    for (const name of ['.env', '.git/config', 'a.png', 'a.svg.bak']) {
        await fs.writeFile(path.join(dir, name), 'secret');
        await assert.rejects(readDiagram(notePath, dir, path.join(dir, name)), /Not available/, name);
    }
    await fs.writeFile(path.join(dir, 'n.ink', 'page-0.SVG'), '<svg/>');
    assert.equal(await readDiagram(notePath, dir, path.join(dir, 'n.ink', 'page-0.SVG')), '<svg/>');
});
