"use strict";
// Builds small .blend files for the tests, following the layout written down in issue #197.
Object.defineProperty(exports, "__esModule", { value: true });
exports.pixels = pixels;
exports.block = block;
exports.header = header;
exports.testBlockData = testBlockData;
exports.blend = blend;
function pixels(width, height) {
    return Buffer.from(Array.from({ length: width * height * 4 }, (_, i) => (i * 7) % 256));
}
function block(version, code, data, pointer = 8) {
    if (version.length === 4) {
        const head = Buffer.alloc(32);
        head.write(code, 0, 'latin1');
        head.writeBigInt64LE(BigInt(data.length), 16);
        return Buffer.concat([head, data]);
    }
    const head = Buffer.alloc(16 + pointer);
    head.write(code, 0, 'latin1');
    head.writeInt32LE(data.length, 4);
    return Buffer.concat([head, data]);
}
function header(version, pointer = 8) {
    const mark = pointer === 4 ? '_' : '-';
    return Buffer.from(version.length === 4 ? `BLENDER17-01v${version}` : `BLENDER${mark}v${version}`, 'latin1');
}
function testBlockData(t) {
    const size = Buffer.alloc(8);
    size.writeInt32LE(t.width, 0);
    size.writeInt32LE(t.height, 4);
    return Buffer.concat([size, t.rgba]);
}
function blend({ version, pointer = 8, thumbnail }) {
    const parts = [header(version, pointer), block(version, 'REND', Buffer.alloc(72), pointer)];
    if (thumbnail)
        parts.push(block(version, 'TEST', testBlockData(thumbnail), pointer));
    parts.push(block(version, 'GLOB', Buffer.alloc(40), pointer), block(version, 'ENDB', Buffer.alloc(0), pointer));
    return Buffer.concat(parts);
}
//# sourceMappingURL=fixtures.js.map