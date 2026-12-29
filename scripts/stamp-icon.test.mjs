// Needs `npm ci --prefix scripts/stamp-icon` first.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NtExecutable, NtExecutableResource } from './stamp-icon/node_modules/pe-library/dist/index.js';
import * as ResEdit from './stamp-icon/node_modules/resedit/dist/index.js';
import { stampIcon } from './stamp-icon/stamp-icon.mjs';

const GROUP_ID = 101;
const LANG = 1033;

/** A square icon image in one colour, small enough to build by hand. */
function image(size, shade) {
    const bin = Buffer.alloc(40 + size * size * 4 + size * 4);
    bin.writeUInt32LE(40, 0);
    bin.writeInt32LE(size, 4);
    bin.writeInt32LE(size * 2, 8);
    bin.writeUInt16LE(1, 12);
    bin.writeUInt16LE(32, 14);
    bin.fill(shade, 40, 40 + size * size * 4);
    return bin;
}

function icoFile(images) {
    const header = Buffer.alloc(6 + 16 * images.length);
    header.writeUInt16LE(1, 2);
    header.writeUInt16LE(images.length, 4);
    let offset = header.length;
    images.forEach(({ size, bin }, i) => {
        const at = 6 + 16 * i;
        header.writeUInt8(size, at);
        header.writeUInt8(size, at + 1);
        header.writeUInt16LE(1, at + 4);
        header.writeUInt16LE(32, at + 6);
        header.writeUInt32LE(bin.length, at + 8);
        header.writeUInt32LE(offset, at + 12);
        offset += bin.length;
    });
    return Buffer.concat([header, ...images.map((item) => item.bin)]);
}

function fixture(t, { withIcon = true } = {}) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'stamp-icon-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true }));

    const exe = NtExecutable.createEmpty(false, false);
    const res = NtExecutableResource.from(exe);
    res.entries.push({ type: 10, id: 'KEEP', lang: LANG, codepage: 1200, bin: new TextEncoder().encode('keep me').buffer });
    if (withIcon) {
        const old = ResEdit.Data.IconFile.from(icoFile([{ size: 16, bin: image(16, 0x11) }]));
        ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
            res.entries, GROUP_ID, LANG, old.icons.map((item) => item.data));
    }
    res.outputResource(exe);

    const exePath = path.join(dir, 'app.exe');
    const icoPath = path.join(dir, 'icon.ico');
    fs.writeFileSync(exePath, Buffer.from(exe.generate()));
    fs.writeFileSync(icoPath, icoFile([
        { size: 16, bin: image(16, 0x22) },
        { size: 32, bin: image(32, 0x33) },
    ]));
    return { dir, exePath, icoPath };
}

function resources(exePath) {
    return NtExecutableResource.from(NtExecutable.from(fs.readFileSync(exePath)));
}

test('the icon group of the exe holds the images of the ico afterwards', (t) => {
    const { exePath, icoPath } = fixture(t);

    stampIcon(exePath, icoPath);

    const res = resources(exePath);
    const groups = ResEdit.Resource.IconGroupEntry.fromEntries(res.entries);
    assert.deepEqual(groups.map((g) => [g.id, g.lang]), [[GROUP_ID, LANG]]);
    assert.deepEqual(groups[0].icons.map((i) => i.width), [16, 32]);
    const firstPixel = groups[0].getIconItemsFromEntries(res.entries)
        .map((item) => Buffer.from(item.generate())[40]);
    assert.deepEqual(firstPixel, [0x22, 0x33]);
});

test('other resources survive and no temporary file is left', (t) => {
    const { dir, exePath, icoPath } = fixture(t);

    stampIcon(exePath, icoPath);

    const kept = resources(exePath).entries.find((e) => e.id === 'KEEP');
    assert.equal(Buffer.from(kept.bin).toString(), 'keep me');
    assert.deepEqual(fs.readdirSync(dir).sort(), ['app.exe', 'icon.ico']);
});

test('a file that is not an icon is an error and the exe stays as it was', (t) => {
    const { exePath, icoPath } = fixture(t);
    fs.writeFileSync(icoPath, 'version https://git-lfs.github.com/spec/v1\n');
    const before = fs.readFileSync(exePath);

    assert.throws(() => stampIcon(exePath, icoPath), /no images/);

    assert.deepEqual(fs.readFileSync(exePath), before);
});

test('a failed replace leaves no temporary file', (t) => {
    const { dir, exePath, icoPath } = fixture(t);
    t.mock.method(fs, 'renameSync', () => { throw new Error('exe is locked'); });

    assert.throws(() => stampIcon(exePath, icoPath), /exe is locked/);

    assert.deepEqual(fs.readdirSync(dir).sort(), ['app.exe', 'icon.ico']);
});

test('the command line runs when its folder is reached through a link', (t) => {
    const { dir } = fixture(t);
    const link = path.join(dir, 'link');
    fs.symlinkSync(fileURLToPath(new URL('./stamp-icon', import.meta.url)), link, 'junction');

    // The cleanup of `dir` removes the link itself and does not follow it.
    const run = spawnSync(process.execPath, [path.join(link, 'stamp-icon.mjs')], { encoding: 'utf8' });

    assert.equal(run.status, 2, run.stderr);
    assert.match(run.stderr, /usage/);
});

test('an exe without an icon group is an error and stays as it was', (t) => {
    const { exePath, icoPath } = fixture(t, { withIcon: false });
    const before = fs.readFileSync(exePath);

    assert.throws(() => stampIcon(exePath, icoPath), /no icon/);

    assert.deepEqual(fs.readFileSync(exePath), before);
});
