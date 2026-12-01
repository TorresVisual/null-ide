import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { gzipSync, zstdCompressSync } from 'node:zlib';
import { readPreview } from './blendFile';
import { blend, block, header, pixels, testBlockData } from './fixtures';

const one = async function* (b: Buffer) {
  yield b;
};

test('reads version and thumbnail from a pre-5.0 file', async () => {
  const rgba = pixels(3, 2);
  const p = await readPreview(one(blend({ version: '403', thumbnail: { width: 3, height: 2, rgba } })));
  assert.equal(p.version, '4.3');
  assert.deepEqual(p.thumbnail, { width: 3, height: 2, rgba });
});

test('reads the 5.x layout', async () => {
  const rgba = pixels(4, 4);
  const p = await readPreview(one(blend({ version: '0503', thumbnail: { width: 4, height: 4, rgba } })));
  assert.equal(p.version, '5.3');
  assert.deepEqual(p.thumbnail, { width: 4, height: 4, rgba });
});

test('reads a file saved with 4-byte pointers', async () => {
  const rgba = pixels(2, 2);
  const p = await readPreview(one(blend({ version: '279', pointer: 4, thumbnail: { width: 2, height: 2, rgba } })));
  assert.equal(p.version, '2.79');
  assert.deepEqual(p.thumbnail?.rgba, rgba);
});

test('reads zstd and gzip compressed files', async () => {
  const rgba = pixels(3, 3);
  const file = blend({ version: '0500', thumbnail: { width: 3, height: 3, rgba } });
  // Blender writes zstd as several frames; split the header off into its own one.
  const frames = Buffer.concat([zstdCompressSync(file.subarray(0, 40)), zstdCompressSync(file.subarray(40))]);
  for (const packed of [zstdCompressSync(file), frames, gzipSync(file)]) {
    const p = await readPreview(one(packed));
    assert.equal(p.version, '5.0');
    assert.deepEqual(p.thumbnail?.rgba, rgba);
  }
});

test('copes with chunks that split the header and blocks anywhere', async () => {
  const rgba = pixels(3, 2);
  const file = blend({ version: '403', thumbnail: { width: 3, height: 2, rgba } });
  for (const packed of [file, gzipSync(file), zstdCompressSync(file)]) {
    const p = await readPreview(
      (async function* () {
        for (let i = 0; i < packed.length; i++) yield packed.subarray(i, i + 1);
      })(),
    );
    assert.deepEqual(p.thumbnail?.rgba, rgba);
  }
});

test('reports a file saved without a thumbnail', async () => {
  for (const version of ['403', '0500']) {
    const p = await readPreview(one(blend({ version })));
    assert.equal(p.thumbnail, undefined);
    assert.ok(p.version);
  }
});

test('says what is wrong with a file it cannot read', async () => {
  const good = blend({ version: '403', thumbnail: { width: 3, height: 2, rgba: pixels(3, 2) } });
  const withTest = (data: Buffer) => Buffer.concat([header('403'), block('403', 'TEST', data)]);
  const lying = block('403', 'REND', Buffer.alloc(8));
  lying.writeInt32LE(-5, 4);
  const huge = block('0500', 'REND', Buffer.alloc(8));
  huge.writeBigInt64LE(2n ** 40n, 16);
  const cases: [string, Buffer, RegExp][] = [
    ['empty', Buffer.alloc(0), /ends early/],
    ['another format', Buffer.from('PNG and then some more bytes'), /not a Blender file/],
    ['cut off', good.subarray(0, good.length - 90), /ends early/],
    ['header only', header('403'), /ends early/],
    ['broken gzip', Buffer.from([0x1f, 0x8b, 1, 2, 3, 4, 5, 6]), /damaged/],
    ['cut off zstd', zstdCompressSync(good).subarray(0, 20), /damaged|ends early/],
    ['big-endian', Buffer.from('BLENDER_V279' + 'x'.repeat(40)), /big-endian/i],
    ['newer container', Buffer.from('BLENDER17-02v0900' + 'x'.repeat(40)), /newer/],
    ['negative block length', Buffer.concat([header('403'), lying]), /damaged/],
    ['absurd block length', Buffer.concat([header('0500'), huge]), /damaged/],
    ['absurd image size', withTest(testBlockData({ width: 100000, height: 100000, rgba: Buffer.alloc(4) })), /damaged/],
    ['zero image size', withTest(testBlockData({ width: 0, height: 0, rgba: Buffer.alloc(0) })), /damaged/],
    ['image larger than its block', withTest(testBlockData({ width: 64, height: 64, rgba: Buffer.alloc(16) })), /damaged/],
    ['short thumbnail block', withTest(Buffer.alloc(3)), /damaged/],
  ];
  for (const [name, bytes, message] of cases) {
    await assert.rejects(readPreview(one(bytes)), { name: 'BlendError', message }, name);
  }
});

test('stops looking after a few megabytes without a thumbnail', async () => {
  const filler = block('403', 'DATA', Buffer.alloc(1024 * 1024));
  const bomb = gzipSync(Buffer.concat([header('403'), ...Array<Buffer>(64).fill(filler)]));
  await assert.rejects(readPreview(one(bomb)), { name: 'BlendError', message: /damaged/ });
});

// A small crafted file must not stall the editor: each block may only cost its own size.
test('gets through many empty blocks quickly', async () => {
  const empty = block('403', 'DATA', Buffer.alloc(0));
  const file = Buffer.concat([header('403'), ...Array<Buffer>(40000).fill(empty), block('403', 'GLOB', Buffer.alloc(0))]);
  const started = performance.now();
  assert.deepEqual(await readPreview(one(file)), { version: '4.3' });
  const took = performance.now() - started;
  assert.ok(took < 1500, `took ${Math.round(took)} ms`);
});

test('reads only the start of a large file', async () => {
  const file = blend({ version: '403', thumbnail: { width: 8, height: 8, rgba: pixels(8, 8) } });
  for (const packed of [(b: Buffer) => b, gzipSync, zstdCompressSync]) {
    let pulled = 0;
    let closed = false;
    const source = (async function* () {
      try {
        // The tail is random, so it stays large when compressed.
        const bytes = packed(Buffer.concat([file, randomBytes(16 * 1024 * 1024)]));
        for (let at = 0; at < bytes.length; at += 65536) {
          pulled++;
          yield bytes.subarray(at, at + 65536);
        }
      } finally {
        closed = true;
      }
    })();
    await readPreview(source);
    assert.ok(pulled < 40, `pulled ${pulled} of 256 chunks`);
    await new Promise((r) => setTimeout(r, 20));
    assert.ok(closed, 'source left open');
  }
});
