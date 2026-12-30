// Images of a note (no vscode import): reads one for display and stores a pasted one in the
// note's `Name.assets/` folder. Paths go through `readablePath` / `writablePath`, built from
// the document's own path. Nothing here deletes a file.
import { randomBytes } from 'crypto';
import { promises as fs } from 'fs';
import * as path from 'path';
import { readablePath, writablePath } from './paths';

export const MAX_ASSET_BYTES = 20 * 1024 * 1024;

const EXTENSIONS: Record<string, string> = {
    'image/png': 'png',
    'image/jpeg': 'jpg',
    'image/gif': 'gif',
    'image/webp': 'webp',
    'image/bmp': 'bmp',
    'image/svg+xml': 'svg',
};

export const isImageMime = (mime: string) => Object.hasOwn(EXTENSIONS, mime);

// What Chromium shows in an <img>. Imported PDF pages are `.png`.
const READABLE = /\.(a?png|jpe?g|jfif|gif|webp|bmp|svg|avif|ico)$/i;

/** An image of the note as base64, or throws. `src` is the raw path as the note names it. */
export async function readAsset(notePath: string, root: string, src: string): Promise<string> {
    const real = await readablePath(src, notePath, root);
    // Tested on where the path leads, so a link with an image name cannot reach another file.
    if (!real || !READABLE.test(real)) throw new Error(`Not available: ${src}`);
    if ((await fs.stat(real)).size > MAX_ASSET_BYTES) throw new Error(`Too large: ${src}`);
    return (await fs.readFile(real)).toString('base64');
}

/** Stores an image beside the note and returns the path to put in its Markdown. */
export async function writeAsset(notePath: string, mime: string, base64: string): Promise<string> {
    if (!isImageMime(mime)) throw new Error(`Not an image type: ${mime}`);
    const data = Buffer.from(base64, 'base64');
    if (data.length > MAX_ASSET_BYTES) throw new Error('The image is too large.');
    const folder = `${path.parse(notePath).name}.assets`;
    // Time plus random, so two images in the same millisecond differ.
    const relative = `${folder}/image-${Date.now()}-${randomBytes(4).toString('hex')}.${EXTENSIONS[mime]}`;
    const target = await writablePath(relative, notePath);
    if (!target) throw new Error('Cannot write beside this note.');
    await fs.mkdir(path.dirname(target), { recursive: true });
    // 'wx' never replaces a file.
    await fs.writeFile(target, data, { flag: 'wx' });
    return relative;
}
