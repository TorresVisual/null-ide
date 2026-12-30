import test from 'node:test';
import assert from 'node:assert/strict';
import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { readAsset, writeAsset } from './assets';

const PNG = Buffer.from([137, 80, 78, 71]).toString('base64');

async function note(name = 'Lecture 7.md') {
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'assets-'));
    return { dir, notePath: path.join(dir, name) };
}

test('a pasted image is written beside a note whose name has spaces, and reads back', async () => {
    const { dir, notePath } = await note();
    const rel = await writeAsset(notePath, 'image/png', PNG);
    assert.match(rel, /^Lecture 7\.assets\/image-\d+-[0-9a-f]{8}\.png$/);
    assert.equal(await readAsset(notePath, dir, rel), PNG);
});

test('two images pasted at once get different files', async () => {
    const { notePath } = await note();
    const [a, b] = await Promise.all([writeAsset(notePath, 'image/png', PNG), writeAsset(notePath, 'image/png', PNG)]);
    assert.notEqual(a, b);
});

test('an existing image in a folder beside the note renders', async () => {
    const { dir, notePath } = await note('n.md');
    await fs.mkdir(path.join(dir, 'pics'));
    await fs.writeFile(path.join(dir, 'pics', 'a b.png'), Buffer.from(PNG, 'base64'));
    assert.equal(await readAsset(notePath, dir, 'pics/a b.png'), PNG);
});

test('other types, escapes and files outside the workspace are refused', async () => {
    const { dir, notePath } = await note('n.md');
    await assert.rejects(writeAsset(notePath, 'text/html', PNG));
    await assert.rejects(readAsset(notePath, dir, '../outside.png'));
    await assert.rejects(readAsset(notePath, dir, 'missing.png'));
});

test('writing never removes or replaces a sidecar file', async () => {
    const { notePath } = await note('n.md');
    const first = await writeAsset(notePath, 'image/png', PNG);
    await writeAsset(notePath, 'image/gif', PNG);
    assert.equal(await readAsset(notePath, path.dirname(notePath), first), PNG);
});

test('only image files are read, also behind an image name that is a link', async () => {
    const { dir, notePath } = await note('n.md');
    await fs.mkdir(path.join(dir, '.git'));
    for (const name of ['.env', '.git/config', 'id_rsa', 'notes.txt', 'x.png.bak']) {
        await fs.writeFile(path.join(dir, name), 'secret');
        await assert.rejects(readAsset(notePath, dir, name), /Not available/, name);
    }
    // A junction needs no privilege on Windows; its name passes, where it leads does not.
    await fs.symlink(path.join(dir, '.git'), path.join(dir, 'folder.png'), 'junction');
    await assert.rejects(readAsset(notePath, dir, 'folder.png'), /Not available/);
});

test('every image type the editor shows is read, in any letter case', async () => {
    const { dir, notePath } = await note('n.md');
    for (const ext of ['png', 'apng', 'jpg', 'JPEG', 'jfif', 'gif', 'webp', 'bmp', 'Svg', 'avif', 'ico']) {
        await fs.writeFile(path.join(dir, `a.${ext}`), Buffer.from(PNG, 'base64'));
        assert.equal(await readAsset(notePath, dir, `a.${ext}`), PNG, ext);
    }
});
