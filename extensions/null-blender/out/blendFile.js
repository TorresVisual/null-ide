"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.BlendError = void 0;
exports.readPreview = readPreview;
// Reads the version and the stored thumbnail from a .blend file. The file is untrusted: every length is bounded
// before it is used, and nothing past the thumbnail is read.
const node_stream_1 = require("node:stream");
const node_zlib_1 = require("node:zlib");
/** A problem with the file's content; the message is meant for the user. */
class BlendError extends Error {
    name = 'BlendError';
}
exports.BlendError = BlendError;
// The thumbnail sits in the second block. These bounds are far above what Blender writes.
const MAX_SCAN = 8 * 1024 * 1024;
const MAX_SIDE = 1024;
const damaged = () => new BlendError('The file is damaged.');
/** Pulls exact byte counts out of a chunked source, reading no further than asked. */
function byteReader(source) {
    const chunks = source[Symbol.asyncIterator]();
    let held = Buffer.alloc(0);
    return {
        async read(length) {
            // Copy only when more is needed; copying on every read makes many small blocks quadratic.
            if (held.length < length) {
                const parts = [held];
                for (let have = held.length; have < length;) {
                    const next = await chunks.next();
                    if (next.done)
                        throw new BlendError('The file ends early.');
                    parts.push(next.value);
                    have += next.value.length;
                }
                held = Buffer.concat(parts);
            }
            const out = held.subarray(0, length);
            held = held.subarray(length);
            return out;
        },
        async close() {
            await chunks.return?.();
        },
    };
}
/** The source as plain .blend bytes: Blender writes zstd (3.0 on), gzip (before that) or no compression. */
async function* plain(source) {
    const chunks = source[Symbol.asyncIterator]();
    let start = Buffer.alloc(0);
    while (start.length < 4) {
        const next = await chunks.next();
        if (next.done)
            break;
        start = Buffer.concat([start, next.value]);
    }
    const all = (async function* () {
        try {
            yield start;
            for (let next = await chunks.next(); !next.done; next = await chunks.next())
                yield next.value;
        }
        finally {
            await chunks.return?.();
        }
    })();
    let unpack;
    if (start.length >= 4 && start.readUInt32LE(0) === 0xfd2fb528)
        unpack = (0, node_zlib_1.createZstdDecompress)();
    else if (start[0] === 0x1f && start[1] === 0x8b)
        unpack = (0, node_zlib_1.createGunzip)();
    else
        return yield* all;
    const input = node_stream_1.Readable.from(all);
    let readFailure;
    input.on('error', (e) => {
        readFailure = e;
        unpack.destroy(e);
    });
    // Stopping early destroys the stream; a late decompression error must not go unhandled.
    unpack.on('error', () => { });
    input.pipe(unpack);
    try {
        yield* unpack;
    }
    catch {
        throw readFailure ?? damaged();
    }
    finally {
        input.destroy();
        unpack.destroy();
    }
}
const formatVersion = (code) => `${Math.floor(code / 100)}.${code % 100}`;
/** The file header: which block layout follows, and the Blender version that saved the file. */
async function readHeader(read) {
    let head = (await read(12)).toString('latin1');
    if (!head.startsWith('BLENDER'))
        throw new BlendError('This is not a Blender file.');
    // Before 5.0: pointer size, endianness, three version digits.
    if (head[7] === '_' || head[7] === '-') {
        if (head[8] === 'V')
            throw new BlendError('Big-endian Blender files are not supported.');
        const version = /^v(\d{3})$/.exec(head.slice(8))?.[1];
        if (!version)
            throw damaged();
        return { blockHead: head[7] === '_' ? 20 : 24, large: false, version: formatVersion(Number(version)) };
    }
    // From 5.0: header size, pointer size, container format version, endianness, four version digits.
    head += (await read(5)).toString('latin1');
    const version = /^17-01v(\d{4})$/.exec(head.slice(7))?.[1];
    if (!version)
        throw new BlendError('This file uses a newer format that Null cannot read yet.');
    return { blockHead: 32, large: true, version: formatVersion(Number(version)) };
}
async function readPreview(source) {
    const reader = byteReader(plain(source));
    try {
        const { blockHead, large, version } = await readHeader(reader.read);
        let scanned = 0;
        for (;;) {
            const head = await reader.read(blockHead);
            const code = head.toString('latin1', 0, 4);
            if (code === 'GLOB' || code === 'ENDB')
                return { version };
            const length = large ? Number(head.readBigInt64LE(16)) : head.readInt32LE(4);
            scanned += blockHead + length;
            if (length < 0 || scanned > MAX_SCAN)
                throw damaged();
            const data = await reader.read(length);
            if (code !== 'TEST')
                continue;
            if (length < 8)
                throw damaged();
            const width = data.readInt32LE(0);
            const height = data.readInt32LE(4);
            const size = width * height * 4;
            if (width < 1 || height < 1 || width > MAX_SIDE || height > MAX_SIDE || 8 + size > length)
                throw damaged();
            return { version, thumbnail: { width, height, rgba: data.subarray(8, 8 + size) } };
        }
    }
    finally {
        await reader.close();
    }
}
//# sourceMappingURL=blendFile.js.map