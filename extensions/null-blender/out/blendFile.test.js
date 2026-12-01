"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = __importDefault(require("node:test"));
const strict_1 = __importDefault(require("node:assert/strict"));
const node_crypto_1 = require("node:crypto");
const node_zlib_1 = require("node:zlib");
const blendFile_1 = require("./blendFile");
const fixtures_1 = require("./fixtures");
const one = async function* (b) {
    yield b;
};
(0, node_test_1.default)('reads version and thumbnail from a pre-5.0 file', async () => {
    const rgba = (0, fixtures_1.pixels)(3, 2);
    const p = await (0, blendFile_1.readPreview)(one((0, fixtures_1.blend)({ version: '403', thumbnail: { width: 3, height: 2, rgba } })));
    strict_1.default.equal(p.version, '4.3');
    strict_1.default.deepEqual(p.thumbnail, { width: 3, height: 2, rgba });
});
(0, node_test_1.default)('reads the 5.x layout', async () => {
    const rgba = (0, fixtures_1.pixels)(4, 4);
    const p = await (0, blendFile_1.readPreview)(one((0, fixtures_1.blend)({ version: '0503', thumbnail: { width: 4, height: 4, rgba } })));
    strict_1.default.equal(p.version, '5.3');
    strict_1.default.deepEqual(p.thumbnail, { width: 4, height: 4, rgba });
});
(0, node_test_1.default)('reads a file saved with 4-byte pointers', async () => {
    const rgba = (0, fixtures_1.pixels)(2, 2);
    const p = await (0, blendFile_1.readPreview)(one((0, fixtures_1.blend)({ version: '279', pointer: 4, thumbnail: { width: 2, height: 2, rgba } })));
    strict_1.default.equal(p.version, '2.79');
    strict_1.default.deepEqual(p.thumbnail?.rgba, rgba);
});
(0, node_test_1.default)('reads zstd and gzip compressed files', async () => {
    const rgba = (0, fixtures_1.pixels)(3, 3);
    const file = (0, fixtures_1.blend)({ version: '0500', thumbnail: { width: 3, height: 3, rgba } });
    // Blender writes zstd as several frames; split the header off into its own one.
    const frames = Buffer.concat([(0, node_zlib_1.zstdCompressSync)(file.subarray(0, 40)), (0, node_zlib_1.zstdCompressSync)(file.subarray(40))]);
    for (const packed of [(0, node_zlib_1.zstdCompressSync)(file), frames, (0, node_zlib_1.gzipSync)(file)]) {
        const p = await (0, blendFile_1.readPreview)(one(packed));
        strict_1.default.equal(p.version, '5.0');
        strict_1.default.deepEqual(p.thumbnail?.rgba, rgba);
    }
});
(0, node_test_1.default)('copes with chunks that split the header and blocks anywhere', async () => {
    const rgba = (0, fixtures_1.pixels)(3, 2);
    const file = (0, fixtures_1.blend)({ version: '403', thumbnail: { width: 3, height: 2, rgba } });
    for (const packed of [file, (0, node_zlib_1.gzipSync)(file), (0, node_zlib_1.zstdCompressSync)(file)]) {
        const p = await (0, blendFile_1.readPreview)((async function* () {
            for (let i = 0; i < packed.length; i++)
                yield packed.subarray(i, i + 1);
        })());
        strict_1.default.deepEqual(p.thumbnail?.rgba, rgba);
    }
});
(0, node_test_1.default)('reports a file saved without a thumbnail', async () => {
    for (const version of ['403', '0500']) {
        const p = await (0, blendFile_1.readPreview)(one((0, fixtures_1.blend)({ version })));
        strict_1.default.equal(p.thumbnail, undefined);
        strict_1.default.ok(p.version);
    }
});
(0, node_test_1.default)('says what is wrong with a file it cannot read', async () => {
    const good = (0, fixtures_1.blend)({ version: '403', thumbnail: { width: 3, height: 2, rgba: (0, fixtures_1.pixels)(3, 2) } });
    const withTest = (data) => Buffer.concat([(0, fixtures_1.header)('403'), (0, fixtures_1.block)('403', 'TEST', data)]);
    const lying = (0, fixtures_1.block)('403', 'REND', Buffer.alloc(8));
    lying.writeInt32LE(-5, 4);
    const huge = (0, fixtures_1.block)('0500', 'REND', Buffer.alloc(8));
    huge.writeBigInt64LE(2n ** 40n, 16);
    const cases = [
        ['empty', Buffer.alloc(0), /ends early/],
        ['another format', Buffer.from('PNG and then some more bytes'), /not a Blender file/],
        ['cut off', good.subarray(0, good.length - 90), /ends early/],
        ['header only', (0, fixtures_1.header)('403'), /ends early/],
        ['broken gzip', Buffer.from([0x1f, 0x8b, 1, 2, 3, 4, 5, 6]), /damaged/],
        ['cut off zstd', (0, node_zlib_1.zstdCompressSync)(good).subarray(0, 20), /damaged|ends early/],
        ['big-endian', Buffer.from('BLENDER_V279' + 'x'.repeat(40)), /big-endian/i],
        ['newer container', Buffer.from('BLENDER17-02v0900' + 'x'.repeat(40)), /newer/],
        ['negative block length', Buffer.concat([(0, fixtures_1.header)('403'), lying]), /damaged/],
        ['absurd block length', Buffer.concat([(0, fixtures_1.header)('0500'), huge]), /damaged/],
        ['absurd image size', withTest((0, fixtures_1.testBlockData)({ width: 100000, height: 100000, rgba: Buffer.alloc(4) })), /damaged/],
        ['zero image size', withTest((0, fixtures_1.testBlockData)({ width: 0, height: 0, rgba: Buffer.alloc(0) })), /damaged/],
        ['image larger than its block', withTest((0, fixtures_1.testBlockData)({ width: 64, height: 64, rgba: Buffer.alloc(16) })), /damaged/],
        ['short thumbnail block', withTest(Buffer.alloc(3)), /damaged/],
    ];
    for (const [name, bytes, message] of cases) {
        await strict_1.default.rejects((0, blendFile_1.readPreview)(one(bytes)), { name: 'BlendError', message }, name);
    }
});
(0, node_test_1.default)('stops looking after a few megabytes without a thumbnail', async () => {
    const filler = (0, fixtures_1.block)('403', 'DATA', Buffer.alloc(1024 * 1024));
    const bomb = (0, node_zlib_1.gzipSync)(Buffer.concat([(0, fixtures_1.header)('403'), ...Array(64).fill(filler)]));
    await strict_1.default.rejects((0, blendFile_1.readPreview)(one(bomb)), { name: 'BlendError', message: /damaged/ });
});
// A small crafted file must not stall the editor: each block may only cost its own size.
(0, node_test_1.default)('gets through many empty blocks quickly', async () => {
    const empty = (0, fixtures_1.block)('403', 'DATA', Buffer.alloc(0));
    const file = Buffer.concat([(0, fixtures_1.header)('403'), ...Array(40000).fill(empty), (0, fixtures_1.block)('403', 'GLOB', Buffer.alloc(0))]);
    const started = performance.now();
    strict_1.default.deepEqual(await (0, blendFile_1.readPreview)(one(file)), { version: '4.3' });
    const took = performance.now() - started;
    strict_1.default.ok(took < 1500, `took ${Math.round(took)} ms`);
});
(0, node_test_1.default)('reads only the start of a large file', async () => {
    const file = (0, fixtures_1.blend)({ version: '403', thumbnail: { width: 8, height: 8, rgba: (0, fixtures_1.pixels)(8, 8) } });
    for (const packed of [(b) => b, node_zlib_1.gzipSync, node_zlib_1.zstdCompressSync]) {
        let pulled = 0;
        let closed = false;
        const source = (async function* () {
            try {
                // The tail is random, so it stays large when compressed.
                const bytes = packed(Buffer.concat([file, (0, node_crypto_1.randomBytes)(16 * 1024 * 1024)]));
                for (let at = 0; at < bytes.length; at += 65536) {
                    pulled++;
                    yield bytes.subarray(at, at + 65536);
                }
            }
            finally {
                closed = true;
            }
        })();
        await (0, blendFile_1.readPreview)(source);
        strict_1.default.ok(pulled < 40, `pulled ${pulled} of 256 chunks`);
        await new Promise((r) => setTimeout(r, 20));
        strict_1.default.ok(closed, 'source left open');
    }
});
//# sourceMappingURL=blendFile.test.js.map