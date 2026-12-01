// Builds small .blend files for the tests, following the layout written down in issue #197.

export interface FixtureThumbnail {
  width: number;
  height: number;
  rgba: Buffer;
}

export interface Fixture {
  version: string; // "403" before 5.0, "0503" from 5.0
  pointer?: 4 | 8;
  thumbnail?: FixtureThumbnail;
}

export function pixels(width: number, height: number): Buffer {
  return Buffer.from(Array.from({ length: width * height * 4 }, (_, i) => (i * 7) % 256));
}

export function block(version: string, code: string, data: Buffer, pointer: 4 | 8 = 8): Buffer {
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

export function header(version: string, pointer: 4 | 8 = 8): Buffer {
  const mark = pointer === 4 ? '_' : '-';
  return Buffer.from(version.length === 4 ? `BLENDER17-01v${version}` : `BLENDER${mark}v${version}`, 'latin1');
}

export function testBlockData(t: FixtureThumbnail): Buffer {
  const size = Buffer.alloc(8);
  size.writeInt32LE(t.width, 0);
  size.writeInt32LE(t.height, 4);
  return Buffer.concat([size, t.rgba]);
}

export function blend({ version, pointer = 8, thumbnail }: Fixture): Buffer {
  const parts = [header(version, pointer), block(version, 'REND', Buffer.alloc(72), pointer)];
  if (thumbnail) parts.push(block(version, 'TEST', testBlockData(thumbnail), pointer));
  parts.push(block(version, 'GLOB', Buffer.alloc(40), pointer), block(version, 'ENDB', Buffer.alloc(0), pointer));
  return Buffer.concat(parts);
}
